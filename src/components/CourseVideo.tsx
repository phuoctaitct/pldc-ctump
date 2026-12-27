"use client"
import {useState,useEffect,useRef} from 'react'
const path=(id:string)=>'/api/course-video?id='+encodeURIComponent(id)
async function info(id:string){
 const r=await fetch(path(id)+'&info=1',{cache:'no-store'})
 if(!r.ok)throw Error('Không thể kiểm tra video.')
 return r.json()
}
export function CourseVideo({id}:{id:string}){
 const [ready,set]=useState(false),[stats,describe]=useState('')
 useEffect(()=>{if(/^pldc-pptx-2-[23]$/.test(id))void info(id).then(x=>{set(x.ready);if(x.used)describe('Cơ sở dữ liệu '+x.used+' MiB · Ngưỡng dự phòng '+x.ceiling+' MiB')}).catch(()=>{})},[id])
 return <>{stats&&<small>{stats}</small>}{ready?<details className="p-4 mb-4 bg-blue-50 rounded-xl"><summary className="cursor-pointer font-bold text-blue-900">Xem video bài giảng</summary><video className="w-full max-h-[65vh] bg-black mt-3" playsInline controls preload="none" src={path(id)}/></details>:null}</>
}
export function VideoImport(){
 const [show,toggle]=useState(false),[busy,working]=useState(false),[msg,set]=useState<Record<string,string>>({})
 const input=useRef<HTMLInputElement>(null)
 async function start(files:File[]){
 working(true)
 for(const f of files){
 const update=(s:string)=>set(old=>({...old,[f.name]:s}))
 const match=f.name.match(/Chuong 2 - Bai ([23]) - Luat (Dan su|Hinh su)\.mp4$/i)
 if(!match||f.size>75*1024*1024){update('Bỏ qua');continue}
 const id='pldc-pptx-2-'+match[1]
 try{
 update('Đang kiểm tra')
 const data=await info(id)
 if(data.ready){update('Đã có');continue}
 const tag=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await f.arrayBuffer())),n=>n.toString(16).padStart(2,'0')).join('')
 if(data.tag&&data.tag!==tag)throw Error('Đã có tệp khác')
 const step=2*1024*1024,N=Math.ceil(f.size/step)
 for(let i=0;i<N;i++){
 if(data.parts.includes(i))continue
 for(let n=0;n<4;n++){
 update('Phần '+(i+1)+'/'+N+(n?' · thử lại '+n:''))
 try{
 const res=await fetch(path(id)+'&tag='+tag+'&size='+f.size+'&part='+i,{method:'POST',headers:{'Content-Type':'video/mp4'},body:f.slice(i*step,(i+1)*step)})
 if(!res.ok){const error=(await res.json()).error;if(res.status===507){update(error);working(false);return}throw Error(error)}
 break
 }catch(e){if(n===3)throw e;await new Promise(r=>setTimeout(r,1000))}
 }
 }
 update((await info(id)).ready?'Đã lưu đủ video':'Chưa đủ phần. Chọn lại để tiếp tục.')
 }catch(e){update(e instanceof Error?e.message:'Chưa hoàn tất')}
 }
 working(false)
 }
 return <div><button type="button" className="btn-outline py-2 text-xs" onClick={()=>toggle(!show)}>Video bổ trợ Chương 2</button>
 {show&&<div className="fixed inset-0 z-[5000] grid place-items-center bg-black/60 p-4"><section className="bg-white rounded-xl p-5 max-w-2xl max-h-[90vh] overflow-auto space-y-4 text-slate-900">
 <h3 className="font-bold">Gắn video Luật Dân sự và Luật Hình sự vào bài trình chiếu</h3>
 <input type="file" accept=".mp4" multiple aria-label="Chọn video bài giảng" ref={input} disabled={busy}/>
 <div><button type="button" className="btn-primary mr-4" disabled={busy} onClick={()=>void start(Array.from(input.current?.files||[]))}>Gắn video vào bài học</button><button type="button" onClick={()=>toggle(false)}>Đóng</button></div>
 {Object.entries(msg).map(([k,v])=><p key={k}>{k} · {v}</p>)}
 {[2,3].map(n=><div key={n}>Bài {n}<CourseVideo key={n+String(busy)} id={'pldc-pptx-2-'+n}/></div>)}
 </section></div>}</div>
}