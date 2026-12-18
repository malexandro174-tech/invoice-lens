function saveFile(ext,body){
 const a=document.createElement('a');
 a.download='invoice-review.'+ext;
 a.href=URL.createObjectURL(new Blob([body],{type:ext==='json'?'application/json':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
 a.click();setTimeout(()=>URL.revokeObjectURL(a.href),15000)
}
function xlsx(data){
 const rows=[['Документ',data.file],['Стр.',...labels,'Проверка','Сверено','Исходная строка','Подсказка модели']];
 for(const r of data.items){
  const n=r.normalized;
  rows.push([r.page,r.raw.name,r.raw.unit,...['quantityMilli','priceKop','amountKop'].map((k,i)=>n[k]==null?r.raw[fields[i+2]]:n[k]/(i?100:1000)),r.issues.join('. ')||(r.reviewRequired?'Сверьте OCR':'Расчёт верен'),r.verified?'Да':'Нет',r.source,r.suggestion||''])
 }
 rows.push(['Итог исходный',data.originalTotal],['Итог после ввода',data.enteredTotal],['Сумма строк',data.sumKop==null?'—':data.sumKop/100],...data.globalIssues.map(s=>['Проверить',s]),...data.excluded.map(r=>['Исключено',r.source]));
 const ns='http://schemas.openxmlformats.org/',main=ns+'spreadsheetml/2006/main',rel=ns+'officeDocument/2006/relationships',pkg=ns+'package/2006/';
 const esc=x=>String(x).replace(/[\x00-\x08\x0b-\x1f\x0e-\x1f]/g,'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
 const files={};
 const add=(k,s)=>files[k]=fflate.strToU8('<?xml version="1.0" encoding="UTF-8"?>'+s);
 const link=(type,target)=>'<Relationships xmlns="'+pkg+'relationships"><Relationship Id="rId1" Type="'+rel+'/'+type+'" Target="'+target+'"/></Relationships>';
 add('[Content_Types].xml','<Types xmlns="'+pkg+'content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>');
 add('_rels/.rels',link('officeDocument','xl/workbook.xml'));
 add('xl/workbook.xml','<workbook xmlns="'+main+'" xmlns:r="'+rel+'"><sheets><sheet name="Проверка" sheetId="1" r:id="rId1"/></sheets></workbook>');
 add('xl/_rels/workbook.xml.rels',link('worksheet','worksheets/sheet1.xml'));
 add('xl/worksheets/sheet1.xml','<worksheet xmlns="'+main+'"><cols>'+[22,36,10,13,16,16,60,12,60,50].map((w,i)=>'<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+w+'" customWidth="1"/>').join('')+'</cols><sheetData>'+rows.map(row=>'<row>'+row.map(v=>typeof v==='number'?'<c><v>'+v+'</v></c>':'<c t="inlineStr"><is><t>'+esc(v)+'</t></is></c>').join('')+'</row>').join('')+'</sheetData></worksheet>');
 return fflate.zipSync(files)
}
