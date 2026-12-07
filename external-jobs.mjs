// Jooble Mexico: authorized search only; no application submission or private profile upload.
import {readModelJson} from './model-response.mjs';
import {canInterpret} from './chat-consent.mjs';
const host='mx.jooble.org';
export function joobleAvailable(env=process.env){return env.EXTERNAL_JOBS_ENABLED==='true'&&/^[A-Za-z0-9_-]{10,200}$/.test(env.JOOBLE_API_KEY||'');}
function plain(v,max){return typeof v==='string'?v.replace(/<[^>]*>/g,' ').replace(/[\u0000-\u001f\u007f]/g,' ').replace(/\s+/g,' ').trim().slice(0,max):'';}
export function cleanExternalQuery(q){
 const keywords=typeof q?.keywords==='string'?q.keywords.trim().replace(/ +/g,' '):'',location=typeof q?.location==='string'?q.location.trim().replace(/ +/g,' '):'';
 if(!keywords||keywords.length>100||!location||location.length>100||!canInterpret(keywords)||!canInterpret(location)||!(/^[\p{L}\p{N} .,+#&()/-]+$/u.test(keywords))||!(/^[\p{L}\p{N} .,-]+$/u.test(location)))throw Error('Escribe únicamente puesto y ciudad, sin contactos ni datos personales.');
 return {keywords,location,page:1,ResultOnPage:15,companysearch:false};
}
export function normalizeJooble(raw){
 const items=[],seen=new Set();
 for(const j of Array.isArray(raw?.jobs)?raw.jobs.slice(0,50):[]){
  let u;try{u=new URL(j?.link);}catch{continue;}
  if(u.href.length>1200||u.origin!=='https://'+host||u.username||u.password||!/^\/(?:jdp|rjdp)\/-?\d+\/?$/.test(u.pathname))continue;
  const title=plain(j.title,180);const id=u.pathname.replace(/\/$/,'');if(!title||seen.has(id))continue;seen.add(id);u.pathname=id;
  items.push({id,provider:'Jooble',title,company:plain(j.company,140),location:plain(j.location,140),salary:plain(j.salary,120),snippet:plain(j.snippet,600),url:u.href,updated:plain(j.updated,40)});
  if(items.length===15)break;
 }
 return {items,total:Number.isSafeInteger(raw?.totalCount)&&raw.totalCount>=0?raw.totalCount:null};
}
export function openExternalSearch(db,{env=process.env,fetcher=fetch,clock=Date.now}={}){
 // Shared persisted budget per UTC day, independent of candidate account.
 db.exec('CREATE TABLE IF NOT EXISTS external_search_budget(day TEXT PRIMARY KEY, used INTEGER NOT NULL CHECK(used>=0))');
 db.exec('CREATE TABLE IF NOT EXISTS external_provider_cooldown(provider TEXT PRIMARY KEY, until_ms INTEGER NOT NULL)');
 const cache=new Map(),inflight=new Map();let active=0;
 const cooldown=db.prepare("SELECT until_ms FROM external_provider_cooldown WHERE provider='Jooble'");
 const block=db.prepare("INSERT INTO external_provider_cooldown(provider,until_ms) VALUES('Jooble',?) ON CONFLICT(provider) DO UPDATE SET until_ms=max(until_ms,excluded.until_ms)");
 return async function search(q){
  if(!joobleAvailable(env))throw Error('Búsqueda externa aún no configurada.');
  const data=cleanExternalQuery(q),key=JSON.stringify(data),now=clock(),hit=cache.get(key);
  if(hit&&hit.until>now)return structuredClone(hit.value);
  if(inflight.has(key))return structuredClone(await inflight.get(key));
  if(now<(cooldown.get()?.until_ms??0))throw Error('Cuota de Jooble agotada temporalmente.');
  if(active>=2)throw Error('Búsqueda ocupada. Intenta nuevamente.');
  const day=new Date(now).toISOString().slice(0,10);
  db.prepare('DELETE FROM external_search_budget WHERE day<?').run(day);
  const reserved=db.prepare('INSERT INTO external_search_budget(day,used) VALUES(?,1) ON CONFLICT(day) DO UPDATE SET used=used+1 WHERE used<90').run(day);
  if(!reserved.changes)throw Error('Se alcanzó el límite diario de búsquedas externas.');
  active++;
  const work=(async()=>{try{
   const signal=AbortSignal.timeout(8000);const r=await fetcher('https://'+host+'/api/'+env.JOOBLE_API_KEY,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(data),redirect:'error',signal});
   if(!r.ok){void r.body?.cancel().catch(()=>{});if(r.status===429){const raw=r.headers?.get('retry-after')||'';const seconds=/^\d+$/.test(raw)?Number(raw):NaN;const date=Date.parse(raw);const wait=Number.isFinite(seconds)?seconds*1000:Number.isFinite(date)?date-clock():60000;block.run(clock()+Math.max(1000,Math.min(900000,wait)));throw Error('Cuota de Jooble agotada temporalmente.');}throw Error('Jooble no disponible.');}
   const raw=await readModelJson(r,{maxBytes:512*1024,signal});if(!Array.isArray(raw?.jobs))throw Error('Respuesta inválida de Jooble');
   const value=normalizeJooble(raw);
   const completed=clock();for(const [k,v] of cache)if(v.until<=completed)cache.delete(k);while(cache.size>=100)cache.delete(cache.keys().next().value);
   cache.set(key,{until:completed+300000,value});return value;
  }catch(e){if(e.message==='Cuota de Jooble agotada temporalmente.')throw e;throw Error('Jooble no disponible. Intenta nuevamente.');}finally{active--;}})();
  inflight.set(key,work);try{return structuredClone(await work);}finally{inflight.delete(key);}
 };
}
