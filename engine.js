"use strict";
const sample = `Наименование;Ед.;Количество;Цена;Сумма
Арматура А500С;кг;1;57 000;57 000
Цемент М500;мешок;20;420;8 400
Профиль 40×20;м;12;250;3 200
Грунтовка;шт;4;800;3 200
Грунтовка;шт;4;800;3 200`;
function extract(text){
 if(typeof text!=='string'||text.length>500000)throw Error('Нужен CSV или текст до 500 000 символов.');
 const rows=text.replace(/^\uFEFF/,'').split(/\r?\n/);
 const sep=rows[0].includes('\t')?'\t':';';
 const keys=['name','unit','quantity','price','amount'];
 if(rows[0].split(sep).map(x=>x.trim().toLowerCase()).join(';')!=='наименование;ед.;количество;цена;сумма')throw Error('Сверьте первую строку с шаблоном. Разделитель — точка с запятой или табуляция.');
 const items=[];
 rows.slice(1).forEach((line,i)=>{
  if(!line.trim())return;
  const parts=line.split(sep);
  if(parts.length!==5)throw Error('Строка '+(i+2)+': ожидается пять столбцов.');
  items.push({line:i+2,raw:Object.fromEntries(keys.map((k,j)=>[k,parts[j]]))});
 });
 if(!items.length||items.length>1000)throw Error('Вставьте от 1 до 1 000 позиций.');
 return items;
}
function fixed(x,n){
 const v=String(x).trim().replace(',','.');
 if(!/^(?:\d+|\d{1,3}(?:[ \u00A0\u202F]\d{3})+)(?:\.\d+)?$/.test(v))return null;
 const [a,b='']=v.replace(/\s/g,'').split('.');
 if(b.length>n)return null;
 const value=Number(a+b.padEnd(n,'0'));
 return Number.isSafeInteger(value)?value:null;
}
function normalize(raw){
 const unit=raw.unit.trim().toLowerCase().replace(/\.$/,'');
 return {name:raw.name.trim().replace(/\s+/g,' '),unit:({килограмм:'кг',тонна:'т',штука:'шт',метр:'м'})[unit]||unit,
 quantityMilli:fixed(raw.quantity,3),priceKop:fixed(raw.price,2),amountKop:fixed(raw.amount,2)};
}
const money=k=>(k/100).toLocaleString('ru-RU',{maximumFractionDigits:2})+' ₽';
function validate(items,total){
 const seen=new Map(),globalIssues=[];
 let sum=0, flagged=0;
 for(const row of items){
  const n=row.normalized, issues=row.issues=[];
  const q=n.quantityMilli,p=n.priceKop,a=n.amountKop;
  if(!n.name||!n.unit||!q||p===null||a===null)issues.push('Неполные данные или неверный формат числа');
  if(q&&p!==null&&a!==null){
   const expected=(BigInt(q)*BigInt(p)+500n)/1000n;
   if(expected!==BigInt(a))issues.push(expected>BigInt(Number.MAX_SAFE_INTEGER)?'Слишком большая сумма':'Расчёт даёт '+money(Number(expected))+' вместо '+money(a)+'. Разница '+money(Math.abs(Number(expected)-a)));
  }
  if(a===null||sum===null||!Number.isSafeInteger(sum+a))sum=null;else sum+=a;
  if(/арматур/i.test(n.name)&&n.unit==='кг'&&p>=100000)issues.push('Проверьте кг и тонны. Демо-порог для арматуры 1 000 ₽/кг');
  const key=JSON.stringify([n.name.toLowerCase(),n.unit,q,p,a]);
  if(seen.has(key))issues.push('Возможный повтор строки '+seen.get(key));else seen.set(key,row.line);
  if(issues.length)flagged++;
 }
 const declared=fixed(total,2);
 if(sum===null)globalIssues.push('Сумму строк рассчитать нельзя');
 if(declared===null)globalIssues.push('Укажите итог документа в рублях');
 else if(sum!==null&&sum!==declared)globalIssues.push('Итог отличается от суммы строк на '+money(Math.abs(sum-declared)));
 return {currency:'RUB',declaredKop:declared,sumKop:sum,flagged,globalIssues,items};
}
function check(text,total){
 const rows=extract(text).map(row=>({...row,normalized:normalize(row.raw)}));
 return validate(rows,total);
}
if(typeof module!=='undefined')module.exports={check,sample};
