/* In-process adapter for sandboxes that deny loopback connections.
   Calls the production HTTP handler; it does not replace routing or protocol logic.
   Default npm test still uses actual HTTP sockets. */
export const testServers=new Map();
export async function request(url,options={}){
 if(process.env.TEST_IN_PROCESS!=='1')return fetch(url,options);
 const parsed=new URL(url),server=testServers.get(parsed.origin);
 if(!server)throw Error('No test server for '+parsed.origin);
 const body=Buffer.from(options.body??''),headers=Object.fromEntries(new Headers(options.headers??{}));
 if(options.body!==undefined&&!headers['content-length'])headers['content-length']=String(body.length);
 const req={url:parsed.pathname+parsed.search,method:options.method??'GET',headers,socket:{remoteAddress:'127.0.0.1'},resume(){},async *[Symbol.asyncIterator](){if(body.length)yield body;}};
 return new Promise((resolve,reject)=>{
  const responseHeaders=new Headers();let status=200;
  const res={
   headersSent:false,
   setHeader(name,value){responseHeaders.set(name,String(value));},
   writeHead(code,values={}){status=code;this.headersSent=true;for(const [key,value]of Object.entries(values))responseHeaders.set(key,String(value));},
   end(content){resolve(new Response(status===202||req.method==='HEAD'?null:content??'',{status,headers:responseHeaders}));},
   destroy(){reject(Error('Handler destroyed the response'));},
  };
  Promise.resolve(server.listeners('request')[0](req,res)).catch(reject);
 });
}
