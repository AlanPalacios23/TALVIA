import {cleanExternalQuery} from './external-jobs.mjs';
import {canInterpret} from './chat-consent.mjs';
const ttl=15*60000;
const norm=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
export function externalChatIntent(text){
 if(typeof text!=='string'||text.length>250)return null;
 const t=norm(text);
 if(['/empleo','buscar empleo externo','buscame vacantes externas','buscar vacantes externas','mis recomendaciones','recomiendame vacantes externas'].includes(t))return {type:'recommend'};
 if(['/postulaciones_externas','mis postulaciones externas','mis candidaturas externas'].includes(t))return {type:'history'};
 if(['/confirmar_busqueda','confirmar busqueda externa'].includes(t))return {type:'confirm'};
 const prepare=t.match(/^(?:\/preparar_externa|preparar externa)\s+([1-9]|1[0-5])$/);if(prepare)return {type:'prepare',index:Number(prepare[1])-1};
 const detail=t.match(/^(?:\/detalle_externa|detalle externa)\s+([1-9]|1[0-5])$/);if(detail)return {type:'detail',index:Number(detail[1])-1};
 const cmd=text.trim().match(/^\/empleo\s+([^|]+)\|([^|]+)$/i);if(cmd)return {type:'search',keywords:cmd[1].trim(),location:cmd[2].trim()};
 const natural=text.trim().match(/^(?:búscame|buscame|busca|buscar|encuentra|muéstrame|muestrame)\s+(?:vacantes|empleos)\s+extern[ao]s\s+(?:de|para)\s+(.+?)\s+en\s+(.+?)[?!.]*$/iu);if(natural)return {type:'search',keywords:natural[1],location:natural[2]};
 // Natural requests are routed locally, never executed by model output.
 if(!canInterpret(text))return null;
 const q=t.replace(/^[¿¡]+|[?!.]+$/g,'').trim();
 const queryText=q.replace(/^(?:me )?puedes (?:ayudarme a )?buscar\b/,'busca').replace(/^ayudame a encontrar\b/,'busca');
 const full=queryText.match(/^(?:(?:por favor|bien|ok|tu)[, ]+)?(?:(?:busca(?:me|r)?|encuentra(?:me)?|muestra(?:me)?|ayudame a buscar|quiero buscar|necesito encontrar)\s+(?:(?:las|unas|un|algunas)\s+)?(?:vacantes|empleos?|trabajos?|ofertas(?: de empleo)?)(?:\s+extern[ao]s)?\s+(?:de|para|como)|(?:quiero|me gustaria)\s+(?:trabajar|un empleo|un trabajo)\s+(?:de|como)|quiero que sea de)\s+(.+?)\s+en\s+(.+)$/);
 if(full)return {type:'search',keywords:full[1],location:full[2]};
 const partial=queryText.match(/^(?:(?:busca(?:me|r)?|encuentra(?:me)?|muestra(?:me)?|ayudame a buscar|quiero buscar)\s+(?:(?:las|unas|un)\s+)?(?:vacantes|empleos?|trabajos?|ofertas)(?:\s+extern[ao]s)?\s+(?:de|para|como)|(?:quiero|me gustaria)\s+(?:trabajar|un empleo|un trabajo)\s+(?:de|como)|quiero que sea de)\s+(.+)$/);
 if(partial)return {type:'collect',keywords:partial[1]};
 if(/^(?:(?:bien|ok|por favor|tu|si)[, ]+)?(?:ayudame a buscar(?:las|los)?(?:\s+(?:vacantes|empleo|trabajo))?|busca(?:me|las|los)?(?:\s+(?:(?:las|unas|un)\s+)?(?:vacantes|empleos?|trabajos?)(?:\s+extern[ao]s)?)?(?:\s+y\s+(?:aplica|postula)(?:\s+por mi)?)?|quiero buscar (?:empleo|trabajo|vacantes)|necesito (?:un )?(?:empleo|trabajo)|encuentra(?:me)? (?:vacantes|empleo))$/.test(queryText))return {type:/(?:aplica|postula)\s+por mi$/.test(q)?'searchApply':'request'};
 if(/^(?:si[, ]+)?(?:confirma(?:r|o)? (?:la )?busqueda|adelante con la busqueda|autorizo (?:la )?busqueda|si[, ]+busca)$/.test(q))return {type:'confirm'};
 if(/^(?:claro que si puedes|si puedes buscar|tu puedes buscar)$/.test(q))return {type:'request'};
 if(/^(?:prepara(?:me|r)? (?:la )?(?:candidatura|postulacion)(?: numero)?|aplica(?:r)? (?:a )?(?:la )?(?:vacante|oferta)(?: numero)?)\s+([1-9]|1[0-5])$/.test(q)){const index=Number(q.match(/\d+$/)[0])-1;return {type:'prepare',index};}
 if(/^(?:(?:tu|por favor)[, ]+)?(?:aplica|postula)(?:\s+por mi|\s+a (?:todas|las vacantes))$/.test(q))return {type:'applyHelp'};
 return null;
}
export function openExternalChat(connect,agent,{clock=Date.now}={}){
 const states=new Map();
 function current(id,g){const row=states.get(String(id));return row?.g===g&&row.until>clock()?row:null;}
 function save(id,g,state){for(const [k,v] of states)if(v.until<=clock())states.delete(k);states.delete(String(id));while(states.size>=200)states.delete(states.keys().next().value);states.set(String(id),{...state,g,until:clock()+ttl});}
 const clear=id=>states.delete(String(id));
 const labels={prepared:'Preparada · sin enviar',sent_declared:'Envío registrado por ti',interview_declared:'Entrevista registrada por ti',closed:'Cerrada'};
 async function handle(id,g,text,send,{blocked=false}={}){
  if(!connect.account(id,g))return false;
  const state=current(id,g);
  let cmd=externalChatIntent(text);
  if(!cmd&&state?.kind==='collect'&&canInterpret(text)){
   const q=text.trim().replace(/[?!.]+$/g,'').trim();
   const location=q.match(/^(?:en|ciudad:?)\s+(.+)$/iu);
   const keywords=q.match(/^(?:de|como|puesto:?)\s+(.+)$/iu);
   if(state.keywords&&location)cmd={type:'search',keywords:state.keywords,location:location[1]};
   else if(!state.keywords&&keywords)cmd={type:'collect',keywords:keywords[1]};
   else if(state.keywords&&/^[\p{Lu}][\p{L} .,-]{1,79}$/u.test(q)&&q.split(/\s+/).length<=4)cmd={type:'search',keywords:state.keywords,location:q};
  }
  if(!cmd)return false;
  if(blocked){await send(id,'Termina o cancela la acción pendiente con /cancelar antes de buscar otras vacantes.');return true;}
  if(['request','searchApply'].includes(cmd.type)&&['preview','searching'].includes(state?.kind))cmd={type:'confirm'};
  if(cmd.type==='applyHelp'||(cmd.type==='searchApply'&&state?.kind==='results')){await send(id,'Puedo preparar una candidatura privada para la vacante que elijas. Escribe «preparar externa 1» o el número de otra oferta. Tú revisas el CV y envías la solicitud en el portal original; no envío solicitudes automáticamente.');return true;}
  if(cmd.type==='history'){const rows=connect.applications.list(id,g).slice(0,15);save(id,g,{kind:'history',refs:rows.map(r=>r.ref)});await send(id,rows.length?rows.map((r,i)=>(i+1)+'. '+r.job.title+' · '+r.job.provider+' · '+labels[r.status]).join('\n').slice(0,3500)+'\nEscribe «detalle externa 1» para revisar una candidatura.':'Todavía no tienes candidaturas externas.');return true;}
  if(cmd.type==='detail'){const ref=state?.kind==='history'&&state.refs[cmd.index],draft=ref&&connect.applications.detail(id,g,ref);if(!draft){await send(id,'Consulta primero «mis postulaciones externas».');return true;}await send(id,[draft.job.title,labels[draft.status],draft.message||'Completa nombre y puesto en tu perfil para preparar el mensaje de presentación.','Abre la oferta original: '+draft.job.url,'Edita tu CV y registra el seguimiento en Empleo de la Mini App.'].join('\n\n').slice(0,3900));return true;}
  if(cmd.type==='prepare'){const token=state?.kind==='results'&&state.tokens[cmd.index];if(!token){await send(id,'Busca primero vacantes externas; los números de resultados caducan.');return true;}const row=connect.applications.prepare(id,g,token,true);if(!row){await send(id,'No se preparó la candidatura. Guarda nombre y puesto o repite la búsqueda.');return true;}await send(id,'Candidatura preparada: '+row.job.title+'. No se ha enviado nada a la empresa. Abre Empleo en Genia para revisar el mensaje y el CV adaptado.');return true;}
  if(cmd.type==='confirm'){
   if(state?.kind==='searching'){await send(id,'Ya hay una búsqueda en curso.');return true;}
   if(state?.kind!=='preview'){await send(id,'No hay una búsqueda pendiente. Escribe /empleo para comenzar.');return true;}
   const pending={...state,kind:'searching'};states.set(String(id),pending);
   const stillPending=()=>current(id,g)===pending&&!!connect.account(id,g);
   try{
    const found=await connect.search(id,g,{...state.query,...state.source,confirm:true});
    if(!stillPending())return true;
    const rows=found.items.slice(0,5);save(id,g,{kind:'results',tokens:rows.map(r=>r.offerToken),query:state.query});
    if(!rows.length){await send(id,'No encontré ofertas en esta consulta. Prueba otra ubicación o puesto, o cambia la fuente en la Mini App.');return true;}
    const blocks=rows.map((j,i)=>[(i+1)+'. '+j.title,[j.company,j.location,j.provider].filter(Boolean).join(' · '),j.salary||'Salario no publicado',j.fit?.matched?.length?'Coincidencias: '+j.fit.matched.join(', '):'',...(j.preferenceNotes||[]),j.url].filter(Boolean).join('\n'));
    let page='';for(const block of blocks){if(page&&page.length+block.length+2>3400){await send(id,page);page='';}page+=(page?'\n\n':'')+block;}if(page)await send(id,page+'\n\nEscribe «preparar externa 1» para crear un borrador privado, sin enviarlo.');return true;
   }catch{if(stillPending()){states.set(String(id),state);await send(id,'La fuente externa no está disponible o alcanzó su límite. Cuando esté disponible, escribe /confirmar_busqueda para reintentar la misma consulta o /cancelar.');}return true;}
  }
  clear(id);
  const sources=connect.sources();if(!sources.length){await send(id,'Las fuentes externas aún no están habilitadas.');return true;}
  const prefs=agent.preferences(id,g)||{};
  const prior=state?.kind==='results'?state.query:null;
  const keywords=cmd.type==='search'||cmd.type==='collect'?cmd.keywords:prior?.keywords||String(prefs.terms||'').split(',')[0].trim();
  const location=cmd.type==='search'?cmd.location:cmd.type==='collect'?null:prior?.location||prefs.city;
  let query;try{query=cleanExternalQuery({keywords,location});}catch{
   let safeKeywords='';try{if(keywords)safeKeywords=cleanExternalQuery({keywords,location:'Mexico'}).keywords;}catch{}
   save(id,g,{kind:'collect',keywords:safeKeywords});
   await send(id,safeKeywords?'Entendido: '+safeKeywords+'. ¿En qué ciudad quieres buscar? Puedes responder «en Guadalajara», por ejemplo.':'Puedo buscar vacantes reales. Dime el puesto y la ciudad, por ejemplo «Busca vacantes de operador de producción en Guadalajara».');
   return true;
  }
  const source=sources.find(s=>s.provider==='Jooble')||sources[0];
  save(id,g,{kind:'preview',query,source});
  await send(id,'Buscaré en '+source.provider+(source.board?' · '+source.board:'')+': '+query.keywords+' — '+query.location+'. '+(source.provider==='Jooble'?'Solo compartiré estos dos términos con Jooble.':'Filtraré localmente su portal público.')+' No enviaré tu CV ni postularé por ti. Responde «sí, busca» o /confirmar_busqueda para autorizar esta consulta; /cancelar para salir.');return true;
 }
 return {handle,clear};
}
