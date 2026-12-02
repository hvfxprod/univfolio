import React, { useMemo, useState } from 'react';
import { Coffee, X, Check, Clock } from 'lucide-react';
import { PortfolioProject } from '../types';
import { Avatar } from './Avatar';
import { addCoffeeChat, formatSlot, upcomingSlots } from '../utils/coffeeChat';
import { displayName } from '../utils/displayName';

const TOPICS = ['포트폴리오 리뷰', '실무·커리어 이야기', '작업 과정 질문', '채용·인턴 문의', '협업 제안'];

export function CoffeeChatModal({ project, onClose, onSent }: { project: PortfolioProject | null; onClose: () => void; onSent: () => void }) {
  const slots = useMemo(upcomingSlots, []);
  const [topic, setTopic] = useState(TOPICS[0]);
  const [slot, setSlot] = useState('');
  const [durationMin, setDuration] = useState<15 | 30>(15);
  const [message, setMessage] = useState('');
  const [sent, setSent] = useState(false);
  if (!project) return null;
  const author = project.author;
  const days = [...new Set(slots.map(s => s.toDateString()))];

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!slot || !message.trim()) return;
    addCoffeeChat({ partner: { name: displayName(author), role: author.roleOrCompany || `${author.department} · ${author.status}`, avatarUrl: author.avatarUrl },
      topic, message: message.trim(), projectTitle: project.title, slot, durationMin });
    setSent(true);
    setTimeout(() => { setSent(false); setMessage(''); setSlot(''); onSent(); }, 1300);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/40 backdrop-blur-md" onClick={onClose}>
      <form onSubmit={submit} onClick={e => e.stopPropagation()} className="bg-white border border-black/[0.08] rounded-3xl w-full max-w-lg max-h-[92vh] flex flex-col shadow-[0_24px_48px_rgba(0,0,0,0.18)] overflow-hidden">
        <div className="flex items-center justify-between p-5 border-b border-black/[0.06] bg-neutral-50/50">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-[#E6002D] text-white font-bold text-sm flex items-center justify-center shrink-0 overflow-hidden"><Avatar user={author} /></div>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold flex items-center gap-1.5"><Coffee className="w-4 h-4 text-[#E6002D]" />{displayName(author)}님과 커피챗</h2>
              <p className="text-xs text-neutral-500 truncate">「{project.title}」을 보고 신청합니다</p>
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label="닫기" className="w-8 h-8 rounded-full bg-black/[0.04] hover:bg-black/[0.08] flex items-center justify-center text-neutral-500 shrink-0"><X className="w-4 h-4" /></button>
        </div>

        {sent ? (
          <div className="p-12 text-center space-y-3">
            <div className="w-14 h-14 mx-auto rounded-full bg-[#E6002D]/10 text-[#E6002D] flex items-center justify-center"><Check className="w-7 h-7" /></div>
            <p className="font-semibold">커피챗을 신청했습니다</p>
            <p className="text-xs text-neutral-500">상대방이 수락하면 커피챗 탭에서 화상으로 입장할 수 있어요.</p>
          </div>
        ) : <>
          <div className="p-5 space-y-6 overflow-y-auto">
            <section>
              <h3 className="text-xs font-semibold text-neutral-500 mb-2">대화 주제</h3>
              <div className="flex flex-wrap gap-1.5">{TOPICS.map(t => <button type="button" key={t} onClick={() => setTopic(t)}
                className={`text-xs px-3 py-1.5 rounded-full border transition ${topic === t ? 'bg-[#1D1D1F] text-white border-[#1D1D1F]' : 'border-black/10 text-neutral-700 hover:bg-black/[0.04]'}`}>{t}</button>)}</div>
            </section>
            <section>
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-xs font-semibold text-neutral-500">희망 시간</h3>
                <div className="flex bg-black/[0.05] rounded-full p-0.5 text-[11px] font-semibold">{([15, 30] as const).map(m => <button type="button" key={m} onClick={() => setDuration(m)}
                  className={`px-2.5 py-1 rounded-full flex items-center gap-1 ${durationMin === m ? 'bg-white shadow-sm' : 'text-neutral-500'}`}><Clock className="w-3 h-3" />{m}분</button>)}</div>
              </div>
              <div className="space-y-2">{days.map(day => {
                const daySlots = slots.filter(s => s.toDateString() === day);
                return <div key={day} className="flex items-center gap-2">
                  <span className="w-20 shrink-0 text-xs text-neutral-600">{daySlots[0].toLocaleDateString('ko-KR', { month: 'numeric', day: 'numeric', weekday: 'short' })}</span>
                  <div className="flex gap-1.5 flex-wrap">{daySlots.map(s => { const iso = s.toISOString(); return <button type="button" key={iso} onClick={() => setSlot(iso)}
                    className={`text-xs px-2.5 py-1 rounded-lg border tabular-nums ${slot === iso ? 'bg-[#E6002D] text-white border-[#E6002D]' : 'border-black/10 hover:border-[#E6002D]/50'}`}>
                    {s.toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' })}</button>; })}</div>
                </div>;
              })}</div>
            </section>
            <section>
              <h3 className="text-xs font-semibold text-neutral-500 mb-2">인사와 질문</h3>
              <textarea rows={4} value={message} onChange={e => setMessage(e.target.value)} maxLength={500}
                placeholder="간단한 자기소개와 묻고 싶은 내용을 적어 주세요."
                className="w-full text-sm border border-black/10 focus:border-[#E6002D] rounded-2xl p-3 outline-none resize-none" />
            </section>
          </div>
          <div className="p-5 border-t border-black/[0.06] space-y-2">
            <button disabled={!slot || !message.trim()} className="w-full bg-[#E6002D] disabled:bg-neutral-300 text-white font-semibold text-sm py-3 rounded-full">
              {slot ? `${formatSlot(slot)} · ${durationMin}분 신청하기` : '희망 시간을 선택해 주세요'}
            </button>
            <p className="text-[11px] text-neutral-400 text-center">데모 기능입니다. 실제로 전송되지 않으며 몇 초 뒤 자동으로 수락됩니다.</p>
          </div>
        </>}
      </form>
    </div>
  );
}
