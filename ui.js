const $=id=>document.getElementById(id);
let report;
function clear(){
 report=null;$('save').disabled=true;$('err').textContent='';
 $('results').textContent='Данные изменены. Запустите проверку.';
}
function el(parent,tag,text,cls){
 const n=document.createElement(tag);n.textContent=text;if(cls)n.className=cls;parent.append(n);return n;
}
function run(){
 clear();
 try{report=check($('src').value,$('total').value)}
 catch(e){$('err').textContent=e.message;$('results').textContent='Проверьте формат данных.';return}
 $('save').disabled=false;
 const box=$('results');box.replaceChildren();
 const s=el(box,'div','','stats');
 el(el(s,'div','Сумма строк'),'b',report.sumKop===null?'—':money(report.sumKop));
 el(el(s,'div','Проверить вручную'),'b',report.flagged+' из '+report.items.length);
 for(const issue of report.globalIssues)el(box,'div',issue,'issue');
 if(!report.globalIssues.length)el(box,'p','Итог документа сходится с суммой строк.');
 for(const r of report.items){
  const d=el(box,'details',''), head=el(d,'summary',r.line+' · '+(r.raw.name||'Без названия'));
  el(head,'span',r.normalized.amountKop===null?'—':money(r.normalized.amountKop));
  el(d,'pre',JSON.stringify({raw:r.raw,normalized:r.normalized},null,2));
  for(const issue of r.issues)el(box,'div',issue,'issue');
 }
}
function reset(){$('src').value=sample;$('total').value='75 000';run()}
$('run').onclick=()=>{run();if(report&&innerWidth<790)$('results').scrollIntoView()};
$('reset').onclick=reset;
$('src').oninput=$('total').oninput=clear;
$('file').onchange=async e=>{
 const f=e.target.files[0];if(!f)return;
 clear();$('src').value='';$('total').value='';e.target.value='';
 try{if(f.size>1500000)throw Error();$('src').value=new TextDecoder('utf-8',{fatal:true}).decode(await f.arrayBuffer())}
 catch{$('err').textContent='Проверьте кодировку UTF-8 и размер до 1,5 МБ.'}
};
$('save').onclick=()=>{
 if(!report)return;
 const a=document.createElement('a');
 a.href=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}));
 a.download='invoice-check.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
};
reset();
