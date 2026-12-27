"use client"
import React,{useEffect,useState,useRef} from "react"
import {QRCodeSVG} from "qrcode.react"
import dynamic from "next/dynamic"
const Film=dynamic(()=>import("./LawFilm"),{ssr:false})
type Room={synced?:boolean;id:string;term:string;slot:number;cohort:string;title:string;pin?:string;closed:boolean;final:boolean;participants:number;points:number;cents:number;topic:number;expires:string}
type Total={uid:string;name:string;code:string;points:number;sessions:number;cohort:string;term:string}
type Report={rooms:Room[];topics:string[];totals:Total[]}
type Play={synced?:boolean;id?:string;left?:number;selected?:number;title:string;topic:number;points:number;index:number;total:number;question:{prompt:string;options:string[]}|null;feedback:{correct:boolean;why:string;answer:string}|null}
const btn="rounded-xl px-4 py-3 font-bold bg-blue-800 text-white disabled:opacity-50 hover:bg-blue-900"
const field="block w-full mt-1 border border-slate-300 rounded-xl bg-white p-3 text-slate-900"
const fmt=(x:number)=>x.toLocaleString("vi-VN",{maximumFractionDigits:2})
async function call(action:string,params:object={}){
 const res=await fetch('/api/law-room',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,...params})})
 const data=await res.json()
 if(!res.ok)throw Error(data.error||'Không kết nối được phòng học.')
 return data
}
const colors=['bg-blue-800','bg-teal-800','bg-purple-800','bg-rose-800']
function Countdown({left}:{left:number}){
 const [s,set]=useState(left)
 useEffect(()=>{set(left);const tick=setInterval(()=>set(n=>Math.max(n-1,0)),1000);return()=>clearInterval(tick)},[left])
 return <strong className="inline-block rounded-xl bg-white px-3 py-2 text-blue-950 tabular-nums">{s} giây</strong>
}
type Screen={index:number;total:number;seats:number;answers:number;left:number;prompt?:string;options?:string[];results?:{key:number;counts:number[];why:string}}
function Board({room}:{room:Room}){
 const [data,update]=useState<Screen>(),[err,error]=useState(''),[busy,set]=useState(false)
 const seq=useRef(0),changing=useRef(false)
 async function sync(action='screen'){
 if(changing.current)return
 if(action!=='screen')changing.current=true
 const ticket=++seq.current
 try{
 if(action!=='screen'){set(true);await call(action,{id:room.id,index:data?.index})}
 const fresh=await call('screen',{id:room.id})
 if(ticket===seq.current){update(fresh);error('')}
 }catch(e){error(e instanceof Error?e.message:'Mất kết nối')}
 finally{if(action!=='screen'){changing.current=false;set(false)}}
 }
 useEffect(()=>{void sync();const timer=setInterval(()=>{if(!document.hidden)void sync()},3500);return()=>clearInterval(timer)},[room.id])
 return <section className="w-full bg-slate-950 text-white rounded-2xl p-5 space-y-4">
 {err&&<p role="alert">{err}</p>}
 {data&&<><div className="flex flex-wrap gap-4 items-center justify-between"><b>{data.seats} đã vào phòng · {data.answers} đã trả lời</b>{data.index>=0&&<Countdown key={data.index} left={data.left}/>}</div>
 {data.index<0?<p>Chờ sinh viên nhập mã. Giảng viên bấm bắt đầu khi lớp đã sẵn sàng.</p>:<>
 <h3 className="text-xl font-bold">Câu {data.index+1}/{data.total} · {data.prompt}</h3>
 <div className="grid sm:grid-cols-2 gap-3">{data.options?.map((v,i)=><div key={i} className={colors[i]+' rounded-xl p-4 font-bold '+(data.results?.key===i?'ring-4 ring-yellow-300':'')}>{'ABCD'[i]} · {v}{data.results&&<><div className="mt-3 h-2 rounded bg-black/30"><div className="bg-white h-full rounded" style={{width:100*data.results.counts[i]/Math.max(data.answers,1)+'%'}}/></div>{data.results.counts[i]} lượt chọn {data.results.key===i?' · Đáp án đúng':''}</>}</div>)}</div>
 {data.results&&<p>{data.results.why}</p>}</>}
 {data.left>0?<button className={btn} disabled={busy} onClick={()=>void sync('reveal')}>Kết thúc câu và xem đáp án</button>:data.index+1<data.total?<button disabled={busy} className={btn} onClick={()=>void sync('advance')}>{data.index<0?'Bắt đầu thi đố':'Mở câu tiếp theo'}</button>:<p>Đã hết câu hỏi. Đóng phòng để kết thúc buổi.</p>}</>}
 </section>
}
export default function LawRoom({classes,refresh}:{classes?:string[],refresh:()=>void}){
 const host=!!classes
 const [synced,mode]=useState(true)
 const [report,setReport]=useState<Report>({rooms:[],topics:[],totals:[]})
 const [cohort,setClass]=useState(''),[term,setTerm]=useState(String(new Date().getFullYear())+'-1')
 const [slot,setSlot]=useState(1),[topic,setTopic]=useState(0),[cents,setCents]=useState(10)
 const [pin,setPin]=useState(''),[play,setPlay]=useState<Play|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState('')
 const [ready,setReady]=useState(false),[origin,setOrigin]=useState('')
 const lock=useRef(false)
 const [pick,select]=useState<number|null>(null)
 const [removed,discard]=useState<number[]>([])
 const [feedback,setFeedback]=useState(false)
 useEffect(()=>{
 if(!play?.synced||!play.id)return
 let stopped=false,waiting=false
 const timer=setInterval(async()=>{
 if(stopped||waiting||document.hidden||lock.current)return
 waiting=true
 try{
 const fresh=await call('pulse',{pin,id:play.id})
 if(!stopped&&!lock.current)setPlay(prev=>prev?.id===fresh.id&&prev&&prev.index<=fresh.index&&!(prev.index===fresh.index&&prev.selected!==undefined&&fresh.selected===undefined)?fresh:prev)
 }catch(e){if(!stopped&&e instanceof Error&&e.message==='Phòng đã kết thúc.'){setPlay(null);setReady(false);setError(e.message);refresh();void load().catch(()=>{})}}
 finally{waiting=false}
 },4000)
 return()=>{stopped=true;clearInterval(timer)}
 },[play?.synced,play?.id,pin])
 const load=async()=>setReport(await call('report'))
 useEffect(()=>{setOrigin(location.origin);void load().catch(()=>setError('Không đọc được bảng điểm. Hãy thử cập nhật lại.'))},[])
 const list=report.rooms.filter(x=>x.cohort===cohort&&x.term===term)
 const live=list.find(x=>!x.closed)
 const totals=report.totals.filter(x=>x.cohort===cohort&&x.term===term)
 useEffect(()=>{if(!live||!host)return
 const timer=setInterval(()=>{if(!document.hidden&&!lock.current)void load().catch(()=>{})},12000)
 return ()=>clearInterval(timer)},[host,live?.id])
 async function backup(){
 try{
 const {detail}=await call('export',{cohort,term})
 const quote=(value:unknown)=>{const s=String(value??'').replace(/[\r\n]/g,' ').replaceAll('"','""');return '"'+(/^\s*[=+@-]/.test(s)?"'":"")+s+'"'}
 const csv=['Học kỳ,Lớp,Buổi,Trò chơi,MSSV,Họ tên,Số đúng,Tổng câu,Điểm cộng,Thời gian UTC',...detail.map((r:Record<string,unknown>)=>[r.term,r.cohort,r.slot,r.title,r.code,r.name,r.correct,r.total,r.points,r.saved].map(quote).join(','))].join('\r\n')
 const link=document.createElement('a');link.href=URL.createObjectURL(new Blob(['\ufeff',csv],{type:'text/csv;charset=utf-8'}));link.download='Diem-tro-choi-'+cohort+'-'+term+'.csv';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000)
 }catch{setError('Không xuất được bảng điểm. Hãy thử lại.')}
 }
 async function run(action:string,choice?:number){
 if(lock.current)return
 lock.current=true;setBusy(true);setError('')
 try{
 if(action==='join'||action==='answer'){
 const data:Play=await call(action,{pin,index:play?.index,choice})
 select(null);discard([]);setPlay(data);setFeedback(action==='answer')
 if(action==='answer'&&!data.synced){refresh();await load()}
 }else{
 if(action!=='report')await call(action,{synced,cohort,term,slot,topic,cents,id:live?.id})
 await load();if(action!=='report')refresh()
 }
 }catch(e){setError(e instanceof Error?e.message:'Mất kết nối. Hãy vào lại bằng mã cũ.')}
 finally{lock.current=false;setBusy(false)}
 }
 const variant=play?['fast','pair','vote','eliminate','evidence','vote','eliminate','evidence','pair','vote','film','fast','evidence','eliminate','vote'][play.topic]:'fast'
 const groups=[...new Set(report.rooms.map(r=>r.term+' · '+r.cohort))]
 return <section className="mb-6 overflow-hidden rounded-3xl border border-blue-200 bg-white text-slate-900 shadow-sm">
 <header className="bg-gradient-to-r from-blue-950 to-teal-800 p-5 text-white flex flex-wrap items-center justify-between gap-3">
 <div><p className="text-xs tracking-widest text-teal-200">PHÁP LUẬT ĐẠI CƯƠNG</p><h2 className="text-2xl font-bold">Phòng ôn tập theo buổi</h2></div>
 <button className="border rounded-xl px-4 py-2" disabled={busy} onClick={()=>run('report')}>Cập nhật điểm</button></header>
 <div className="p-4 sm:p-6 space-y-4">
 {error&&<p role="alert" className="p-3 bg-red-50 text-red-800">{error}</p>}
 {host?<><div className="grid gap-3 sm:grid-cols-2">
 <label>Lớp<select className={field} value={cohort} onChange={e=>setClass(e.target.value)}><option value="">Chọn lớp</option>{[...new Set([...(classes||[]),...report.rooms.map(r=>r.cohort)])].filter(x=>x&&x!=='all').map(x=><option key={x}>{x}</option>)}</select></label>
 <label>Học kỳ · năm bắt đầu và kỳ 1, 2 hoặc 3<input className={field} value={term} onChange={e=>setTerm(e.target.value)} placeholder="2026-1" list="law-terms"/><datalist id="law-terms">{[...new Set(report.rooms.map(r=>r.term))].map(x=><option key={x}>{x}</option>)}</datalist></label></div>
 {live?<div className="rounded-2xl bg-blue-50 flex flex-wrap items-center justify-center gap-6 p-4">
 <QRCodeSVG value={origin+'/#phong-hoc'} size={212} marginSize={4} level="M" title="Quét để mở trang nhập mã"/>
 <div><h3 className="font-bold">Buổi {live.slot} · {live.title}</h3><p>Quét mã, đăng nhập và nhập 8 chữ số</p>
 <p className="text-4xl sm:text-5xl tracking-widest font-mono font-bold text-blue-900 my-3">{live.pin}</p>
 <p>{live.participants} sinh viên đã trả lời · Tự đóng lúc {new Date(live.expires).toLocaleTimeString('vi-VN')}</p>
 <button disabled={busy} className={btn+' mt-3'} onClick={()=>{if(confirm('Đóng phòng này và giữ điểm đã ghi?'))void run('close')}}>Đóng phòng</button></div>{live.synced&&<Board key={live.id} room={live}/>}</div>
 :list.some(x=>x.final)?<p>Đã chốt điểm trò chơi học kỳ {term}.</p>:<>
 <label className="block">Cách tổ chức<select value={synced?'live':'solo'} className={field} onChange={e=>mode(e.target.value==='live')}><option value="live">Thi đố trực tiếp · Giảng viên điều khiển từng câu</option><option value="solo">Tự làm theo tiến độ cá nhân</option></select></label>
 {synced&&<p>Giảng viên mở từng câu. Mỗi câu có {topic===10?75:45} giây. Cả lớp xem phân bố câu trả lời khi kết thúc câu.</p>}
 <label className="block">Trò chơi theo bài<select className={field} value={topic} onChange={e=>setTopic(+e.target.value)}>{report.topics.map((x,i)=><option value={i} key={i} disabled={list.some(r=>r.topic===i)}>{i+1}. {x}</option>)}</select></label>
 <div className="grid sm:grid-cols-2 gap-3"><label>Buổi số<input type="number" min="1" max="99" className={field} value={slot} onChange={e=>setSlot(+e.target.value)}/></label>
 <label>Điểm mỗi câu đúng<select className={field} value={cents} onChange={e=>setCents(+e.target.value)}>{[1,2,5,10,20,25,50,100].map(x=><option key={x} value={x}>+{fmt(x/100)} điểm · tối đa {fmt(x*3/100)} điểm/buổi</option>)}</select></label></div>
 <p className="text-sm">Mỗi lớp dùng một trò khác nhau cho từng buổi trong học kỳ. Phòng mở 120 phút. Mỗi câu chỉ được tính một lần.</p>
 <div className="flex flex-wrap gap-3"><button disabled={!cohort||busy||!report.topics.length||list.some(r=>r.topic===topic||r.slot===slot)} className={btn} onClick={()=>run('open')}>Tạo phòng và mã QR</button>
 {!!list.length&&<button className="text-red-800 font-bold" disabled={busy} onClick={()=>{if(confirm('Chốt điểm trò chơi cho '+cohort+' kỳ '+term+'? Sẽ không thể mở thêm buổi cho lớp trong kỳ này.'))void run('finish')}}>Chốt điểm cuối môn</button>}</div></>}
 {topic===10&&!live&&<Film onDone={()=>{}}/>}
 {list.map(x=><p key={x.id}>Buổi {x.slot} · {x.title} · {x.participants} lượt tham gia · {x.closed?'Đã đóng':'Đang mở'}</p>)}
 {!live&&!!totals.length&&<button className={btn} onClick={backup}>Xuất điểm từng buổi (.csv)</button>}
 {!live&&!!totals.length&&<div className="overflow-auto max-h-80"><table className="w-full text-left"><thead><tr><th>MSSV</th><th>Sinh viên</th><th>Số buổi</th><th>Điểm cộng</th></tr></thead><tbody>{totals.map(x=><tr key={x.uid} className="border-t"><td>{x.code}</td><td>{x.name}</td><td>{x.sessions}</td><td>{fmt(x.points)}</td></tr>)}</tbody></table></div>}
 </>:<>
 {!play?<form className="flex flex-wrap items-end gap-3" onSubmit={e=>{e.preventDefault();void run('join')}}><label className="flex-1">Mã phòng QR · nhập 8 chữ số trên màn hình giảng viên<input className={field+' tracking-widest text-xl'} inputMode="numeric" autoComplete="off" placeholder="8 chữ số" value={pin} maxLength={8} onChange={e=>setPin(e.target.value.replace(/\D/g,''))}/></label><button className={btn} disabled={busy||pin.length!==8}>Vào phòng</button></form>
 :play.synced?<article className="rounded-2xl bg-blue-50 p-4 space-y-4">
 <h3 className="font-bold text-lg">{play.title} · +{fmt(play.points)} điểm</h3>
 {play.topic===10&&<Film onDone={()=>setReady(true)}/>}
 {play.index<0?<p>Đã vào phòng. Chờ giảng viên mở câu đầu tiên.</p>:<>
 <div className="flex justify-between items-center"><b>Câu {play.index+1}/{play.total}</b><Countdown key={play.index} left={play.left||0}/></div>
 <p className="font-bold">{play.question?.prompt}</p>
 <div className="grid gap-3 sm:grid-cols-2">{play.question?.options.map((x,i)=><button disabled={busy||!play.left||play.selected!==undefined||(play.topic===10&&!ready)} className={colors[i]+' rounded-xl p-4 text-left font-bold text-white '+(play.selected===i?'ring-4 ring-amber-400':'')} key={i} onClick={()=>void run('answer',i)}>{'ABCD'[i]} · {x}</button>)}</div>
 {play.feedback?<p>{play.selected===undefined?'Chưa trả lời':play.feedback.correct?'Đúng':'Chưa đúng'} · {play.feedback.answer}. {play.feedback.why}</p>:play.selected!==undefined?<p>Đã ghi nhận lựa chọn. Chờ công bố đáp án.</p>:play.topic===10&&!ready?<p>Xem tình huống để mở đáp án.</p>:<p>Chạm một đáp án để gửi ngay.</p>}
 </>}
 <button className="underline" disabled={busy} onClick={()=>{setPlay(null);setReady(false);void run('report')}}>Rời phòng · giữ điểm đã lưu</button></article>
 :<article className="space-y-4">
 <div className="flex flex-wrap justify-between"><h3 className="text-xl font-bold">{play.title}</h3><strong>Đã lưu {play.index}/{play.total} · +{fmt(play.points)} điểm</strong></div>
 {play.topic===10&&<Film onDone={()=>setReady(true)}/>}
 {feedback&&play.feedback?<div className="rounded-xl bg-slate-100 p-4"><b>{play.feedback.correct?'Chính xác':'Chưa đúng'} · {play.feedback.answer}</b><p className="my-3">{play.feedback.why}</p><button className={btn} onClick={()=>setFeedback(false)}>{play.question?'Câu tiếp theo':'Xem kết quả'}</button></div>
 :play.question?<><p className="font-semibold text-lg">{play.index+1}. {play.question.prompt}</p>
 {play.topic===10&&!ready&&<p>Xem hết tình huống để mở các lựa chọn.</p>}
 {variant==='eliminate'&&<p>Loại từng phương án chưa phù hợp. Khi còn một phương án, xác nhận để ghi điểm.</p>}
 {variant==='vote'&&<p>Chọn một phương án rồi xác nhận lá phiếu. Bạn có thể đổi lựa chọn trước khi gửi.</p>}
 {variant==='evidence'&&<p>Chọn thẻ phù hợp. Kiểm tra lại trước khi gửi kết luận.</p>}
 {variant==='pair'&&<p>Ghép câu hỏi với thẻ trả lời bằng cách chọn thẻ, sau đó khóa cặp.</p>}
 <div className="grid sm:grid-cols-2 gap-3">{play.question.options.map((x,i)=><button key={i} aria-pressed={variant==='eliminate'?removed.includes(i):pick===i} className={(removed.includes(i)?'opacity-40 line-through ':pick===i?'ring-4 ring-amber-400 ':'')+'rounded-2xl text-left font-semibold p-5 text-white disabled:opacity-50 '+['bg-blue-800','bg-teal-800','bg-purple-800','bg-rose-800'][i]} disabled={busy||(play.topic===10&&!ready)} onClick={()=>{
 if(variant==='eliminate'){discard(old=>old.includes(i)?old.filter(n=>n!==i):old.length<3?[...old,i]:old);return}
 if(['vote','pair','evidence'].includes(variant)){select(i);return}
 void run('answer',i)
 }}>{'ABCD'[i]}. {x}</button>)}</div>
 {variant==='eliminate'&&<button className={btn} disabled={busy||removed.length!==3} onClick={()=>run('answer',[0,1,2,3].find(i=>!removed.includes(i)))}>Xác nhận phương án còn lại</button>}
 {['vote','pair','evidence'].includes(variant)&&<button className={btn} disabled={busy||pick===null} onClick={()=>run('answer',pick??undefined)}>{variant==='vote'?'Gửi phiếu':variant==='pair'?'Khóa cặp':'Gửi kết luận'}</button>}
 </>:<strong>Đã hoàn thành buổi học. Điểm đã được ghi nhận.</strong>}
 <button disabled={busy} className="block underline" onClick={()=>{setPlay(null);setReady(false);void run('report')}}>Rời phòng · giữ điểm đã lưu</button></article>}
 {groups.map(g=>{const rs=report.rooms.filter(r=>r.term+' · '+r.cohort===g);return <div key={g} className="rounded-xl bg-slate-50 p-4"><b>{g} · {rs[0].final?'Tổng điểm trò chơi cuối môn':'Điểm tích lũy'} +{fmt(rs.reduce((s,x)=>s+x.points,0))}</b>{rs.map(x=><p key={x.id}>Buổi {x.slot} · {x.title} · +{fmt(x.points)}</p>)}</div>})}
 </>}
 </div></section>
}
