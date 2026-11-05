import {createInterface} from 'node:readline/promises';
import {openDatabase} from './database.mjs';
if(!process.stdin.isTTY)throw new Error('서버의 대화형 터미널에서 실행하세요.');
const rl=createInterface({input:process.stdin,output:process.stdout});
const db=await openDatabase();
try {
  const email=(await rl.question('OTP를 초기화할 관리자 이메일: ')).trim().toLowerCase();
  const account=await db.prepare("SELECT id FROM accounts WHERE email=? AND role='admin'").get(email);
  if(!account)throw new Error('해당 관리자 계정이 없습니다.');
  if(await rl.question('모든 로그인 세션을 종료하고 OTP 등록을 해제합니다. 계속하려면 RESET 입력: ')!=='RESET')throw new Error('취소했습니다.');
  await db.transaction(async()=>{
    await db.prepare('DELETE FROM admin_totp WHERE account=?').run(account.id);
    await db.prepare('DELETE FROM sessions WHERE account=?').run(account.id);
  });
  console.log('초기화했습니다. 다시 로그인하고 인증 앱을 등록하세요.');
} finally {rl.close();await db.close();}
