import React,{useEffect,useState} from 'react';
import {api} from '../auth';
import {AdminPage} from './AdminPage';

export function AdminOtpGate(){
  const [status,setStatus]=useState<{enrolled:boolean;verifiedUntil:number}|null>(null);
  const [setup,setSetup]=useState<{secret:string;qr:string}|null>(null);
  const [busy,setBusy]=useState(false),[error,setError]=useState('');
  useEffect(()=>{let active=true;api('admin/otp/status').then(s=>{if(active)setStatus(s);}).catch(e=>{if(active)setError(e.message);});return()=>{active=false;};},[]);
  useEffect(()=>{
    if(!status?.verifiedUntil)return;
    const expire=()=>{if(Date.now()>=status.verifiedUntil)setStatus({...status,verifiedUntil:0});};
    const timer=window.setTimeout(expire,Math.max(0,status.verifiedUntil-Date.now())+10);
    window.addEventListener('focus',expire);
    return()=>{clearTimeout(timer);window.removeEventListener('focus',expire);};
  },[status]);
  if(status && status.verifiedUntil>Date.now())return <AdminPage/>;
  const enrolling=!!status&&!status.enrolled&&!setup;
  async function submit(event:React.FormEvent<HTMLFormElement>){
    event.preventDefault();const form=event.currentTarget,fields=new FormData(form);setError('');setBusy(true);
    try{
      if(enrolling)setSetup(await api('admin/otp/enroll',{password:fields.get('password')}));
      else {setStatus(await api('admin/otp/verify',{code:fields.get('code')}));setSetup(null);}
      form.reset();
    }catch(e){setError((e as Error).message);}finally{setBusy(false);}
  }
  return <main className="mx-auto my-12 max-w-md rounded-2xl border bg-white p-7">
    <h1 className="text-xl font-bold">관리자 2단계 인증</h1>
    {!status?<p className="mt-4">{error||'인증 상태를 확인하고 있습니다…'}</p>:
    <form onSubmit={submit} className="mt-4 space-y-4">
      <p>{enrolling?'처음 한 번, 관리자 비밀번호를 확인하고 Google Authenticator를 연결합니다.':setup?'Google Authenticator에서 + → QR 코드 스캔을 선택하고 아래 코드를 스캔하세요.':'Google Authenticator에 표시된 Univfolio 인증 코드를 입력하세요.'}</p>
      {setup&&<><img src={setup.qr} width={220} height={220} alt="관리자 OTP 등록 QR 코드" className="mx-auto"/><details><summary>스캔할 수 없나요?</summary><p>설정 키를 직접 입력하고 시간 기준을 선택하세요.</p><code className="break-all select-all">{setup.secret}</code></details></>}
      <label className="block">{enrolling?'관리자 비밀번호':'6자리 인증 코드'}
        {enrolling?<input key="pw" name="password" type="password" autoComplete="current-password" required className="mt-1 w-full border rounded-lg p-3"/>:<input key="otp" name="code" type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required className="mt-1 w-full border rounded-lg p-3"/>}
      </label>
      {error&&<p role="alert" className="text-red-700">{error}</p>}
      <button disabled={busy} className="w-full rounded-xl bg-neutral-900 p-3 text-white disabled:opacity-50">{busy?'확인 중…':enrolling?'인증 앱 연결':'인증하고 관리자 페이지 열기'}</button>
      {setup&&<button type="button" onClick={()=>{setSetup(null);setError('');}}>등록 다시 시작</button>}
    </form>}
  </main>;
}
