import {TOTP} from 'otpauth';
import {createAccount} from './auth.mjs';
import {testDatabase} from './test-database.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';

test('DB persistence, concurrent updates, revisions, validation and import', async () => {
  const folder=mkdtempSync(join(tmpdir(),'univfolio-api-'));
  const port=String(19000+Math.floor(Math.random()*10000));
  const fixture=await testDatabase();const setup=fixture.db;
  await createAccount(setup,{email:'admin@example.com',password:'Test-password-123',realName:'Admin',studentId:'admin',department:'운영'},true);

  const sessions={};
  let child;
  async function endpoint(path,payload,session) {
    const response=await fetch(`http://127.0.0.1:${port}/api/${path}`,{method:payload?'POST':'GET',headers:{'Content-Type':'application/json',Origin:`http://127.0.0.1:${port}`,...(session?{Cookie:session.cookie,'X-CSRF-Token':session.csrf}:{})},...(payload?{body:JSON.stringify(payload)}:{})});
    return {status:response.status,data:await response.json(),cookie:response.headers.get('set-cookie')?.split(';')[0]};
  }

  async function start() {
    child=spawn(process.execPath,['server/index.mjs'],{env:{...process.env,ADMIN_TOTP_KEY:"integration-tests-only-key-32-characters",API_PORT:port,DATABASE_URL:fixture.url},stdio:['ignore','pipe','pipe']});
    for(let i=0;i<100;i++) { if(child.exitCode!==null) throw new Error('API failed to start'); try { if((await fetch(`http://127.0.0.1:${port}/api/health`)).ok) return; } catch {} await new Promise(r=>setTimeout(r,50)); }
    throw new Error('API startup timeout');
  }
  async function stop() { const done=once(child,'exit'); child.kill(); await done; }
  async function request(payload, actor='test-user') {
    const response=await fetch(`http://127.0.0.1:${port}/api/${payload?'action':'state'}`,{method:payload?'POST':'GET',headers:{'Content-Type':'application/json',Origin:`http://127.0.0.1:${port}`,Cookie:sessions[actor].cookie,'X-CSRF-Token':sessions[actor].csrf},...(payload?{body:JSON.stringify(payload)}:{})});
    return {status:response.status,data:await response.json()};
  }
  try {
    await start();
    let login=await endpoint('auth/login',{email:'admin@example.com',password:'Test-password-123'});
    sessions['test-user']={cookie:login.cookie,csrf:login.data.csrf};
    const startOtp=await endpoint('admin/otp/enroll',{password:'Test-password-123'},sessions['test-user']);
    assert.equal(startOtp.status,200);
    assert.equal((await endpoint('admin/otp/verify',{code:new TOTP({secret:startOtp.data.secret}).generate()},sessions['test-user'])).status,200);
    await endpoint('auth/signup',{email:'other@example.com',password:'Test-password-456',realName:'Other',studentId:'20260001',department:'디지털아트'});
    const other=(await endpoint('admin/users',undefined,sessions['test-user'])).data.users.find(u=>u.email==='other@example.com');
    await endpoint('admin/review',{id:other.id,status:'approved'},sessions['test-user']);
    login=await endpoint('auth/login',{email:'other@example.com',password:'Test-password-456'});
    sessions['other-user']={cookie:login.cookie,csrf:login.data.csrf};
    const initial=(await request()).data;
    const project={...initial.projects[0],id:'test-project',title:'Persisted image project',isPublished:true,revision:undefined,coverImageUrl:'data:image/png;base64,aGVsbG8=',actionLinks:[{id:'link-1',label:'논문',url:'https://riss.kr/'}],periodRange:{precision:'month',start:'2026-01',end:'2026-03'},blocks:[{id:'video-1',type:'video',videoUrl:'https://vimeo.com/76979871'},{id:'link-1',type:'link',linkUrl:'https://github.com/hvfxprod/univfolio',title:'소스코드'}]};
    assert.equal((await request({action:'save',kind:'projects',item:project})).status,200);
    await stop(); await start();
    let saved=(await request()).data.projects.find(p=>p.id===project.id);
    assert.equal(saved.coverImageUrl,project.coverImageUrl);
    assert.deepEqual(saved.actionLinks,project.actionLinks);
    assert.deepEqual(saved.periodRange,project.periodRange);
    assert.deepEqual(saved.blocks,project.blocks);
    assert.equal((await request({action:'save',kind:'projects',item:{...saved,actionLinks:[{id:'bad',label:'bad',url:'javascript:alert(1)'}]}})).status,400);
    assert.equal((await request({action:'save',kind:'projects',item:{...saved,periodRange:{precision:'month',start:'2026-12',end:'2026-01'}}})).status,400);
    const views=saved.views;
    await Promise.all(Array.from({length:10},()=>request({action:'view',id:project.id})));
    saved=(await request()).data.projects.find(p=>p.id===project.id);
    assert.equal(saved.views,views+10);
    assert.equal((await request({action:'save',kind:'projects',item:{...saved,title:'New title'}})).status,200);
    assert.equal((await request({action:'save',kind:'projects',item:saved})).status,409);
    const liked=(await request({action:'like',id:project.id})).data.projects.find(p=>p.id===project.id);
    assert.equal(liked.likedByMe,true);
    assert.equal((await request(undefined,'other-user')).data.projects.find(p=>p.id===project.id).likedByMe,false);
    assert.equal((await request({action:'save',kind:'projects',item:{id:'invalid'}})).status,400);
    const importItem={...project,id:'imported-project'};
    assert.equal((await request({action:'import',projects:[importItem]})).data.imported,1);
    assert.equal((await request({action:'import',projects:[importItem]})).data.imported,0);
    const badImport=await request({action:'import',projects:[{...project,id:'rollback-project'}],jobs:[{id:'bad'}]});
    assert.equal(badImport.status,400);
    assert.equal((await request()).data.projects.some(p=>p.id==='rollback-project'),false);
    const job=initial.jobs[0];
    await Promise.all([request({action:'apply',id:job.id,portfolioId:project.id}),request({action:'apply',id:job.id,portfolioId:project.id})]);
    assert.equal((await request()).data.jobs.find(j=>j.id===job.id).applicantsCount,job.applicantsCount+1);
    await request({action:'delete',id:project.id});
    await stop(); await start();
    assert.equal((await request()).data.projects.some(p=>p.id===project.id),false);
    assert.equal((await request()).data.projects.some(p=>p.id==='imported-project'),true);
  } finally { if(child && child.exitCode===null) await stop(); await fixture.cleanup(); rmSync(folder,{recursive:true,force:true}); }
});
