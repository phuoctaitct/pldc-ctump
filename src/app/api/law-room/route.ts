import {randomInt,randomUUID} from 'node:crypto'
import {db,getPgPool} from '@/lib/db'
import {getSessionFromCookies,encryptJson,decryptJson} from '@/lib/security'
import {lessons} from './cards'

type Card={prompt:string,options:string[],key:number,why:string}
function deck(i:number):Card[]{
 return lessons[i].slice(2).map(line=>{
 const [prompt,...options]=line.split('|')
 const why=options.pop()!, correct=options[0]
 for(let n=options.length-1;n>0;n--){
 const j=randomInt(n+1);[options[j],options[n]]=[options[n],options[j]]
 }
 return {prompt,options,key:options.indexOf(correct),why}
 })
}
const schema=`
 CREATE TABLE IF NOT EXISTS law_rounds(
 id text primary key references classroom_games(id) on delete restrict,
 cohort text not null, term text not null, slot int not null, topic int not null,
 pin text unique not null, owner_id text not null, cards jsonb not null,
 cents int not null check(cents between 1 and 100),
 expires timestamptz not null default now()+interval '120 minutes',
 closed boolean not null default false, final boolean not null default false,
 unique(cohort,term,slot), unique(cohort,term,topic));
 ALTER TABLE law_rounds ADD COLUMN IF NOT EXISTS synced boolean NOT NULL DEFAULT false;
 ALTER TABLE law_rounds ADD COLUMN IF NOT EXISTS step int NOT NULL DEFAULT -1;
 ALTER TABLE law_rounds ADD COLUMN IF NOT EXISTS deadline timestamptz;
 CREATE TABLE IF NOT EXISTS law_seats(room text references law_rounds(id), learner text,primary key(room,learner));
 ALTER TABLE law_seats ENABLE ROW LEVEL SECURITY;
 CREATE TABLE IF NOT EXISTS law_answers(
 room text references law_rounds(id), learner text not null,
 ordinal int not null, choice int not null, earned int not null,
 recorded timestamptz default now(), primary key(room,learner,ordinal));
 CREATE TABLE IF NOT EXISTS law_pin_limits(
 learner text primary key, since timestamptz not null, tries int not null);
 ALTER TABLE law_rounds ENABLE ROW LEVEL SECURITY;
 ALTER TABLE law_answers ENABLE ROW LEVEL SECURITY;
 ALTER TABLE law_pin_limits ENABLE ROW LEVEL SECURITY;`
