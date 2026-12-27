"use client"
import {useRef,useState} from "react"
export default function CourseImport({done}:{done:()=>Promise<void>}){
 const [lines,set]=useState<Record<string,string>>({}),[busy,working]=useState(false),[show,toggle]=useState(false)
 const input=useRef<HTMLInputElement>(null)
 async function start(files:File[]){
 working(true);set({})
 const tasks=files.filter(f=>/^Chương [234] - Bài [1-5] - .+\.pptx$/i.test(f.name.normalize('NFC'))).sort((a,b)=>a.name.localeCompare(b.name,'vi'))
 if(!tasks.length)set({'Tệp':'Chọn bài thuộc chương 2, 3 hoặc 4.'})
 async function worker(){
 while(tasks.length){
 const f=tasks.shift()!,update=(msg:string)=>set(prev=>({...prev,[f.name]:msg}))
 try{
 const step=3*1024*1024,N=Math.ceil(f.size/step)
 if(!N||N>5)throw Error('Vượt giới hạn 15 MB')
 for(let trial=0;trial<3;trial++){
 const upload=crypto.randomUUID()
 try{
 for(let n=0;n<N;n++){
 update('Đang tải '+(n+1)+'/'+N+(trial?' · thử lại '+trial:''))
 const fd=new FormData()
 fd.set('pptxFile',f.slice(n*step,(n+1)*step),f.name)
 fd.set('courseImport','1');fd.set('uploadId',upload);fd.set('part',String(n));fd.set('fileSize',String(f.size))
 const res=await fetch('/api/lessons',{method:'POST',body:fd})
 const data=await res.json().catch(()=>({error:'Máy chủ trả về '+res.status}))
 if(!res.ok||data.error)throw Error(data.error||'Không xác nhận được')
 if(data.exists){update('Đã có · '+(data.count||'')+' trang');break}
 if(data.ok){update('Đã lưu · '+data.lesson.slideCount+' trang');break}
 if(n===N-1)throw Error('Chưa xác nhận')
 }
 break
 }catch(e){if(trial===2)throw e;await new Promise(r=>setTimeout(r,1500*(trial+1)))}
 }
 }catch(e){update('Lỗi · '+(e instanceof Error?e.message:'Kiểm tra lại'))}
 }
 }
 await Promise.all([worker(),worker()]);working(false);await done()
 }
 return <div><button type="button" className="btn-outline py-2 text-xs" onClick={()=>toggle(!show)}>Nhập nhiều bài PPTX</button>
 {show&&<div className="fixed inset-0 bg-slate-950/60 z-[5000] flex items-center justify-center p-4"><section className="w-full max-w-3xl bg-white p-6 rounded-2xl text-slate-900 max-h-[90vh] overflow-auto">
 <h3 className="font-bold text-lg">Nhập bài giảng từ Chương 2 đến Chương 4</h3>
 <p className="my-3">Chọn các tệp theo mẫu “Chương 2 - Bài 1 - Luật Hiến pháp.pptx”. Bỏ qua bài đã có. Công bố cho tất cả lớp để tự học, không cộng điểm chuyên cần.</p>
 <input type="file" multiple accept=".pptx" ref={input} disabled={busy} aria-label="Chọn các bài giảng PPTX"/>
 <div className="my-4 flex gap-4"><button type="button" className="btn-primary" disabled={busy} onClick={()=>void start(Array.from(input.current?.files||[]))}>{busy?'Đang nhập bài…':'Tải lên và công bố'}</button>
 <button type="button" onClick={()=>toggle(false)}>Đóng</button></div>
 <div aria-live="polite">{Object.entries(lines).map(([name,msg])=><p key={name} className="flex justify-between gap-3 text-sm py-2 border-t"><span>{name}</span><strong className="shrink-0">{msg}</strong></p>)}</div>
 </section></div>}</div>
}