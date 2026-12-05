import {version,revision} from './release.mjs';
import http from 'node:http';
import {openAdminMfa,mfaRequired} from './admin-mfa.mjs';
import {commercialPlans,commercialVersion} from './commercial.mjs';
import {openInferenceGate} from './inference-gate.mjs';
import {createVoiceEvents} from './voice-events.mjs';
import {createLiveVoice,liveEnabled,LIVE_NOTICE} from './live-voice.mjs';
import {MAX_VOICE,transcribeVoice} from './voice-practice.mjs';
import {createAudioIngress,MAX_CHUNK} from './audio-ingress.mjs';
import {readFile} from 'node:fs/promises';
import {verifyInitData,isAdmin,isPilot,registrationOpen,cleanProfile,cleanCompany,PRIVACY_VERSION} from './core.mjs';
import {CLOUD_NOTICE_VERSION,cloudPrivacyText} from './cloud-consent.mjs';
import {openStore} from './store.mjs';
import {joobleAvailable,openExternalSearch,cleanExternalQuery} from './external-jobs.mjs';
import {openExternalApplications} from './external-applications.mjs';
import {atsSources,openAtsSearch,atsQuestions,questionDrafts,commonApplicationQuestions} from './ats-connect.mjs';
import {applicationAdvice,applicationPdf,openApplyAdviceBudget} from './application-fit.mjs';
import {createLimiter} from './limits.mjs';
import {metrics,botHealth,resourceMonitor} from './observability.mjs';
import {roleFor,viewsFor,selectableRoles,helpTopicsFor} from './roles.mjs';
import {publicCompany,reviewStates,reviewReason} from './company-review.mjs';
import {openJobs} from './jobs.mjs';
import {openAgent} from './agent.mjs';
import {openPresentation,downloadVideo} from './presentation.mjs';
import {openNotifications} from './notifications.mjs';
const token=process.env.BOT_TOKEN;if(!token)throw Error('Falta BOT_TOKEN');
const store=openStore(),jobs=openJobs(store.db),agent=openAgent(store.db,jobs),presentation=openPresentation(store.db),notifications=openNotifications(store.db),take=createLimiter(),stats=metrics();const newRegistrationQuota=createLimiter({limit:30,windowMs:60000,maxKeys:1});
const files=new Map([['/',['index.html','text/html']],['/app.js',['app.js','text/javascript']],['/voice-vad.mjs',['voice-vad.mjs','text/javascript']],['/voice-events.mjs',['voice-events.mjs','text/javascript']],['/style.css',['style.css','text/css']]]);
const assets=new Map();for(const [route,[name,type]] of files){const content=await readFile(new URL('./public/'+name,import.meta.url));if(content.length===0||content.length>1024*1024)throw Error('Recurso estático inválido');assets.set(route,{content,type});}
const searchExternal=openExternalSearch(store.db),externalApply=openExternalApplications(store),searchAts=openAtsSearch();
function externalSources(){return [...(joobleAvailable()?[{provider:'Jooble',board:''}]:[]),...atsSources()];}
let questionsActive=0;
const reserveApplyAdvice=openApplyAdviceBudget(store.db);let applyAdviceActive=0;
const mfa=openAdminMfa(store.db,{eligible:(id,g)=>{const u=store.get(id);return !!(u&&u.generation===g&&u.consent===PRIVACY_VERSION&&isPilot(id)&&roleFor(id,u)==='admin');}});
const resources=resourceMonitor(process.env.DATA_DIR||'./data');
const MAX_BODY=24000;let videoDownloads=0,audioReads=0,jsonReads=0;
const inferenceGate=openInferenceGate();
const live=createLiveVoice({acquire:()=>inferenceGate.acquire(),eligible:(id,g)=>{const u=store.get(id);return !!(u&&u.generation===g&&u.consent===PRIVACY_VERSION&&isPilot(id)&&roleFor(id,u)==='candidate');}});
const voiceEvents=createVoiceEvents({lookup:(...args)=>live.get(...args)});
const ingress=createAudioIngress({lookup:(...args)=>live.get(...args),submit:(...args)=>live.upload(...args),preview:transcribeVoice,acquire:()=>inferenceGate.acquire()});
const fragmentQuota=createLimiter({limit:180,windowMs:60000});
const liveTimer=setInterval(()=>{live.prune();ingress.prune();},30000);liveTimer.unref();
async function audioBody(req,limit=MAX_VOICE){
 if(audioReads>=4){req.resume();throw fail(503,'Carga de audio temporalmente ocupada');}
 if(Number(req.headers['content-length'])>limit){req.resume();throw fail(413,'Audio demasiado grande');}
 audioReads++;try{return await new Promise((resolve,reject)=>{let chunks=[],size=0,done=false;const timer=setTimeout(()=>finish(fail(408,'Tiempo de carga agotado')),10000);timer.unref();function finish(err){if(done)return;done=true;clearTimeout(timer);const b=err?null:Buffer.concat(chunks);chunks=[];if(err)reject(err);else resolve(b);}req.on('data',x=>{if(done)return;size+=x.length;if(size>limit){finish(fail(413,'Audio demasiado grande'));return;}chunks.push(x);});req.on('end',()=>finish());req.on('error',()=>finish(fail(400,'Audio interrumpido')));req.on('aborted',()=>finish(fail(400,'Audio interrumpido')));});}finally{audioReads--;}
}

