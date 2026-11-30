import {createInterface} from 'node:readline/promises';
import {Writable} from 'node:stream';
import {openDatabase} from './database.mjs';
import {resetAdminPassword} from './auth.mjs';

if(!process.stdin.isTTY) throw new Error('서버의 대화형 터미널에서 실행하세요.');
let hidden=false;
const output=new Writable({write(chunk,encoding,done){if(!hidden)process.stdout.write(chunk,encoding);done();}});
const rl=createInterface({input:process.stdin,output,terminal:true});
const db=await openDatabase();
try {
  const email=await rl.question('관리자 이메일: ');
  process.stdout.write('새 비밀번호 (12자 이상, 입력 숨김): ');hidden=true;
  const password=await rl.question('');hidden=false;
  process.stdout.write('\n비밀번호 확인: ');hidden=true;
  const confirmation=await rl.question('');hidden=false;process.stdout.write('\n');
  if(password!==confirmation)throw new Error('비밀번호가 일치하지 않습니다.');
  await resetAdminPassword(db,email,password);
  console.log('관리자 비밀번호를 변경했습니다. 기존 로그인 세션은 모두 종료되었습니다.');
} finally {hidden=false;rl.close();await db.close();}
