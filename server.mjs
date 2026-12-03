import { createServer as httpServer } from 'node:http';
import { readFile, stat, realpath } from 'node:fs/promises';
import { resolve, dirname, extname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
const project=dirname(fileURLToPath(import.meta.url));
const origin='https://agenciazeroumdigital.com.br';
const protocol='2025-06-18';
const info={name:'zeroum-digital-public',title:'ZeroUm Digital — informações públicas',version:'1.1.0'};
const capabilities={tools:{listChanged:false},resources:{subscribe:false,listChanged:false}};
const empty={type:'object',properties:{},additionalProperties:false};
export const toolDefinitions=[
 {name:'get_business_info',description:'Read public ZeroUm Digital identity, contact and business hours. No contact is sent.',inputSchema:empty,annotations:{readOnlyHint:true,destructiveHint:false,idempotentHint:true,openWorldHint:false}},
 {name:'list_services',description:'List services and advertised conditions. Optionally filter by an exact service id. No quote or booking is created.',inputSchema:{type:'object',properties:{service_id:{type:'string',maxLength:100}},additionalProperties:false},annotations:{readOnlyHint:true,destructiveHint:false,idempotentHint:true,openWorldHint:false}}
];
export function wantsMarkdown(header=''){
 const entries=header.toLowerCase().split(',').map(item=>{const [type,...params]=item.trim().split(';');const qparam=params.map(s=>s.trim()).find(s=>s.startsWith('q='));const q=qparam?Number(qparam.slice(2)):1;return {type,q:Number.isFinite(q)&&q>=0&&q<=1?q:0};});
 const md=entries.find(e=>e.type==='text/markdown')?.q??0;
 const html=entries.find(e=>e.type==='text/html')?.q??0;
 return md>0&&md>=html;
}
function acceptsMedia(header,type){return header.split(',').some(entry=>{const [media,...params]=entry.trim().toLowerCase().split(';');const q=params.map(s=>s.trim()).find(s=>s.startsWith('q='));return media===type&&(!q||(Number(q.slice(2))>0&&Number(q.slice(2))<=1));});}
const typeFor=path=>({'.html':'text/html; charset=utf-8','.md':'text/markdown; charset=utf-8','.txt':'text/plain; charset=utf-8','.xml':'application/xml; charset=utf-8','.json':'application/json; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg','.svg':'image/svg+xml'})[extname(path)]||'application/octet-stream';
function argumentsValid(value,allowed){return value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).every(k=>allowed.includes(k));}
export function createSiteServer({root=resolve(project,'dist'),limit=120}={}){
 const buckets=new Map();
 let publicDataPromise;
 const data=()=>publicDataPromise??=readFile(resolve(root,'agent-data.json'),'utf8').then(JSON.parse).catch(error=>{publicDataPromise=null;throw error;});
 const serverCard={
  version:'1.0',name:info.name,serverInfo:info,protocolVersion:protocol,description:'Public, read-only agency information and service catalogue.',
  transport:{type:'streamable-http',endpoint:origin+'/mcp'},endpoint:origin+'/mcp',capabilities,
  authentication:{required:false},tools:toolDefinitions,resources:[{uri:origin+'/index.md',name:'agency-summary',mimeType:'text/markdown'}]
 };
 const currentCard={$schema:'https://static.modelcontextprotocol.io/schemas/v1/server-card.schema.json',name:'zeroum-digital/public',version:info.version,description:serverCard.description,websiteUrl:origin+'/',remotes:[{type:'streamable-http',url:origin+'/mcp',supportedProtocolVersions:[protocol]}]};
 return httpServer(async(req,res)=>{
  function send(status,body='',type='text/plain; charset=utf-8',headers={}){
   const buffer=Buffer.from(typeof body==='string'?body:JSON.stringify(body));
   res.writeHead(status,{'Content-Type':type,'X-Content-Type-Options':'nosniff','Referrer-Policy':'strict-origin-when-cross-origin','Content-Length':buffer.length,...headers});
   res.end(req.method==='HEAD'?undefined:buffer);
  }
  const json=(status,body,headers={})=>send(status,body,'application/json; charset=utf-8',headers);
  try{
   let pathname;
   try{pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);}catch{return send(400,'Invalid URL');}
   if(pathname.includes('\0')||pathname.includes('\\'))return send(400,'Invalid path');
   if(pathname==='/mcp'){
    res.setHeader('Cache-Control','no-store');
    // No browser origins other than the real site; origin-less MCP clients may read public data.
    if(req.headers.origin&&req.headers.origin!==origin)return send(403,'Origin not allowed');
    if(req.method!=='POST')return send(405,'Use POST for MCP JSON-RPC.', 'text/plain; charset=utf-8',{Allow:'POST'});
    const key=req.socket.remoteAddress||'unknown',now=Date.now();
    for(const [ip,item]of buckets)if(item.until<now)buckets.delete(ip);
    if(!buckets.has(key)&&buckets.size>=1000)return send(429,'Busy; retry later','text/plain; charset=utf-8',{'Retry-After':'60'});
    const bucket=buckets.get(key)||{count:0,until:now+60000};bucket.count++;buckets.set(key,bucket);
    if(bucket.count>limit)return send(429,'Rate limit exceeded','text/plain; charset=utf-8',{'Retry-After':'60'});
    if((req.headers['content-type']||'').toLowerCase().split(';')[0].trim()!=='application/json')return send(415,'Use application/json');
    const accept=(req.headers.accept||'').toLowerCase();
    if(!acceptsMedia(accept,'application/json')||!acceptsMedia(accept,'text/event-stream'))return send(406,'Accept must include application/json and text/event-stream');
    if(req.headers['mcp-protocol-version']&&req.headers['mcp-protocol-version']!==protocol)return send(400,'Unsupported MCP-Protocol-Version');
    if(Number(req.headers['content-length'])>16384){req.resume();return send(413,'Request too large');}
    const chunks=[];let bytes=0;
    for await(const chunk of req){bytes+=chunk.length;if(bytes>16384){req.resume();send(413,'Request too large');return;}chunks.push(chunk);}
    let message;
    try{message=JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{return json(400,{jsonrpc:'2.0',id:null,error:{code:-32700,message:'Invalid JSON'}});}
    if(!message||Array.isArray(message)||message.jsonrpc!=='2.0'||typeof message.method!=='string'||('id'in message&&typeof message.id!=='string'&&!(typeof message.id==='number'&&Number.isFinite(message.id)))){
     return json(400,{jsonrpc:'2.0',id:null,error:{code:-32600,message:'Invalid JSON-RPC request'}});
    }
    if(!('id'in message)){
     if(!['notifications/initialized','notifications/cancelled'].includes(message.method))return send(400,'Unsupported notification');
     res.writeHead(202);return res.end();
    }
    const reply=result=>json(200,{jsonrpc:'2.0',id:message.id,result});
    const fail=(code,text)=>json(200,{jsonrpc:'2.0',id:message.id,error:{code,message:text}});
    const params=message.params??{};
    if(!params||typeof params!=='object'||Array.isArray(params))return fail(-32602,'Parameters must be an object');
    if(message.method==='initialize'){
     if(typeof params.protocolVersion!=='string'||!params.clientInfo||typeof params.clientInfo!=='object'||!params.capabilities||typeof params.capabilities!=='object')return fail(-32602,'protocolVersion, capabilities and clientInfo are required');
     return reply({protocolVersion:protocol,capabilities,serverInfo:info,instructions:'Read-only public business information. Prices and availability require a proposal. No messages, bookings or payments are performed.'});
    }
    if(message.method==='ping')return reply({});
    if(message.method==='tools/list')return reply({tools:toolDefinitions});
    if(message.method==='tools/call'){
     if(!toolDefinitions.some(t=>t.name===params.name))return fail(-32602,'Unknown tool name');
     const args=params.arguments??{};
     if(!argumentsValid(args,params.name==='list_services'?['service_id']:[])||(args.service_id!==undefined&&(typeof args.service_id!=='string'||args.service_id.length>100)))return fail(-32602,'Invalid tool arguments');
     const catalogue=await data();
     let result;
     if(params.name==='get_business_info'){const {services,...business}=catalogue;result=business;}
     else{const selected=args.service_id?catalogue.services.filter(s=>s.id===args.service_id):catalogue.services;if(!selected.length)return reply({isError:true,content:[{type:'text',text:'Unknown service_id. Call list_services without a filter.'}]});result={services:selected};}
     return reply({content:[{type:'text',text:JSON.stringify(result)}],structuredContent:result,isError:false});
    }
    if(message.method==='resources/list')return reply({resources:serverCard.resources});
    if(message.method==='resources/read'){
     if(params.uri!==origin+'/index.md')return fail(-32602,'Unknown resource URI');
     return reply({contents:[{uri:params.uri,mimeType:'text/markdown',text:await readFile(resolve(root,'index.md'),'utf8')}]});
    }
    return fail(-32601,'Method not found');
   }
   if(!['GET','HEAD'].includes(req.method))return send(405,'Method not allowed','text/plain; charset=utf-8',{Allow:'GET, HEAD'});
   if(pathname==='/.well-known/mcp/server-card.json')return json(200,serverCard,{'Cache-Control':'public, max-age=300'});
   if(pathname==='/mcp/server-card')return json(200,currentCard,{'Cache-Control':'public, max-age=300'});
   // Serve only explicit public files. No source, credentials, dotfiles or SPA fallback.
   if(pathname.split('/').some(part=>part.startsWith('.')))return send(404,'Not found');
   let file=resolve(root,'.'+pathname);
   if(file!==root&&!file.startsWith(root+sep))return send(404,'Not found');
   let stats;
   try{stats=await stat(file);}catch{return send(404,'Not found');}
   if(stats.isDirectory()){
    if(!pathname.endsWith('/'))return send(308,'','text/plain; charset=utf-8',{Location:pathname+'/'});
    file=resolve(file,'index.html');
    try{stats=await stat(file);}catch{return send(404,'Not found');}
   }
   if(!stats.isFile())return send(404,'Not found');
   const actual=await realpath(file),actualRoot=await realpath(root);
   if(!actual.startsWith(actualRoot+sep))return send(404,'Not found');
   if(extname(file)==='.html'){
    const urlPath=pathname.endsWith('index.html')?pathname.slice(0,-10):pathname;
    const md=(urlPath.endsWith('/')?urlPath:urlPath+'/')+'index.md';
    res.setHeader('Vary','Accept');
    res.setHeader('Link','</llms.txt>; rel="describedby"; type="text/plain", <'+md+'>; rel="alternate"; type="text/markdown", </mcp/server-card>; rel="service-desc"; type="application/json"');
    if(wantsMarkdown(req.headers.accept)){
     file=file.replace(/\.html$/,'.md');
     try{stats=await stat(file);}catch{return send(406,'Markdown representation unavailable');}
    }
   }
   const selectedPath=await realpath(file);
   if(!selectedPath.startsWith(actualRoot+sep))return send(404,'Not found');
   const bytes=await readFile(file);
   res.writeHead(200,{'Content-Type':typeFor(file),'Content-Length':bytes.length,'X-Content-Type-Options':'nosniff','Referrer-Policy':'strict-origin-when-cross-origin','Cache-Control':'public, max-age=0, must-revalidate'});
   res.end(req.method==='HEAD'?undefined:bytes);
  }catch(error){if(!res.headersSent)send(500,'Temporarily unavailable');else res.destroy();}
 });
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const source=process.argv.includes('--source');
 const root=source?project:resolve(project,'dist');
 if(source)throw Error('Run npm run build and npm start; source files are never served publicly.');
 await stat(resolve(root,'index.html'));
 const port=Number(process.env.PORT||3000),host=process.env.HOST||(process.env.NODE_ENV==='production'?'0.0.0.0':'127.0.0.1');
 const server=createSiteServer({root});
 server.requestTimeout=15000;server.headersTimeout=10000;server.keepAliveTimeout=5000;
 server.listen(port,host,()=>console.log('ZeroUm Digital listening on '+host+':'+port));
}
