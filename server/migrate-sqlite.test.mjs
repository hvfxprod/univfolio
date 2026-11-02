import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {mkdtempSync,rmSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {testDatabase} from './test-database.mjs';
import {migrateSqlite} from './migrate-sqlite.mjs';

test('SQLite migration preserves IDs, password hashes, JSON, counters and source; refuses repeat and occupied targets',async()=>{
  const fixture=await testDatabase(),folder=mkdtempSync(join(tmpdir(),'univfolio-migration-'));
  const path=join(folder,'source.sqlite');const source=new DatabaseSync(path);
  const project={id:'p',title:'한글 작품',coverImageUrl:'data:image/png;base64,abc',comments:[{content:'좋아요'}],likes:42,revision:7};
  source.exec(`CREATE TABLE records(kind TEXT,id TEXT,data TEXT,PRIMARY KEY(kind,id));CREATE TABLE accounts(id TEXT PRIMARY KEY,email TEXT,password TEXT,role TEXT,status TEXT,created TEXT);CREATE TABLE likes(project TEXT,actor TEXT,PRIMARY KEY(project,actor));CREATE TABLE meta(key TEXT PRIMARY KEY,value TEXT);`);
  source.prepare('INSERT INTO records VALUES (?,?,?)').run('projects','p',JSON.stringify(project));
  source.prepare('INSERT INTO accounts VALUES (?,?,?,?,?,?)').run('a','a@example.test','unchanged:scrypt-hash','admin','approved','2026-01-01');
  source.prepare('INSERT INTO likes VALUES (?,?)').run('p','a');
  source.prepare('INSERT INTO meta VALUES (?,?)').run('initialized','1');source.close();
  try {
    const result=await migrateSqlite(path,fixture.db);
    assert.deepEqual(result.counts,{records:1,meta:1,likes:1,accounts:1});
    assert.ok(existsSync(result.backupPath));
    assert.deepEqual((await fixture.db.prepare('SELECT data FROM records WHERE id=?').get('p')).data,project);
    assert.equal((await fixture.db.prepare('SELECT password FROM accounts WHERE id=?').get('a')).password,'unchanged:scrypt-hash');
    await assert.rejects(()=>migrateSqlite(path,fixture.db),/이미 이전/);
    await fixture.db.query("DELETE FROM meta WHERE key='sqlite_migrated'");
    await assert.rejects(()=>migrateSqlite(path,fixture.db),/비어 있지/);
    const original=new DatabaseSync(path,{readOnly:true});assert.equal(original.prepare('SELECT count(*) n FROM records').get().n,1);original.close();
  } finally {await fixture.cleanup();rmSync(folder,{recursive:true,force:true});}
});

test('failed migration rolls back all writes and can retry after fixing source',async()=>{
  const fixture=await testDatabase(),folder=mkdtempSync(join(tmpdir(),'univfolio-rollback-')),path=join(folder,'source.sqlite');
  const source=new DatabaseSync(path);source.exec('CREATE TABLE records(kind TEXT,id TEXT,data TEXT,PRIMARY KEY(kind,id))');
  source.prepare('INSERT INTO records VALUES (?,?,?)').run('projects','first','{"id":"first"}');
  source.prepare('INSERT INTO records VALUES (?,?,?)').run('projects','broken','invalid-json');
  try {
    await assert.rejects(()=>migrateSqlite(path,fixture.db));
    assert.equal(Number((await fixture.db.query('SELECT count(*) n FROM records')).rows[0].n),0);
    assert.equal((await fixture.db.query('SELECT * FROM meta')).rows.length,0);
    source.prepare('DELETE FROM records WHERE id=?').run('broken');
    assert.equal((await migrateSqlite(path,fixture.db)).counts.records,1);
  } finally {source.close();await fixture.cleanup();rmSync(folder,{recursive:true,force:true});}
});
