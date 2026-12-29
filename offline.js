'use strict';
function initial(){
 return {originals:true,materials:structuredClone(courses),current:courses[0].id,cards:[],events:[],marks:{},notes:{},records:{},times:{},goal:15,progress:{},known:[]};
}
const blobs=new Map();
const mediaURL=k=>courses.some(m=>m.src===k)?k:blobs.get(k)||'';
const database=new Promise((resolve,reject)=>{
 const req=indexedDB.open('echolearn.pages.v1',1);
 req.onupgradeneeded=()=>req.result.createObjectStore('files');
 req.onsuccess=()=>resolve(req.result);
 req.onerror=()=>reject(req.error);
});
async function transaction(fn){
 const db=await database;
 return new Promise((resolve,reject)=>{
   const tx=db.transaction('files','readwrite');
   const store=tx.objectStore('files');
   let result,err;
   const get=store.get('state');
   get.onsuccess=()=>{
     try{result=fn(store,get.result||{rev:0,state:initial()})}
     catch(e){err=e;tx.abort()}
   };
   tx.oncomplete=()=>resolve(result);
   tx.onabort=()=>reject(err||tx.error);
 });
}
async function api(url,d){
 if(url==='state')return transaction((store,old)=>{
   if(!d){
     const state=old.state;
     if(!state.originals){
       const demo=state.materials.find(m=>m.src==='speech');
       if(demo){
         demo.src='';
         demo.title+='（旧版文本）';
         delete demo.episode;
         if(state.current===demo.id) state.current=courses[0].id;
       }
       state.materials.unshift(...courses.filter(m=>!state.materials.some(v=>v.id===m.id)));
       state.originals=true;
       old.rev++;
       store.put(old,'state');
     }
     const req=store.openCursor();
     req.onsuccess=()=>{
       const c=req.result;if(!c)return;
       if(c.value instanceof Blob) blobs.set(c.key,URL.createObjectURL(c.value));
       c.continue();
     };
     return old;
   }
   if(d.rev!==old.rev)throw Error('其他窗口已更新，请刷新后继续');
   const next={rev:d.rev+1,state:d.state};store.put(next,'state');return next;
 });
 if(url==='record'){
   const file=crypto.randomUUID();
   await transaction(s=>s.put(d,file));blobs.set(file,URL.createObjectURL(d));return {file};
 }
 if(url==='remove'){
   if(blobs.has(d.file)){
     await transaction(s=>s.delete(d.file));URL.revokeObjectURL(blobs.get(d.file));blobs.delete(d.file);
   }
   return {};
 }
 if(url==='wave'){
   if(decodedFile!==d.file){
     decodedFile=d.file;
     decoded=fetch(mediaURL(d.file)).then(r=>r.arrayBuffer()).then(b=>new OfflineAudioContext(1,1,12000).decodeAudioData(b));
   }
   const buf=await decoded, channel=buf.getChannelData(0), step=(d.b-d.a)*buf.sampleRate/100;
   return Array.from({length:100},(_,i)=>{
     let peak=0;
     for(let j=0;j<step;j+=4)peak=Math.max(peak,Math.abs(channel[Math.floor(d.a*buf.sampleRate+i*step+j)]||0));
     return Math.min(100,8+peak*110);
   });
 }
 if(url==='assist'){
   const l=allLines().find(x=>x.en===d.data.sentence);
   const meaning=l?.key && norm(l.key)===norm(d.data.selected)?l.meaning:'未收录该词，可先标记';
   return {meaning,reply:'离线参考 · '+[l?.zh,l?.usage].filter(Boolean).join('　')};
 }
 throw Error('此功能需使用 Mac 版');
}
let decodedFile,decoded;
function showImport(){
 dialog('导入原声课程','<p>选择 EchoLearn 的 .echo 课程包。音频和学习记录保存在此浏览器，清除网站数据前请保留原文件。</p><input type="file" id="pack" accept=".echo">'+btn('doImport','导入课程','primary full'));
}
async function doImport(){
 const file=$('#pack').files[0];if(!file)return toast('请先选择课程包');
 const button=$('[data-do="doImport"]');button.disabled=true;
 try{
   const pack=JSON.parse(await file.text()), files=new Map(), list=[];
   if(!Array.isArray(pack)||!pack.length)throw Error('课程包为空');
   for(const m of pack){
     if(!/^[a-z0-9]{1,48}$/.test(m.id)||typeof m.title!=='string'||!Array.isArray(m.lines)||!m.lines.length||!(Number(m.duration)>0))throw Error('格式不正确');
     if([...S.materials,...list].some(x=>x.id===m.id))continue;
     const src=crypto.randomUUID(), raw=Uint8Array.from(atob(m.audio),c=>c.charCodeAt(0));
     files.set(src,new Blob([raw],{type:'audio/mp4'}));
     const lines=m.lines.map(l=>{
       if(typeof l.en!=='string'||!Number.isFinite(l.a)||!Number.isFinite(l.b)||l.b<=l.a)throw Error('字幕格式不正确');
       const row={a:l.a,b:l.b,times:Array.isArray(l.times)?l.times.map(Number):[]};
       for(const k of ['en','zh','key','meaning','scene','listen','usage','example','task','q'])row[k]=String(l[k]||'');
       if(Array.isArray(l.choices)&&l.choices.length===3)row.choices=l.choices.map(String);
       return row;
     });
     list.push({id:m.id,title:m.title,tag:String(m.tag||'个人素材'),topic:String(m.topic||''),episode:Number(m.episode)||1,url:String(m.url||''),src,duration:Number(m.duration),lines});
   }
   if(!list.length)return toast('课程已导入');
   await saveQ;
   await transaction((s,old)=>{
     if(old.rev!==rev)throw Error('请刷新后重试');
     files.forEach((blob,key)=>s.put(blob,key));
     s.put({rev:rev+1,state:{...S,current:list[0].id,materials:[...list,...S.materials]}},'state');
   });
   location.reload();
 }catch(e){toast('导入失败 · '+e.message)}finally{button.disabled=false}
}
if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js');
