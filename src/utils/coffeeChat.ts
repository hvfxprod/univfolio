// Demo-only coffee chat store. Lives in this browser's localStorage; nothing is sent to the server
// or to the other person. Seeded with sample chats so the inbox and video room can be shown at once.
import { useSyncExternalStore } from 'react';

export type CoffeeChatStatus = '요청됨' | '확정' | '완료' | '취소';
export interface CoffeeChatPartner { name: string; role: string; avatarUrl?: string }
export interface CoffeeChat {
  id: string;
  direction: 'sent' | 'received';
  partner: CoffeeChatPartner;
  topic: string;
  message: string;
  projectTitle?: string;
  slot: string; // ISO date-time
  durationMin: 15 | 30;
  status: CoffeeChatStatus;
  createdAt: string;
}

const KEY = 'univfolio.demo.coffeeChats.v1';
const ACCEPT_AFTER_MS = 4000;
const listeners = new Set<() => void>();
let cache: CoffeeChat[] | null = null;

const at = (dayOffset: number, hour: number, minute = 0) => {
  const d = new Date(); d.setDate(d.getDate() + dayOffset); d.setHours(hour, minute, 0, 0); return d.toISOString();
};
function seed(): CoffeeChat[] {
  const now = new Date(); const soon = new Date(now.getTime() + 5 * 60000); soon.setSeconds(0, 0);
  return [
    { id: 'demo-1', direction: 'sent', partner: { name: '박준형', role: "디스트릭트(d'strict) 테크니컬 디렉터" }, topic: '포트폴리오 리뷰',
      message: '미디어아트 포트폴리오 구성에 대해 15분 정도 조언을 듣고 싶습니다.', slot: soon.toISOString(), durationMin: 15, status: '확정', createdAt: at(-1, 10) },
    { id: 'demo-2', direction: 'received', partner: { name: '이서연', role: '영상원 3학년 · 모션그래픽' }, topic: '실무·커리어 이야기',
      message: '합성/클리닝 작업은 어떤 툴로 시작하셨는지 궁금해요!', projectTitle: "ILLIT 'You’re Under Arrest’ MV", slot: at(2, 19), durationMin: 30, status: '요청됨', createdAt: at(0, 9) },
    { id: 'demo-3', direction: 'sent', partner: { name: '김하늘', role: '스튜디오 미러볼 VFX 수퍼바이저' }, topic: '채용·인턴 문의',
      message: '인턴 채용 일정과 준비하면 좋은 작업이 궁금합니다.', slot: at(-6, 16), durationMin: 30, status: '완료', createdAt: at(-9, 14) },
  ];
}
function load(): CoffeeChat[] {
  if (cache) return cache;
  try { const raw = localStorage.getItem(KEY); cache = raw ? JSON.parse(raw) : seed(); } catch { cache = seed(); }
  // Demo auto-accept also covers requests whose timer was lost to a page reload.
  const due = Date.now() - ACCEPT_AFTER_MS;
  cache = cache!.map(c => c.direction === 'sent' && c.status === '요청됨' && Date.parse(c.createdAt) <= due ? { ...c, status: '확정' } : c);
  return cache;
}
function save(next: CoffeeChat[]) {
  cache = next;
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* demo: memory only */ }
  listeners.forEach(l => l());
}
const subscribe = (l: () => void) => { listeners.add(l); return () => listeners.delete(l); };

export const useCoffeeChats = () => useSyncExternalStore(subscribe, load);
export const getCoffeeChat = (id: string) => load().find(c => c.id === id);
export function addCoffeeChat(chat: Omit<CoffeeChat, 'id' | 'createdAt' | 'status' | 'direction'>) {
  const item: CoffeeChat = { ...chat, id: `chat-${Date.now()}`, direction: 'sent', status: '요청됨', createdAt: new Date().toISOString() };
  save([item, ...load()]);
  // Demo: the other person "accepts" a few seconds later.
  setTimeout(() => { if (getCoffeeChat(item.id)?.status === '요청됨') setCoffeeChatStatus(item.id, '확정'); }, ACCEPT_AFTER_MS);
  return item;
}
export const setCoffeeChatStatus = (id: string, status: CoffeeChatStatus) => save(load().map(c => c.id === id ? { ...c, status } : c));
export const resetCoffeeChats = () => save(seed());

/** Next weekday slots for the request form: 5 days x 3 times. */
export function upcomingSlots() {
  const out: Date[] = []; const d = new Date(); d.setHours(0, 0, 0, 0);
  while (out.length < 15) {
    d.setDate(d.getDate() + 1);
    if (d.getDay() === 0 || d.getDay() === 6) continue;
    for (const h of [12, 18, 20]) { const s = new Date(d); s.setHours(h, h === 12 ? 30 : 0); out.push(s); }
  }
  return out;
}
export const formatSlot = (iso: string) => new Date(iso).toLocaleString('ko-KR', { month: 'long', day: 'numeric', weekday: 'short', hour: 'numeric', minute: '2-digit' });
/** Demo: any confirmed chat can be joined right away, regardless of its scheduled time. */
export const canJoin = (chat: CoffeeChat) => chat.status === '확정';
