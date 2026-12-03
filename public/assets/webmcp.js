/* Public, read-only tools; no form submission, payment or external navigation. */
(()=>{
 const context=document.modelContext??navigator.modelContext;
 if(!context||typeof context.registerTool!=='function')return;
 let dataPromise;
 const load=()=>dataPromise??=fetch('/agent-data.json',{credentials:'omit'}).then(r=>{if(!r.ok)throw Error('Public information temporarily unavailable');return r.json();}).catch(error=>{dataPromise=null;throw error;});
 const empty={type:'object',properties:{},additionalProperties:false};
 function valid(input,keys){return input&&typeof input==='object'&&!Array.isArray(input)&&Object.keys(input).every(k=>keys.includes(k));}
 const tools=[
 {name:'get_business_info',description:'Read verified public ZeroUm Digital contact details, address and business hours. Does not contact the agency.',inputSchema:empty,annotations:{readOnlyHint:true,idempotentHint:true},execute:async(input={})=>{
  if(!valid(input,[]))return {error:'Use an empty object.'};
  try{const {services,...business}=await load();return business;}catch{return {error:'Unable to load public information. See /contato/.'};}
 }},
 {name:'list_services',description:'Read ZeroUm Digital services and advertised conditions. Optionally select an exact service id. Does not create a quote or booking.',inputSchema:{type:'object',properties:{service_id:{type:'string',maxLength:100}},additionalProperties:false},annotations:{readOnlyHint:true,idempotentHint:true},execute:async(input={})=>{
  if(!valid(input,['service_id'])||(input.service_id!==undefined&&(typeof input.service_id!=='string'||input.service_id.length>100)))return {error:'Use an optional service_id string of at most 100 characters.'};
  try{const {services}=await load();const selected=input.service_id?services.filter(s=>s.id===input.service_id):services;return selected.length?{services:selected}:{error:'Unknown service_id. Call without a filter to list available ids.'};}catch{return {error:'Unable to load services. See /#solucoes.'};}
 }}
 ];
 const registration=Promise.allSettled(tools.map(tool=>Promise.resolve().then(()=>context.registerTool(tool))));
 context.waitForToolsUntil?.(registration);
})();
