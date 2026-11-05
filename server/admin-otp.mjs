import {createCipheriv,createDecipheriv,hkdfSync,randomBytes} from 'node:crypto';
import {Secret,TOTP} from 'otpauth';
import QRCode from 'qrcode';

const fail=(message,status)=>{throw Object.assign(new Error(message),{status});};
const key=()=>{
  const value=process.env.ADMIN_TOTP_KEY;
  if(!value||value.length<32)fail('서버의 관리자 OTP 키 설정이 필요합니다.',503);
  return hkdfSync('sha256',value,'Univfolio','admin-totp-v1',32);
};
function encrypt(secret,account){
  const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key(),iv);
  cipher.setAAD(Buffer.from(account));
  const data=Buffer.concat([cipher.update(secret,'utf8'),cipher.final()]);
  return [iv,cipher.getAuthTag(),data].map(v=>v.toString('base64')).join('.');
}
function decrypt(value,account){
  const [iv,tag,data]=value.split('.').map(v=>Buffer.from(v,'base64'));
  const cipher=createDecipheriv('aes-256-gcm',key(),iv);cipher.setAAD(Buffer.from(account));cipher.setAuthTag(tag);
  return Buffer.concat([cipher.update(data),cipher.final()]).toString('utf8');
}
const authenticator=(email,secret)=>new TOTP({issuer:'Univfolio',label:email,algorithm:'SHA1',digits:6,period:30,secret});
export async function adminOtp(db,auth,req,account,path,input){
  if(!account)fail('로그인이 필요합니다.',401);
  if(account.role!=='admin')fail('관리자 권한이 필요합니다.',403);
  const record=()=>db.prepare('SELECT * FROM admin_totp WHERE account=?').get(account.id);
  if(path==='status'&&req.method==='GET')return {enrolled:!!(await record())?.enabled,verifiedUntil:Number(account.otp_until)};
  if(req.method!=='POST'||!['enroll','verify'].includes(path))fail('Not found',404);
  auth.guard(req,account);
  await auth.limit('admin-otp:'+account.id,12);
  if(path==='enroll'){
    if(typeof input?.password!=='string'||input.password.length>128||!await auth.confirmPassword(account.id,input.password))fail('비밀번호를 확인해 주세요.',403);
    return db.transaction(async()=>{
      if((await record())?.enabled)fail('이미 OTP가 등록되어 있습니다.',409);
      const otp=authenticator(account.email,new Secret({size:20}));
      await db.prepare('INSERT INTO admin_totp(account,secret,pending_token,pending_until) VALUES (?,?,?,?) ON CONFLICT(account) DO UPDATE SET secret=excluded.secret,pending_token=excluded.pending_token,pending_until=excluded.pending_until').run(account.id,encrypt(otp.secret.base32,account.id),account.token,Date.now()+600000);
      return {secret:otp.secret.base32,qr:await QRCode.toDataURL(otp.toString(),{width:220})};
    });
  }
  if(typeof input?.code!=='string'||!/^\d{6}$/.test(input.code))fail('6자리 인증 코드를 입력하세요.',400);
  return db.transaction(async()=>{
    const row=await record(),now=Date.now();
    if(!row||(!row.enabled&&(row.pending_token!==account.token||Number(row.pending_until)<=now)))fail('OTP 등록을 다시 시작해 주세요.',409);
    const otp=authenticator(account.email,decrypt(row.secret,account.id));
    const delta=otp.validate({token:input.code,timestamp:now,window:1}),step=Math.floor(now/30000)+(delta??0);
    if(delta===null||step<=Number(row.last_step))fail('잘못되었거나 이미 사용한 코드입니다. 앱의 새 코드를 확인하세요.',403);
    await db.prepare('UPDATE admin_totp SET enabled=true,last_step=?,pending_token=NULL,pending_until=NULL WHERE account=?').run(step,account.id);
    const verifiedUntil=now+15*60000;
    await db.prepare('UPDATE sessions SET otp_until=? WHERE token=? AND account=?').run(verifiedUntil,account.token,account.id);
    return {enrolled:true,verifiedUntil};
  });
}
