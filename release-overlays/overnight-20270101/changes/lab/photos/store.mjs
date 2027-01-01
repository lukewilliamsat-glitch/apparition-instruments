const MAX=12;
const decode=async blob=>{
 const url=URL.createObjectURL(blob),image=new Image();
 try{image.src=url;await image.decode();return image}
 finally{URL.revokeObjectURL(url)}
};
export const jpeg=async(canvas,quality=.88)=>new Promise((resolve,reject)=>canvas.toBlob(b=>b&&b.type==='image/jpeg'&&b.size?resolve(b):reject(Error('The image could not be exported.')),'image/jpeg',quality));
export async function photo(file){
 if(!file||file.size>18*1024*1024||file.size<12||!['image/jpeg','image/png','image/webp'].includes(file.type))throw Error('Choose a JPEG, PNG or WebP image up to 18 MB.');
 const head=new Uint8Array(await file.slice(0,12).arrayBuffer());
 const magic=String.fromCharCode(...head);
 if(!(head[0]===255&&head[1]===216&&head[2]===255||head[0]===137&&magic.slice(1,4)==='PNG'||magic.startsWith('RIFF')&&magic.endsWith('WEBP')))throw Error('The picture does not match a supported format.');
 const image=await decode(file).catch(()=>{throw Error('Cannot open this image. Try a smaller JPEG.')});
 const w=image.naturalWidth,h=image.naturalHeight;
 if(!w||!h||w*h>64000000)throw Error('Choose a picture up to 64 megapixels.');
 const canvas=document.createElement('canvas'),factor=Math.min(1,1440/Math.max(w,h));
 canvas.width=Math.max(1,Math.round(w*factor));canvas.height=Math.max(1,Math.round(h*factor));
 const ctx=canvas.getContext('2d',{alpha:false});
 ctx.fillStyle='#151615';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,0,0,canvas.width,canvas.height);
 const blob=await jpeg(canvas);
 if(blob.size>2500000)throw Error('Choose a smaller picture.');
 return blob
}
const image=b=>b instanceof Blob&&b.type==='image/jpeg'&&b.size>0&&b.size<=2500000;
export const valid=row=>row&&typeof row.id==='string'&&/^[a-f0-9-]{36}$/i.test(row.id)&&
 typeof row.title==='string'&&row.title.length<=68&&row.title.trim()!==''&&
 typeof row.day==='string'&&/^\d{4}-\d\d-\d\d$/.test(row.day)&&Number.isFinite(Date.parse(row.day))&&
 Array.isArray(row.images)&&row.images.length===2&&row.images.every(image)&&
 Array.isArray(row.marks)&&row.marks.length<=8&&row.marks.every(m=>m&&[0,1].includes(m.side)&&Number.isInteger(m.x)&&m.x>=0&&m.x<=100&&Number.isInteger(m.y)&&m.y>=0&&m.y<=100&&typeof m.note==='string'&&m.note.trim()!==''&&m.note.length<=84);
// Append-only snapshots. An open tab cannot overwrite another tab’s copy.
export async function local(op,row){
 if(!['add','list','remove','get'].includes(op)||op==='add'&&!valid(row))throw Error('Add two photos and name the comparison.');
 // WebKit can reject direct Blob writes to temporary IndexedDB stores.
 // Store the resized JPEG bytes and read only the label index to list pairs.
 const record=op==='add'?{...row,images:await Promise.all(row.images.map(v=>v.arrayBuffer()))}:null;
 const db=await new Promise((resolve,reject)=>{
  const r=indexedDB.open('apparition.photo-pairs.1',1);
  r.onupgradeneeded=()=>r.result.createObjectStore('pairs',{keyPath:'id'}).createIndex('labels',['day','title','id']);
  r.onsuccess=()=>resolve(r.result);
  r.onblocked=r.onerror=()=>reject(Error('Photo storage is unavailable. You can still compare and export.'))
 });
 try{
  return await new Promise((resolve,reject)=>{
   const t=db.transaction('pairs',['add','remove'].includes(op)?'readwrite':'readonly');
   const s=t.objectStore('pairs');
   let output,full=false;
   t.oncomplete=()=>resolve(output);
   t.onerror=t.onabort=()=>reject(Error(full?'Twelve pairs are saved. Remove an earlier copy before saving another.':'Storage failed. Check space or export the comparison.'));
   if(op==='add'){
    const total=s.count();total.onsuccess=()=>{
     if(total.result>=MAX){full=true;t.abort()}else s.add(record)
    };
   }else if(op==='remove')s.delete(row);
   else if(op==='list'){
    output=[];
    const r=s.index('labels').openKeyCursor(null,'prev');
    r.onsuccess=()=>{
     const cursor=r.result;
     if(!cursor)return;
     const [day,title,id]=cursor.key;
     if(typeof day==='string'&&/^\d{4}-\d\d-\d\d$/.test(day)&&typeof title==='string'&&typeof id==='string')output.push({id,title,day});
     cursor.continue()
    }
   }else{
    const r=s.get(row);
    r.onsuccess=()=>{
     const pair=r.result;
     if(!Array.isArray(pair?.images)||pair.images.length!==2||!pair.images.every(v=>v instanceof ArrayBuffer&&v.byteLength<=2500000))return;
     pair.images=pair.images.map(v=>new Blob([v],{type:'image/jpeg'}));
     if(valid(pair))output=pair
    }
   }
  })
 }finally{db.close()}
}
export async function sheet({images,title,marks,day}){
 const canvas=document.createElement('canvas');canvas.width=2048;canvas.height=1120+marks.length*54;
 const ctx=canvas.getContext('2d',{alpha:false});
 ctx.fillStyle='#141613';ctx.fillRect(0,0,canvas.width,canvas.height);
 ctx.fillStyle='#efc786';ctx.font='bold 25px system-ui';ctx.fillText('APPARITION INSTRUMENTS     /     WORKSHOP                                       '+day,52,52);
 ctx.font='bold 44px system-ui';ctx.fillStyle='#fff8ea';ctx.fillText(title,52,119,1936);
 for(const side of [0,1]){
  const img=await decode(images[side]),r=Math.min(956/img.width,820/img.height);
  const w=img.width*r,h=img.height*r,left=52+988*side;
  ctx.fillStyle='#efc786';ctx.font='bold 26px system-ui';ctx.fillText(side?'AFTER':'BEFORE',left,181);
  const x0=left+(956-w)/2,y0=212+(820-h)/2;
  ctx.fillStyle='#242723';ctx.fillRect(left,212,956,820);
  ctx.drawImage(img,x0,y0,w,h);
  marks.forEach((m,i)=>{
   if(m.side!==side)return;
   const x=x0+m.x*w/100,y=y0+m.y*h/100;
   ctx.fillStyle='#efc786';ctx.strokeStyle='#171917';ctx.lineWidth=3;ctx.beginPath();ctx.arc(x,y,20,0,Math.PI*2);ctx.fill();ctx.stroke();
   ctx.fillStyle='#111';ctx.font='bold 26px system-ui';ctx.textAlign='center';ctx.fillText(String(i+1),x,y+9);ctx.textAlign='left'
  })
 }
 marks.forEach((m,i)=>{
  ctx.font='bold 25px system-ui';ctx.fillStyle='#efc786';ctx.fillText((i+1)+' · '+(m.side?'After':'Before'),52,1090+54*i);
  ctx.fillStyle='#fbf2df';ctx.font='25px system-ui';ctx.fillText(m.note,235,1090+54*i,1750)
 });
 return jpeg(canvas,.92)
}