let ready:Promise<void>|undefined
const reply=(body:unknown,status=200)=>Response.json(body,{status})
const fail=(error:string,status=400)=>reply({error},status)
export async function POST(req:Request){
 try{
 if(!process.env.DATABASE_URL)return fail('Cần PostgreSQL để lưu điểm lâu dài.',503)
 if(!req.headers.get('content-type')?.startsWith('application/json')||Number(req.headers.get('content-length'))>2048)return fail('Dữ liệu không hợp lệ.')
 const auth=await getSessionFromCookies()
 const u=auth&&await db.findUserById(auth.userId)
 if(!u||u.mustChangePassword||u.role!==auth?.role)return fail('Hãy đăng nhập lại.',403)
 const teacher=u.role==='lecturer'
 const {synced,action,cohort,term,slot,topic,cents,id,pin,index,choice}=await req.json()
 const pool=getPgPool()
 ready??=(async()=>{const p=await pool.connect();try{
 await p.query('BEGIN');await p.query('SELECT pg_advisory_xact_lock(512806)')
 await p.query(schema);await p.query('COMMIT')
 }catch(e){await p.query('ROLLBACK');throw e}finally{p.release()}})().catch(e=>{ready=undefined;throw e})
 await ready
 if(action==='export'&&teacher){
 const detail=(await pool.query(`SELECT r.term,r.cohort,r.slot,g.title,s.student_code AS code,s.student_name AS name,
 s.correct_count AS correct,s.total_questions AS total,s.bonus_points_awarded AS points,s.submitted_at AS saved
 FROM law_rounds r JOIN classroom_games g ON g.id=r.id JOIN game_submissions s ON s.game_id=r.id
 WHERE r.owner_id=$1 AND r.cohort=$2 AND r.term=$3 ORDER BY s.student_code,r.slot`,[u.id,cohort,term])).rows
 return reply({detail})
 }
 if(action==='report'){
 const rooms=(await pool.query(`SELECT r.id,r.term,r.slot,r.cohort,r.topic,r.synced,r.final,r.cents,g.title,r.expires,
 (r.closed OR r.expires<=now()) AS closed,CASE WHEN $1 AND NOT r.closed AND r.expires>now() THEN r.pin END AS pin,
 count(s.id)::int AS participants,coalesce(sum(s.bonus_points_awarded),0)::float AS points
 FROM law_rounds r JOIN classroom_games g ON g.id=r.id
 LEFT JOIN game_submissions s ON s.game_id=r.id AND ($1 OR s.student_id=$2)
 WHERE ($1 AND r.owner_id=$2) OR (NOT $1 AND r.cohort=$3 AND (s.id IS NOT NULL OR r.final))
 GROUP BY r.id,g.title ORDER BY r.term DESC,r.cohort,r.slot`,[teacher,u.id,u.className])).rows
 const totals=teacher?(await pool.query(`SELECT r.term,r.cohort,s.student_id as uid,s.student_code as code,s.student_name as name,sum(s.bonus_points_awarded)::float AS points,count(*)::int AS sessions
 FROM law_rounds r JOIN game_submissions s ON s.game_id=r.id WHERE r.owner_id=$1
 GROUP BY r.term,r.cohort,s.student_id,s.student_code,s.student_name ORDER BY points DESC`,[u.id])).rows:[]
 return reply({rooms,totals,topics:teacher?lessons.map(([name,unit])=>name+' · '+unit):[]})
 }
 if(teacher&&['screen','advance','reveal'].includes(action)){
 const p=await pool.connect()
 try{
 await p.query('BEGIN')
 const room=(await p.query('SELECT * FROM law_rounds WHERE id=$1 AND owner_id=$2 AND synced AND NOT closed AND expires>now() FOR UPDATE',[id,u.id])).rows[0]
 if(!room)return fail('Phòng đã đóng.',409)
 const cards=decryptJson<Card[]>(room.cards,[])
 if(action!=='screen'){
 if(index!==room.step)return fail('Màn hình đã đổi câu.',409)
 if(action==='advance'){
 if(room.step+1>=cards.length||Number(room.deadline)>Date.now())return fail('Hãy kết thúc câu đang mở.')
 await p.query("UPDATE law_rounds SET step=step+1,deadline=clock_timestamp()+($2::int*interval '1 second') WHERE id=$1",[id,room.topic===10?75:45])
 }else await p.query('UPDATE law_rounds SET deadline=clock_timestamp() WHERE id=$1 AND step>=0',[id])
 await p.query('COMMIT');return reply({ok:true})
 }
 const a=cards[room.step],counts=(await p.query('SELECT choice,count(*)::int AS n FROM law_answers WHERE room=$1 AND ordinal=$2 GROUP BY choice',[id,room.step])).rows
 const seats=(await p.query('SELECT count(*)::int AS n FROM law_seats WHERE room=$1',[id])).rows[0].n
 const left=Math.max(0,Math.ceil((Number(room.deadline)-Date.now())/1000))
 const results=a&&!left?{key:a.key,why:a.why,counts:a.options.map((_,i)=>counts.find(r=>r.choice===i)?.n||0)}:null
 await p.query('COMMIT')
 return reply({index:room.step,total:cards.length,seats,left,results,answers:counts.reduce((t,r)=>t+r.n,0),prompt:a?.prompt,options:a?.options})
 }finally{await p.query('ROLLBACK').catch(()=>{});p.release()}
 }
 if(teacher){
 if(typeof cohort!=='string'||!cohort.trim()||cohort.length>160||typeof term!=='string'||!/^\d{4}-[123]$/.test(term))return fail('Chọn lớp và học kỳ.')
 if(!['open','close','finish'].includes(action))return fail('Thao tác không hợp lệ.')
 const p=await pool.connect()
 try{
 await p.query('BEGIN')
 await p.query('SELECT pg_advisory_xact_lock(hashtext($1))',[cohort+term])
 const {rows}=await p.query('SELECT *,expires>now() AND NOT closed as live FROM law_rounds WHERE cohort=$1 AND term=$2 FOR UPDATE',[cohort,term])
 if(rows.some(r=>r.owner_id!==u.id||r.final))return fail('Lớp đã chốt hoặc do giảng viên khác quản lý.',403)
 if(action==='open'){
 if(!Number.isInteger(topic)||!lessons[topic]||!Number.isInteger(slot)||slot<1||slot>99||!Number.isInteger(cents)||cents<1||cents>100)return fail('Kiểm tra buổi, bài và điểm.')
 if(rows.some(r=>r.live||r.topic===topic||r.slot===slot))return fail('Đóng phòng đang mở và chọn buổi cùng trò chơi chưa sử dụng.')
 if(!(await p.query("SELECT 1 FROM users WHERE role='student' AND class_name=$1 LIMIT 1",[cohort])).rowCount)return fail('Lớp chưa có sinh viên.')
 const room='law-'+randomUUID(), code=String(randomInt(10000000,100000000))
 const cards=deck(topic)
 await p.query(`INSERT INTO classroom_games(id,pin_code,title,mode,target_class,status,bonus_points,created_by)
 VALUES($1,$2,$3,'live_quiz',$4,'finished',$5,$6)`,[room,randomUUID(),lessons[topic][0],cohort,cents*cards.length/100,u.id])
 await p.query('INSERT INTO law_rounds(id,cohort,term,slot,topic,pin,owner_id,cards,cents) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)',[room,cohort,term,slot,topic,code,u.id,JSON.stringify(encryptJson(cards)),cents])
 if(synced===true)await p.query('UPDATE law_rounds SET synced=true WHERE id=$1',[room])
 }else if(action==='close'){
 await p.query('UPDATE law_rounds SET closed=true WHERE id=$1 AND owner_id=$2 AND cohort=$3 AND term=$4',[id,u.id,cohort,term])
 }else{
 if(!rows.length||rows.some(r=>r.live))return fail('Hãy đóng phòng trước khi chốt điểm.')
 await p.query('UPDATE law_rounds SET final=true,closed=true WHERE cohort=$1 AND term=$2 AND owner_id=$3',[cohort,term,u.id])
 }
 await p.query('COMMIT');return reply({ok:true})
 }finally{await p.query('ROLLBACK').catch(()=>{});p.release()}
 }
 if(typeof pin!=='string'||!['join','answer','pulse'].includes(action)||!/^\d{8}$/.test(String(pin)))return fail('Mã phòng gồm 8 chữ số.')
 if(action==='pulse'){
 const room=(await pool.query(`SELECT r.id,r.step,r.topic,r.deadline,r.cards,a.choice,coalesce(s.bonus_points_awarded,0)::float AS points
 FROM law_rounds r JOIN law_seats t ON t.room=r.id AND t.learner=$1
 LEFT JOIN law_answers a ON a.room=r.id AND a.learner=$1 AND a.ordinal=r.step
 LEFT JOIN game_submissions s ON s.game_id=r.id AND s.student_id=$1
 WHERE r.id=$2 AND r.pin=$3 AND r.cohort=$4 AND r.synced AND NOT r.closed AND NOT r.final AND r.expires>now()`,[u.id,id,pin,u.className])).rows[0]
 if(!room)return fail('Phòng đã kết thúc.',410)
 const cards=decryptJson<Card[]>(room.cards,[])
 if(!cards.length)throw Error('deck')
 const k=room.step,a=cards[k],left=Math.max(0,Math.ceil((Number(room.deadline)-Date.now())/1000))
 const selected=room.choice??undefined
 return reply({synced:true,id:room.id,title:lessons[room.topic][0],topic:room.topic,index:k,total:cards.length,points:room.points,left,selected,
 question:a?{prompt:a.prompt,options:a.options}:null,
 feedback:a&&!left?{correct:selected===a.key,why:a.why,answer:a.options[a.key]}:null})
 }
 {
 const limit=await pool.query(`INSERT INTO law_pin_limits VALUES($1,now(),1) ON CONFLICT(learner) DO UPDATE SET
 tries=CASE WHEN law_pin_limits.since<now()-interval '1 minute' THEN 1 ELSE law_pin_limits.tries+1 END,
 since=CASE WHEN law_pin_limits.since<now()-interval '1 minute' THEN now() ELSE law_pin_limits.since END RETURNING tries`,[u.id])
 if(limit.rows[0].tries>20)return fail('Thử lại sau một phút.',429)
 }
 const p=await pool.connect()
 try{
 await p.query('BEGIN')
 await p.query('SELECT pg_advisory_xact_lock(hashtext($1))',[u.id+pin])
 const room=(await p.query('SELECT * FROM law_rounds WHERE pin=$1 AND cohort=$2 AND NOT closed AND NOT final AND expires>now() FOR SHARE',[pin,u.className])).rows[0]

 if(!room)return fail('Mã không đúng, phòng đã đóng hoặc khác lớp.',403)
 const cards=decryptJson<Card[]>(room.cards,[])
 if(!cards.length)throw Error('deck')
 const past=(await p.query('SELECT * FROM law_answers WHERE room=$1 AND learner=$2 ORDER BY ordinal',[room.id,u.id])).rows
 let n=past.length,earned=past.reduce((s,r)=>s+Number(r.earned),0)
 if(room.synced){
 if(action==='join')await p.query('INSERT INTO law_seats(room,learner) VALUES ($1,$2) ON CONFLICT DO NOTHING',[room.id,u.id])
 n=room.step
 if(action==='answer'&&(Number(room.deadline)<=Date.now()||past.some(r=>r.ordinal===n)))return fail('Hết giờ hoặc đã ghi câu trả lời.',409)
 }
 if(action==='answer'){
 if(index!==n||!cards[n]||!Number.isInteger(choice)||choice<0||choice>=cards[n].options.length)return fail('Lượt đã thay đổi. Vào lại bằng mã phòng để tiếp tục.',409)
 const delta=choice===cards[n].key?room.cents:0
 await p.query('INSERT INTO law_answers(room,learner,ordinal,choice,earned) VALUES($1,$2,$3,$4,$5)',[room.id,u.id,n,choice,delta])
 earned+=delta;n++
 await p.query(`INSERT INTO game_submissions(id,game_id,student_id,student_code,student_name,class_name,score,correct_count,total_questions,bonus_points_awarded,source)
 VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'self_play')
 ON CONFLICT(game_id,student_id) DO UPDATE SET score=EXCLUDED.score,correct_count=EXCLUDED.correct_count,bonus_points_awarded=EXCLUDED.bonus_points_awarded,submitted_at=now()`,[randomUUID(),room.id,u.id,u.studentCode,u.fullName,u.className,Math.round(100*earned/room.cents/cards.length),earned/room.cents,cards.length,earned/100])
 }
 if(room.synced){
 const k=room.step,a=cards[k],left=Math.max(0,Math.ceil((Number(room.deadline)-Date.now())/1000))
 const selected=action==='answer'?choice:past.find(r=>r.ordinal===k)?.choice
 await p.query('COMMIT')
 return reply({synced:true,id:room.id,title:lessons[room.topic][0],topic:room.topic,index:k,total:cards.length,points:earned/100,left,selected,
 question:a?{prompt:a.prompt,options:a.options}:null,
 feedback:a&&!left?{correct:selected===a.key,why:a.why,answer:a.options[a.key]}:null})
 }
 const q=cards[n],prev=cards[n-1]
 await p.query('COMMIT')
 return reply({title:lessons[room.topic][0],topic:room.topic,index:n,total:cards.length,points:earned/100,
 question:q?{prompt:q.prompt,options:q.options}:null,
 feedback:prev?{correct:prev.key===(action==='answer'?choice:past[n-1].choice),why:prev.why,answer:prev.options[prev.key]}:null})
 }finally{await p.query('ROLLBACK').catch(()=>{});p.release()}
 }catch{return fail('Không thể xác nhận dữ liệu. Vào lại phòng để kiểm tra điểm đã lưu.',503)}
}
