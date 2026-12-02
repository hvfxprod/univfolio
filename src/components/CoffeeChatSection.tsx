import React, { useState } from 'react';
import { Coffee, Video, Check, X, CalendarClock, RotateCcw, Inbox, Send } from 'lucide-react';
import { Avatar } from './Avatar';
import { CoffeeChat, canJoin, formatSlot, resetCoffeeChats, setCoffeeChatStatus, useCoffeeChats } from '../utils/coffeeChat';

const FILTERS = [
  { key: 'upcoming', label: '예정', match: (c: CoffeeChat) => c.status === '확정' },
  { key: 'pending', label: '대기 중', match: (c: CoffeeChat) => c.status === '요청됨' },
  { key: 'past', label: '지난 대화', match: (c: CoffeeChat) => c.status === '완료' || c.status === '취소' },
] as const;
const BADGE: Record<CoffeeChat['status'], string> = {
  '확정': 'bg-emerald-50 text-emerald-700', '요청됨': 'bg-amber-50 text-amber-700', '완료': 'bg-black/[0.05] text-neutral-500', '취소': 'bg-black/[0.05] text-neutral-400 line-through',
};

export function CoffeeChatSection({ onJoin }: { onJoin: (id: string) => void }) {
  const chats = useCoffeeChats();
  const [filter, setFilter] = useState<(typeof FILTERS)[number]['key']>('upcoming');
  const active = FILTERS.find(f => f.key === filter)!;
  const list = chats.filter(active.match).sort((a, b) => filter === 'past' ? b.slot.localeCompare(a.slot) : a.slot.localeCompare(b.slot));

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-[#E6002D] tracking-wider">COFFEE CHAT · DEMO</p>
          <h1 className="text-2xl font-semibold tracking-tight mt-1">커피챗</h1>
          <p className="text-sm text-neutral-500 mt-1">작품 상세 페이지에서 신청하고, 확정된 대화는 여기서 화상으로 입장합니다.</p>
        </div>
        <button onClick={resetCoffeeChats} className="self-start sm:self-auto text-xs text-neutral-500 hover:text-neutral-800 flex items-center gap-1"><RotateCcw className="w-3.5 h-3.5" />데모 데이터 초기화</button>
      </div>

      <div className="inline-flex bg-black/[0.05] p-1 rounded-full">
        {FILTERS.map(f => { const n = chats.filter(f.match).length; return (
          <button key={f.key} onClick={() => setFilter(f.key)} className={`px-4 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 ${filter === f.key ? 'bg-white shadow-[0_1px_4px_rgba(0,0,0,0.08)]' : 'text-neutral-600'}`}>
            {f.label}{n > 0 && <span className={`text-[10px] px-1.5 rounded-full ${filter === f.key ? 'bg-[#E6002D] text-white' : 'bg-black/10'}`}>{n}</span>}
          </button>); })}
      </div>

      {list.length === 0 ? (
        <div className="bg-white rounded-3xl border border-black/[0.06] p-12 text-center text-sm text-neutral-500">
          <Coffee className="w-8 h-8 mx-auto text-neutral-300 mb-3" />
          {filter === 'pending' ? '대기 중인 요청이 없습니다.' : filter === 'past' ? '지난 대화가 없습니다.' : '예정된 커피챗이 없습니다. 마음에 드는 작품에서 커피챗을 신청해 보세요.'}
        </div>
      ) : (
        <ul className="space-y-3">{list.map(c => (
          <li key={c.id} className="bg-white rounded-3xl border border-black/[0.06] p-5 flex flex-col sm:flex-row gap-4 sm:items-center">
            <div className="flex gap-3 min-w-0 flex-1">
              <div className="w-12 h-12 rounded-2xl bg-[#1D1D1F] text-white text-sm font-bold flex items-center justify-center shrink-0 overflow-hidden"><Avatar user={{ realName: c.partner.name, avatarUrl: c.partner.avatarUrl || '' }} /></div>
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-sm">{c.partner.name}</span>
                  <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${BADGE[c.status]}`}>{c.status}</span>
                  <span className="text-[10px] text-neutral-400 flex items-center gap-0.5">{c.direction === 'sent' ? <><Send className="w-3 h-3" />보낸 요청</> : <><Inbox className="w-3 h-3" />받은 요청</>}</span>
                </div>
                <p className="text-xs text-neutral-500 truncate">{c.partner.role}</p>
                <p className="text-xs text-neutral-700 flex items-center gap-1"><CalendarClock className="w-3.5 h-3.5 text-[#E6002D] shrink-0" />{formatSlot(c.slot)} · {c.durationMin}분 · {c.topic}</p>
                {c.projectTitle && <p className="text-[11px] text-neutral-400 truncate">작품: {c.projectTitle}</p>}
                <p className="text-xs text-neutral-600 line-clamp-2">“{c.message}”</p>
              </div>
            </div>
            <div className="flex sm:flex-col gap-2 shrink-0">
              {canJoin(c) && <button onClick={() => onJoin(c.id)} className="flex-1 bg-[#E6002D] hover:bg-[#D60027] text-white text-xs font-semibold px-4 py-2.5 rounded-full flex items-center justify-center gap-1.5"><Video className="w-4 h-4" />화상 입장</button>}
              {c.status === '요청됨' && c.direction === 'received' && <>
                <button onClick={() => setCoffeeChatStatus(c.id, '확정')} className="flex-1 bg-[#1D1D1F] text-white text-xs font-semibold px-4 py-2.5 rounded-full flex items-center justify-center gap-1"><Check className="w-4 h-4" />수락</button>
                <button onClick={() => setCoffeeChatStatus(c.id, '취소')} className="flex-1 border border-black/10 text-xs font-semibold px-4 py-2.5 rounded-full flex items-center justify-center gap-1"><X className="w-4 h-4" />거절</button>
              </>}
              {(c.status === '확정' || (c.status === '요청됨' && c.direction === 'sent')) &&
                <button onClick={() => window.confirm('이 커피챗을 취소할까요?') && setCoffeeChatStatus(c.id, '취소')} className="flex-1 text-xs text-neutral-500 hover:text-neutral-800 px-4 py-2">취소하기</button>}
            </div>
          </li>
        ))}</ul>
      )}
    </div>
  );
}
