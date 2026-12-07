import {cleanExternalQuery} from './external-jobs.mjs';
import {canInterpret} from './chat-consent.mjs';
const ttl=15*60000;
const norm=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
export function externalChatIntent(text){
 if(typeof text!=='string'||text.length>250)return null;
 const t=norm(text);
 if(/^(?:retoma(?:r)? (?:mi|la) busqueda de empleo|busca con mis preferencias|busca segun mis preferencias|busca lo que tengo guardado)$/.test(t.replace(/[?!.]+$/g,'')))return {type:'savedGoal'};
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
 if(/^(?:claro que si puedes|si puedes buscar|tu puedes buscar)$/.test(q))return {type:'capability'};
 if(/^(?:prepara(?:me|r)? (?:la )?(?:candidatura|postulacion)(?: numero)?|aplica(?:r)? (?:a )?(?:la )?(?:vacante|oferta)(?: numero)?)\s+([1-9]|1[0-5])$/.test(q)){const index=Number(q.match(/\d+$/)[0])-1;return {type:'prepare',index};}
 if(/^(?:(?:tu|por favor)[, ]+)?(?:aplica|postula)(?:\s+por mi|\s+a (?:todas|las vacantes))$/.test(q))return {type:'applyHelp'};
 return null;
}
export function openExternalChat(connect,agent,{clock=Date.now}={}){
 const states=new Map(),active=new Set();
 function current(id,g){const row=states.get(String(id));return row?.g===g&&row.until>clock()?row:null;}
 function save(id,g,state){for(const [k,v] of states)if(v.until<=clock())states.delete(k);states.delete(String(id));while(states.size>=200)states.delete(states.keys().next().value);states.set(String(id),{...state,g,until:clock()+ttl});}
 const clear=id=>states.delete(String(id));
 const labels={prepared:'Preparada · sin enviar',sent_declared:'Envío registrado por ti',interview_declared:'Entrevista registrada por ti',closed:'Cerrada'};
 async function handle(id,g,text,send,{blocked=false,proposal=null,defer=false}={}){
  if(!connect.account(id,g))return false;
  const state=current(id,g);
  // Semantic proposals may only open a fresh preview; they cannot confirm or prepare.
  let cmd=proposal?{type:'proposal',keywords:proposal.keywords,location:proposal.location}:externalChatIntent(text);
  if(!cmd&&canInterpret(text)){
   const q=norm(text).replace(/^[¿¡]+|[?!.]+$/g,'').trim();
   const pick=q.match(/^(?:(?:busca(?:me)?|buscar|revisa|consulta|prueba|ahora|tambien|mejor)\s+en|cambia (?:la )?fuente a)\s+(jooble|greenhouse|lever)(?:\s+([a-z0-9_-]{1,80}))?$/);
   const providers={jooble:'Jooble',greenhouse:'Greenhouse',lever:'Lever'};
   if(/^(?:(?:busca(?:me)?|buscar|revisa|consulta|prueba)\s+en\s+)?(?:todas las fuentes|todos los proveedores|jooble[,]? greenhouse y lever)$/.test(q)||/^(?:busca(?:me)?|consulta|prueba)\s+en\s+(?:todas|todos)$/.test(q))cmd={type:'allSources'};
   else if(pick)cmd={type:'source',provider:providers[pick[1]],board:pick[2]||''};
   else if(state?.kind==='sourceChoice'&&/^[a-z0-9_-]{1,80}$/.test(q)&&connect.sources().some(s=>s.provider===state.provider&&s.board===q))cmd={type:'source',provider:state.provider,board:q};
  }
  if(!cmd&&['collect','preview','results'].includes(state?.kind)&&canInterpret(text)){
   const q=text.trim().replace(/[?!.]+$/g,'').trim();
   const location=q.match(/^(?:en|ciudad:?)\s+(.+)$/iu);
   const keywords=q.match(/^(?:de|como|puesto:?)\s+(.+)$/iu);
   const prior=state.query||state;
   const changeCity=q.match(/^(?:(?:mejor|ahora|prefiero buscar)\s+en|cambia(?: la ciudad)? a)\s+(.+)$/iu);
   if(prior.keywords&&(location||changeCity))cmd={type:'search',keywords:prior.keywords,location:(location||changeCity)[1]};
   else if(keywords)cmd={type:'proposal',keywords:keywords[1],location:prior.location||''};
   else if(state.kind==='collect'&&prior.keywords&&!prior.location&&/^[\p{L}][\p{L} .,-]{1,79}$/u.test(q)&&q.split(/\s+/).length<=4&&!/^(?:si|no|hola|gracias|claro|bien|ok|tengo|quiero|puedes)\b/i.test(norm(q)))cmd={type:'search',keywords:prior.keywords,location:q};
   else if(state.kind==='collect'&&prior.location&&!prior.keywords&&/^[\p{L}][\p{L} .,+#&()/-]{1,79}$/u.test(q)&&q.split(/\s+/).length<=8&&!/^(?:si|no|hola|gracias|claro|bien|ok|tengo|quiero|puedes)\b/i.test(norm(q)))cmd={type:'search',keywords:q,location:prior.location};
   else if(state.kind==='collect'&&!prior.keywords&&!prior.location){
    const pair=q.match(/^(.+?)\s+en\s+(.+)$/iu);
    if(pair)cmd={type:'search',keywords:pair[1].replace(/^(?:de|como)\s+/iu,''),location:pair[2]};
    else if(location)cmd={type:'proposal',keywords:'',location:location[1]};
    else if(/^[\p{L}][\p{L} .,+#&()/-]{1,79}$/u.test(q)&&q.split(/\s+/).length<=8&&!/^(?:si|no|hola|gracias|claro|bien|ok|tengo|quiero|puedes)\b/i.test(norm(q)))cmd={type:'collect',keywords:q};
   }
  }
  if(!cmd&&state?.kind==='results'&&canInterpret(text)){
   const follow=norm(text).replace(/^[¿¡]+|[?!.]+$/g,'').trim();
   const ordinal=['primera','segunda','tercera','cuarta','quinta'];
   const pick=follow.match(/^(?:me interesa|quiero ver|elige|hablame de|muestrame) (?:la |el )?(?:oferta |vacante )?([1-5]|primera|segunda|tercera|cuarta|quinta)$/);
   if(pick)cmd={type:'resultDetail',index:ordinal.includes(pick[1])?ordinal.indexOf(pick[1]):Number(pick[1])-1};
   else if(/^(?:cuanto paga|que requisitos tiene|dame mas detalles|hablame mas|dime mas)(?: esa| esta| esa vacante| esta oferta)?$/.test(follow))cmd={type:'focusedDetail'};
   else if(/^(?:prepara(?:me)? (?:la|esa|esta) candidatura|prepara(?:me)? esa|me interesa esa|quiero esa|aplica a esa|postula a esa)$/.test(follow))cmd={type:'focusedDraft'};
   const comparison=follow.match(/^(?:compara|comparame) (?:la )?([1-5]|primera|segunda|tercera|cuarta|quinta) (?:y|con) (?:la )?([1-5]|primera|segunda|tercera|cuarta|quinta)$/);
   if(comparison)cmd={type:'compare',indices:comparison.slice(1).map(v=>ordinal.includes(v)?ordinal.indexOf(v):Number(v)-1)};
  }
  if(!cmd&&state?.kind==='results'&&canInterpret(text)){
   const q=norm(text).replace(/^[¿¡]+|[?!.]+$/g,'').trim();
   if(/^(?:cual(?: de (?:ellas|las vacantes))? (?:me )?recomiendas|cual (?:es la mejor|me conviene mas)|que (?:vacante|oferta) (?:me )?recomiendas|cual me conviene)$/.test(q))cmd={type:'recommendResult'};
   const detail=q.match(/^(?:(?:dame|muestra(?:me)?|quiero ver)\s+(?:los\s+)?(?:detalles|requisitos|informacion)\s+(?:de|sobre)|(?:que requisitos tiene|cuanto paga|cual es el salario de|hablame de|detalles de))\s+(?:la\s+)?(?:(?:vacante|oferta)(?: numero)?\s+)?([1-5]|primera|segunda|tercera|cuarta|quinta)$/);
   if(detail){const index=['primera','segunda','tercera','cuarta','quinta'].indexOf(detail[1]);cmd={type:'resultDetail',index:index<0?Number(detail[1])-1:index};}
  }
  if(!cmd)return false;
  if(blocked){await send(id,'Termina o cancela la acción pendiente con /cancelar antes de buscar otras vacantes.');return true;}
  if(cmd.type==='allSources'){
   const prior=state?.query,all=connect.sources();
   if(!prior){await send(id,'Dime el puesto y la ciudad primero. Después puedo consultar varias fuentes en una sola búsqueda.');return true;}
   if(!all.length||all.length>6){await send(id,'Para mantener la búsqueda acotada, elige un proveedor concreto.');return true;}
   cmd={type:'search',keywords:prior.keywords,location:prior.location,batch:all};
  }
  if(cmd.type==='source'){
   const configured=connect.sources().filter(s=>s.provider===cmd.provider);
   if(!configured.length){await send(id,cmd.provider+' no está disponible ahora. Puedes usar otra fuente habilitada.');return true;}
   const prior=state?.query;
   if(!prior){await send(id,'Primero dime qué puesto y ciudad te interesan. Después podemos elegir '+cmd.provider+'.');return true;}
   const chosen=cmd.board?configured.find(s=>s.board===cmd.board):configured.length===1?configured[0]:null;
   if(!chosen){
    save(id,g,{kind:'sourceChoice',provider:cmd.provider,query:prior});
    await send(id,'¿En qué bolsa de '+cmd.provider+' quieres buscar? Tengo: '+configured.map(s=>s.board||s.provider).join(', ')+'. Responde con una de ellas.');return true;
   }
   cmd={type:'search',keywords:prior.keywords,location:prior.location,source:chosen};
  }
  if(cmd.type==='capability'&&state?.kind==='preview'){await send(id,'Sí, puedo buscar vacantes reales. Tengo lista la consulta; responde «sí, busca» para autorizarla.');return true;}
  if(cmd.type==='capability'&&state?.kind==='results'){await send(id,'Sí, puedo buscar vacantes reales y preparar candidaturas. Puedes elegir una de las ofertas o pedirme otra búsqueda.');return true;}
  if(cmd.type==='capability')cmd={type:'request'};
  if(['request','searchApply'].includes(cmd.type)&&['preview','searching'].includes(state?.kind))cmd={type:'confirm'};
  if(cmd.type==='applyHelp'||(cmd.type==='searchApply'&&state?.kind==='results')){await send(id,'Puedo preparar una candidatura privada para la vacante que elijas. Escribe «preparar externa 1» o el número de otra oferta. Tú revisas el CV y envías la solicitud en el portal original; no envío solicitudes automáticamente.');return true;}
  if(cmd.type==='focusedDetail'||cmd.type==='focusedDraft'){
   if(!Number.isInteger(state?.focus)||!state.rows?.[state.focus]){await send(id,'¿A cuál oferta te refieres? Dime el número para no confundirlas.');return true;}
   if(cmd.type==='focusedDraft'){await send(id,'¿Quieres preparar la candidatura de la oferta '+(state.focus+1)+': '+state.rows[state.focus].title+'? Escribe «preparar externa '+(state.focus+1)+'». No enviaré nada automáticamente.');return true;}
   cmd={type:'resultDetail',index:state.focus};
  }
  if(cmd.type==='compare'){
   const [a,b]=cmd.indices,rows=state?.rows||[];
   if(a===b||!rows[a]||!rows[b]){await send(id,'Elige dos números distintos de las ofertas actuales para compararlas.');return true;}
   const summary=i=>{const j=rows[i];return [(i+1)+'. '+j.title,[j.company,j.location,j.provider].filter(Boolean).join(' · '),'Salario: '+(j.salary||'no publicado'),'Coincidencias declaradas: '+(j.fit?.matched?.join(', ')||'no identificadas'),j.url].filter(Boolean).join('\n');};
   await send(id,[summary(a),summary(b),'Compara los requisitos originales. Sin salarios comparables publicados, no puedo afirmar cuál paga más.'].join('\n\n').slice(0,3900));return true;
  }
  if(cmd.type==='recommendResult'){
   const rows=state?.rows||[];
   const best=rows.find(j=>j.fit?.matched?.length);
   if(!rows.length){await send(id,'Todavía no tengo ofertas para comparar. Podemos buscar con otro puesto o ciudad.');return true;}
   if(!best){await send(id,'Tengo '+rows.length+' ofertas, pero no hay coincidencias de habilidades declaradas suficientes para recomendar una con fundamento. Puedes revisar la primera o actualizar tu perfil.');return true;}
   state.focus=rows.indexOf(best);
   await send(id,'Revisaría primero la oferta '+(rows.indexOf(best)+1)+': '+best.title+'. Coincide con habilidades declaradas: '+best.fit.matched.join(', ')+'. Esto no garantiza contratación. Revisa los requisitos originales antes de decidir.');return true;
  }
  if(cmd.type==='resultDetail'){
   const j=state?.rows?.[cmd.index];
   if(!j){await send(id,'No tengo esa oferta en los resultados actuales. Elige un número de la última búsqueda.');return true;}
   state.focus=cmd.index;
   await send(id,[j.title,[j.company,j.location,j.provider].filter(Boolean).join(' · '),j.salary?'Salario publicado: '+j.salary:'Salario no publicado',j.snippet?'Extracto del anuncio: '+j.snippet:'La fuente no proporcionó una descripción. Consulta el anuncio original.',j.fit?.matched?.length?'Habilidades declaradas que coinciden: '+j.fit.matched.join(', '):'',j.url,'Si te interesa, puedo preparar una candidatura privada.'].filter(Boolean).join('\n\n').slice(0,3900));return true;
  }
  if(cmd.type==='history'){const rows=connect.applications.list(id,g).slice(0,15);save(id,g,{kind:'history',refs:rows.map(r=>r.ref)});await send(id,rows.length?rows.map((r,i)=>(i+1)+'. '+r.job.title+' · '+r.job.provider+' · '+labels[r.status]).join('\n').slice(0,3500)+'\nEscribe «detalle externa 1» para revisar una candidatura.':'Todavía no tienes candidaturas externas.');return true;}
  if(cmd.type==='detail'){const ref=state?.kind==='history'&&state.refs[cmd.index],draft=ref&&connect.applications.detail(id,g,ref);if(!draft){await send(id,'Consulta primero «mis postulaciones externas».');return true;}await send(id,[draft.job.title,labels[draft.status],draft.message||'Completa nombre y puesto en tu perfil para preparar el mensaje de presentación.','Abre la oferta original: '+draft.job.url,'Edita tu CV y registra el seguimiento en Empleo de la Mini App.'].join('\n\n').slice(0,3900));return true;}
  if(cmd.type==='prepare'){const token=state?.kind==='results'&&state.tokens[cmd.index];if(!token){await send(id,'Busca primero vacantes externas; los números de resultados caducan.');return true;}const row=connect.applications.prepare(id,g,token,true);if(!row){await send(id,'No se preparó la candidatura. Guarda nombre y puesto o repite la búsqueda.');return true;}await send(id,'Candidatura preparada: '+row.job.title+'. No se ha enviado nada a la empresa. Abre Empleo en Genia para revisar el mensaje y el CV adaptado.');return true;}
  if(cmd.type==='confirm'){
   if(state?.kind==='searching'){await send(id,'Ya hay una búsqueda en curso.');return true;}
   if(state?.kind!=='preview'){await send(id,'No hay una búsqueda pendiente. Escribe /empleo para comenzar.');return true;}
   if(defer&&(active.has(String(id))||active.size>=3)){await send(id,'Ahora hay búsquedas en curso. Tu consulta sigue lista; responde «sí, busca» para reintentar en unos momentos.');return true;}
   const pending={...state,kind:'searching'};states.set(String(id),pending);
   const stillPending=()=>current(id,g)===pending&&!!connect.account(id,g);
   const run=async()=>{try{
    let found,coverage='';
    if(state.batch){
     const groups=[],failed=[];
     for(const source of state.batch){
      if(!stillPending())return true;
      if(!connect.sources().some(s=>s.provider===source.provider&&s.board===source.board)){failed.push(source);continue;}
      try{const result=await connect.search(id,g,{...state.query,...source,confirm:true});groups.push({source,items:result.items});}
      catch{failed.push(source);}
     }
     if(!stillPending())return true;
     if(!groups.length)throw Error('Fuentes no disponibles');
     const seen=new Set(),items=[];
     // Interleave sources; do not let one provider hide the others.
     for(let i=0;i<5&&items.length<5;i++)for(const group of groups){
      const j=group.items[i];if(!j||items.length>=5)continue;
      const key=j.url||j.offerToken;if(seen.has(key))continue;seen.add(key);items.push(j);
     }
     const label=s=>s.provider+(s.board?' · '+s.board:'');
     coverage='Consulté '+groups.length+' de '+state.batch.length+' fuentes. '+(failed.length?'No disponibles: '+failed.map(label).join(', ')+'. ':'')+'Muestro hasta cinco resultados, no el total del mercado.';
     found={items};
    }else found=await connect.search(id,g,{...state.query,...state.source,confirm:true});
    if(!stillPending())return true;
    const rows=found.items.slice(0,5);save(id,g,{kind:'results',tokens:rows.map(r=>r.offerToken),rows:structuredClone(rows),query:state.query,source:state.source});
    const delivered=current(id,g);
    const publish=async message=>{if(current(id,g)===delivered&&connect.account(id,g))await send(id,message);};
    if(coverage)await publish(coverage);
    if(!rows.length){await publish('No encontré ofertas en esta consulta. Prueba otra ubicación o puesto, o cambia la fuente en la Mini App.');return true;}
    const blocks=rows.map((j,i)=>[(i+1)+'. '+j.title,[j.company,j.location,j.provider].filter(Boolean).join(' · '),j.salary||'Salario no publicado',j.fit?.matched?.length?'Coincidencias: '+j.fit.matched.join(', '):'',...(j.preferenceNotes||[]),j.url].filter(Boolean).join('\n'));
    let page='';for(const block of blocks){if(page&&page.length+block.length+2>3400){await publish(page);page='';}page+=(page?'\n\n':'')+block;}if(page)await publish(page+'\n\nEscribe «preparar externa 1» para crear un borrador privado, sin enviarlo.');return true;
   }catch{if(stillPending()){states.set(String(id),state);await send(id,'La fuente externa no está disponible o alcanzó su límite. Puedes cambiar de proveedor sin repetir el puesto y la ciudad, o usar /confirmar_busqueda para reintentar la misma consulta o /cancelar.');}return true;}};
   if(defer){active.add(String(id));void run().catch(()=>{}).finally(()=>active.delete(String(id)));return true;}
   return run();
  }
  clear(id);
  const sources=connect.sources();if(!sources.length){await send(id,'Las fuentes externas aún no están habilitadas.');return true;}
  const prefs=agent.preferences(id,g)||{};
  const prior=cmd.type!=='savedGoal'&&['results','preview','collect'].includes(state?.kind)?state.query||state:null;
  const keywords=['search','collect','proposal'].includes(cmd.type)?cmd.keywords:prior?.keywords||String(prefs.terms||'').split(',')[0].trim();
  const location=['search','proposal'].includes(cmd.type)?cmd.location:cmd.type==='collect'?prior?.location||null:prior?.location||prefs.city;
  let query;try{query=cleanExternalQuery({keywords,location});}catch{
   let safeKeywords='',safeLocation='';try{if(keywords)safeKeywords=cleanExternalQuery({keywords,location:'Mexico'}).keywords;}catch{}
   try{if(location)safeLocation=cleanExternalQuery({keywords:'empleo',location}).location;}catch{}
   save(id,g,{kind:'collect',keywords:safeKeywords,location:safeLocation});
   await send(id,safeKeywords?'Entendido: '+safeKeywords+'. ¿En qué ciudad quieres buscar? Puedes responder «en Guadalajara», por ejemplo.':safeLocation?'Perfecto, en '+safeLocation+'. ¿Qué puesto te interesa?':'Puedo buscar vacantes reales. Dime el puesto y la ciudad, por ejemplo «Busca vacantes de operador de producción en Guadalajara».');
   return true;
  }
  if(cmd.batch){
   save(id,g,{kind:'preview',query,batch:cmd.batch});
   await send(id,'Buscaré '+query.keywords+' — '+query.location+' en '+cmd.batch.map(s=>s.provider+(s.board?' · '+s.board:'')).join(', ')+'. Solo compartiré estos dos términos con Jooble si está en la lista; las bolsas ATS se filtran localmente. No enviaré tu CV. Responde «sí, busca» para autorizar todas estas consultas o /cancelar.');return true;
  }
  const preferred=cmd.source||(cmd.type==='savedGoal'?null:state?.source);
  const source=(preferred&&sources.find(s=>s.provider===preferred.provider&&s.board===preferred.board))||sources.find(s=>s.provider==='Jooble')||sources[0];
  save(id,g,{kind:'preview',query,source});
  await send(id,(cmd.type==='savedGoal'?'Retomo tus preferencias guardadas. ':'')+'Buscaré en '+source.provider+(source.board?' · '+source.board:'')+': '+query.keywords+' — '+query.location+'. '+(source.provider==='Jooble'?'Solo compartiré estos dos términos con Jooble.':'Filtraré localmente su portal público.')+' No enviaré tu CV ni postularé por ti. Responde «sí, busca» o /confirmar_busqueda para autorizar esta consulta; /cancelar para salir.');return true;
 }
 return {handle,clear,propose(id,g,proposal,send,options={}){if(!proposal||typeof proposal.keywords!=='string'||typeof proposal.location!=='string')return false;return handle(id,g,'',send,{...options,proposal});}};
}
