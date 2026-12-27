import {DATABASE_CONNECTION_URL,db,getPgPool,isAllowedForClass,getLessonScheduleStatus} from '@/lib/db'
import {getSessionFromCookies,sealLecture,readLecture} from '@/lib/security'
const partsCache=new Map<string,Buffer>()
function ceiling(){
 const host=new URL(DATABASE_CONNECTION_URL).hostname
 return host.endsWith('.neon.tech')?800:455
}
const step=2*1024*1024
const problem=(error:string,status=400)=>Response.json({error},{status})
let init:Promise<unknown>|undefined
async function access(req:Request,write:boolean){
 const session=await getSessionFromCookies()
 const u=session&&await db.findUserById(session.userId)
 const url=new URL(req.url),id=url.searchParams.get('id')||''
 if(!u||u.mustChangePassword||!DATABASE_CONNECTION_URL||!/^pldc-pptx-2-[23]$/.test(id))return null
 const l=(await db.lessonHeaders(true,id))[0]
 if(!l||!(u.role==='lecturer'?l.createdBy===u.id:!write&&u.role==='student'&&l.published&&isAllowedForClass(l.targetClass,u.className)&&getLessonScheduleStatus(l)==='open'))return null
 const pool=getPgPool()
 init??=pool.query(`CREATE TABLE IF NOT EXISTS pldc_movies(lesson text PRIMARY KEY REFERENCES lessons(id) ON DELETE CASCADE,tag text NOT NULL,size int NOT NULL,ready boolean DEFAULT false);
 CREATE TABLE IF NOT EXISTS pldc_movie_parts(lesson text REFERENCES pldc_movies(lesson) ON DELETE CASCADE,idx int,data bytea NOT NULL,PRIMARY KEY(lesson,idx));
 ALTER TABLE pldc_movies ENABLE ROW LEVEL SECURITY; ALTER TABLE pldc_movie_parts ENABLE ROW LEVEL SECURITY;`).catch(e=>{init=undefined;throw e})
 await init
 return {pool,id,url,teacher:u.role==='lecturer'}
}
export async function POST(req:Request){
 const auth=await access(req,true)
 if(!auth||req.headers.get('content-type')!=='video/mp4')return problem('Không có quyền.',403)
 const {pool,id,url}=auth,tag=url.searchParams.get('tag')||'',i=Number(url.searchParams.get('part')),size=Number(url.searchParams.get('size'))
 if(!/^[0-9a-f]{64}$/.test(tag)||!Number.isInteger(size)||size<100||size>75*1024*1024||!Number.isInteger(i)||i<0||i*step>=size||Number(req.headers.get('content-length'))>step)return problem('Sai thông số video.')
 const bytes=Buffer.from(await req.arrayBuffer())
 if(bytes.length!==Math.min(step,size-i*step)||(!i&&bytes.toString('ascii',4,8)!=='ftyp'))return problem('Không đúng tệp MP4.')
 const p=await pool.connect()
 try{
 await p.query('BEGIN')
 await p.query('SELECT pg_advisory_xact_lock(391776)')
 if(i===0){
 const existing=await p.query('SELECT 1 FROM pldc_movies WHERE lesson=$1',[id])
 const used=Number((await p.query('SELECT pg_database_size(current_database()) AS n')).rows[0].n)
 if(!existing.rowCount&&used+size>ceiling()*1024*1024)return problem('Đang dùng '+Math.ceil(used/1048576)+' MiB. Ngưỡng dự phòng của ứng dụng '+ceiling()+' MiB. Chưa lưu tệp.',507)
 await p.query('INSERT INTO pldc_movies(lesson,tag,size) VALUES($1,$2,$3) ON CONFLICT DO NOTHING',[id,tag,size])
 }
 const row=(await p.query('SELECT * FROM pldc_movies WHERE lesson=$1 FOR UPDATE',[id])).rows[0]
 if(!row||row.tag!==tag||row.size!==size)return problem('Tệp không trùng với bản đang lưu.',409)
 if(!row.ready){
 await p.query('INSERT INTO pldc_movie_parts VALUES($1,$2,$3) ON CONFLICT DO NOTHING',[id,i,sealLecture(bytes,id+":"+i)])
 const n=(await p.query('SELECT count(*)::int AS n FROM pldc_movie_parts WHERE lesson=$1',[id])).rows[0].n
 if(n===Math.ceil(size/step))await p.query('UPDATE pldc_movies SET ready=true WHERE lesson=$1',[id])
 }
 await p.query('COMMIT')
 return Response.json({ok:true})
 }finally{await p.query('ROLLBACK').catch(()=>{});p.release()}
}
export async function GET(req:Request){
 const auth=await access(req,false)
 if(!auth)return problem('Không có quyền.',403)
 const {pool,id,url,teacher}=auth
 const row=(await pool.query('SELECT * FROM pldc_movies WHERE lesson=$1',[id])).rows[0]
 if(url.searchParams.has('info')){
 const parts=teacher?(await pool.query('SELECT idx FROM pldc_movie_parts WHERE lesson=$1',[id])).rows.map(x=>x.idx):[]
 return Response.json({used:teacher?Math.ceil(Number((await pool.query("SELECT pg_database_size(current_database()) AS n")).rows[0].n)/1048576):undefined,ceiling:teacher?ceiling():undefined,ready:!!row?.ready,parts,tag:teacher?row?.tag:undefined},{headers:{'Cache-Control':'private,no-store'}})
 }
 if(!row?.ready)return problem('Chưa có video.',404)
 const size=Number(row.size),range=req.headers.get('range'),match=range?.match(/^bytes=(\d+)-(\d*)$/)
 const start=match?Number(match[1]):0,idx=Math.floor(start/step),end=Math.min(match?.[2]?Number(match[2]):size-1,size-1,(idx+1)*step-1)
 if(start>end||!Number.isSafeInteger(start)||range&&!match)return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+size}})
 const cacheKey=id+':'+row.tag+':'+idx
 let data=partsCache.get(cacheKey)
 if(!data){
 const record=(await pool.query('SELECT data FROM pldc_movie_parts WHERE lesson=$1 AND idx=$2',[id,idx])).rows[0].data as Buffer
 data=record
 if(partsCache.size>=64)partsCache.delete(partsCache.keys().next().value!)
 partsCache.set(cacheKey,record)
 }
 const chunk=readLecture(data,id+":"+idx).subarray(start%step,end%step+1)
 return new Response(new Uint8Array(chunk),{status:206,headers:{'Content-Range':'bytes '+start+'-'+end+'/'+size,'Content-Length':String(chunk.length),'Content-Type':'video/mp4','Accept-Ranges':'bytes','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}})
}