import { useEffect, useState } from 'react';
import { api } from '../auth';
type Column={name:string;type:string;pk:number;notnull:number};
type Table={name:string;count:number;columns:Column[]};
type Row=Record<string,string|number|null>;
type Data={columns:Column[];rows:Row[];total:number;offset:number;limit:number};
export function DatabaseBrowser(){
  const [tables,setTables]=useState<Table[]>([]),[table,setTable]=useState('records');
  const [mode,setMode]=useState('data'),[query,setQuery]=useState(''),[search,setSearch]=useState('');
  const [offset,setOffset]=useState(0),[sort,setSort]=useState(''),[direction,setDirection]=useState('asc');
  const [data,setData]=useState<Data|null>(null),[detail,setDetail]=useState<Row|null>(null);
  const [loading,setLoading]=useState(false),[error,setError]=useState(''),[refresh,setRefresh]=useState(0);
  useEffect(()=>{let active=true;api('admin/database').then(r=>{if(active)setTables(r.tables);}).catch(e=>{if(active)setError(e.message);});return()=>{active=false;};},[refresh]);
  useEffect(()=>{
    let active=true;setLoading(true);setError('');setData(null);
    const params=new URLSearchParams({table,offset:String(offset),q:search,direction});if(sort)params.set('sort',sort);
    api(`admin/database?${params}`).then(r=>{if(active)setData(r);}).catch(e=>{if(active)setError(e.message);}).finally(()=>{if(active)setLoading(false);});
    return()=>{active=false;};
  },[table,offset,search,sort,direction,refresh]);
  async function openRow(row:Row){try{setDetail((await api(`admin/database?${new URLSearchParams({table,row:String(row._row)})}`)).record);}catch(e){setError((e as Error).message);}}
  const selected=tables.find(t=>t.name===table);
  const cell=(value:unknown)=>value===null?'NULL':String(value??'');
  return <section className="mt-6 bg-white border rounded-2xl overflow-hidden">
    <div className="p-5 border-b flex flex-wrap justify-between gap-4"><div><h2 className="text-xl font-semibold">데이터베이스</h2><p className="text-xs text-neutral-500 mt-2">SQLite · 읽기 전용 · 비밀번호와 세션 토큰 제외 · 이미지 데이터는 축약 표시</p></div><button onClick={()=>setRefresh(n=>n+1)} className="border rounded-lg px-4 py-2">새로고침</button></div>
    <div className="grid md:grid-cols-[180px_minmax(0,1fr)]">
      <aside className="bg-neutral-50 p-3 space-y-1">{tables.map(t=><button key={t.name} onClick={()=>{setTable(t.name);setOffset(0);setSort('');setQuery('');setSearch('');setDetail(null);}} className={`w-full flex justify-between gap-2 p-3 rounded-lg text-xs ${table===t.name?'bg-neutral-900 text-white':'hover:bg-neutral-200'}`}><span>{t.name}</span><span>{t.count}</span></button>)}</aside>
      <div className="p-5 min-w-0"><h3 className="font-semibold mb-4">{table}</h3><div className="flex gap-4 mb-4">{['data','schema'].map(m=><button key={m} onClick={()=>setMode(m)} className={`pb-2 border-b-2 ${mode===m?'border-red-600':'border-transparent text-neutral-500'}`}>{m==='data'?'데이터':'스키마'}</button>)}</div>
        {error&&<p role="alert" className="text-red-700 my-3">{error}</p>}
        {mode==='schema'?<div className="overflow-auto"><table className="w-full text-sm text-left"><thead><tr>{['컬럼','타입','기본 키','필수'].map(s=><th key={s} className="p-2 border-b">{s}</th>)}</tr></thead><tbody>{selected?.columns.map(c=><tr key={c.name}><td className="p-2">{c.name}</td><td>{c.type}</td><td>{c.pk?'✓':''}</td><td>{c.notnull?'✓':''}</td></tr>)}</tbody></table></div>:<>
          <form onSubmit={e=>{e.preventDefault();setSearch(query);setOffset(0);}} className="flex gap-2 mb-4"><input aria-label="DB 행 검색" placeholder="테이블 내용 검색" maxLength={200} value={query} onChange={e=>setQuery(e.target.value)} className="border rounded-lg px-3 py-2 min-w-0 flex-1"/><button className="bg-neutral-900 text-white rounded-lg px-4">검색</button></form>
          {loading?<p role="status">불러오는 중…</p>:data&&<><div className="overflow-auto max-h-[550px]"><table className="w-full text-left text-xs whitespace-nowrap"><thead className="sticky top-0 bg-neutral-100"><tr><th className="p-3">행</th>{data.columns.map(c=><th key={c.name} className="p-3"><button onClick={()=>{setSort(c.name);setDirection(sort===c.name&&direction==='asc'?'desc':'asc');setOffset(0);}}>{c.name} {sort===c.name?(direction==='asc'?'↑':'↓'):''}</button></th>)}</tr></thead><tbody>{data.rows.map(row=><tr key={row._row} className="border-b hover:bg-neutral-50"><td className="p-3"><button onClick={()=>openRow(row)} className="text-red-600 underline">{row._row}</button></td>{data.columns.map(c=><td key={c.name} className="p-3"><button onClick={()=>openRow(row)} aria-label={`${c.name} 상세 보기`} className="block max-w-64 truncate text-left">{cell(row[c.name])}</button></td>)}</tr>)}</tbody></table></div>{!data.rows.length&&<p className="py-10 text-center text-neutral-500">검색 결과가 없습니다.</p>}<div className="flex justify-between items-center mt-4 text-xs"><span>{data.total?offset+1:0}–{offset+data.rows.length} / {data.total}행</span><div className="flex gap-4"><button disabled={!offset} onClick={()=>setOffset(n=>Math.max(0,n-25))} className="disabled:opacity-30">이전</button><button disabled={offset+25>=data.total} onClick={()=>setOffset(n=>n+25)} className="disabled:opacity-30">다음</button></div></div></>}
        </>}
      </div>
    </div>
    {detail&&<div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-5" onClick={()=>setDetail(null)}><section role="dialog" aria-modal="true" aria-label="DB 행 상세" onClick={e=>e.stopPropagation()} className="bg-white rounded-2xl p-6 w-full max-w-4xl max-h-[85vh] overflow-auto"><div className="flex justify-between gap-4"><h3 className="font-semibold">{table} · 행 {detail._row}</h3><button autoFocus onClick={()=>setDetail(null)}>닫기</button></div><pre className="mt-5 whitespace-pre-wrap break-all text-xs leading-6">{JSON.stringify(Object.fromEntries(Object.entries(detail).map(([key,value])=>{if(key==='data'&&typeof value==='string'){try{return [key,JSON.parse(value)];}catch{}}return [key,value];})),null,2)}</pre></section></div>}
  </section>;
}
