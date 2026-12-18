'use strict';
const fields=['name','unit','quantity','price','amount'];
const units='шт|штук[аи]?|м[23²³]?|метр|кг|т|л|уп|компл|мешок|пара|рул|км|тонна|килограмм';
const num='(?:\\d{1,3}(?: \\d{3})+|\\d+)(?:[.,]\\d+)?';
const simple=new RegExp('^(.+?) ('+units+')\\.? ('+num+') ('+num+') ('+num+')$','i');
const reverse=new RegExp('^(.+?) ('+num+') ('+units+')\\.? ('+num+') ('+num+')$','i');
function group(words){
 const lines=[];
 for(const w of words.sort((a,b)=>a.y-b.y)){
  let line=lines.at(-1);
  if(!line||w.y-line.y>Math.max(line.h,w.h)*.55)lines.push(line={y:w.y,h:w.h,words:[]});
  line.words.push(w);
 }
 return lines.map(l=>{
  l.words.sort((a,b)=>a.x-b.x);
  l.text=l.words.map(w=>w.t).join(' ').replace(/\s+/g,' ').trim();
  l.conf=Math.min(...l.words.map(w=>w.c));
  return l;
 });
}
function parse(lines,page){
 let rows=[],total='',header=null,skipped=[],done=false;
 for(const l of lines){
  const s=l.text.replace(/[|]+/g,' ').replace(/\s+/g,' ').trim();
  if(!s)continue;
  if(/^(итого|всего к оплате|к оплате)/i.test(s)){
   const m=s.match(/(\d[\d ]*(?:[.,]\d{1,2})?)\s*(?:₽|руб\.?|р\.?)?$/i);
   if(m&&!/ндс/i.test(s))total=m[1].trim();
   done=true;continue;
  }
  if(/цен/i.test(s)&&/сумм|стоим/i.test(s)){
   done=false;
   header=l.words.map(w=>({x:w.x,k:/наим|товар|описан/i.test(w.t)?'name':/^ед/i.test(w.t)?'unit':/^кол/i.test(w.t)?'quantity':/цен/i.test(w.t)?'price':/сумм|стоим/i.test(w.t)?'amount':null})).filter(w=>w.k);
   continue;
  }
  if(done)continue;
  if(!s.match(/\d/)){if(header)skipped.push(s);continue}
  let a=s.match(simple),b=s.match(reverse),raw;
  if((a||b)&&!(header?.length===5&&/\d+ \d{3} \d+ \d+/.test(s))){
   const [,n,x,y,p,v]=a||b;
   raw={name:n,unit:a?x:y,quantity:a?y:x,price:p,amount:v};
  }else if(header&&new Set(header.map(w=>w.k)).size===5&&l.words.length>=3){
   raw=Object.fromEntries(fields.map(k=>[k,'']));
   for(const w of l.words){
    const k=header.reduce((acc,h)=>w.x>=h.x-l.h*1.1?h.k:acc,'name');
    raw[k]=(raw[k]+' '+w.t).trim();
   }
  }else{if(header||/\d+\s+\d+/.test(s))skipped.push(s);continue}
  rows.push({raw,page,y:l.y,h:l.h,source:l.text,confidence:l.conf,original:{...raw},verified:false});
 }
 return {rows,total,skipped};
}
function canvas(w,h){
 const c=document.createElement('canvas');c.width=Math.round(w);c.height=Math.round(h);
 return c;
}
// Pick a small rotation that concentrates dark pixels into horizontal bands.
function straighten(src){
 const k=Math.min(1,820/Math.max(src.width,src.height));
 const thumb=canvas(src.width*k,src.height*k),g=thumb.getContext('2d');
 g.drawImage(src,0,0,thumb.width,thumb.height);
 const {width:w,height:h}=thumb,d=g.getImageData(0,0,w,h).data,xx=[],yy=[];
 for(let i=0;i<w*h;i++)if(d[i*4]+d[i*4+1]+d[i*4+2]<450){xx.push(i%w);yy.push(Math.floor(i/w))}
 if(xx.length<150||xx.length>w*h*.25)return [src,0];
 function score(deg){
  const slope=Math.tan(deg*Math.PI/180),hist=new Int32Array(h+200);
  for(let i=0;i<xx.length;i++)hist[Math.round(yy[i]+100+slope*xx[i])]++;
  let sum=0;
  for(let i=1;i<hist.length;i++)sum+=(hist[i]-hist[i-1])**2;
  return sum
 }
 let best=score(0),base=best,angle=0;
 for(let j=-25;j<=25;j++){let s=score(j/5);if(s>best){best=s;angle=j/5}}
 if(Math.abs(angle)<.4||best<1.28*base)return [src,0];
 const rad=angle*Math.PI/180,si=Math.abs(Math.sin(rad)),co=Math.cos(rad);
 const dest=canvas(src.width*co+src.height*si,src.height*co+src.width*si);
 const ctx=dest.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,dest.width,dest.height);
 ctx.translate(dest.width/2,dest.height/2);ctx.rotate(rad);ctx.drawImage(src,-src.width/2,-src.height/2);
 return [dest,angle]
}
async function readDocument(file,status,force=false){
 if(file.size>20*1024*1024)throw Error('Файл больше 20 МБ');
 let pdf,worker,pages=[],rows=[],total='',warnings=[],pixels=0;
 try{
 if(/\.pdf$/i.test(file.name)){
  const lib=await import('./vendor/pdf.min.mjs');
  lib.GlobalWorkerOptions.workerSrc=new URL('vendor/pdf.worker.min.mjs',location.href).href;
  pdf=await lib.getDocument({data:await file.arrayBuffer(),isEvalSupported:false,disableFontFace:false,maxImageSize:20000000}).promise;
  if(pdf.numPages>10)throw Error('Разделите PDF на части до 10 страниц');
 }
 const count=pdf?.numPages||1;
 for(let i=0;i<count;i++){
  status('Страница '+(i+1)+' из '+count+' · Чтение документа');
  let c,angle=0,words=[],mode='Текст PDF';
  if(pdf){
   const p=await pdf.getPage(i+1),base=p.getViewport({scale:1});
   const view=p.getViewport({scale:Math.min(1900/base.width,2600/base.height)});
   c=canvas(view.width,view.height);
   await p.render({canvasContext:c.getContext('2d'),viewport:view}).promise;
   if(!force&&!view.rotation)for(const v of (await p.getTextContent()).items){
    if(!v.str?.trim())continue;
    const [x,y]=view.convertToViewportPoint(v.transform[4],v.transform[5]),h=v.height*view.scale;
    words.push({x,y:y-h*.36,h,t:v.str.trim(),c:100});
   }
  }else{
   if(!/\.(png|jpe?g|webp)$/i.test(file.name))throw Error('Выберите PDF, PNG, JPG или WEBP');
   const img=await createImageBitmap(file);
   const f=Math.min(1900/img.width,2600/img.height,2);
   c=canvas(img.width*f,img.height*f);
   const ctx=c.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);
   ctx.drawImage(img,0,0,c.width,c.height);img.close();
  }
  pixels+=c.width*c.height;
  if(pixels>40000000)throw Error('Разделите большой документ на части');
  let lines=group(words),data=parse(lines,i);
  if(!data.rows.length){
   mode='OCR';[c,angle]=straighten(c);
   status('Страница '+(i+1)+' из '+count+' · Распознавание текста');
   const path=new URL('vendor/',location.href).href;
   worker??=await Tesseract.createWorker('rus',1,{workerPath:path+'worker.min.js',corePath:path+'tesseract-core-lstm.wasm.js',langPath:path.slice(0,-1),workerBlobURL:false,cacheMethod:'none'});
   await worker.setParameters({tessedit_pageseg_mode:'6'});
   const clean=canvas(c.width,c.height),ctx=clean.getContext('2d');
   ctx.filter='grayscale(1) contrast(1.18)';ctx.drawImage(c,0,0);
   const result=await worker.recognize(clean,{}, {blocks:true});
   words=[];
   for(const block of result.data.blocks||[])for(const par of block.paragraphs)for(const line of par.lines)for(const w of line.words){
    const {x0,y0,y1}=w.bbox;
    words.push({x:x0,y:(y0+y1)/2,h:y1-y0,t:w.text,c:Math.round(w.confidence)});
   }
   lines=group(words);data=parse(lines,i);
  }
  if(!data.rows.length)warnings.push('Стр. '+(i+1)+'. Позиции не найдены. Проверьте оригинал.');
  for(const s of data.skipped)warnings.push('Стр. '+(i+1)+'. Проверьте пропущенную строку «'+s+'»');
  if(data.total)total=data.total;
  pages.push({c,mode,lines,angle});rows.push(...data.rows);
 }
 if(rows.length>1000)throw Error('Более 1000 позиций. Разделите документ.');
 return {pages,rows,total,warnings};
 }finally{if(worker)await worker.terminate();if(pdf)await pdf.destroy()}
}
if(typeof module!=='undefined')module.exports={parse};
