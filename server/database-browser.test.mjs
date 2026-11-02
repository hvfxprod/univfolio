import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {browseDatabase} from './database-browser.mjs';

test('DB browser paginates, searches literally, sorts and omits credentials',()=>{
  const db=new DatabaseSync(':memory:');
  try {
    db.exec('CREATE TABLE records(kind TEXT,id TEXT,data TEXT); CREATE TABLE accounts(id TEXT,password TEXT,email TEXT); CREATE TABLE sessions(token TEXT);');
    db.prepare('INSERT INTO accounts VALUES(?,?,?)').run('user','secret-hash','a@example.test');
    for(let i=0;i<28;i++)db.prepare('INSERT INTO records VALUES(?,?,?)').run('projects',String(i).padStart(2,'0'),JSON.stringify({title:i===0?'100%_done':'작품 '+i,image:'data:image/png;base64,AAAA'}));
    const read=query=>browseDatabase(db,new URLSearchParams(query));
    assert.equal(read('').tables.some(t=>t.name==='sessions'),false);
    assert.equal(read('table=accounts').columns.some(c=>c.name==='password'),false);
    assert.equal(read('table=accounts&row=1').record.password,undefined);
    assert.equal(read('table=records').rows.length,25);
    assert.equal(read('table=records&offset=25').rows.length,3);
    assert.equal(read('table=records&sort=id&direction=desc').rows[0].id,'27');
    assert.equal(read('table=records&q='+encodeURIComponent('%_')).total,1);
    assert.equal(read('table=records&q='+encodeURIComponent("' OR 1=1 --")).total,0);
    assert.ok(read('table=records&row=1').record.data.includes('[이미지 데이터]'));
    assert.throws(()=>read('table=sessions'),e=>e.status===400);
    assert.throws(()=>read('table=accounts&sort=password'),e=>e.status===400);
    assert.throws(()=>read('table=records&direction=desc;DELETE'),e=>e.status===400);
    assert.throws(()=>read('table=records&offset=-1'),e=>e.status===400);
    assert.throws(()=>read('table=records&row=999'),e=>e.status===404);
    assert.equal(db.prepare('SELECT COUNT(*) n FROM records').get().n,28);
  } finally {db.close();}
});
