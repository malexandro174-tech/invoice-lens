'use strict';
const $=id=>document.getElementById(id);
const labels=['Наименование','Ед.','Кол-во','Цена','Сумма'];
let doc,selected=-1,page=0,loading=false,asking=false;
const local=location.origin==='http://127.0.0.1:8765';
if(local)fetch('/models').then(r=>r.json()).then(ms=>{
 for(const m of ms)$('model').add(new Option(m,m));
 $('env').textContent=ms.length?'Ollama подключена':'OCR работает без Qwen';
 if(ms.length&&doc)draw();
}).catch(()=>{});
function screen(id){
 for(const x of ['busy','start','review'])$(x).hidden=id!==x;
 $('again').hidden=id!=='review';
 $('error').textContent='';
}
async function openDoc(file){
 if(loading||!file)return;
 loading=true;screen('busy');doc=null;selected=-1;page=0;
 $('details').open=false;
 const start=performance.now();
 try{
  doc=await readDocument(file,s=>$('step').textContent=s,$('force').checked);
  doc.name=file.name;doc.originalTotal=doc.total;doc.removed=[];
  doc.seconds=+((performance.now()-start)/1000).toFixed(2);
  $('filename').textContent=doc.name;
  $('timing').textContent=doc.pages.map(p=>p.mode+(p.angle?" ("+p.angle+"°)":"")).join(', ')+' · '+doc.seconds+' с';
  $('total').value=doc.total;
  $('page').replaceChildren(...doc.pages.map((p,i)=>new Option('Стр. '+(i+1)+' / '+doc.pages.length+' · '+p.mode,i)));
  screen('review');select(doc.rows.length?0:-1);
 }catch(e){screen('start');$('error').textContent='Не удалось прочитать документ. '+e.message}
 finally{loading=false;$('file').value=''}
}
$('pick').onclick=()=>$('file').click();
$('file').onchange=e=>openDoc(e.target.files[0]);
$('drop').ondragover=e=>e.preventDefault();
$('drop').ondrop=e=>{e.preventDefault();openDoc(e.dataTransfer.files[0])};
for(const ext of ['pdf','png'])$(ext).onclick=async()=>{
 const n='sample.'+ext;
 try{const r=await fetch(n);if(!r.ok)throw Error();openDoc(new File([await r.blob()],n))}
 catch{$('error').textContent='Пример недоступен. Откройте страницу через Start.cmd или GitHub Pages.'}
};
$('again').onclick=()=>{doc=null;screen('start');$('view').width=$('strip').width=1;$('text').textContent='';$('list').replaceChildren();$('answer').textContent='';$('edit').replaceChildren()};
$('page').onchange=()=>{page=+$('page').value;select(doc.rows.findIndex(r=>r.page===page))};
$('total').oninput=()=>{doc.total=$('total').value;report()};
$('add').onclick=()=>{
 doc.rows.push({page,raw:Object.fromEntries(fields.map(k=>[k,''])),source:'Ручной ввод',original:null,verified:false});
 select(doc.rows.length-1);$('list').scrollTop=$('list').scrollHeight;
};
$('remove').onclick=()=>{
 if(!confirm('Исключить строку из расчёта? Исходная запись останется в JSON.'))return;
 doc.removed.push(doc.rows.splice(selected,1)[0]);select(doc.rows.length?0:-1)
};
$('confirmed').onchange=()=>{doc.rows[selected].verified=$('confirmed').checked;report()};
function select(i){
 selected=i;const r=doc.rows[i];
 $('focus').hidden=!r;
 if(r){
  page=r.page;$('confirmed').checked=r.verified;
  $('heading').textContent='Строка '+(i+1)+' · '+(r.original?'Фрагмент оригинала':'Ручной ввод');
  $('edit').replaceChildren(...fields.map((k,j)=>{
   const label=document.createElement('label'),input=document.createElement('input');
   label.textContent=labels[j];input.value=r.raw[k];input.id='field-'+k;
   input.oninput=()=>{r.raw[k]=input.value;r.verified=$('confirmed').checked=false;report()};
   label.append(input);return label;
  }));
 }
 draw();report()
}
function draw(){
 const r=doc.rows[selected],p=doc.pages[page],c=p.c,v=$('view');
 $('page').value=page;$('text').textContent=p.lines.map(l=>l.text).join('\n')||'Текст не найден';
 v.width=c.width;v.height=c.height;
 const ctx=v.getContext('2d');ctx.drawImage(c,0,0);
 $('strip').hidden=!r?.original;
 $('ai').hidden=!r?.original||!$('model').length;
 $('answer').textContent=r?.suggestion||'Для сверки в локальную модель попадёт только выбранный фрагмент.';
 if(r?.original){
  const h=Math.max(30,Math.round(r.h*1.84)),y=Math.max(0,Math.round(r.y-h/2));
  const strip=$('strip');strip.width=c.width;strip.height=h;
  strip.getContext('2d').drawImage(c,0,-y);
  ctx.fillStyle='rgba(255,185,25,.23)';ctx.fillRect(0,y,c.width,h);
  ctx.strokeStyle='#dd8700';ctx.lineWidth=4;ctx.strokeRect(2,y,c.width-4,h);
  $('paper').scrollTop=y/c.height*v.clientHeight-$('paper').clientHeight/2;
 }
}
function report(){
 const items=doc.rows.map((r,i)=>({...r,line:i+1,page:r.page+1,normalized:normalize(r.raw)}));
 const data=validate(items,doc.total);
 data.globalIssues.push(...doc.warnings);
 if(!items.length)data.globalIssues.push('Нет позиций для проверки');
 const list=$('list'),pos=list.scrollTop;
 list.replaceChildren();
 function line(values,cls,index){
  const el=document.createElement(index==null?'div':'button');el.className='line '+cls;
  for(const t of values){const s=document.createElement('span');s.textContent=t;el.append(s)}
  if(index!=null)el.onclick=()=>select(index);
  list.append(el)
 }
 line(labels,'');
 for(const [i,r] of items.entries()){
  r.reviewRequired=!r.verified&&doc.pages[r.page-1].mode==='OCR';
  const a=fields.map(k=>r.raw[k]||'—');
  a[0]=(r.issues.length?'!  ':r.verified?'✓  ':r.reviewRequired?'?  ':'')+a[0];
  line(a,(r.issues.length?'bad ':'')+(selected===i?'active':''),i);
  if(i===selected){
   $('issue').className=r.issues.length?'bad':'';
   $('issue').textContent=r.issues.join('. ')||(r.reviewRequired?'Сверьте распознанный текст с оригиналом.':'Арифметика строки верна.');
  }
 }
 list.scrollTop=pos;
 $('sum').textContent='Сумма строк '+(data.sumKop===null?'—':money(data.sumKop));
 $('warn').textContent=data.globalIssues.join(' · ');
 return {...data,file:doc.name,originalTotal:doc.originalTotal,enteredTotal:doc.total,seconds:doc.seconds,excluded:doc.removed.map(r=>({...r,page:r.page+1})),pages:doc.pages.map(p=>({rotation:p.angle,method:p.mode,width:p.c.width,height:p.c.height,lines:p.lines}))}
}
$('ask').onclick=async()=>{
 if(asking)return;
 const r=doc.rows[selected];asking=$('ask').disabled=true;
 $('answer').textContent='Qwen читает фрагмент…';
 try{
  const response=await fetch('/read',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({model:$('model').value,image:$('strip').toDataURL().split(',')[1]})});
  if(!response.ok)throw Error();
  const a=await response.json();
  r.suggestion=a.model+' · '+a.seconds+' с · '+a.text;
 }catch{r.suggestion='Ответ не получен. Проверьте Ollama и наличие модели.'}
 finally{asking=$('ask').disabled=false;if(doc?.rows[selected]===r)$('answer').textContent=r.suggestion}
};
$('excel').onclick=()=>saveFile('xlsx',xlsx(report()));
$('json').onclick=()=>saveFile('json',JSON.stringify(report(),null,2));
