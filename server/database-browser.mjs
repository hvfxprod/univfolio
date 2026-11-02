const tables = ['records', 'accounts', 'likes', 'applications', 'auth_audit', 'meta'];
const fail = message => { throw Object.assign(new Error(message), {status:400}); };
const quote = name => `"${name.replaceAll('"','""')}"`;
// Credentials and session tables are deliberately outside the browsing surface.
export function browseDatabase(db, params) {
  const available=tables.filter(name=>db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(name));
  const schema=name=>db.prepare(`PRAGMA table_info(${quote(name)})`).all().filter(c=>c.name!=='password').map(c=>({name:c.name,type:c.type,pk:c.pk,notnull:c.notnull}));
  if(!params.has('table')) return {tables:available.map(name=>({name,count:db.prepare(`SELECT COUNT(*) AS n FROM ${quote(name)}`).get().n,columns:schema(name)}))};
  const table=params.get('table');
  if(!available.includes(table)) fail('지원하지 않는 테이블입니다.');
  const columns=schema(table), names=columns.map(c=>c.name), fields=names.map(quote).join(',');
  const clean=value=>{
    if(typeof value!=='string')return value;
    if(value.startsWith('data:'))return '[이미지 데이터]';
    try { const parsed=JSON.parse(value); return JSON.stringify(parsed,(key,item)=>typeof item==='string' && item.startsWith('data:')?'[이미지 데이터]':item,2); } catch {return value;}
  };
  if(params.has('row')) {
    const row=Number(params.get('row'));if(!Number.isSafeInteger(row)||row<1)fail('잘못된 행 번호입니다.');
    const record=db.prepare(`SELECT rowid AS _row,${fields} FROM ${quote(table)} WHERE rowid=?`).get(row);
    if(!record)throw Object.assign(new Error('행을 찾을 수 없습니다.'),{status:404});
    return {record:Object.fromEntries(Object.entries(record).map(([key,value])=>[key,clean(value)]))};
  }
  const offset=Number(params.get('offset')||0);if(!Number.isSafeInteger(offset)||offset<0)fail('잘못된 페이지입니다.');
  const q=params.get('q')||'';if(q.length>200)fail('검색어는 200자 이하로 입력해 주세요.');
  const sort=params.get('sort')||names[0];if(!names.includes(sort))fail('잘못된 정렬 기준입니다.');
  const direction=params.get('direction')||'asc';if(!['asc','desc'].includes(direction))fail('잘못된 정렬 방향입니다.');
  const where=q?` WHERE ${names.map(n=>`CAST(${quote(n)} AS TEXT) LIKE ? ESCAPE '\\'`).join(' OR ')}`:'';
  const args=q?names.map(()=>`%${q.replace(/[\\%_]/g,'\\$&')}%`):[];
  const total=db.prepare(`SELECT COUNT(*) AS n FROM ${quote(table)}${where}`).get(...args).n;
  const rows=db.prepare(`SELECT rowid AS _row,${fields} FROM ${quote(table)}${where} ORDER BY ${quote(sort)} ${direction},rowid ASC LIMIT 25 OFFSET ?`).all(...args,offset).map(row=>Object.fromEntries(Object.entries(row).map(([key,value])=>{const v=clean(value);return [key,typeof v==='string'&&v.length>250?v.slice(0,250)+'…':v];})));
  return {columns,rows,total,offset,limit:25};
}
