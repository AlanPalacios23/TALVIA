import {cleanExternalQuery} from './external-jobs.mjs';
const slug=/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,79}$/;
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const num=/^\d{1,20}$/;
function plain(v,n){return typeof v==='string'?v.replace(/<[^>]*>/g,' ').replace(/&(?:amp|nbsp|lt|gt|quot);/gi,' ').replace(/[\u0000-\u001f\u007f]/g,' ').replace(/\s+/g,' ').trim().slice(0,n):'';}
export function atsSources(env=process.env){
 if(env.EXTERNAL_JOBS_ENABLED!=='true')return [];
 return [['Greenhouse','GREENHOUSE_BOARDS'],['Lever','LEVER_BOARDS']].flatMap(([provider,k])=>[...new Set(String(env[k]||'').split(',').map(x=>x.trim()).filter(x=>slug.test(x)))].slice(0,10).map(board=>({provider,board})));
}
export function atsJobIdentity(job){
 if(!['Greenhouse','Lever'].includes(job?.provider)||typeof job.board!=='string'||!slug.test(job.board)||typeof job.postingId!=='string'||!(job.provider==='Greenhouse'?num:uuid).test(job.postingId))return null;
 const {provider,board,postingId}=job;
 const url=provider==='Greenhouse'?'https://job-boards.greenhouse.io/'+board+'/jobs/'+postingId:'https://jobs.lever.co/'+board+'/'+postingId+'/apply';
 return {provider,board,postingId,id:provider.toLowerCase()+':'+board+':'+postingId,url};
}
export function normalizeAts(provider,board,raw){
 const records=provider==='Greenhouse'?raw?.jobs:raw;
 if(!Array.isArray(records))return [];
 const items=[],seen=new Set();
 for(const j of records.slice(0,500)){
  const postingId=String(j?.id??''),identity=atsJobIdentity({provider,board,postingId});if(!identity||seen.has(identity.id))continue;
  const title=plain(provider==='Greenhouse'?j.title:j.text,180);if(!title)continue;seen.add(identity.id);
  items.push({...identity,title,company:board,location:plain(provider==='Greenhouse'?j.location?.name:j.categories?.location,140),snippet:plain(provider==='Greenhouse'?j.content:j.descriptionPlain||j.description,600),salary:'',updated:plain(j.updated_at,40)});
 }
 return items;
}
async function boundedGet(url,fetcher,signal){
 const r=await fetcher(url,{method:'GET',headers:{accept:'application/json'},redirect:'error',signal});
 if(!r.ok){void r.body?.cancel().catch(()=>{});throw Error('Fuente temporalmente no disponible');}
 // Lever returns an array; reuse bounded reader through explicit object envelope only in its own stream parser.
 const declared=Number(r.headers?.get('content-length'));if(declared>2*1024*1024){void r.body?.cancel().catch(()=>{});throw Error('Respuesta excede límite');}
 const reader=r.body?.getReader();if(!reader)throw Error('Respuesta vacía');
 let size=0;const chunks=[];const stop=()=>{void reader.cancel().catch(()=>{});};signal.addEventListener('abort',stop,{once:true});
 try{while(true){signal.throwIfAborted();const {done,value}=await reader.read();signal.throwIfAborted();if(done)break;size+=value.byteLength;if(size>2*1024*1024)throw Error('Respuesta excede límite');chunks.push(Buffer.from(value));}return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks)));}finally{signal.removeEventListener('abort',stop);stop();}
}
function normalize(v){return String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();}
function containsWord(text,word){const escaped=word.replace(/[.*+?^$(){}|[\]\\]/g,'\\$&');return new RegExp('(?:^|[^\\p{L}\\p{N}_])'+escaped+'(?:$|[^\\p{L}\\p{N}_])','u').test(normalize(text));}
export function filterAts(items,q){
 const words=normalize(q.keywords).split(/\s+/).filter(Boolean),location=normalize(q.location);
 return items.filter(j=>words.every(w=>containsWord(j.title+' '+j.snippet,w))&&normalize(j.location).includes(location)).slice(0,15);
}
export function openAtsSearch({env=process.env,fetcher=fetch,clock=Date.now}={}){
 const cache=new Map(),active=new Map(),retryAt=new Map();
 return async function search(q,provider,board){
  if(!atsSources(env).some(s=>s.provider===provider&&s.board===board))throw Error('Fuente no configurada');
  const data=cleanExternalQuery(q),key=provider+':'+board,now=clock(),hit=cache.get(key);
  let items;
  if(hit&&hit.until>now)items=hit.items;
  else{
   let work=active.get(key);
   if(!work){
    for(const [k,until] of retryAt)if(until<=now)retryAt.delete(k);
    if(retryAt.has(key))throw Error('Fuente temporalmente no disponible');
    if(active.size>=2)throw Error('Fuente ocupada');
    work=(async()=>{
     const url=provider==='Greenhouse'?'https://boards-api.greenhouse.io/v1/boards/'+board+'/jobs?content=true':'https://api.lever.co/v0/postings/'+board+'?mode=json&limit=100';
     const raw=await boundedGet(url,fetcher,AbortSignal.timeout(7000));
     if(!Array.isArray(provider==='Greenhouse'?raw?.jobs:raw))throw Error('Respuesta inválida de la fuente');
     const result=normalizeAts(provider,board,raw);
     if(cache.size>=20&&!cache.has(key))cache.delete(cache.keys().next().value);
     cache.set(key,{items:result,until:clock()+300000});return result;
    })().catch(e=>{while(retryAt.size>=20&&!retryAt.has(key))retryAt.delete(retryAt.keys().next().value);retryAt.set(key,clock()+30000);throw e;});active.set(key,work);
   }
   try{items=await work;}finally{if(active.get(key)===work)active.delete(key);}
  }
  const found=filterAts(items,data);return {items:structuredClone(found),total:null};
 };
}
export function normalizeQuestions(raw){
 const result=[];
 for(const q of Array.isArray(raw?.questions)?raw.questions.slice(0,40):[]){
  const label=plain(q.label,180),fields=Array.isArray(q.fields)?q.fields:[];
  if(fields.length!==1||!label||!['input_text','textarea'].includes(fields[0]?.type))continue;
  // Only recognizable professional topics; never collect demographic, legal or sensitive answers.
  const topic=questionTopic(label);if(!topic)continue;
  result.push({label,topic,required:q.required===true});
  if(result.length===12)break;
 }
 return result;
}
export function questionTopic(label){
 const s=normalize(label);
 if(/\b(?:age|edad|gender|genero|sex|sexo|race|raza|ethnic(?:ity)?|etnia|religion|religious|disabilit(?:y|ies)|discapacidad|pregnan(?:t|cy)|embarazo|embarazada|visa|citizen|ciudadania|sponsor|criminal|salary|salarial|salario|compensation|work authorization|autorizacion de trabajo|pronouns?|pronombres?|contact|correo|email|phone|telefono|name|nombre|address|domicilio|birth|nacimiento)\b/.test(s))return null;
 if(/(?:why|por que|motivacion|motivation|interested|interesa)/.test(s))return 'motivation';
 if(/(?:experience|experiencia|project|proyecto)/.test(s))return 'experience';
 if(/(?:skills|habilidades|technolog|tecnolog|technical|tecnic)/.test(s))return 'skills';
 if(/(?:education|educacion|formacion|degree|estudios)/.test(s))return 'education';
 return null;
}
export async function atsQuestions(job,{env=process.env,fetcher=fetch}={}){
 const identity=atsJobIdentity(job);
 if(!identity||identity.provider!=='Greenhouse'||!atsSources(env).some(s=>s.provider===identity.provider&&s.board===identity.board))return [];
 const url='https://boards-api.greenhouse.io/v1/boards/'+identity.board+'/jobs/'+identity.postingId+'?questions=true';
 return normalizeQuestions(await boundedGet(url,fetcher,AbortSignal.timeout(7000)));
}
export function questionDrafts(questions,profile,job){
 return questions.map(q=>({...q,answer:q.topic==='motivation'?'Me interesa conocer más sobre la oportunidad de '+job.title+'. [Añade tu motivación personal antes de enviar.]':String(profile?.[q.topic]||'').slice(0,1500),notice:'Borrador local: comprueba que responde exactamente a la pregunta y tradúcelo si es necesario.'}));
}

export function commonApplicationQuestions(){return [{label:'¿Por qué te interesa esta oportunidad?',topic:'motivation',required:false},{label:'Resume tu experiencia relevante',topic:'experience',required:false},{label:'¿Qué habilidades técnicas puedes aportar?',topic:'skills',required:false},{label:'Describe tu formación profesional',topic:'education',required:false}];}
