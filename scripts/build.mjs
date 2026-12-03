import { mkdir, readFile, writeFile, cp, rm } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
export const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const base='https://agenciazeroumdigital.com.br';
const decode=s=>s.replace(/&nbsp;/g,' ').replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&lt;/g,'<').replace(/&gt;/g,'>');
export function markdown(html){
 let main=html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i)?.[1]||'';
 main=main.replace(/<div\b[^>]*class="[^"]*\beyebrow\b[^"]*"[^>]*>[\s\S]*?<\/div>/gi,'');
 main=main.replace(/<(script|style|svg|nav|aside)\b[^>]*>[\s\S]*?<\/\1>/gi,'');
 main=main.replace(/<a\b[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi,(_,url,text)=>{
  const label=decode(text.replace(/<[^>]*>/g,'')).trim();return label?'['+label+']('+new URL(decode(url),base).href+') ':'';
 });
 main=main.replace(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/gi,(_,n,text)=>'\n\n'+'#'.repeat(Number(n))+' '+text+'\n\n')
 .replace(/<li\b[^>]*>/gi,'\n- ').replace(/<br\s*\/?>/gi,'\n')
 .replace(/<\/(p|section|div|ul|ol|details|summary)>/gi,'\n\n').replace(/<[^>]+>/g,'');
 return decode(main).replace(/[ \t]+\n/g,'\n').replace(/\n{3,}/g,'\n\n').trim()+'\n';
}
export async function build(){
 const dates=JSON.parse(await readFile(resolve(root,'content-dates.json'),'utf8'));
 const data=JSON.parse(await readFile(resolve(root,'public/agent-data.json'),'utf8'));
 const urls=Object.keys(dates);
 for(const url of urls){
  if(!/^\/(?:[a-z0-9-]+\/)*$/.test(url))throw Error('Invalid page path: '+url);
  if(!/^\d{4}-\d{2}-\d{2}$/.test(dates[url])||!Number.isFinite(Date.parse(dates[url]))||Date.parse(dates[url])>Date.now())throw Error('Invalid content date: '+url);
  const relative=url==='/'?'index.html':url.slice(1)+'index.html';
  const html=await readFile(resolve(root,relative),'utf8');
  let md=markdown(html);
  if(url==='/'){
   md='# ZeroUm Digital\n\n> '+data.description+'\n\n## Quem somos\n\nÀ frente da agência: '+data.responsible+'. Atuação desde 2016.\n\n## Serviços\n\n'+data.services.map(s=>'### '+s.name+'\n\n'+s.description+'\n\n[Detalhes]('+s.url+')').join('\n\n')+'\n\n## Contato\n\n'+data.address+'\n\nCNPJ: '+data.cnpj+'\n\nE-mail: '+data.email+'\n\nWhatsApp: '+data.whatsapp+'\n\n'+data.hours.weekdays+'; '+data.hours.saturday+'. Horário America/Rio_Branco.\n\n## Informações institucionais\n\n[Sobre]('+base+'/sobre/) · [Contato]('+base+'/contato/) · [Termos]('+base+'/termos/) · [Privacidade]('+base+'/privacidade/)\n';
  }
  const mdPath=resolve(root,'public',relative.replace(/\.html$/,'.md'));
  await mkdir(dirname(mdPath),{recursive:true});await writeFile(mdPath,md);
 }
 const llms='# ZeroUm Digital\n\n> Agência de marketing digital em Rio Branco, Acre, com atuação desde 2016. Serviços, contato e condições comerciais oficiais.\n\nBase URL: '+base+'/\n\nInformações públicas. Preços “a partir de” e prazos dependem do escopo. Não presumir resultados, disponibilidade, contratação ou pagamentos a partir destas páginas.\n\n## Agência\n\n- [Resumo da agência](index.md): identificação, serviços, preços e contato.\n- [Sobre](sobre/index.md): trajetória e responsável.\n- [Contato](contato/index.md): endereço, horários, telefone e e-mail.\n- [Termos de uso](termos/index.md): uso do site e condições de apresentação das ofertas.\n- [Privacidade](privacidade/index.md): formulário, Analytics e serviços externos.\n\n## Serviços\n\n'+data.services.map(s=>'- ['+s.name+'](servicos/'+s.id+'/index.md): '+s.description).join('\n')+'\n';
 await writeFile(resolve(root,'public/llms.txt'),llms);
 const xml='<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+urls.map(url=>'  <url><loc>'+base+url+'</loc><lastmod>'+dates[url]+'</lastmod></url>').join('\n')+'\n</urlset>\n';
 await writeFile(resolve(root,'public/sitemap.xml'),xml);
 // Only the dedicated, fixed build-output directory is replaced.
 const out=resolve(root,'dist');
 if(dirname(out)!==root)throw Error('Invalid output directory');
 await rm(out,{recursive:true,force:true});await mkdir(out,{recursive:true});
 await cp(resolve(root,'public'),out,{recursive:true});
 for(const url of urls){const rel=url==='/'?'index.html':url.slice(1)+'index.html';await mkdir(dirname(resolve(out,rel)),{recursive:true});await cp(resolve(root,rel),resolve(out,rel));}
 console.log('Built '+urls.length+' pages and Markdown alternates into dist.');
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))await build();