function expected(req,current,k){const generation=req.headers['x-talvia-account'];const raw=req.headers['x-talvia-revision'];if(typeof generation!=='string'||generation!==current?.generation||typeof raw!=='string'||!/^\d{1,15}$/.test(raw))throw fail(409,'El registro cambió. Actualiza antes de guardar.');const revision=Number(raw);if(revision!==current.revisions[k])throw fail(409,'Hay una versión más reciente. Actualiza antes de guardar.');return {generation,revision};}
function reply(res,status,data){res.writeHead(status,{'content-type':'application/json; charset=utf-8','cache-control':'no-store'});res.end(JSON.stringify(data));}
function fail(status,message){return Object.assign(new Error(message),{httpStatus:status});}
async function body(req){
 if(jsonReads>=16){req.resume();throw fail(503,'Servicio ocupado; reintenta la solicitud');}
 if(!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type']||'')){req.resume();throw fail(415,'Se requiere JSON');}
 if(Number(req.headers['content-length'])>MAX_BODY){req.resume();throw fail(413,'Solicitud demasiado grande');}
 jsonReads++;let parsed;try{parsed=await new Promise((resolve,reject)=>{
  let chunks=[],size=0,done=false;
  const timer=setTimeout(()=>finish(fail(408,'Tiempo de solicitud agotado')),8000);timer.unref();
  function finish(err,value){if(done)return;done=true;clearTimeout(timer);chunks=[];if(err)reject(err);else resolve(value);}
  req.on('data',x=>{if(done)return;size+=x.length;if(size>MAX_BODY){finish(fail(413,'Solicitud demasiado grande'));return;}chunks.push(x);});
  req.on('end',()=>{if(done)return;try{const p=JSON.parse(Buffer.concat(chunks).toString());if(!p||typeof p!=='object'||Array.isArray(p))throw Error();finish(null,p);}catch{finish(fail(400,'JSON inválido'));}});
  req.on('error',()=>finish(fail(400,'Solicitud interrumpida')));
  req.on('aborted',()=>finish(fail(400,'Solicitud interrumpida')));
 });}finally{jsonReads--;}
 if(req.adminMfaCheck&&!req.adminMfaCheck())throw Object.assign(fail(403,'Segundo factor requerido'),{responseCode:'MFA_REQUIRED'});return parsed;
}
const server=http.createServer({headersTimeout:10000,requestTimeout:15000,keepAliveTimeout:5000,maxHeaderSize:20000},async(req,res)=>{const started=Date.now(),complete=stats.begin();res.once('finish',()=>complete(res.statusCode,Date.now()-started));res.once('close',()=>complete(null,Date.now()-started));try{
 const path=new URL(req.url,'http://localhost').pathname;
 res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');
 res.setHeader('Permissions-Policy',liveEnabled()?'camera=(), microphone=(self), geolocation=()':'camera=(), microphone=(), geolocation=()');
 res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self' https://telegram.org; style-src 'self' 'unsafe-inline'; img-src 'self' data:; media-src 'self' blob:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'");
 if(req.method==='GET'&&path==='/health')return reply(res,200,{ok:true,version,revision});
 if(req.method==='GET'&&path==='/ready'){try{store.ready();return reply(res,200,{ready:true,version,revision});}catch{return reply(res,503,{ready:false});}}
 if(['GET','HEAD'].includes(req.method)&&assets.has(path)){const {content,type}=assets.get(path);res.writeHead(200,{'content-type':type+'; charset=utf-8','content-length':content.length,'cache-control':'no-store'});return res.end(req.method==='HEAD'?undefined:content);}
 if(!path.startsWith('/api/'))return reply(res,404,{error:'No encontrado'});
 let user;try{user=verifyInitData(req.headers['x-telegram-init-data'],token);}catch{return reply(res,401,{error:'Abre la Mini App desde Telegram o vuelve a abrirla.'});}
 const id=user.id;if(!isPilot(id))return reply(res,403,{error:'Piloto cerrado. Contacta al administrador para acceder.'});
 const quota=/^\/api\/voice-live\/[a-f0-9-]{36}\/fragments(?:\/|$)/.test(path)?fragmentQuota(id):take(id);if(!quota.ok){res.setHeader('Retry-After',String(quota.retry));return reply(res,429,{error:'Demasiadas solicitudes. Intenta nuevamente en un minuto.'});}
 const current=store.get(id),role=roleFor(id,current),admin=role==='admin',consented=current?.consent===PRIVACY_VERSION;
 if(req.method==='GET'&&path==='/api/me')return reply(res,200,{consented,role,adminMfaRequired:admin&&mfaRequired(),registrationOpen:registrationOpen(),views:consented?viewsFor(role):[],helpTopics:helpTopicsFor(role),accountVersion:consented?current.generation:null,revisions:consented?current.revisions:null,profile:consented&&role==='candidate'?current.profile:{},company:consented&&role==='company'?publicCompany(current.company):null,cv:consented&&role==='candidate'&&current.cv?{name:current.cv.name,size:current.cv.size,status:current.cv.status,proposal:current.cv.status==='review'?current.cv.proposal:null}:null,presentation:consented&&role==='candidate'?presentation.metadata(id,current.generation):null,automation:consented&&role==='candidate'?agent.autoStatus(id,current.generation):null,chatAiConsent:consented&&!!role&&agent.chatConsent.enabled(id,current.generation),chatAiPreference:consented&&!!role?agent.chatConsent.preference(id,current.generation):null,admin,externalJobsAvailable:consented&&role==='candidate'&&externalSources().length>0,externalSources:consented&&role==='candidate'?externalSources():[],cloudAiAvailable:process.env.TALVIA_GROQ_ENABLED==='true',cloudAiConsent:consented&&!!role?store.cloudConsent.preference(id,current.generation+':'+role):null,cloudNoticeVersion:CLOUD_NOTICE_VERSION,cloudPrivacyText,cvReaderEnabled:process.env.CV_ANALYSIS_ENABLED==='true'&&process.env.PDF_SCAN_ENABLED==='true',aiEnabled:process.env.AI_ENABLED==='true'||process.env.TALVIA_GROQ_ENABLED==='true',voiceLiveEnabled:consented&&role==='candidate'&&liveEnabled(),displayName:user.first_name||''});
 if(req.method==='POST'&&path==='/api/consent'){const p=await body(req);if(p.accept!==true)return reply(res,400,{error:'Se requiere aceptación explícita'});if(!current&&!newRegistrationQuota('register').ok)return reply(res,429,{error:'Registro temporalmente ocupado. Intenta más tarde.'});store.consent(id,PRIVACY_VERSION);return reply(res,200,{ok:true});}
 if(admin&&consented&&mfaRequired()&&(path==='/api/admin/mfa'||path.startsWith('/api/admin/mfa/'))){const g=current.generation,init=req.headers['x-telegram-init-data'],session=req.headers['x-talvia-mfa'];if(req.method!=='POST')return reply(res,405,{error:'Método no permitido'});if(req.headers['x-talvia-account']!==g)return reply(res,409,{error:'Actualiza tu cuenta'});const p=await body(req);if(path==='/api/admin/mfa'){const result=mfa.unlock(id,g,p.code,init);return result?reply(res,200,result):reply(res,403,{error:'Código no válido o límite de intentos alcanzado'});}if(!mfa.check(id,g,session,init))return reply(res,403,{error:'Segundo factor requerido',code:'MFA_REQUIRED'});if(path==='/api/admin/mfa/lock'){mfa.lock(id,g);return reply(res,200,{ok:true});}if(path==='/api/admin/mfa/document'){const d=typeof p.ref==='string'&&/^[a-f0-9-]{36}$/.test(p.ref)&&agent.dossier.reviewFile(id,g,p.ref);return reply(res,d&&mfa.grantDocument(id,g,session,init,p.ref,d.revision)?200:409,{ok:!!d});}return reply(res,404,{error:'No encontrado'});}
 if(admin&&consented&&mfaRequired()&&(path==='/api/admin'||path.startsWith('/api/admin/')||path.startsWith('/api/commercial/')||req.method==='DELETE'&&path==='/api/me')){req.adminMfaCheck=()=>mfa.check(id,current.generation,req.headers['x-talvia-mfa'],req.headers['x-telegram-init-data']);if(!req.adminMfaCheck())return reply(res,403,{error:'Segundo factor requerido',code:'MFA_REQUIRED'});}
 if(req.method==='DELETE'&&path==='/api/me'){if(!current)return reply(res,200,{ok:true});if(req.headers['x-talvia-account']!==current.generation||!store.remove(id,current.generation))return reply(res,409,{error:'El registro cambió. Actualiza antes de eliminar.'});live.stopOwner(id,current.generation);mfa.lock(id,current.generation);return reply(res,200,{ok:true});}
 if(!consented)return reply(res,403,{error:'Acepta el aviso de privacidad primero'});
 if(!['GET','HEAD'].includes(req.method)&&req.headers['x-talvia-account']!==current.generation)return reply(res,409,{error:'Actualiza tu cuenta'});
 if(req.method==='PUT'&&path==='/api/ai-consent'){if(!['candidate','company','admin'].includes(role))return reply(res,403,{error:'Selecciona tu espacio primero'});const p=await body(req);if(typeof p.enabled!=='boolean'||p.version!==CLOUD_NOTICE_VERSION||p.enabled&&process.env.TALVIA_GROQ_ENABLED!=='true')return reply(res,400,{error:'Preferencia o aviso no disponible. Actualiza la Mini App.'});if(!store.cloudConsent.set(id,current.generation+':'+role,p.enabled,p.version))return reply(res,409,{error:'Cuenta modificada'});return reply(res,200,{ok:true,enabled:p.enabled});}
 if(req.method==='POST'&&path==='/api/external-jobs/search'){if(role!=='candidate')return reply(res,403,{error:'Búsqueda externa no disponible'});const p=await body(req),provider=p.provider??'Jooble',board=p.board??'';if(!externalSources().some(s=>s.provider===provider&&s.board===board))return reply(res,403,{error:'Fuente no configurada'});if(p.confirm!==true)return reply(res,400,{error:'Confirma la búsqueda externa.'});let query;try{query=cleanExternalQuery(p);}catch(e){return reply(res,400,{error:e.message});}try{const found=provider==='Jooble'?await searchExternal(query):await searchAts(query,provider,board);const fresh=store.get(id);if(!fresh||fresh.generation!==current.generation||fresh.consent!==PRIVACY_VERSION||roleFor(id,fresh)!=='candidate'||!isPilot(id))return reply(res,403,{error:'Cuenta modificada'});return reply(res,200,{...found,items:externalApply.remember(id,current.generation,found.items)});}catch{return reply(res,503,{error:'Fuente temporalmente no disponible. Intenta nuevamente.'});}}
 if(path==='/api/external-applications'||path.startsWith('/api/external-applications/')){
  if(role!=='candidate')return reply(res,403,{error:'Función exclusiva de candidatos'});
  const g=current.generation;
  if(path==='/api/external-applications'){
   if(req.method==='GET')return reply(res,200,{items:externalApply.list(id,g)});
   if(req.method==='POST'){if(!externalSources().length)return reply(res,403,{error:'Búsqueda externa no disponible'});const p=await body(req);const v=externalApply.prepare(id,g,p.offerToken,p.confirm);return v?reply(res,200,v):reply(res,409,{error:'Completa y guarda nombre y puesto, o actualiza la búsqueda. Límite de 100 candidaturas.'});}
  }
  const qm=path.match(/^\/api\/external-applications\/([a-f0-9-]{36})\/questions$/);
  if(qm&&req.method==='POST'){
   const p=await body(req),draft=externalApply.draft(id,g,qm[1]),u=store.get(id);
   if(!draft||!u||p.confirm!==true||p.revision!==draft.revision||p.profileRevision!==draft.profileRevision)return reply(res,409,{error:'Revisa la candidatura y confirma la consulta.'});
   if(draft.job.provider!=='Greenhouse')return reply(res,200,{items:questionDrafts(commonApplicationQuestions(),u.profile,draft.job),notice:'Preguntas de práctica, no obtenidas del formulario original. Revisa los campos reales en el portal.'});
   if(questionsActive>=2)return reply(res,429,{error:'Consulta temporalmente ocupada'});
   questionsActive++;
   try{
    const questions=await atsQuestions(draft.job);const fresh=externalApply.draft(id,g,qm[1]);
    if(!fresh||fresh.revision!==draft.revision||fresh.profileRevision!==draft.profileRevision)return reply(res,409,{error:'Perfil o candidatura modificados'});
    return reply(res,200,{items:questionDrafts(questions,u.profile,draft.job),notice:'Solo preguntas profesionales reconocidas. Revisa todos los campos obligatorios en el portal original.'});
   }catch{return reply(res,503,{error:'Preguntas no disponibles. Consulta el portal original.'});}finally{questionsActive--;}
  }
  const actionMatch=path.match(/^\/api\/external-applications\/([a-f0-9-]{36})\/(advice|pdf)$/);
  if(actionMatch&&req.method==='POST'){
   const [,ref,kind]=actionMatch,p=await body(req),draft=externalApply.draft(id,g,ref),u=store.get(id);
   if(!draft||!u||u.generation!==g||p.revision!==draft.revision||p.profileRevision!==draft.profileRevision||u.revisions.profile!==draft.profileRevision)return reply(res,409,{error:'El perfil o candidatura cambió. Vuelve a abrirla.'});
   if(kind==='pdf'){
    if(p.confirm!==true||typeof p.contact!=='boolean')return reply(res,400,{error:'Confirma la generación de tu PDF.'});
    try{const bytes=applicationPdf(draft.job,u.profile,{contact:p.contact});if(bytes.length>512*1024)throw Error('PDF demasiado grande');return reply(res,200,{pdf:bytes.toString('base64'),filename:'TALVIA-CV.pdf'});}catch{return reply(res,400,{error:'No se pudo crear el PDF. Revisa los caracteres de tu perfil.'});}
   }
   const scope=g+':candidate',grant=store.cloudConsent.grant(id,scope);
   if(p.confirm!==true||!grant||process.env.TALVIA_GROQ_ENABLED!=='true')return reply(res,403,{error:'Activa TALVIA IA en Ajustes y confirma el envío de las etiquetas profesionales.'});
   if(!draft.fit.matchedIds.length)return reply(res,400,{error:'No hay coincidencias reconocidas para orientar con IA.'});
   if(applyAdviceActive>=2||!reserveApplyAdvice())return reply(res,429,{error:'Orientación IA temporalmente limitada. Puedes seguir usando tu borrador local.'});
   applyAdviceActive++;const controller=new AbortController();const cancel=()=>controller.abort();res.once('close',cancel);
   try{
    const result=await applicationAdvice(draft.fit,{signal:AbortSignal.any([controller.signal,AbortSignal.timeout(9000)])});
    const fresh=externalApply.draft(id,g,ref);
    if(!fresh||fresh.revision!==draft.revision||fresh.profileRevision!==draft.profileRevision||store.cloudConsent.grant(id,scope)!==grant)return reply(res,409,{error:'Permiso o información modificados'});
    return reply(res,200,result);
   }catch{return reply(res,503,{error:'Orientación IA no disponible. Conservamos la preparación local.'});}finally{res.removeListener('close',cancel);applyAdviceActive--;}
  }
  const m=path.match(/^\/api\/external-applications\/([a-f0-9-]{36})$/);
  if(m){if(req.method==='GET'){const v=externalApply.draft(id,g,m[1]);return v?reply(res,200,v):reply(res,404,{error:'Candidatura o perfil no disponible'});}if(req.method==='PUT'){const p=await body(req);const v=externalApply.change(id,g,m[1],p.revision,p.status,p.confirm);return v?reply(res,200,v):reply(res,409,{error:'Estado no válido o candidatura modificada'});}if(req.method==='DELETE'){const p=await body(req);return externalApply.remove(id,g,m[1],p.revision)?reply(res,200,{ok:true}):reply(res,409,{error:'Candidatura modificada'});}}
  return reply(res,405,{error:'Método no permitido'});
 }
 if(req.method==='POST'&&path==='/api/role'){if(admin)return reply(res,403,{error:'Rol administrativo asignado por el servidor'});const p=await body(req);if(!selectableRoles.includes(p.role))return reply(res,400,{error:'Rol no permitido'});if(!store.selectRole(id,p.role,current.generation))return reply(res,409,{error:'Tu tipo de cuenta ya está definido'});if(p.chatNoticeAccepted===true)agent.chatConsent.initialize(id,current.generation);return reply(res,200,{ok:true,role:p.role});}
 if(req.method==='PUT'&&path==='/api/profile'){if(role!=='candidate')return reply(res,403,{error:'Función exclusiva de candidatos'});const e=expected(req,current,'profile');if(!store.profile(id,cleanProfile(await body(req)),e))return reply(res,409,{error:'El perfil cambió. Vuelve a abrir la aplicación.'});return reply(res,200,{ok:true});}
 if(req.method==='PUT'&&path==='/api/company'){if(role!=='company')return reply(res,403,{error:'Función exclusiva de empresas'});const e=expected(req,current,'company');if(!store.company(id,{...cleanCompany(await body(req)),status:'pending'},e))return reply(res,409,{error:'El perfil cambió. Vuelve a abrir la aplicación.'});return reply(res,200,{ok:true});}
 if(req.method==='DELETE'&&path==='/api/cv'){if(role!=='candidate')return reply(res,403,{error:'Función exclusiva de candidatos'});const e=expected(req,current,'cv');if(!store.removeCv(id,e))return reply(res,409,{error:'El CV cambió. Actualiza antes de retirar.'});return reply(res,200,{ok:true});}
 if(path==='/api/notifications'){if(!['candidate','company'].includes(role))return reply(res,403,{error:'Sin permisos'});if(req.method==='GET')return reply(res,200,{enabled:notifications.enabled(id,current.generation)});if(req.method==='PUT'){if(req.headers['x-talvia-account']!==current.generation)return reply(res,409,{error:'Actualiza tu cuenta'});const p=await body(req);if(typeof p.enabled!=='boolean')return reply(res,400,{error:'Preferencia inválida'});if(!notifications.set(id,current.generation,p.enabled))return reply(res,409,{error:'Cuenta modificada'});return reply(res,200,{ok:true});}}
 if(path==='/api/video'||path.startsWith('/api/video/submission/')){
  const own=path==='/api/video',match=path.match(/^\/api\/video\/submission\/([a-f0-9-]{36})$/);
  if((own&&role!=='candidate')||(!own&&(!match||role!=='company')))return reply(res,403,{error:'Sin permisos'});
  if(own&&req.method==='DELETE'){if(req.headers['x-talvia-account']!==current.generation)return reply(res,409,{error:'Actualiza tu cuenta'});const p=await body(req);return reply(res,presentation.remove(id,current.generation,p.version)?200:409,{ok:true});}
  if(req.method!=='GET')return reply(res,404,{error:'No encontrado'});
  const resolve=()=>own?presentation.get(id,current.generation):presentation.companyVideo(id,current.generation,match[1]);const v=resolve();if(!v)return reply(res,404,{error:'Video no disponible'});
  if(videoDownloads>=2)return reply(res,503,{error:'Video temporalmente ocupado'});
  videoDownloads++;try{const bytes=await downloadVideo(token,v);if(resolve()?.version!==v.version)return reply(res,404,{error:'Video retirado'});res.writeHead(200,{'content-type':'video/mp4','content-length':bytes.length,'cache-control':'private, no-store','content-disposition':'inline'});return res.end(bytes);}catch{return reply(res,503,{error:'No se pudo cargar el video'});}finally{videoDownloads--;}
 }
 if(path==='/api/voice-live'||path.startsWith('/api/voice-live/')){
  if(role!=='candidate'||!liveEnabled())return reply(res,403,{error:'Práctica de voz no disponible'});
  const g=current.generation;
  if(path==='/api/voice-live'&&req.method==='GET')return reply(res,200,{notice:LIVE_NOTICE});
  if(req.method!=='GET'&&req.headers['x-talvia-account']!==g)return reply(res,409,{error:'Actualiza tu cuenta'});
  if(path==='/api/voice-live'&&req.method==='POST'){const p=await body(req);const s=live.start(id,g,p.confirm,p.progressive===true);return s?reply(res,200,s):reply(res,409,{error:'No se inició la práctica'});}
  const fragment=path.match(/^\/api\/voice-live\/([a-f0-9-]{36})\/fragments(?:\/([a-f0-9-]{36})(?:\/(\d{1,3}|commit|preview|cancel-preview))?)?$/);
  if(fragment){const [,sid,fid,part]=fragment;if(!fid&&req.method==='POST'){const p=await body(req);const f=ingress.begin(id,g,sid,p.revision,p.format,p.key);return f?reply(res,200,f):reply(res,409,{error:'No se inició la carga'});}if(fid&&!part&&req.method==='GET'){const f=ingress.status(id,g,sid,fid);return f?reply(res,200,f):reply(res,404,{error:'Carga no disponible'});}if(fid&&!part&&req.method==='DELETE')return reply(res,ingress.discard(id,g,sid,fid)?200:404,{ok:true});if(fid&&part==='preview'&&req.method==='POST'){const p=await body(req);return reply(res,p.confirm===true&&ingress.preview(id,g,sid,fid)?202:409,{ok:true});}if(fid&&part==='cancel-preview'&&req.method==='POST')return reply(res,ingress.cancelPreview(id,g,sid,fid)?200:404,{ok:true});if(fid&&part==='commit'&&req.method==='POST'){const p=await body(req);return reply(res,ingress.commit(id,g,sid,fid,p.count)?202:409,{ok:true});}if(fid&&part&&/^\d+$/.test(part)&&req.method==='PUT'){if(!ingress.status(id,g,sid,fid))return reply(res,404,{error:'Carga no disponible'});if(req.headers['content-type']!=='application/octet-stream')return reply(res,415,{error:'Formato inválido'});const bytes=await audioBody(req,MAX_CHUNK);const f=ingress.append(id,g,sid,fid,Number(part),bytes);return f?reply(res,200,f):reply(res,409,{error:'Fragmento inválido o fuera de orden'});}return reply(res,405,{error:'Método no permitido'});}
  const m=path.match(/^\/api\/voice-live\/([a-f0-9-]{36})(?:\/(audio|upload|action|events|part))?$/);if(!m)return reply(res,404,{error:'No encontrado'});
  const [,sid,action]=m;
  if(req.method==='GET'&&action==='events'){if(!live.get(id,g,sid))return reply(res,404,{error:'Sesión no disponible'});if(!voiceEvents.open(id,g,sid,res))return reply(res,429,{error:'Canal ocupado'});return;}
  if(req.method==='GET'&&!action){const s=live.get(id,g,sid);return s?reply(res,200,s):reply(res,404,{error:'Sesión caducada o no disponible'});}
  if(req.method==='GET'&&action==='part'){const q=new URL(req.url,'http://localhost').searchParams,raw=q.get('index')||'';if(!/^\d$/.test(raw))return reply(res,400,{error:'Fragmento inválido'});const bytes=live.part(id,g,sid,Number(raw),q.get('version'));if(!bytes)return reply(res,404,{error:'Audio no disponible'});res.writeHead(200,{'content-type':'audio/ogg','content-length':bytes.length,'cache-control':'private, no-store'});return res.end(bytes);}
  if(req.method==='GET'&&action==='audio'){const bytes=live.audio(id,g,sid);if(!bytes)return reply(res,404,{error:'Audio no disponible'});res.writeHead(200,{'content-type':'audio/ogg','content-length':bytes.length,'cache-control':'private, no-store'});return res.end(bytes);}
  if(req.method==='DELETE'&&!action){ingress.discardSession(id,g,sid);return reply(res,live.stop(id,g,sid)?200:404,{ok:true});}
  if(req.method==='POST'&&action==='upload'){if(!live.get(id,g,sid))return reply(res,404,{error:'Sesión no disponible'});const mime=(req.headers['content-type']||'').split(';')[0];const format={'audio/ogg':'ogg','audio/webm':'webm','audio/mp4':'mp4'}[mime];if(!['ogg','webm','mp4'].includes(format))return reply(res,415,{error:'Formato no admitido'});const raw=req.headers['x-talvia-revision'];if(typeof raw!=='string'||!/^\d{1,8}$/.test(raw))return reply(res,400,{error:'Revisión inválida'});const state=live.get(id,g,sid);if(!state||state.state!=='ready'||state.revision!==Number(raw))return reply(res,409,{error:'Sesión modificada'});const bytes=await audioBody(req);return reply(res,live.upload(id,g,sid,Number(raw),bytes,format)?202:409,{ok:true});}
  if(req.method==='POST'&&action==='action'){const p=await body(req);if(p.action==='interrupt'){const s=live.interrupt(id,g,sid,p.revision);return s?reply(res,200,s):reply(res,409,{error:'Turno modificado'});}if(p.action==='next'||p.action==='repeat'){const s=live.advance(id,g,sid,p.revision,p.action==='repeat');return s?reply(res,200,s):reply(res,409,{error:'Turno modificado'});}const ok=p.action==='question'?live.question(id,g,sid,p.revision):p.action==='review'?live.review(id,g,sid,p.revision,p.text,p.confirm):false;return reply(res,ok?202:409,ok?{ok:true}:{error:'Motor ocupado, texto no permitido o turno modificado'});}
  return reply(res,405,{error:'Método no permitido'});
 }
 if(path==='/api/commercial/plans'&&req.method==='GET'){if(role!=='company'&&role!=='admin')return reply(res,403,{error:'Sin permisos'});return reply(res,200,{simulation:true,currency:'MXN',policy:commercialVersion,plans:commercialPlans});}
 if(path==='/api/commercial/agreement'){if(role!=='company')return reply(res,403,{error:'Sin permisos'});const g=current.generation;if(req.method==='GET'){const a=agent.commercial.agreement(id,g);return a?reply(res,200,a):reply(res,403,{error:'Empresa no aprobada'});}if(req.method==='POST'){if(req.headers['x-talvia-account']!==g)return reply(res,409,{error:'Actualiza tu cuenta'});const p=await body(req);return reply(res,agent.commercial.acceptAgreement(id,g,p.policy,p.companyRevision,p.confirm)?200:409,{ok:true});}return reply(res,405,{error:'Método no permitido'});}
 if(path==='/api/commercial/summary'&&req.method==='GET'){const result=agent.commercial.summary(id,current.generation,role);return result?reply(res,200,result):reply(res,403,{error:'Sin permisos'});}
 if(path==='/api/commercial/reconciliation'&&req.method==='GET'){const result=agent.commercial.reconciliation(id,current.generation,role);return result?reply(res,200,result):reply(res,403,{error:'Sin permisos'});}
 const auditRoute=path.match(/^\/api\/commercial\/history\/([a-f0-9-]{36})$/);
 if(auditRoute&&req.method==='GET'){const result=agent.commercial.history(id,current.generation,auditRoute[1],role);return result?reply(res,200,result):reply(res,404,{error:'Historial no disponible'});}
 if(path==='/api/commercial/cases'&&req.method==='GET'){const list=agent.commercial.list(id,current.generation,role,new URL(req.url,'http://localhost').searchParams.get('after')||'');return list?reply(res,200,list):reply(res,403,{error:'Sin permisos'});}
 const labRoute=path.match(/^\/api\/commercial\/payment-lab\/([a-f0-9-]{36})$/);
 if(labRoute){if(role!=='admin')return reply(res,403,{error:'Sin permisos'});const ref=labRoute[1],g=current.generation;if(!agent.commercial.get(id,g,ref,'admin'))return reply(res,404,{error:'Caso no disponible'});if(req.method==='GET')return reply(res,200,{simulation:true,payment:agent.commercial.paymentLab.get(id,g,ref)});if(req.method==='POST'){if(req.headers['x-talvia-account']!==g)return reply(res,409,{error:'Actualiza tu cuenta'});const p=await body(req);const result=p.action==='begin'?agent.commercial.paymentLab.begin(id,g,ref,p.revision,p.confirm):p.action==='simulate'?agent.commercial.paymentLab.simulate(id,g,ref,p.confirm):p.action==='cancel'?agent.commercial.paymentLab.cancel(id,g,ref,p.confirm):null;return reply(res,result?200:409,result?{ok:true,simulation:true}:{error:'Acción no disponible o revisión modificada'});}return reply(res,405,{error:'Método no permitido'});}
 const commercialRoute=path.match(/^\/api\/commercial\/case\/([a-f0-9-]{36})$/);
 if(commercialRoute){const ref=commercialRoute[1],g=current.generation;if(req.method==='GET'){const data=agent.commercial.get(id,g,ref,role);return data?reply(res,200,data):reply(res,404,{error:'Caso no disponible'});}if(req.method==='POST'){if(req.headers['x-talvia-account']!==g)return reply(res,409,{error:'Actualiza tu cuenta'});const p=await body(req);const ok=role==='company'&&p.action==='quote'?agent.commercial.quote(id,g,ref,p.plan,p.confirm):role==='candidate'&&p.action==='confirm'?agent.commercial.confirm(id,g,ref,p.revision,p.decision,p.confirm):role==='admin'&&p.action==='review'?agent.commercial.review(id,g,ref,p.revision,p.decision,p.confirm):role==='company'&&p.action==='request-guarantee'?agent.commercial.requestGuarantee(id,g,ref,p.revision,p.reason,p.confirm):role==='admin'&&p.action==='decide-guarantee'?agent.commercial.decideGuarantee(id,g,ref,p.revision,p.decision,p.confirm):role==='admin'&&p.action==='issue-statement'?agent.commercial.issueStatement(id,g,ref,p.revision,p.confirm):role==='admin'&&p.action==='settle-statement'?agent.commercial.settleStatement(id,g,ref,p.revision,p.amount,p.externalRef,p.confirm):role==='admin'&&p.action==='void-statement'?agent.commercial.voidStatement(id,g,ref,p.revision,p.confirm):false;return reply(res,ok?200:409,ok?{ok:true}:{error:'Acción no permitida o caso modificado'});}return reply(res,405,{error:'Método no permitido'});}
 const reportRoute=path.match(/^\/api\/interview-report\/([a-f0-9-]{36})$/);
 if(reportRoute){const ref=reportRoute[1];if(role!=='candidate')return reply(res,403,{error:'Sin permisos'});if(req.method==='GET'){const report=agent.reports.candidate(id,current.generation,ref);return report?reply(res,200,report):reply(res,404,{error:'Informe no disponible'});}if(req.method==='POST'){if(req.headers['x-talvia-account']!==current.generation)return reply(res,409,{error:'Actualiza tu cuenta'});const p=await body(req);const ok=p.action==='save'?agent.reports.save(id,current.generation,ref,p):p.action==='share'?agent.reports.share(id,current.generation,ref,p):p.action==='revoke'?agent.reports.revoke(id,current.generation,ref,p):false;return reply(res,ok?200:409,ok?{ok:true}:{error:'Informe modificado o no disponible'});}return reply(res,405,{error:'Método no permitido'});}
 if(req.method==='GET'&&path==='/api/agent/historical'){if(role!=='company')return reply(res,403,{error:'Sin permisos'});const q=new URL(req.url,'http://localhost').searchParams;const data=agent.operations.historical(id,current.generation,Number(q.get('months')??12));return data?reply(res,200,data):reply(res,403,{error:'Empresa no aprobada'});}
 if(req.method==='GET'&&/^\/api\/record360\/[a-f0-9-]{36}$/.test(path)){if(!['candidate','company'].includes(role))return reply(res,403,{error:'Sin permisos'});const data=agent.record360(id,current.generation,path.split('/').at(-1),role);return data?reply(res,200,data):reply(res,404,{error:'Expediente no disponible'});}
 if(path==='/api/dossier'||path.startsWith('/api/dossier/')){
  if(role!=='candidate')return reply(res,403,{error:'Sin permisos'});
  if(path==='/api/dossier'&&req.method==='GET')return reply(res,200,agent.dossier.options(id,current.generation));
  if(req.headers['x-talvia-account']!==current.generation)return reply(res,409,{error:'Actualiza tu cuenta'});
  const m=path.match(/^\/api\/dossier\/(share|document|revoke)\/([a-f0-9-]{36})$/);
  if(m){const p=await body(req);const ok=m[1]==='revoke'&&req.method==='POST'&&p.confirm===true?agent.dossier.revoke(id,current.generation,m[2],p.revision):m[1]==='share'&&req.method==='PUT'?agent.dossier.share(id,current.generation,m[2],p):m[1]==='document'&&req.method==='DELETE'&&Number.isSafeInteger(p.revision)?agent.dossier.remove(id,current.generation,m[2],p.revision):false;return reply(res,ok?200:409,ok?{ok:true}:{error:'Documento, autorización o perfil modificado'});}
  return reply(res,404,{error:'No encontrado'});
 }
 if(path==='/api/admin/documents'&&req.method==='GET'){if(!admin)return reply(res,403,{error:'Sin permisos'});return reply(res,200,agent.dossier.queue(id,current.generation,new URL(req.url,'http://localhost').searchParams.get('after')||''));}
 if(path==='/api/admin/document-review'&&req.method==='POST'){if(!admin)return reply(res,403,{error:'Sin permisos'});if(req.headers['x-talvia-account']!==current.generation)return reply(res,409,{error:'Actualiza tu cuenta'});const p=await body(req);return reply(res,agent.dossier.review(id,current.generation,p.ref,p.revision,p.status,p.reason)?200:409,{ok:true});}
 if(path.startsWith('/api/agent')){
  if(req.method==='GET'&&path.startsWith('/api/agent/dossier/')){if(role!=='company')return reply(res,403,{error:'Sin permisos'});const ref=path.split('/').at(-1);if(!/^[a-f0-9-]{36}$/.test(ref))return reply(res,400,{error:'Candidatura inválida'});const data=agent.dossier.company(id,current.generation,ref);return data?reply(res,200,data):reply(res,404,{error:'Candidatura no disponible'});}

  if(req.method==='GET'&&path==='/api/agent/pipeline'){if(role!=='company')return reply(res,403,{error:'Sin permisos'});const q=new URL(req.url,'http://localhost').searchParams;const result=agent.operations.company(id,current.generation,{after:q.get('after')||'',stage:q.get('stage')||'',job:q.get('job')||'',interview:q.get('interview')||''});return result?reply(res,200,result):reply(res,403,{error:'Empresa no aprobada'});}
  if(req.method==='GET'&&path.startsWith('/api/agent/record/')){if(role!=='company')return reply(res,403,{error:'Sin permisos'});const ref=path.split('/').at(-1);if(!/^[a-f0-9-]{36}$/.test(ref))return reply(res,400,{error:'Candidatura inválida'});const d=agent.followup.detail(id,current.generation,ref,'company');if(!d)return reply(res,404,{error:'Candidatura no disponible'});const row=store.db.prepare('SELECT s.ref,s.job,s.profile,s.created FROM agent_submissions s WHERE s.ref=?').get(ref);return row?reply(res,200,{ref:row.ref,job:row.job,profile:JSON.parse(row.profile),created:row.created,followup:agent.followup.summary(row.ref,row.created),hasVideo:!!presentation.companyVideo(id,current.generation,ref)}):reply(res,404,{error:'Candidatura no disponible'});}

  const meeting=path.match(/^\/api\/agent\/interview\/([a-f0-9-]{36})$/);if(meeting){if(!['candidate','company'].includes(role))return reply(res,403,{error:'Sin permisos'});const ref=meeting[1];if(req.method==='GET'){if(!agent.followup.detail(id,current.generation,ref,role))return reply(res,404,{error:'Candidatura no disponible'});return reply(res,200,{slot:agent.interviews.get(id,current.generation,ref,role)});}if(req.method==='POST'&&role==='company'){if(req.headers['x-talvia-account']!==current.generation)return reply(res,409,{error:'Actualiza tu cuenta'});const p=await body(req);const ok=p.action==='cancel'?agent.interviews.decide(id,current.generation,ref,p.revision,'cancel','company'):p.action==='propose'&&agent.interviews.propose(id,current.generation,ref,p.revision,p.date,p.duration,p.notes);return reply(res,ok?200:409,ok?{ok:true}:{error:'Horario modificado, ocupado o no permitido'});}return reply(res,403,{error:'Sin permisos'});}
  const offer=path.match(/^\/api\/agent\/offer\/([a-f0-9-]{36})$/);if(offer&&req.method==='POST'){if(role!=='candidate')return reply(res,403,{error:'Sin permisos'});if(req.headers['x-talvia-account']!==current.generation)return reply(res,409,{error:'Actualiza tu cuenta'});const p=await body(req);const ok=agent.followup.decideOffer(id,current.generation,offer[1],p.revision,p.decision,p.confirm);return reply(res,ok?200:409,ok?{ok:true}:{error:'Oferta modificada o no disponible'});}
  const tracking=path.match(/^\/api\/agent\/followup\/([a-f0-9-]{36})$/);
  if(tracking){if(!['candidate','company'].includes(role))return reply(res,403,{error:'Sin permisos'});const ref=tracking[1];if(req.method==='GET'){const detail=agent.followup.detail(id,current.generation,ref,role);return detail?reply(res,200,detail):reply(res,404,{error:'Candidatura no disponible'});}if(req.method==='POST'&&role==='company'){if(req.headers['x-talvia-account']!==current.generation)return reply(res,409,{error:'Actualiza tu cuenta'});const p=await body(req);const ok=agent.followup.update(id,current.generation,ref,p.revision,p.stage,p.message);return reply(res,ok?200:409,ok?{ok:true}:{error:'Transición no permitida o candidatura modificada'});}return reply(res,403,{error:'Sin permisos'});}

  if(role==='company'&&req.method==='GET'&&path==='/api/agent/inbox'){const key=new URL(req.url,'http://localhost').searchParams.get('job');const items=agent.companyInbox(id,current.generation,key||'');return items===null?reply(res,403,{error:'Vacante no disponible'}):reply(res,200,{items});}
  if(role!=='candidate')return reply(res,403,{error:'Función exclusiva de candidatos'});
  if(req.method==='GET'&&path==='/api/agent/preferences')return reply(res,200,agent.preferences(id,current.generation));
  if(req.method==='GET'&&path==='/api/agent/shortlist'){const after=new URL(req.url,'http://localhost').searchParams.get('after')||'';if(after&&!/^[a-f0-9-]{36}$/.test(after))return reply(res,400,{error:'Cursor inválido'});return reply(res,200,agent.shortlist(id,current.generation,after));}
  if(req.method==='GET'&&path==='/api/agent/submissions')return reply(res,200,{items:agent.own(id,current.generation)});
  if(req.headers['x-talvia-account']!==current.generation)return reply(res,409,{error:'Actualiza tu cuenta'});
  if(req.method==='PUT'&&path==='/api/agent/preferences')return reply(res,agent.save(id,current.generation,await body(req))?200:409,{ok:true});
  if(req.method==='POST'&&path==='/api/agent/submit'){const p=await body(req);if(typeof p.job!=='string'||!/^[a-f0-9-]{36}$/.test(p.job))return reply(res,400,{error:'Vacante inválida'});const ref=agent.submit(id,current.generation,p.job,p.jobRevision,p.profileRevision,p.confirm,p.videoVersion??null);return ref?reply(res,200,{ref}):reply(res,409,{error:'Confirma la candidatura, completa nombre y puesto y actualiza la vacante y perfil'});}
  const m=path.match(/^\/api\/agent\/submissions\/([a-f0-9-]{36})$/);if(req.method==='DELETE'&&m)return reply(res,agent.withdraw(id,current.generation,m[1])?200:409,{ok:true});
  return reply(res,404,{error:'No encontrado'});
 }
 if(path.startsWith('/api/jobs')){
  if(!['candidate','company'].includes(role))return reply(res,403,{error:'Función no disponible para tu rol'});
  if(req.method==='GET'&&path==='/api/jobs'&&role==='candidate'){const after=new URL(req.url,'http://localhost').searchParams.get('after')||'';if(after&&!/^[a-f0-9-]{36}$/.test(after))return reply(res,400,{error:'Cursor inválido'});const q=new URL(req.url,'http://localhost').searchParams;return reply(res,200,jobs.list(id,current.generation,after,{q:q.get('q')||'',city:q.get('city')||'',modality:q.get('modality')||''}));}
  if(req.method==='GET'&&path==='/api/jobs/mine'&&role==='company')return reply(res,200,{items:jobs.mine(id,current.generation)});
  if(req.method==='GET'&&path==='/api/jobs/applications'&&role==='candidate')return reply(res,200,{items:jobs.applications(id,current.generation)});
  if(req.headers['x-talvia-account']!==current.generation)return reply(res,409,{error:'Actualiza tu cuenta'});
  if(req.method==='POST'&&path==='/api/jobs'&&role==='company'){const key=jobs.publish(id,current.generation,await body(req));return key?reply(res,201,{id:key}):reply(res,403,{error:'Empresa sin aprobación vigente o límite alcanzado'});}
  const edit=path.match(/^\/api\/jobs\/([a-f0-9-]{36})\/edit$/);if(req.method==='PUT'&&edit&&role==='company'){const p=await body(req);const ok=jobs.edit(id,current.generation,edit[1],p.revision,p);return reply(res,ok?200:409,ok?{ok:true}:{error:'Vacante modificada, cerrada o con interesados; cierra y publica otra.'});}
  const m=path.match(/^\/api\/jobs\/([a-f0-9-]{36})\/(close|apply|withdraw)$/);
  if(req.method==='POST'&&m){const [,key,action]=m;let ok=false;if(action==='close'&&role==='company')ok=jobs.close(id,current.generation,key);else if(action==='apply'&&role==='candidate')ok=jobs.apply(id,current.generation,key);else if(action==='withdraw'&&role==='candidate')ok=jobs.withdraw(id,current.generation,key);else return reply(res,403,{error:'Sin permisos'});return reply(res,ok?200:409,ok?{ok:true}:{error:'Vacante no disponible'});}
  return reply(res,403,{error:'Sin permisos'});
 }
 if(req.method==='GET'&&path==='/api/admin/companies'){if(!admin)return reply(res,403,{error:'Sin permisos'});const after=new URL(req.url,'http://localhost').searchParams.get('after')||'';if(after&&!/^[a-f0-9-]{32,36}$/.test(after))return reply(res,400,{error:'Cursor inválido'});const status=new URL(req.url,'http://localhost').searchParams.get('status')||'';if(status&&!reviewStates.includes(status))return reply(res,400,{error:'Estado inválido'});const rows=store.listCompanies(after,51,status);return reply(res,200,{items:rows.slice(0,50).map(({id,...r})=>r),next:rows.length>50?rows[49].ref:null});}
 if(req.method==='GET'&&path==='/api/company/history'){if(role!=='company')return reply(res,403,{error:'Sin permisos'});const h=store.companyHistory(current.generation);return h?reply(res,200,h):reply(res,404,{error:'Solicitud no disponible'});}
 const companyHistoryRoute=path.match(/^\/api\/admin\/company-history\/([a-f0-9-]{32,36})$/);
 if(req.method==='GET'&&companyHistoryRoute){if(!admin)return reply(res,403,{error:'Sin permisos'});const h=store.companyHistory(companyHistoryRoute[1]);return h?reply(res,200,h):reply(res,404,{error:'Solicitud no disponible'});}
 if(req.method==='POST'&&path==='/api/admin/company-review'){if(!admin)return reply(res,403,{error:'Sin permisos'});const p=await body(req);const fresh=store.get(id);if(fresh?.generation!==current.generation||fresh.consent!==PRIVACY_VERSION||!isPilot(id)||roleFor(id,fresh)!=='admin')return reply(res,403,{error:'Acceso administrativo no vigente'});if(typeof p.ref!=='string'||!/^[a-f0-9-]{32,36}$/.test(p.ref)||!Number.isSafeInteger(p.revision)||p.revision<0||!reviewStates.includes(p.status))return reply(res,400,{error:'Revisión inválida'});const reason=reviewReason(p.reason);const target=store.companyByRef(p.ref);if(!target||!isPilot(target.id)||roleFor(target.id,{role:'company'})!=='company')return reply(res,404,{error:'Solicitud no disponible'});if(!store.reviewCompany(p.ref,p.revision,p.status,reason))return reply(res,409,{error:'La solicitud cambió o la transición no está permitida'});return reply(res,200,{ok:true});}
 if(req.method==='GET'&&path==='/api/admin/operations'){if(!admin)return reply(res,403,{error:'Sin permisos'});return reply(res,200,agent.operations.admin());}
 if(req.method==='GET'&&path==='/api/admin/diagnostics'){if(!admin)return reply(res,403,{error:'Sin permisos'});return reply(res,200,{api:stats.snapshot(),resources:resources.snapshot(),bot:botHealth(process.env.DATA_DIR||'./data'),aiEnabled:process.env.AI_ENABLED==='true'});}
 if(req.method==='GET'&&path==='/api/admin'){if(!admin)return reply(res,403,{error:'Sin permisos'});return reply(res,200,store.counts());}
 return reply(res,404,{error:'No encontrado'});
 }catch(e){if(res.headersSent){res.destroy();return;}if(res.destroyed)return;const code=e?.httpStatus||((e?.code?.startsWith('SQLITE')||e?.code==='ERR_SQLITE_ERROR')?503:400);if(code===408||code===413)res.setHeader('Connection','close');return reply(res,code,{error:e?.httpStatus?e.message:'Solicitud inválida o no disponible',...(e?.responseCode==='MFA_REQUIRED'?{code:e.responseCode}:{})});}});
server.listen(Number(process.env.PORT||18220),'127.0.0.1',function(){console.log('Mini App local iniciada en puerto '+this.address().port);});
for(const sig of ['SIGTERM','SIGINT'])process.once(sig,()=>{resources.close();clearInterval(liveTimer);voiceEvents.closeAll();server.close(()=>{store.db.close();process.exit(0);});server.closeIdleConnections();setTimeout(()=>{server.closeAllConnections();},3000).unref();});
