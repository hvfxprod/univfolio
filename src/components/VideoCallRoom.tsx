import React, { useEffect, useRef, useState } from 'react';
import { Mic, MicOff, Video, VideoOff, MonitorUp, MessageSquare, PhoneOff, Send, X } from 'lucide-react';
import { UserProfile } from '../types';
import { Avatar } from './Avatar';
import { getCoffeeChat, setCoffeeChatStatus } from '../utils/coffeeChat';

// Demo video room: shows your real camera/mic locally, while the other participant is simulated.
// No media leaves the browser (no WebRTC peer, no signaling server).
const REPLIES = ['네, 잘 들려요!', '좋은 질문이에요. 저도 처음엔 비슷하게 고민했어요.', '포트폴리오 링크 보내주시면 같이 볼게요.', '그 부분은 실무에서 정말 중요해요 👍'];
type Msg = { me: boolean; text: string; at: string };
const clock = () => new Date().toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' });

export function VideoCallRoom({ chatId, currentUser, onLeave }: { chatId: string; currentUser: UserProfile; onLeave: () => void }) {
  const chat = getCoffeeChat(chatId);
  const camRef = useRef<HTMLVideoElement>(null);
  const screenRef = useRef<HTMLVideoElement>(null);
  const [cam, setCam] = useState<MediaStream | null>(null);
  const [screen, setScreen] = useState<MediaStream | null>(null);
  const [mediaError, setMediaError] = useState('');
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [connected, setConnected] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [chatOpen, setChatOpen] = useState(false);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [draft, setDraft] = useState('');
  const replyIndex = useRef(0);

  useEffect(() => {
    let stream: MediaStream | null = null; let cancelled = false;
    navigator.mediaDevices?.getUserMedia({ video: true, audio: true })
      .then(s => { if (cancelled) s.getTracks().forEach(t => t.stop()); else { stream = s; setCam(s); } })
      .catch(() => setMediaError('카메라·마이크를 사용할 수 없어 프로필 이미지로 참여합니다.'));
    if (!navigator.mediaDevices) setMediaError('이 브라우저에서는 카메라를 사용할 수 없습니다.');
    const join = setTimeout(() => {
      setConnected(true);
      setMessages([{ me: false, text: `안녕하세요! ${chat?.partner.name ?? '상대방'}입니다. 반가워요 :)`, at: clock() }]);
    }, 2200);
    return () => { cancelled = true; clearTimeout(join); stream?.getTracks().forEach(t => t.stop()); };
  }, []);
  useEffect(() => { if (camRef.current) camRef.current.srcObject = cam; }, [cam, camOn, screen]);
  useEffect(() => { if (screenRef.current) screenRef.current.srcObject = screen; }, [screen]);
  useEffect(() => { cam?.getAudioTracks().forEach(t => (t.enabled = micOn)); }, [cam, micOn]);
  useEffect(() => { cam?.getVideoTracks().forEach(t => (t.enabled = camOn)); }, [cam, camOn]);
  useEffect(() => {
    if (!connected) return;
    const tick = setInterval(() => setSeconds(s => s + 1), 1000);
    const talk = setInterval(() => setSpeaking(Math.random() > 0.45), 1400);
    return () => { clearInterval(tick); clearInterval(talk); };
  }, [connected]);
  useEffect(() => () => screen?.getTracks().forEach(t => t.stop()), [screen]);

  const toggleScreen = async () => {
    if (screen) { screen.getTracks().forEach(t => t.stop()); setScreen(null); return; }
    try {
      const s = await navigator.mediaDevices.getDisplayMedia({ video: true });
      s.getVideoTracks()[0].addEventListener('ended', () => setScreen(null));
      setScreen(s);
    } catch { /* user cancelled */ }
  };
  const send = (e: React.FormEvent) => {
    e.preventDefault(); if (!draft.trim()) return;
    setMessages(m => [...m, { me: true, text: draft.trim(), at: clock() }]); setDraft('');
    const reply = REPLIES[replyIndex.current++ % REPLIES.length];
    setTimeout(() => setMessages(m => [...m, { me: false, text: reply, at: clock() }]), 1500);
  };
  const leave = () => {
    cam?.getTracks().forEach(t => t.stop()); screen?.getTracks().forEach(t => t.stop());
    if (chat && connected) setCoffeeChatStatus(chat.id, '완료');
    onLeave();
  };

  if (!chat) return <div className="fixed inset-0 z-[60] bg-[#111] text-white flex flex-col items-center justify-center gap-4"><p>커피챗을 찾을 수 없습니다.</p><button onClick={onLeave} className="underline">돌아가기</button></div>;
  const mmss = `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
  const partner = { realName: chat.partner.name, avatarUrl: chat.partner.avatarUrl || '' };
  const ctrl = (on: boolean) => `w-12 h-12 rounded-full flex items-center justify-center transition ${on ? 'bg-white/10 hover:bg-white/20' : 'bg-white text-[#111]'}`;

  return (
    <div className="fixed inset-0 z-[60] bg-[#111] text-white flex flex-col">
      <header className="flex items-center justify-between px-4 sm:px-6 h-14 shrink-0">
        <div className="min-w-0">
          <p className="text-sm font-semibold truncate">{chat.topic} · {chat.partner.name}</p>
          <p className="text-[11px] text-white/50">{connected ? <><span className="inline-block w-1.5 h-1.5 rounded-full bg-[#E6002D] mr-1.5 align-middle" />진행 중 {mmss} / {chat.durationMin}:00</> : '상대방 연결 중…'}</p>
        </div>
        <span className="text-[10px] font-bold tracking-wider px-2 py-1 rounded-full bg-white/10 text-white/70">DEMO</span>
      </header>

      <div className="flex-1 flex min-h-0">
        <main className="flex-1 relative p-3 sm:p-4 min-w-0">
          {/* Main stage: shared screen, otherwise the (simulated) partner */}
          <div className="w-full h-full rounded-3xl overflow-hidden bg-gradient-to-br from-[#2a2a2e] to-[#18181b] relative flex items-center justify-center">
            {screen ? <video ref={screenRef} autoPlay playsInline muted className="w-full h-full object-contain bg-black" /> : (
              <div className="flex flex-col items-center gap-4">
                <div className={`w-28 h-28 sm:w-36 sm:h-36 rounded-full bg-[#E6002D] text-3xl font-bold flex items-center justify-center overflow-hidden transition-shadow duration-300 ${connected && speaking ? 'shadow-[0_0_0_6px_rgba(230,0,45,0.35),0_0_0_14px_rgba(230,0,45,0.12)]' : ''}`}><Avatar user={partner} /></div>
                {!connected && <p className="text-sm text-white/60 animate-pulse">{chat.partner.name}님을 기다리는 중…</p>}
              </div>
            )}
            <span className="absolute left-4 bottom-4 text-xs bg-black/50 px-2.5 py-1 rounded-full">{screen ? '내 화면 공유 중' : chat.partner.name}</span>

            {/* Self view */}
            <div className="absolute right-3 top-3 sm:right-4 sm:top-4 w-32 sm:w-48 aspect-video rounded-2xl overflow-hidden bg-[#2a2a2e] border border-white/10 shadow-xl">
              {cam && camOn ? <video ref={camRef} autoPlay playsInline muted className="w-full h-full object-cover -scale-x-100" />
                : <div className="w-full h-full flex items-center justify-center"><div className="w-12 h-12 rounded-full bg-white/10 text-sm font-bold flex items-center justify-center overflow-hidden"><Avatar user={currentUser} /></div></div>}
              <span className="absolute left-2 bottom-1.5 text-[10px] bg-black/50 px-1.5 py-0.5 rounded-full flex items-center gap-1">{!micOn && <MicOff className="w-3 h-3" />}나</span>
            </div>
          </div>
          {mediaError && <p className="absolute left-1/2 -translate-x-1/2 bottom-16 sm:bottom-auto sm:top-6 w-max max-w-[calc(100%-2rem)] text-center text-xs bg-white/10 backdrop-blur px-3 py-1.5 rounded-2xl">{mediaError}</p>}
        </main>

        {chatOpen && (
          <aside className="fixed inset-x-0 bottom-24 top-14 sm:static sm:w-80 bg-[#1c1c1f] sm:bg-transparent sm:border-l border-white/10 flex flex-col z-10 mx-3 sm:mx-0 rounded-3xl sm:rounded-none">
            <div className="flex items-center justify-between px-4 h-12 border-b border-white/10"><span className="text-sm font-semibold">채팅</span><button onClick={() => setChatOpen(false)} aria-label="채팅 닫기"><X className="w-4 h-4" /></button></div>
            <div className="flex-1 overflow-y-auto p-4 space-y-3">{messages.map((m, i) => (
              <div key={i} className={`flex flex-col ${m.me ? 'items-end' : 'items-start'}`}>
                <span className={`text-sm px-3 py-2 rounded-2xl max-w-[85%] ${m.me ? 'bg-[#E6002D]' : 'bg-white/10'}`}>{m.text}</span>
                <span className="text-[10px] text-white/40 mt-1">{m.me ? '나' : chat.partner.name} · {m.at}</span>
              </div>))}</div>
            <form onSubmit={send} className="p-3 border-t border-white/10 flex gap-2">
              <input value={draft} onChange={e => setDraft(e.target.value)} placeholder="메시지 보내기" className="flex-1 bg-white/10 rounded-full px-4 text-sm outline-none placeholder:text-white/40" />
              <button aria-label="보내기" className="w-9 h-9 rounded-full bg-[#E6002D] flex items-center justify-center shrink-0"><Send className="w-4 h-4" /></button>
            </form>
          </aside>
        )}
      </div>

      <footer className="h-24 shrink-0 flex items-center justify-center gap-3">
        <button onClick={() => setMicOn(v => !v)} className={ctrl(micOn)} aria-label={micOn ? '마이크 끄기' : '마이크 켜기'}>{micOn ? <Mic className="w-5 h-5" /> : <MicOff className="w-5 h-5" />}</button>
        <button onClick={() => setCamOn(v => !v)} className={ctrl(camOn)} aria-label={camOn ? '카메라 끄기' : '카메라 켜기'}>{camOn ? <Video className="w-5 h-5" /> : <VideoOff className="w-5 h-5" />}</button>
        <button onClick={toggleScreen} className={`hidden sm:flex ${ctrl(!screen)}`} aria-label="화면 공유"><MonitorUp className="w-5 h-5" /></button>
        <button onClick={() => setChatOpen(v => !v)} className={ctrl(!chatOpen)} aria-label="채팅"><MessageSquare className="w-5 h-5" /></button>
        <button onClick={leave} className="h-12 px-6 rounded-full bg-[#E6002D] hover:bg-[#D60027] flex items-center gap-2 text-sm font-semibold" aria-label="나가기"><PhoneOff className="w-5 h-5" /><span className="hidden sm:inline">나가기</span></button>
      </footer>
    </div>
  );
}
