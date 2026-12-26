"use client"
import React,{useEffect,useRef,useState} from 'react'
import * as T from 'three'

// Original animated reconstruction. No external requests or patient data.
export default function LawFilm({onDone}){
 const mount=useRef(null),callback=useRef(onDone)
 const [run,start]=useState(0),[clip,setClip]=useState(''),[text,caption]=useState(''),[fallback,fail]=useState(false)
 useEffect(()=>{callback.current=onDone},[onDone])
 useEffect(()=>{
 if(!run)return
 const host=mount.current
 let frame,url,rec,disposed=false
 const story=['22:10 · Quầy trực. Một nhân viên mở hồ sơ ca mô phỏng A17.','Nhân viên dùng điện thoại chụp màn hình có tên và chẩn đoán.','Người bệnh chưa đồng ý. Nhân viên chọn “Đăng công khai”.','Ảnh hồ sơ đã xuất hiện trên mạng xã hội. Hãy xác định sai phạm.']
 let renderer
 try{renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true})}catch{fail(true)}
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(39,16/9,.1,80)
 scene.background=new T.Color(0xdcecec)
 scene.add(new T.HemisphereLight(0xffffff,0xb1c4d2,2.1))
 const light=new T.DirectionalLight(0xfff6de,2.3);light.position.set(-4,7,4);scene.add(light)
 const canvas=document.createElement('canvas');canvas.width=960;canvas.height=540
 canvas.className='w-full rounded-2xl';host.replaceChildren(canvas)
 renderer?.setSize(960,540)
 const ctx=canvas.getContext('2d')
 function solid(parent,x,y,z,w,h,d,color,ball=false){
 const mesh=new T.Mesh(ball?new T.SphereGeometry(.5,30,20):new T.BoxGeometry(),new T.MeshStandardMaterial({color,roughness:.7}))
 mesh.position.set(x,y,z);mesh.scale.set(w,h,d);parent.add(mesh);return mesh
 }
 function panel(parent,x,y,z,w,h,lines,bg='#f5fbff',ink='#112e4e'){
 const cv=document.createElement('canvas');cv.width=768;cv.height=Math.round(768*h/w)
 const a=cv.getContext('2d');a.fillStyle=bg;a.fillRect(0,0,768,cv.height)
 a.fillStyle=ink;a.textAlign='center';a.font='bold '+Math.min(88,cv.height/(lines.length+1)*.63)+'px Arial'
 lines.forEach((l,i)=>a.fillText(l,384,cv.height*(i+.78)/lines.length,724))
 const map=new T.CanvasTexture(cv);map.colorSpace=T.SRGBColorSpace
 const mesh=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map}));mesh.position.set(x,y,z);parent.add(mesh);return mesh
 }
 const box=(...args)=>solid(scene,...args)
 box(0,0,0,22,.1,22,0x8baeb2);box(0,3,-3,20,6,.2,0xe3eff0)
 for(let j=-3;j<=3;j++)box(j*2,2.5,-2.86,.035,5,.04,0xa8cbd0)
 box(0,2.9,-2.75,13,.33,.08,0x00777d)
 panel(scene,0,4,-2.68,4,.64,['PHÒNG TRỰC   /   02'],'#084963','#ffffff')
 for(let j=0;j<4;j++){box(3.6,.45+j*.74,-2.15,1.7,.71,1,0xb6d9d5);box(3.6,.55+j*.74,-1.63,.51,.06,.09,0x315469)}
 box(0,1.12,0,6,.16,2,0xc4966b);box(0,.55,-.5,5.8,1,1,0x16666e)
 box(-.35,1.45,0,.16,.55,.16,0x20334a);box(-.35,1.24,0,1,.08,.6,0x20334a)
 box(-.35,2.22,0,2.36,1.4,.12,0x162635)
 panel(scene,-.35,2.22,.065,2.23,1.28,['HỒ SƠ A17','Họ tên: Ca giả định','Chẩn đoán: Viêm phổi'])
 box(-.4,1.24,.69,1.7,.065,.46,0x32465b)
 for(let j=0;j<12;j++)for(let k=0;k<3;k++)box(-1.16+j*.14,1.28,.55+k*.13,.115,.018,.1,0xdce7e9)
 const teal=0x007c88,skin=0xde9e71
 box(1.93,1.48,1.72,1.13,1.9,.78,teal,true)
 box(1.9,2.47,1.66,.38,.44,.37,skin,true)
 box(1.85,2.91,1.59,.84,1,.86,skin,true)
 box(1.92,3.13,1.68,.94,.83,.94,0x242333,true)
 box(1.49,2.9,1.39,.11,.12,.1,0x222222,true)
 box(1.47,2.78,1.32,.14,.15,.15,skin,true)
 const phone=new T.Group();scene.add(phone)
 solid(phone,0,0,0,.78,1.39,.09,0x10202b)
 const screens=[['CAMERA','A17','Chụp ảnh'],['ẢNH A17','Tên + bệnh','CÔNG KHAI','Đăng ngay'],['ĐÃ ĐĂNG','Hồ sơ A17','Công khai']].map((ls,i)=>panel(phone,0,0,.052,.7,1.27,ls,i===2?'#ad2434':'#03466c','#ffffff'))
 const arm=box(0,0,0,.3,1,.3,teal,true),fore=box(0,0,0,.21,1,.21,skin,true),hand=box(0,0,0,.28,.42,.26,skin,true)
 const up=new T.Vector3(0,1,0)
 function limb(m,a,b){m.position.lerpVectors(a,b,.5);m.scale.y=a.distanceTo(b)+.11;m.quaternion.setFromUnitVectors(up,b.clone().sub(a).normalize())}
 const frames=[]
 try{
 if(renderer&&window.MediaRecorder&&canvas.captureStream){
 const stream=canvas.captureStream(24);rec=new MediaRecorder(stream,{videoBitsPerSecond:2100000})
 rec.ondataavailable=e=>{if(e.data.size)frames.push(e.data)}
 rec.onstop=()=>{stream.getTracks().forEach(x=>x.stop());if(!disposed&&frames.length){url=URL.createObjectURL(new Blob(frames,{type:rec.mimeType}));setClip(url)}}
 rec.start()
 }
 }catch{rec=null}
 const begin=performance.now()
 function draw(now){
 const t=Math.min((now-begin)/1000,16),k=Math.min(3,Math.floor(t/4)),s=Math.max(0,Math.min(1,(t-2)/3)),v=s*s*(3-2*s)
 phone.position.set(.86-.68*v,1.1+1.04*v,1.23);phone.rotation.y=-.14
 screens.forEach((m,i)=>m.visible=i===(t<8?0:t<12?1:2))
 const a=new T.Vector3(1.55,2.1,1.77),b=new T.Vector3(1.2,1.25+.31*v,2),d=phone.position.clone().add(new T.Vector3(.38,-.23,.02))
 limb(arm,a,b);limb(fore,b,d);hand.position.copy(d)
 camera.position.set(-3.5+3.15*v,3.5-v,7.4-3.45*v);camera.lookAt(-.15,2.13,1.1)
 if(renderer){renderer.render(scene,camera);ctx.drawImage(renderer.domElement,0,0)}
 else{ctx.fillStyle='#083346';ctx.fillRect(0,0,960,540);ctx.fillStyle='white';ctx.font='bold 36px Arial';ctx.fillText(['QUẦY TRỰC','CHỤP HỒ SƠ A17','ĐĂNG CÔNG KHAI','ẢNH ĐÃ CHIA SẺ'][k],60,250)}
 if(t>6&&t<6.15){ctx.fillStyle='#ffffffaa';ctx.fillRect(0,0,960,540)}
 ctx.fillStyle='#06203dee';ctx.fillRect(0,451,960,89);ctx.fillStyle='white';ctx.font='bold 25px Arial';ctx.fillText(story[k],24,506,910)
 ctx.fillStyle='#40ddd1';ctx.fillRect(0,535,960*t/16,5);caption(story[k])
 if(t<16)frame=requestAnimationFrame(draw)
 else{if(rec?.state==='recording')rec.stop();callback.current()}
 }
 frame=requestAnimationFrame(draw)
 return ()=>{disposed=true;cancelAnimationFrame(frame);if(rec?.state==='recording')rec.stop();if(url)URL.revokeObjectURL(url)
 scene.traverse(m=>{m.geometry?.dispose();m.material?.map?.dispose();m.material?.dispose()});renderer?.dispose()}
 },[run])
 return <div className="mx-auto max-w-3xl space-y-2 rounded-2xl bg-slate-950 p-3 text-white">
 <p className="text-xs text-teal-200">BẢO VỆ PHÁP LUẬT · CA TRỰC 22:10 · 16 GIÂY</p>
 <div ref={mount} hidden={!!clip}/>
 {clip&&<video controls playsInline className="w-full" src={clip}/>}
 {fallback&&<p>Thiết bị dùng bản tình huống chữ.</p>}
 <p aria-live="polite">{text}</p>
 <button className="rounded-xl bg-teal-700 px-4 py-2" onClick={()=>{setClip('');start(x=>x+1)}}>{run?'Dựng lại cảnh':'▶ Xem tình huống 3D'}</button>
 </div>
}
