import {randomBytes} from 'node:crypto';
import {isPilot,PRIVACY_VERSION} from './core.mjs';
import {roleFor} from './roles.mjs';
import {normalizeSearch} from './jobs.mjs';
import {cleanPreferences,explainOpportunity} from './agent.mjs';
import {openPresentation} from './presentation.mjs';
import {openNotifications} from './notifications.mjs';
import {stages,cleanMessage} from './followup.mjs';
import {memoryFields,missingFields,cleanAnswer,applyMemory} from './professional-memory.mjs';
const TTL=15*60*1000;
const labels={name:'Nombre',headline:'Puesto',city:'Ciudad',education:'Estudios',experience:'Experiencia',skills:'Habilidades'};
export function intent(text){
 const t=normalizeSearch(text).replace(/^[¿¡]+|[?!.]+$/g,'');
 if(['/agente','estado del agente','mi agente'].includes(t))return {type:'autoStatus'};
 if(['/pausar','pausar agente','desactivar agente'].includes(t))return {type:'autoPause'};
 const start=t.match(/^(?:\/auto|activar agente|postulaciones automaticas)(?:\s+([1-5]))?$/);if(start)return {type:'autoStart',limit:start[1]?Number(start[1]):null};
 if(['/avisos activar','activar avisos'].includes(t))return {type:'noticesOn'};
 if(['/avisos desactivar','desactivar avisos'].includes(t))return {type:'noticesOff'};
 if(['/memoria','mi memoria','que sabes de mi','que recuerdas de mi'].includes(t))return {type:'memory'};
 const edit=t.match(/^\/?editar\s+(puesto|experiencia|habilidades|estudios|habilidades blandas|idiomas|disponibilidad)$/);if(edit){const keys={puesto:'headline',experiencia:'experience',habilidades:'skills',estudios:'education','habilidades blandas':'softSkills',idiomas:'languages',disponibilidad:'availability'};return {type:'editMemory',field:keys[edit[1]]};}
 if(/^\/vacantes(?:\s|$)/.test(t))return {type:'search',query:text.trim().slice(9).trim()};
 const m=t.match(/^(?:buscame|busca|buscar|encuentra|muestrame|quiero ver|quiero buscar|hay)\s+(?:me\s+)?(?:vacantes|empleos|trabajo|oportunidades)(?:\s+(?:de|para|en)\s+(.+?))?[?!.]*$/);
 if(m)return {type:'search',query:m[1]||''};
 if(['/preferencias','mis preferencias','configurar preferencias','cambiar preferencias'].includes(t))return {type:'preferences'};
 if(['/postulaciones','mis postulaciones','mis candidaturas','como van mis postulaciones','seguimiento','como va mi proceso'].includes(t))return {type:'history'};
 if(['/mas','mas vacantes','ver mas'].includes(t))return {type:'more'};
 if(['/cancelar','cancelar'].includes(t))return {type:'cancel'};
 if(['/completar','completar perfil','completa mi perfil'].includes(t))return {type:'profile'};
 const track=t.match(/^\/?(detalle|seguimiento|responder)\s+(\d+)$/);if(track)return {type:track[1]==='responder'?'replyFollowup':'detailFollowup',value:track[2]};
 const withVideo=t.match(/^\/?postular\s+(\d+)\s+con video$/);if(withVideo)return {type:'postular',value:withVideo[1],withVideo:true};const action=t.match(/^\/?(postular|confirmar|retirar)\s+([a-z0-9]+)$/);if(action)return {type:action[1],value:action[2]};
 return null;
}
export function openCandidateChat(db,store,jobs,agent,{clock=Date.now}={}){
 db.exec("CREATE TABLE IF NOT EXISTS candidate_chat(id TEXT PRIMARY KEY,generation TEXT NOT NULL,data TEXT NOT NULL,expires INTEGER NOT NULL); CREATE TRIGGER IF NOT EXISTS talvia_delete_candidate_chat AFTER DELETE ON users BEGIN DELETE FROM candidate_chat WHERE id=OLD.id; END;");
 const presentation=openPresentation(db),notifications=openNotifications(db);
 function account(id){const u=store.get(id);return isPilot(id)&&u?.consent===PRIVACY_VERSION&&roleFor(id,u)==='candidate'?u:null;}
 function state(id,u){const r=db.prepare('SELECT data,expires FROM candidate_chat WHERE id=? AND generation=?').get(String(id),u.generation);if(r&&r.expires<=clock()){clear(id,u);return null;}return r?JSON.parse(r.data):null;}
 function save(id,u,s){if(account(id)?.generation!==u.generation)return false;db.prepare('DELETE FROM candidate_chat WHERE expires<=?').run(clock());db.prepare('INSERT INTO candidate_chat(id,generation,data,expires) VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET generation=excluded.generation,data=excluded.data,expires=excluded.expires').run(String(id),u.generation,JSON.stringify(s),clock()+TTL);return true;}
 function clear(id,u){db.prepare('DELETE FROM candidate_chat WHERE id=? AND generation=?').run(String(id),u.generation);}
 const questions=['¿Qué puestos o habilidades buscas? Escríbelos separados por comas, o escribe «cualquiera».','¿En qué ciudad buscas empleo? Escribe «cualquiera» para no limitar la ubicación.','¿Qué modalidad prefieres? Presencial, Remoto, Híbrido o cualquiera.','¿Cuál es tu salario mínimo mensual en MXN? Escribe solo el número, o 0 para no filtrar.'];
 function askMemory(id,u,field,send){save(id,u,{kind:'memoryAnswer',field,revision:u.revisions.profile});return send(id,memoryFields[field].question+'\nResponde con «respuesta:» seguido de tus datos ficticios. Escribe /cancelar para salir.');}
 function textProfile(p){return Object.keys(labels).map(k=>labels[k]+': '+(p[k]||'No indicado')).join('\n');}
 async function search(id,u,send,query='',after=''){
  if(query.length>120)return send(id,'Escribe un puesto o palabra clave de hasta 120 caracteres.');
  const prefs=agent.preferences(id,u.generation);const filters={...prefs,terms:query||prefs.terms};let page=jobs.list(id,u.generation,after),items=[];
  for(let i=0;i<5;i++){items=page.items.map(j=>({...j,...explainOpportunity(j,filters,u.profile)})).filter(j=>j.matchesPreferences);if(items.length||!page.next||i===4)break;page=jobs.list(id,u.generation,page.next);}
  // Show all matches on the scanned page in bounded individual messages. A result number is valid only for this session.
  const result=items.slice(0,10);const remaining=items.length>10;const next=remaining?result.at(-1).id:page.next;
  save(id,u,{kind:'results',query,next,items:result.map(j=>({id:j.id,revision:j.revision,title:j.title,company:j.company}))});
  if(!result.length)return send(id,next?'No encontré coincidencias en estas páginas. Escribe «más vacantes» para continuar.':'No encontré vacantes internas con esos criterios. Puedes cambiar tus preferencias con /preferencias.');
  await send(id,'Encontré estas oportunidades ficticias en TALVIA. Escribe «postular 1» (o el número correspondiente) para revisar el envío. No enviaré nada sin tu autorización. Si tienes video de presentación, puedes escribir «postular 1 con video».');
  for(const [i,j] of result.entries())await send(id,[(i+1)+'. '+j.title,j.company+' · '+j.city+' · '+j.modality,j.salary||'Salario no publicado',j.description.slice(0,1000),...j.reasons,...j.questions].filter(Boolean).join('\n').slice(0,3500));
  if(next)await send(id,'Escribe «más vacantes» para seguir buscando.');
 }
 return {async readIntent(id,classified,send){const u=account(id);if(!u)return false;const current=state(id,u);if(current&&['confirm','withdraw','memoryAnswer','memoryConfirm','preferences','autoConfirm','followupAnswer','followupConfirm'].includes(current.kind)){await send(id,'Termina o cancela la acción pendiente antes de iniciar otra consulta.');return false;}if(classified.intent==='search'){await search(id,u,send,classified.query||'');return true;}if(classified.intent==='history')return this.handle(id,'mis postulaciones',send);if(classified.intent==='memory')return this.handle(id,'mi memoria',send);return false;},async handle(id,text,send){
  const u=account(id);if(!u||typeof text!=='string'||!text.trim())return false;const cmd=intent(text),s=state(id,u),t=text.trim();
  if(cmd?.type==='autoStatus'){const a=agent.autoStatus(id,u.generation);await send(id,!a.available?'Automatización desactivada por administración.':a.active?'Agente activo. Máximo '+a.limit+' por 24 horas. Enviadas en las últimas 24 h: '+a.sent24h+'. Vigente hasta '+new Date(a.expires).toISOString()+'. Escribe «pausar agente» para detenerlo.':'Agente inactivo. Escribe «activar agente 2» para preparar una autorización de hasta 2 postulaciones por 24 horas.');return true;}
  if(cmd?.type==='autoPause'){if(s?.kind==='autoConfirm')clear(id,u);agent.autoPause(id,u.generation);await send(id,'Agente pausado. No se enviarán nuevas postulaciones automáticas. Las anteriores siguen vigentes; consulta «mis postulaciones» para retirarlas.');return true;}
  if(cmd?.type==='noticesOn'||cmd?.type==='noticesOff'){const enabled=cmd.type==='noticesOn';notifications.set(id,u.generation,enabled);if(!enabled&&s?.kind==='autoConfirm')clear(id,u);await send(id,enabled?'Avisos de Telegram activados.':'Avisos desactivados y agente automático pausado.');return true;}
  if(cmd?.type==='autoStart'){if(!cmd.limit){await send(id,'Indica el máximo de postulaciones automáticas por 24 horas, de 1 a 5. Ejemplo: «activar agente 2».');return true;}const preview=agent.autoPreview(id,u.generation,cmd.limit);if(!preview){await send(id,'No puedo activar el agente. Debe estar habilitado por administración, necesitas nombre y puesto, preferencias con palabras clave, modalidad, salario mínimo mensual y ciudad exacta (opcional solo para Remoto), y avisos activados. Usa «mis preferencias» y «activar avisos».');return true;}const code=randomBytes(4).toString('hex');clear(id,u);const p=preview.prefs;await send(id,'Autorización de 7 días para vacantes internas ficticias: máximo '+preview.limit+' por cada 24 horas. Solo títulos con una de tus palabras clave: '+p.terms+'; ciudad: '+(p.city||'cualquiera para remoto')+'; modalidad: '+p.modality+'; mínimo publicado: '+p.minSalary+' MXN/mes. No se envían CV, contacto, video, ni otros campos de memoria. Se compartirán estos datos exactos:');const data=textProfile(preview.profile);for(let i=0;i<data.length;i+=3000)await send(id,data.slice(i,i+3000));save(id,u,{kind:'autoConfirm',code,preview:{limit:preview.limit,prefs:preview.prefs,profileRevision:preview.profileRevision}});await send(id,'Para permitir envíos sin confirmación individual durante 7 días, escribe /confirmar '+code+'. Puedes detenerlos con «pausar agente». Cambios de perfil o preferencias requieren nueva autorización.');return true;}
  if(cmd?.type==='cancel'){clear(id,u);await send(id,'Conversación de trabajo cancelada. Para detener una autorización automática vigente escribe «pausar agente».');return true;}
  if(cmd?.type==='preferences'){save(id,u,{kind:'preferences',step:0,data:{}});await send(id,questions[0]);return true;}
  if(cmd?.type==='search'){await search(id,u,send,cmd.query);return true;}
  if(cmd?.type==='more'){if(s?.kind==='results'&&s.next)await search(id,u,send,s.query,s.next);else await send(id,'No hay más resultados de esta búsqueda. Escribe «búscame vacantes».');return true;}
  if(cmd?.type==='profile'){const missing=missingFields(u.profile);if(missing.length)await askMemory(id,u,missing[0],send);else await send(id,'Tus campos profesionales principales están completos. Escribe «mi memoria» para revisarlos o «editar experiencia» para corregirlos.');return true;}
  if(cmd?.type==='editMemory'){await askMemory(id,u,cmd.field,send);return true;}
  if(cmd?.type==='memory'){const parts=Object.entries(memoryFields).map(([k,v])=>v.label+': '+(u.profile[k]||'No indicado'));await send(id,'Tu memoria profesional contiene datos que tú has guardado. Puedes corregirlos o vaciarlos en Mi perfil. No almaceno toda la conversación como memoria.');for(const p of parts)for(let i=0;i<p.length;i+=3000)await send(id,p.slice(i,i+3000));return true;}
  if(s?.kind==='memoryAnswer'&&/^respuesta\s*:/i.test(t)){let value;try{value=cleanAnswer(s.field,t.replace(/^respuesta\s*:/i,''));}catch{await send(id,'Respuesta vacía o demasiado larga. '+memoryFields[s.field].question);return true;}const code=randomBytes(4).toString('hex');save(id,u,{kind:'memoryConfirm',field:s.field,value,revision:s.revision,code});await send(id,'Propuesta para '+memoryFields[s.field].label+' (sustituye el campo anterior):');for(let i=0;i<value.length;i+=3000)await send(id,value.slice(i,i+3000));await send(id,'Para guardar exactamente esta respuesta, escribe /confirmar '+code+'. Si no, /cancelar.');return true;}
  if(s?.kind==='memoryAnswer'&&!cmd&&!t.startsWith('/')){await send(id,'Escribe «respuesta:» seguida de tu respuesta profesional, o /cancelar. No guardaré un mensaje casual como dato del perfil.');return true;}
  if(cmd?.type==='history'){const rows=agent.own(id,u.generation).slice(0,20);save(id,u,{kind:'history',items:rows.map(r=>r.ref)});await send(id,rows.length?rows.map((r,i)=>(i+1)+'. '+r.title+' — '+(r.status==='sent'?r.followup.label:'Vacante no disponible')+(r.automatic?' (automática)':'')).join('\n').slice(0,3500)+'\nEscribe «detalle 1» para ver novedades, «responder 1» si hay una solicitud de información o «retirar 1» para retirar la candidatura.':'Todavía no has enviado candidaturas.');return true;}
  if(cmd?.type==='detailFollowup'||cmd?.type==='replyFollowup'){const ref=s?.kind==='history'&&s.items[Number(cmd.value)-1];const d=ref&&agent.followup.detail(id,u.generation,ref);if(!d){await send(id,'Consulta primero «mis postulaciones».');return true;}if(cmd.type==='detailFollowup'){await send(id,d.title+' — '+d.label+(d.available?'':' (vacante no disponible)')+'. Historial registrado por TALVIA:');for(const e of d.events.slice(-10))await send(id,(stages[e.stage]||e.stage)+' · '+(e.actor==='company'?'Empresa':'Candidato')+' · '+(e.at?new Date(e.at).toISOString().slice(0,10):'fecha no registrada')+'\n'+(e.message||'Sin mensaje adicional'));return true;}if(!d.available||d.stage!=='info_requested'){await send(id,'No hay una solicitud de información pendiente para esta candidatura.');return true;}save(id,u,{kind:'followupAnswer',ref,revision:d.revision});await send(id,'Solicitud de la empresa: '+(d.events.at(-1)?.message||'Consulta el expediente')+'\nEscribe «respuesta:» seguido de una respuesta profesional ficticia (máximo 1200 caracteres). No se enviará hasta que confirmes.');return true;}
  if(s?.kind==='followupAnswer'&&/^respuesta\s*:/i.test(t)){let value;try{value=cleanMessage(t.replace(/^respuesta\s*:/i,''),true);}catch{await send(id,'Respuesta no válida. Máximo 1200 caracteres.');return true;}const code=randomBytes(4).toString('hex');save(id,u,{kind:'followupConfirm',ref:s.ref,revision:s.revision,value,code});await send(id,'La empresa recibirá exactamente esta respuesta: \n'+value+'\nPara enviarla escribe /confirmar '+code+' o /cancelar.');return true;}
  if(s?.kind==='followupAnswer'&&!cmd&&!t.startsWith('/')){await send(id,'Escribe «respuesta:» seguida de tu mensaje profesional, o /cancelar.');return true;}
  if(cmd?.type==='retirar'){const ref=s?.kind==='history'&&s.items[Number(cmd.value)-1];if(!ref){await send(id,'Consulta primero «mis postulaciones».');return true;}const code=randomBytes(4).toString('hex');save(id,u,{kind:'withdraw',ref,code});await send(id,'Para retirar el acceso futuro de la empresa, escribe /confirmar '+code+'.');return true;}
  if(cmd?.type==='postular'){const selected=s?.kind==='results'&&s.items[Number(cmd.value)-1];if(!selected){await send(id,'Primero escribe «búscame vacantes» y elige un número de los resultados.');return true;}if(!u.profile.name||!u.profile.headline){await send(id,'Completa tu nombre y puesto en Mi perfil antes de postularte.');return true;}
   const code=randomBytes(4).toString('hex');clear(id,u);
   const video=cmd.withVideo?presentation.metadata(id,u.generation):null;if(cmd.withVideo&&!video){await send(id,'No tienes un video de presentación registrado. Usa /video o postula sin video.');return true;}const preview=textProfile(u.profile);
   await send(id,'Revisa los datos ficticios que compartirías con '+selected.company+' para '+selected.title+'. No se comparte tu contacto, CV, ID de Telegram ni los nuevos campos privados de memoria. '+(video?'Incluye tu video de '+video.duration+' segundos; puedes retirar el acceso desde Mi perfil.':'No incluye video.'));
   for(let i=0;i<preview.length;i+=3000)await send(id,preview.slice(i,i+3000));
   save(id,u,{kind:'confirm',code,job:selected.id,jobRevision:selected.revision,profileRevision:u.revisions.profile,videoVersion:video?.version||null});
   await send(id,'Si autorizas el envío de estos datos, escribe /confirmar '+code+'. Para cancelar, escribe /cancelar. La autorización caduca en 15 minutos.');return true;
  }
  if(cmd?.type==='confirmar'){if(!s||!['confirm','withdraw','memoryConfirm','autoConfirm','followupConfirm'].includes(s.kind)||s.code!==cmd.value){await send(id,'Confirmación no válida o vencida. Vuelve a iniciar la acción.');return true;}clear(id,u);
   if(s.kind==='followupConfirm'){const ok=agent.followup.respond(id,u.generation,s.ref,s.revision,s.value);await send(id,ok?'Respuesta enviada a la empresa. Tu candidatura vuelve a revisión.':'No se envió: la solicitud cambió o ya no está disponible.');return true;}
   if(s.kind==='autoConfirm'){const ok=agent.autoAuthorize(id,u.generation,s.preview);await send(id,ok?'Agente activado por 7 días. Te avisaré de las candidaturas enviadas. Escribe «pausar agente» para detenerlo.':'Autorización no activada: cambió tu perfil, preferencias o configuración. Vuelve a revisar.');return true;}
   if(s.kind==='memoryConfirm'){const ok=applyMemory(store,id,u.generation,s.revision,s.field,s.value);if(!ok){await send(id,'No se guardó: el perfil cambió. Inicia de nuevo la edición.');return true;}const fresh=account(id);await send(id,'Información guardada en Mi perfil.');const missing=missingFields(fresh?.profile);if(fresh&&missing.length)await send(id,'Si quieres completar otro dato, escribe «completar perfil».');return true;}
   if(s.kind==='withdraw'){const ok=agent.withdraw(id,u.generation,s.ref);await send(id,ok?'Candidatura retirada. No podemos borrar copias que la empresa ya haya guardado.':'No se pudo retirar la candidatura.');return true;}
   const ref=agent.submit(id,u.generation,s.job,s.jobRevision,s.profileRevision,true,s.videoVersion||null);await send(id,ref?'Candidatura enviada al espacio empresarial de TALVIA. Escribe «mis postulaciones» para consultarla.':'No se envió: la vacante o el perfil cambió, o ya no está disponible. Busca nuevamente.');return true;
  }
  if(s?.kind==='preferences'&&!t.startsWith('/')){
   const d=s.data,n=normalizeSearch(t);
   try{if(s.step===0)d.terms=n==='cualquiera'?'':t;else if(s.step===1)d.city=n==='cualquiera'?'':t;else if(s.step===2){const mode={presencial:'Presencial',remoto:'Remoto',hibrido:'Híbrido',cualquiera:''};if(!Object.hasOwn(mode,n))throw Error();d.modality=mode[n];}else {if(!/^\d{1,8}$/.test(t))throw Error();d.minSalary=Number(t);}
   cleanPreferences({terms:'',city:'',modality:'',minSalary:0,...d});}catch{await send(id,'Respuesta no válida. '+questions[s.step]);return true;}
   if(s.step<3){save(id,u,{kind:'preferences',step:s.step+1,data:d});await send(id,questions[s.step+1]);}else{const ok=agent.save(id,u.generation,d);clear(id,u);await send(id,ok?'Preferencias guardadas. Escribe «búscame vacantes» para iniciar.':'No se guardaron las preferencias. Vuelve a intentarlo.');}return true;
  }
  return false;
 }};
}
