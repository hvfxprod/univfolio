import {adminOtp} from './admin-otp.mjs';
import { authService, identityProvider } from './auth.mjs';
import { sharedProfile, sharedProjects } from './public-profile.mjs';
import { openDatabase } from './database.mjs';
import { httpUrl, videoEmbed, validPeriod } from '../src/utils/media.mjs';
import { createServer } from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';

const db = await openDatabase();
const get = async (kind, id) => { const row = (await db.prepare('SELECT data FROM records WHERE kind=? AND id=?').get(kind,id)); return row ? row.data : null; };
const all = async kind => (await db.prepare('SELECT data FROM records WHERE kind=? ORDER BY sequence DESC').all(kind)).map(row => row.data);
const put = async (kind, item) => (await db.prepare('INSERT INTO records (kind,id,data) VALUES (?,?,?) ON CONFLICT(kind,id) DO UPDATE SET data=excluded.data').run(kind,item.id,JSON.stringify(item)));
const fail = (message,status=400) => { throw Object.assign(new Error(message),{ status }); };
const required = async (kind,id) => (await get(kind,id)) || fail('자료를 찾을 수 없습니다.',404);
const transaction = fn => db.transaction(fn);
await transaction(async () => {
  if(process.env.LEGACY_DB_PATH && existsSync(process.env.LEGACY_DB_PATH) && !await db.prepare("SELECT 1 FROM meta WHERE key='sqlite_migrated'").get()) throw new Error('기존 SQLite DB를 먼저 이전하세요: docs/postgresql-migration.md');
  if(await db.prepare("SELECT 1 FROM meta WHERE key='initialized'").get()) return;
  const seed = JSON.parse(readFileSync(new URL('./seed.json',import.meta.url),'utf8'));
  for (const [kind,items] of Object.entries(seed)) for (const item of items) (await put(kind,{ ...item, revision: 1 }));
  (await db.prepare('INSERT INTO meta VALUES (?,?)').run('initialized','1'));
});
const text = z.string().max(100000);
const id = z.string().min(1).max(200);
const profile = z.object({ id, realName:text, studentId:text, university:text, department:text, matriculationYear:text, status:z.enum(['재학생','졸업생','수료생','휴학생']), isVerified:z.boolean(), avatarUrl:z.string().max(1000000), bio:text, links:z.object({ email:text }).passthrough() }).passthrough();
const project = z.object({ id, title:z.string().trim().min(1).max(500), subtitle:text, category:text, projectType:text, coverImageUrl:z.string().max(8000000), author:profile, createdAt:text, views:z.number().nonnegative(), likes:z.number().nonnegative(), tags:z.array(text).max(100), toolsUsed:z.array(text).max(100), period:text, teamInfo:text, summary:text, blocks:z.array(z.object({id,type:z.enum(['text','image','quote','two_column','divider','video','link']),content:text.optional(),title:text.optional(),imageUrl:z.string().max(8000000).optional(),caption:text.optional()}).passthrough()).max(200), links:z.object({}).passthrough(),comments:z.array(z.object({id,author:profile,content:text,createdAt:text})),isPublished:z.boolean(),revision:z.number().int().optional() }).passthrough();
const job = z.object({ id,title:text,company:text,location:text,jobType:text,category:text,postedByAlumni:z.object({name:text,department:text,matriculationYear:text,currentPosition:text}),description:text,requirements:z.array(text),preferredQualifications:z.array(text),benefits:z.array(text),deadline:text,isReferralAvailable:z.boolean(),applicantsCount:z.number().nonnegative() }).passthrough();
const scout = z.object({id,sender:profile,receiverStudentId:text,targetPortfolioId:id,targetPortfolioTitle:text,company:text,offerType:text,message:text,contactEmail:text,sentAt:text,status:z.enum(['대기중','수락','조율중'])}).passthrough();
const schemas={projects:project,jobs:job,scouts:scout,profiles:profile};
const auth=authService(db);
const own=(account,p)=>account.role==='admin'||p.author.id===account.id;
const readable=(account,p)=>p.isPublished||own(account,p);
const currentProfile=async p=>(await get('profiles',p.id))||p;
const publicProfile=async p=>{const user=await currentProfile(p);return {...user,contact:user.contact?.isPublic?user.contact:undefined,studentId:'',links:{...user.links,email:''},isVerified:false};};
const state = async account => ({
  projects:await Promise.all((await all('projects')).filter(p=>readable(account,p)).map(async p=>({...p,author:own(account,p)?await currentProfile(p.author):await publicProfile(p.author),comments:await Promise.all(p.comments.map(async c=>({...c,author:await publicProfile(c.author)}))),likedByMe:!!await db.prepare('SELECT 1 FROM likes WHERE project=? AND actor=?').get(p.id,account.id)}))),
  jobs:await all('jobs'),
  scouts:await Promise.all((await all('scouts')).filter(s=>account.role==='admin'||s.sender.id===account.id||s.receiverUserId===account.id).map(async s=>({...s,sender:await publicProfile(s.sender)}))),
  profiles:[await auth.profile(account.id)]
});
async function body(req) {
  if (!(req.headers['content-type'] || '').startsWith('application/json')) fail('JSON 요청이 필요합니다.',415);
  let size=0; const chunks=[];
  const maxSize=req.url.startsWith('/api/auth/')||req.url.startsWith('/api/admin/')?16384:40*1024*1024;
  for await(const chunk of req) { size+=chunk.length; if(size>maxSize) fail('요청 용량이 너무 큽니다.',413); chunks.push(chunk); }
  try { return JSON.parse(Buffer.concat(chunks).toString()); } catch { fail('JSON 형식이 잘못되었습니다.'); }
}
const server = createServer(async(req,res) => {
  const send=(status,data)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(data));};
  try {
    const url=new URL(req.url,'http://localhost');
    if(req.method==='GET' && url.pathname==='/api/health') { (await db.prepare('SELECT 1').get()); return send(200,{ok:true}); }
    if(req.method==='GET' && url.pathname==='/api/public/profile') {
      const userId=id.parse(url.searchParams.get('id'));
      const owner=(await db.prepare('SELECT status FROM accounts WHERE id=?').get(userId));
      if(owner && owner.status!=='approved') fail('프로필을 찾을 수 없습니다.',404);
      const projects=(await all('projects'));
      const user=(await get('profiles',userId)) || projects.find(p=>p.author.id===userId && p.isPublished===true)?.author;
      if(!user) fail('프로필을 찾을 수 없습니다.',404);
      return send(200,{user:sharedProfile(user),projects:sharedProjects(projects,user)});
    }
    let account=await auth.session(req);
    if(url.pathname.startsWith('/api/admin/otp/')) return send(200,await adminOtp(db,auth,req,account,url.pathname.slice('/api/admin/otp/'.length),req.method==='POST'?await body(req):null));
    const otpVerified=account?.role==='admin' && Number(account.otp_until)>Date.now();
    if(url.pathname.startsWith('/api/admin/')){
      if(!account) fail('로그인이 필요합니다.',401);
      if(account.role!=='admin') fail('관리자 권한이 필요합니다.',403);
      if(!otpVerified) fail('관리자 OTP 인증이 필요합니다.',403);
    }
    // Keep the admin navigation visible, but require step-up for role overrides on ordinary APIs too.
    if(account?.role==='admin' && !otpVerified && !url.pathname.startsWith('/api/auth/')) account={...account,role:'member'};
    if(req.method==='GET' && url.pathname==='/api/auth/me') { if(!account) fail('로그인이 필요합니다.',401); return send(200,(await auth.me(account))); }
    if(req.method==='POST') auth.origin(req);
    if(req.method==='POST' && (url.pathname.startsWith('/api/auth/')||url.pathname==='/api/admin/review')) return send(200,await auth.route(req,res,url.pathname,await body(req),account));
    if(!account) fail('로그인이 필요합니다.',401);
    const actor=account.id;
    if(req.method==='GET' && url.pathname==='/api/admin/database') {
      if(account.role!=='admin') fail('관리자 권한이 필요합니다.',403);
      return send(200,{studioUrl:process.env.STUDIO_PUBLIC_URL||null});
    }
    if(req.method==='GET' && url.pathname==='/api/admin/users') { if(account.role!=='admin') fail('관리자 권한이 필요합니다.',403); return send(200,{users:(await auth.users()),identityProvider}); }
    if(req.method==='POST') auth.guard(req,account);
    if(req.method==='GET' && url.pathname==='/api/state') return send(200,(await state(account)));
    if(req.method!=='POST' || url.pathname!=='/api/action') return send(404,{error:'Not found'});
    const input=await body(req);
    const result=(await transaction(async ()=>{
      const {action,kind,item,id:recordId}=input;
      if(action==='save') {
        if(!schemas[kind]) fail('지원하지 않는 자료 유형입니다.');
        const valid=schemas[kind].parse(item);
        if(kind === 'projects') {
          if(valid.actionLinks !== undefined) valid.actionLinks = z.array(z.object({ id, label:z.string().trim().min(1).max(100), url:z.string().refine(value=>!!httpUrl(value)) })).max(30).parse(valid.actionLinks);
          if(valid.periodRange !== undefined) { valid.periodRange=z.object({precision:z.enum(['month','day']),start:z.string(),end:z.string()}).parse(valid.periodRange); if(!validPeriod(valid.periodRange)) fail('제작 기간이 올바르지 않습니다.'); }
          if(valid.blocks.some(b=>b.type==='link' && (typeof b.linkUrl !== 'string' || !httpUrl(b.linkUrl)))) fail('올바른 웹 주소가 필요합니다.');
          if(valid.blocks.some(b=>b.type==='video' && !videoEmbed(typeof b.videoUrl === 'string' ? b.videoUrl : ''))) fail('올바른 영상 주소가 필요합니다.');
        }
        const previous=(await get(kind,valid.id));
        if(kind==='profiles') {
          if(valid.id!==actor) fail('본인 프로필만 변경할 수 있습니다.',403);
          if(valid.avatarUrl && !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(valid.avatarUrl) && !httpUrl(valid.avatarUrl)) fail('올바른 프로필 이미지가 필요합니다.');
          const canonical=(await auth.profile(actor));
          const contact=valid.contact===undefined?canonical.contact:z.object({email:z.union([z.literal(''),z.string().email().max(254)]),phone:z.string().trim().max(40).refine(v=>!v||/^[+\d\s().-]+$/.test(v)),isPublic:z.boolean()}).strict().parse(valid.contact);
          const links={email:canonical.links.email};
          for(const key of ['github','linkedin','behance','website']) {
            const value=z.string().trim().max(2000).parse(valid.links[key]||'');
            if(value && !httpUrl(value)) fail('연락처 링크는 http 또는 https 주소여야 합니다.');
            links[key]=value;
          }
          (await put(kind,{...canonical,bio:valid.bio,avatarUrl:valid.avatarUrl,contact,links}));
          return (await state(account));
        }
        if(kind==='projects') {
          if(previous && !own(account,previous)) fail('본인 작품만 변경할 수 있습니다.',403);
          valid.author=previous?previous.author:(await auth.profile(actor));
          if(!previous) {valid.views=0;valid.likes=0;valid.comments=[];}
        }
        if(kind==='jobs') {
          if(previous && account.role!=='admin' && previous.ownerId!==actor) fail('본인 공고만 변경할 수 있습니다.',403);
          valid.ownerId=previous?.ownerId||actor; valid.applicantsCount=previous?.applicantsCount||0;
          const me=(await auth.profile(actor)); valid.postedByAlumni={...valid.postedByAlumni,name:me.realName,department:me.department,matriculationYear:me.matriculationYear};
        }
        if(kind==='scouts') {
          if(previous) fail('기존 제안은 덮어쓸 수 없습니다.',403);
          const target=(await required('projects',valid.targetPortfolioId));
          if(!readable(account,target)) fail('작품을 볼 수 없습니다.',403);
          valid.sender=(await auth.profile(actor));valid.receiverUserId=target.author.id;valid.receiverStudentId='';valid.targetPortfolioTitle=target.title;valid.status='대기중';
        }
        if(kind==='projects' && previous && valid.revision!==previous.revision) fail('다른 창에서 작품이 변경되었습니다. 내용을 복사한 뒤 새로고침해 다시 편집해 주세요.',409);
        (await put(kind,{...valid,...(kind==='projects'&&previous ? {views:previous.views,likes:previous.likes,comments:previous.comments} : {}),revision:(previous?.revision||0)+1}));
      } else if(action==='import') {
        if(account.role!=='admin') fail('관리자만 이전 자료를 가져올 수 있습니다.',403);
        let imported=0;
        for(const k of ['projects','jobs','scouts']) {
          const rows=z.array(schemas[k]).max(1000).parse(input[k]||[]);
          for(const row of rows) { if(!(await get(k,row.id))) { (await put(k,{...row,revision:1})); imported++; } }
        }
        return { ...(await state(account)), imported };
      } else if(action==='delete') {
        if(!own(account,(await required('projects',id.parse(recordId))))) fail('본인 작품만 삭제할 수 있습니다.',403);
        (await db.prepare('DELETE FROM records WHERE kind=? AND id=?').run('projects',recordId));
        (await db.prepare('DELETE FROM likes WHERE project=?').run(recordId));
      } else if(['view','like','publish','comment'].includes(action)) {
        const p=(await required('projects',id.parse(recordId)));
        if(!readable(account,p) || (action==='publish' && !own(account,p))) fail('작품 접근 권한이 없습니다.',403);
        if(action==='view') p.views++;
        if(action==='publish') { p.isPublished=!p.isPublished; p.revision=(p.revision||0)+1; }
        if(action==='comment') p.comments.unshift({id:randomUUID(),author:(await auth.profile(actor)),content:z.string().trim().min(1).max(10000).parse(input.content),createdAt:new Date().toISOString().slice(0,10)});
        if(action==='like') {
          const exists=(await db.prepare('SELECT 1 FROM likes WHERE project=? AND actor=?').get(recordId,actor));
          if(exists) (await db.prepare('DELETE FROM likes WHERE project=? AND actor=?').run(recordId,actor));
          else (await db.prepare('INSERT INTO likes VALUES (?,?)').run(recordId,actor));
          p.likes=Math.max(0,p.likes+(exists?-1:1));
        }
        (await put('projects',p));
      } else if(action==='apply') {
        const j=(await required('jobs',id.parse(recordId))); if(!own(account,(await required('projects',id.parse(input.portfolioId))))) fail('본인 작품으로 지원해 주세요.',403);
        const inserted=(await db.prepare('INSERT INTO applications VALUES (?,?,?,?) ON CONFLICT(job,actor) DO NOTHING').run(recordId,actor,input.portfolioId,new Date().toISOString()));
        if(inserted.changes) { j.applicantsCount++; (await put('jobs',j)); }
      } else if(action==='scoutStatus') {
        const s=(await required('scouts',id.parse(recordId))); if(account.role!=='admin' && s.receiverUserId!==actor) fail('수신자만 응답할 수 있습니다.',403); s.status=z.enum(['대기중','수락','조율중']).parse(input.status); (await put('scouts',s));
      } else fail('지원하지 않는 작업입니다.');
      return (await state(account));
    }));
    send(200,result);
  } catch(e) { const status=e instanceof z.ZodError ? 400 : e.status || 500; if(status===500) console.error(e); send(status,{error:status===500?'DB 처리에 실패했습니다. 서버 상태를 확인해 주세요.':e instanceof z.ZodError?'자료 형식이 잘못되었습니다.':e.message}); }
});
server.listen(Number(process.env.API_PORT||3001),'0.0.0.0',()=>console.log(`API ready on ${process.env.API_PORT||3001}`));
for(const signal of ['SIGTERM','SIGINT']) process.on(signal,()=>server.close(async()=>{await db.close();process.exit(0);}));
