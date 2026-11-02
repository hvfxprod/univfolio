import {DatabaseSync, backup} from 'node:sqlite';
import {existsSync,mkdirSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {pathToFileURL} from 'node:url';
import {openDatabase} from './database.mjs';

const tables=['records','meta','likes','applications','accounts','sessions','auth_limits','auth_audit','external_identities'];
const quote=name=>`"${name.replaceAll('"','""')}"`;

export async function migrateSqlite(path,db,{backupDir=resolve(dirname(path),'backups')}={}) {
  if(!existsSync(path))throw new Error(`SQLite 원본이 없습니다: ${path}`);
  const source=new DatabaseSync(path,{readOnly:true});
  try {
    if(source.prepare('PRAGMA integrity_check').get().integrity_check!=='ok')throw new Error('SQLite 무결성 검사 실패');
    if(await db.prepare("SELECT value FROM meta WHERE key='sqlite_migrated'").get())throw new Error('이미 이전된 DB입니다. 중복 실행하지 않습니다.');
    mkdirSync(backupDir,{recursive:true});
    const backupPath=resolve(backupDir,`univfolio-${Date.now()}.sqlite`);
    await backup(source,backupPath);
    source.exec('BEGIN');
    const available=source.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map(row=>row.name);
    if(!available.includes('records'))throw new Error('Univfolio SQLite DB가 아닙니다.');
    const counts={};
    await db.transaction(async()=>{
      for(const table of tables) {
        if((await db.query(`SELECT 1 FROM ${quote(table)} LIMIT 1`)).rows.length)throw new Error(`대상 테이블 ${table}이 비어 있지 않습니다. 기존 데이터를 덮어쓰지 않습니다.`);
      }
      for(const table of tables.filter(t=>available.includes(t))) {
        const columns=source.prepare(`PRAGMA table_info(${quote(table)})`).all().map(c=>c.name);
        const targetColumns=(await db.query('SELECT column_name FROM information_schema.columns WHERE table_schema=current_schema() AND table_name=$1',[table])).rows.map(c=>c.column_name);
        if(columns.some(c=>!targetColumns.includes(c)))throw new Error(`지원하지 않는 원본 스키마: ${table}`);
        const insert=`INSERT INTO ${quote(table)} (${columns.map(quote).join(',')}) VALUES (${columns.map((_,i)=>`$${i+1}`).join(',')})`;
        let count=0;
        for(const row of source.prepare(`SELECT * FROM ${quote(table)} ORDER BY rowid`).iterate()) {
          await db.query(insert,columns.map(c=>row[c])); count++;
        }
        const saved=Number((await db.query(`SELECT count(*) AS n FROM ${quote(table)}`)).rows[0].n);
        if(saved!==count)throw new Error(`이전 검증 실패: ${table}`);
        counts[table]=count;
      }
      await db.prepare("INSERT INTO meta VALUES ('sqlite_migrated',?)").run(JSON.stringify({at:new Date().toISOString(),counts}));
      await db.prepare("INSERT INTO meta VALUES ('initialized','1') ON CONFLICT(key) DO NOTHING").run();
    });
    source.exec('COMMIT');
    return {counts,backupPath};
  } finally {source.close();}
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href) {
  const db=await openDatabase();
  try {console.log(JSON.stringify(await migrateSqlite(resolve(process.argv[2]||'/legacy/univfolio.sqlite'),db),null,2));}
  catch(error){console.error(error.message);process.exitCode=1;}
  finally{await db.close();}
}
