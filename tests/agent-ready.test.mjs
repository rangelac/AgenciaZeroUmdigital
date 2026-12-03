import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { once } from 'node:events';
import vm from 'node:vm';
import { request,testServers } from './request-adapter.mjs';
import { resolve } from 'node:path';
import { build,root } from '../scripts/build.mjs';
import { createSiteServer,wantsMarkdown } from '../server.mjs';
let server,base;
const origin='https://agenciazeroumdigital.com.br';
const headers={'Content-Type':'application/json',Accept:'application/json, text/event-stream','MCP-Protocol-Version':'2025-06-18'};
async function rpc(method,params={},id=1,extra={}){
 return request(base+'/mcp',{method:'POST',headers:{...headers,...extra},body:JSON.stringify({jsonrpc:'2.0',id,method,params})});
}
before(async()=>{
 await build();server=createSiteServer({root:resolve(root,'dist'),limit:300});if(process.env.TEST_IN_PROCESS==='1'){base='http://in-process.test';testServers.set(base,server);}else{server.listen(0,'127.0.0.1');await once(server,'listening');base='http://127.0.0.1:'+server.address().port;}
});
after(async()=>{if(server?.listening){server.closeAllConnections();await new Promise(done=>server.close(done));}});
test('Content-Signal allows search, disallows training and preserves crawling',async()=>{
 const r=await request(base+'/robots.txt');assert.equal(r.status,200);const text=await r.text();assert.match(text,/Content-Signal: search=yes, ai-train=no/);assert.match(text,/Allow: \//);assert.match(text,/Sitemap:/);
});
test('All sitemap pages have valid truthful dates and each representation is reachable',async()=>{
 const xml=await (await request(base+'/sitemap.xml')).text();
 const entries=[...xml.matchAll(/<url><loc>([^<]+)<\/loc><lastmod>([^<]+)<\/lastmod><\/url>/g)];
 assert.equal(entries.length,13);
 for(const [,url,date]of entries){
  assert.ok(Date.parse(date)<=Date.now());const path=new URL(url).pathname;
  const human=await request(base+path);assert.equal(human.status,200);assert.match(human.headers.get('content-type'),/text\/html/);
  const html=await human.text();assert.equal((html.match(/<h1\b/g)||[]).length,1);
  const md=await request(base+path,{headers:{Accept:'text/markdown'}});
  assert.equal(md.status,200);assert.match(md.headers.get('content-type'),/text\/markdown/);assert.match(md.headers.get('vary'),/Accept/);
  assert.match(await md.text(),/^# /);assert.match(md.headers.get('link'),/rel="alternate"/);
 }
});
test('Institutional links and alternate discovery are in homepage',async()=>{
 const r=await request(base+'/');const html=await r.text();
 for(const path of ['/sobre/','/contato/','/termos/','/privacidade/'])assert.ok(html.includes('href="'+path+'"'));
 assert.match(html,/rel="alternate" type="text\/markdown"/);assert.match(r.headers.get('link'),/llms\.txt/);
 assert.match(html,/G-L51YE133NR/);
});
test('llms.txt points to working Markdown resources and never claims a ranking',async()=>{
 const text=await (await request(base+'/llms.txt')).text();assert.match(text,/^# ZeroUm Digital/);
 const links=[...text.matchAll(/\]\(([^)]+)\)/g)].map(m=>m[1]);
 assert.equal(links.length,13);
 for(const path of links){const r=await request(new URL(path,base+'/llms.txt'));assert.equal(r.status,200);assert.match(r.headers.get('content-type'),/text\/markdown/);}
});
test('Negotiation respects q=0 and browser HTML preference',async()=>{
 assert.equal(wantsMarkdown('text/markdown;q=0,text/html'),false);
 assert.equal(wantsMarkdown('text/markdown;q=.2,text/html;q=.8'),false);
 assert.equal(wantsMarkdown('TEXT/MARKDOWN; q=1'),true);
 assert.equal(wantsMarkdown('*/*'),false);
 const r=await request(base+'/',{headers:{Accept:'text/markdown;q=0,text/html'}});assert.match(r.headers.get('content-type'),/text\/html/);
 const head=await request(base+'/',{method:'HEAD',headers:{Accept:'text/markdown'}});assert.equal(head.status,200);assert.equal(await head.text(),'');assert.match(head.headers.get('content-type'),/text\/markdown/);
});
test('Actual MCP initializes and exposes only read-only tools',async()=>{
 const r=await rpc('initialize',{protocolVersion:'2025-06-18',capabilities:{},clientInfo:{name:'integration-test',version:'1'}});
 assert.equal(r.status,200);const init=await r.json();assert.equal(init.result.protocolVersion,'2025-06-18');
 const listed=(await (await rpc('tools/list')).json()).result.tools;
 assert.equal(listed.length,2);assert.ok(listed.every(t=>t.annotations.readOnlyHint&&!t.annotations.destructiveHint));
 const business=(await (await rpc('tools/call',{name:'get_business_info',arguments:{}})).json()).result;
 assert.equal(business.structuredContent.cnpj,'14.656.667/0001-51');
 const services=(await (await rpc('tools/call',{name:'list_services',arguments:{}})).json()).result.structuredContent.services;assert.equal(services.length,8);
 const unknown=(await (await rpc('tools/call',{name:'list_services',arguments:{service_id:'unknown'}})).json()).result;assert.equal(unknown.isError,true);
 const bad=(await (await rpc('tools/call',{name:'get_business_info',arguments:{path:'../../secret'}})).json());assert.equal(bad.error.code,-32602);
 const resource=(await (await rpc('resources/read',{uri:origin+'/index.md'})).json()).result;assert.match(resource.contents[0].text,/^# ZeroUm Digital/);
 assert.equal((await (await rpc('unknown')).json()).error.code,-32601);
});
test('MCP handles notifications, bad methods, malformed bodies and forbidden origins',async()=>{
 const notify=await request(base+'/mcp',{method:'POST',headers,body:JSON.stringify({jsonrpc:'2.0',method:'notifications/initialized'})});assert.equal(notify.status,202);
 assert.equal((await request(base+'/mcp')).status,405);
 assert.equal((await rpc('ping',{},1,{Origin:'https://attacker.example'})).status,403);
 assert.equal((await rpc('ping',{},1,{'MCP-Protocol-Version':'unsupported'})).status,400);
 assert.equal((await rpc('ping',{},1,{'Content-Type':'text/plain'})).status,415);
 assert.equal((await rpc('ping',{},1,{Accept:'text/html'})).status,406);
 assert.equal((await rpc('ping',{},1,{Accept:'application/json;q=0,text/event-stream'})).status,406);
 const malformed=await request(base+'/mcp',{method:'POST',headers,body:'{'});assert.equal(malformed.status,400);assert.equal((await malformed.json()).error.code,-32700);
 const tooLarge=await request(base+'/mcp',{method:'POST',headers,body:'x'.repeat(17000)});assert.equal(tooLarge.status,413);
});
test('Both card locations are reachable and point at the tested endpoint',async()=>{
 const legacy=await (await request(base+'/.well-known/mcp/server-card.json')).json();
 assert.equal(legacy.transport.endpoint,origin+'/mcp');assert.equal(legacy.serverInfo.name,'zeroum-digital-public');assert.equal(legacy.tools.length,2);
 const current=await (await request(base+'/mcp/server-card')).json();assert.equal(current.remotes[0].url,origin+'/mcp');assert.ok(current.$schema);
});
test('Source files, dotfiles and unknown paths cannot be served',async()=>{
 for(const path of ['/package.json','/server.mjs','/.env','/.git/config','/missing-page/','/%2e%2e/server.mjs','/%5c..%5csecret'])assert.ok([400,404].includes((await request(base+path)).status),path);
 assert.equal((await request(base+'/contato',{redirect:'manual'})).status,308);
});
test('MCP limiter bounds repeated public RPC calls',async()=>{
 const limited=createSiteServer({root:resolve(root,'dist'),limit:2});if(process.env.TEST_IN_PROCESS!=='1'){limited.listen(0,'127.0.0.1');await once(limited,'listening');}
 try{const limitedBase=process.env.TEST_IN_PROCESS==='1'?'http://rate-limit.test':'http://127.0.0.1:'+limited.address().port;testServers.set(limitedBase,limited);const url=limitedBase+'/mcp';const init={method:'POST',headers,body:JSON.stringify({jsonrpc:'2.0',id:1,method:'ping'})};assert.equal((await request(url,init)).status,200);assert.equal((await request(url,init)).status,200);assert.equal((await request(url,init)).status,429);}finally{if(limited.listening){limited.closeAllConnections();await new Promise(done=>limited.close(done));}}
});
test('WebMCP registers current and legacy APIs safely and validates input',async()=>{
 const code=await readFile(resolve(root,'public/assets/webmcp.js'),'utf8'),data=JSON.parse(await readFile(resolve(root,'public/agent-data.json'),'utf8'));
 for(const legacy of [false,true]){
  const registered=[];const context={registerTool:t=>registered.push(t),waitForToolsUntil:()=>{}};
  vm.runInNewContext(code,{document:legacy?{}:{modelContext:context},navigator:legacy?{modelContext:context}:{},fetch:async()=>({ok:true,json:async()=>data})});
  await new Promise(done=>setImmediate(done));assert.equal(registered.length,2);
  assert.equal((await registered[0].execute({})).name,'ZeroUm Digital');
  assert.ok((await registered[0].execute({unexpected:true})).error);
  assert.equal((await registered[1].execute({})).services.length,8);
  assert.ok((await registered[1].execute({service_id:7})).error);
 }
 assert.doesNotThrow(()=>vm.runInNewContext(code,{document:{},navigator:{}}));
});
