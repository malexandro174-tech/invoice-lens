const http=require('node:http');
const {check}=require('./engine');
http.createServer(async(req,res)=>{
 res.setHeader('Content-Type','application/json; charset=utf-8');
 const send=(s,v)=>{res.writeHead(s);res.end(JSON.stringify(v))};
 if(req.method!=='POST'||req.url!=='/check')return send(404,{error:'POST /check'});
 if(req.headers.origin||req.headers['content-type']?.split(';')[0]!=='application/json')return send(415,{error:'Use local JSON client'});
 let data='';
 req.setEncoding('utf8');
 try{
  for await(const chunk of req){data+=chunk;if(data.length>1100000)return send(413,{error:'Too large'})}
  const {text,total}=JSON.parse(data);
  send(200,check(text,total));
 }catch(e){send(400,{error:e instanceof SyntaxError?'Invalid JSON':e.message})}
}).listen(8787,'127.0.0.1');
