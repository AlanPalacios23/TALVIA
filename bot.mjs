import {conversationProvider} from './groq-chat.mjs';
import {cloudPrivacyText} from './cloud-consent.mjs';
const cloudNotice=cloudPrivacyText+' Para activar una sola vez, escribe /ia nube aceptar o abre Ayuda en la Mini App.';
import {startTyping} from './telegram-typing.mjs';
import {revision as releaseRevision} from './release.mjs';
import {openAdminMfa,mfaRequired} from './admin-mfa.mjs';
import {openInferenceGate,createInferenceSlot} from './inference-gate.mjs';
import {openStore} from './store.mjs'; import {PRIVACY_VERSION,isPilot,registrationOpen} from './core.mjs';
import {appUrl} from './config.mjs';
import {heartbeat} from './observability.mjs';
import {assist,topicOf,helpTopic,inferTopic} from './ai.mjs';
import {createLimiter} from './limits.mjs';
import {roleFor,helpTopicsFor} from './roles.mjs';
import {fetchCv,readCvLocally} from './cv-analysis.mjs';
import {openNotifications} from './notifications.mjs';
import {openJobs} from './jobs.mjs';
import {openAgent} from './agent.mjs';
import {openExternalConnect} from './external-connect.mjs';
import {openExternalChat} from './external-chat.mjs';
import {interpretJobRequest,shouldInterpretJob} from './job-conversation.mjs';
import {interpretReadAction,shouldInterpretAction} from './semantic-actions.mjs';
import {openExternalAlerts} from './external-alerts.mjs';
import {openCandidateChat,candidateUsesConversation} from './candidate-chat.mjs';
import {openPresentation,videoGuide} from './presentation.mjs';
import {canInterpret,chatNotice,conversationalRole} from './chat-consent.mjs';
import {createContextMemory,contextualNotice} from './contextual-chat.mjs';
import {createConversationRuntime} from './conversation-runtime.mjs';
import {resumePdf} from './resume.mjs';
import {requirePdfScan,pdfScanEnabled} from './pdf-scan.mjs';
import {credentialDigest} from './dossier.mjs';
import {isGreeting,roleWelcome,roleAssistant,CoachingReplyError} from './role-assistant.mjs';
import {operationAnswer} from './role-operations.mjs';
import {assistantAction,capabilityAnswer,candidateStatus,memoryProposal} from './assistant-actions.mjs';
import {createPlanSession} from './plan-session.mjs';
import {voiceSettings,voiceNotice,checkVoiceEngine,validateVoice,downloadVoice,transcribeVoice,createVoicePractice} from './voice-practice.mjs';
import {speechSettings,synthesizeQuestion,sendSpokenQuestion,synthesizeAdvice,sendSpokenAdvice} from './voice-output.mjs';
import {voiceAdviceEnabled,adviceNotice,allowedTranscript,coachVoice,spokenAdviceEnabled} from './voice-coach.mjs';
const token=process.env.BOT_TOKEN,url=appUrl(process.env.APP_URL); if(!token||!url||!url.startsWith('https://'))throw Error('Configura BOT_TOKEN y APP_URL HTTPS');const store=openStore(),notifications=openNotifications(store.db),jobs=openJobs(store.db),agent=openAgent(store.db,jobs),candidateChat=openCandidateChat(store.db,store,jobs,agent),presentation=openPresentation(store.db);
const planSession=createPlanSession();
const externalConnect=openExternalConnect(store,agent),externalChat=openExternalChat(externalConnect,agent),externalAlerts=openExternalAlerts(store,agent,externalConnect,notifications);
const mfa=openAdminMfa(store.db,{eligible:(id,g)=>{const u=store.get(id);return !!(u&&u.generation===g&&u.consent===PRIVACY_VERSION&&isPilot(id)&&roleFor(id,u)==='admin');}});
async function api(method,p={},signal=AbortSignal.timeout(40000)){const r=await fetch(`https://api.telegram.org/bot${token}/${method}`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(p),signal});const data=await r.json();if(!r.ok||!data.ok){const e=Error('Telegram: '+method+' '+r.status);e.status=r.status;e.retryAfter=data.parameters?.retry_after;throw e;}return data.result;}
const menu={inline_keyboard:[[{text:'Abrir Genia',web_app:{url}}]]};
const send=(id,text,markup=menu)=>api('sendMessage',{chat_id:id,text,reply_markup:markup});
const botQuota=createLimiter({limit:30,windowMs:60000});const globalBotQuota=createLimiter({limit:180,windowMs:60000,maxKeys:1});
const aiQuota=createLimiter({limit:6,windowMs:60000});const inferenceGate=openInferenceGate(),inferenceSlot=createInferenceSlot(inferenceGate);function beginInference(options){return inferenceSlot.begin(options);}function endInference(){inferenceSlot.end();}const conversation=createConversationRuntime(),contextMemory=createContextMemory({maxTurns:4}),cloudConsent=store.cloudConsent,voicePractice=createVoicePractice();
async function aiHelp(id,text){const record=store.get(id),role=roleFor(id,record),allowed=helpTopicsFor(role);const topic=topicOf(text);if(!topic||!allowed.includes(topic))return send(id,'Temas disponibles: '+allowed.map(k=>'/ia '+k).join(', ')+'. No escribas datos personales.');if(process.env.AI_ENABLED!=='true')return send(id,helpTopic(topic)+'\nAsistente IA desactivado en este piloto.');if(store.get(id)?.consent!==PRIVACY_VERSION)return send(id,'Acepta el aviso del piloto antes de usar la IA.');if(inferenceSlot.busy||!aiQuota(id).ok)return send(id,'Asistente ocupado. Intenta más tarde.');if(!beginInference())return send(id,'Motor local ocupado. Intenta después.');try{await send(id,'Consultando asistente local…');}catch{endInference();throw Error('No se pudo notificar');}
 void (async()=>{try{let answer;try{answer=await assist(topic);}catch{answer=helpTopic(topic);}if(store.get(id)?.consent===PRIVACY_VERSION&&isPilot(id)&&helpTopicsFor(roleFor(id,store.get(id))).includes(topic))await send(id,'Asistente Genia (piloto):\n'+answer+'\n\nInformación oficial: '+helpTopic(topic));}catch{console.error('Telegram: respuesta IA no enviada');}finally{endInference();}})();
}
async function naturalQuery(id,record,query,{explicit=false}={}){
 if(!canInterpret(query))return send(id,'Escribe una pregunta ficticia breve sin contacto, enlaces, credenciales ni datos personales. Usa /ayuda para acciones.');
 const expectedRole=roleFor(id,record),scope=record.generation+':'+expectedRole,grant=cloudConsent.grant(id,scope);
 const contextGeneration=scope+(grant?':'+grant:''),provider=conversationProvider(process.env,!!grant),cloud=provider==='groq';
 if(provider==='consent'){
  if(cloudConsent.preference(id,scope)===false)return send(id,'La IA está desactivada por tu elección. Puedes activarla desde Ajustes en la Mini App o con /ia nube.');
  await send(id,cloudNotice);cloudConsent.notice(id,scope);contextMemory.clear(id);return;
 }
 if(provider==='off')return send(id,'Conversación IA desactivada.');
 const eligible=()=>{
  const fresh=store.get(id);
  return !!(fresh?.generation===record.generation&&fresh.consent===PRIVACY_VERSION&&isPilot(id)&&conversationalRole(expectedRole)&&roleFor(id,fresh)===expectedRole&&
   (cloud?(process.env.TALVIA_GROQ_ENABLED==='true'&&cloudConsent.grant(id,scope)===grant):(process.env.AI_ENABLED==='true'&&(explicit||agent.chatConsent.enabled(id,fresh.generation)))));
 };
 const turn=async({signal,current})=>{
  if(!explicit&&!contextMemory.notified(id,contextGeneration)){
   if(!cloud)await send(id,contextualNotice);
   if(!current())return;
   contextMemory.notice(id,contextGeneration);
  }
  const stopTyping=startTyping(deadline=>api('sendChatAction',{chat_id:id,action:'typing'},deadline),{signal,current});
  try{
   const recent=explicit?[]:contextMemory.get(id,contextGeneration);
   const readRoute=cloud&&!explicit&&shouldInterpretAction(expectedRole,query);
   if(readRoute){
    const action=await interpretReadAction(expectedRole,query,{signal});
    if(!current())return;
    const fresh=store.get(id);
    const result=action==='companySummary'?operationAnswer(id,fresh,'como va mi reclutamiento',agent.operations):action?candidateStatus(id,fresh,action,{agent,external:externalConnect,planSession}):null;
    if(typeof result==='string'){stopTyping();if(current())await send(id,result);return;}
   }
   if(!readRoute&&cloud&&!explicit&&expectedRole==='candidate'&&externalConnect.sources().length&&!candidateChat.pending(id)&&shouldInterpretJob(query,recent)){
    const proposal=await interpretJobRequest(query,{recent,signal});
    if(!current())return;
    if(proposal){
     stopTyping();
     await externalChat.propose(id,record.generation,proposal,(recipient,message)=>current()?send(recipient,message,{inline_keyboard:[]}):undefined,{blocked:candidateChat.pending(id)});
     return;
    }
   }
   const answer=await roleAssistant(expectedRole,query,{signal,cloud,cloudOnly:process.env.AI_ENABLED!=='true',recent,externalJobs:expectedRole==='candidate'&&externalConnect.sources().length>0});
   stopTyping();
   if(!current())return;
   await send(id,answer,{inline_keyboard:[]});
   if(current()&&!explicit)contextMemory.remember(id,contextGeneration,query,answer);
  }catch(error){
   if(!(error instanceof CoachingReplyError))throw error;
   stopTyping();
   if(current())await send(id,'No conseguí elaborar una respuesta para esa consulta. Puedes pedirme un ejemplo concreto o reformular la pregunta.');
  }finally{stopTyping();}
 };
 const state=conversation.state(),queueScope=explicit?null:provider+':'+contextGeneration;
 if(state.status==='cooldown')return send(id,'El servicio de IA se está recuperando. Intenta de nuevo en aproximadamente '+Math.ceil(state.retryMs/1000)+' segundos. Las demás funciones siguen disponibles.');
 const follow=conversation.canFollow(id,queueScope);
 if(!follow&&(state.status==='busy'||inferenceSlot.busy))return send(id,'El asistente está atendiendo otra consulta. Intenta nuevamente en unos momentos.');
 if(!aiQuota(id).ok)return send(id,'Alcanzaste el límite temporal de consultas de IA. Puedes seguir usando el perfil, las vacantes y /ayuda.');
 if(follow){conversation.follow(id,queueScope,turn);return;}
 if(!beginInference({local:!cloud||process.env.AI_ENABLED==='true'}))return send(id,'El asistente está ocupado. Intenta después.');
 const work=conversation.start(id,turn,{scope:queueScope,eligible,onError:()=>send(id,'La IA no está disponible temporalmente. Los comandos habituales siguen funcionando.')});
 if(!work){endInference();return;}
 void work.catch(()=>console.error('Respuesta IA no enviada')).finally(endInference);
}
async function handle(m){if(m.chat?.type!=='private'||!m.from||m.from.is_bot||m.chat.id!==m.from.id)return;const id=m.from.id;const text=m.text||'';if(!botQuota(id).ok||!globalBotQuota('bot').ok)return;
 if(text==='/id')return send(id,`Tu ID de Telegram: ${id}. ${registrationOpen()?'No necesitas enviarlo para registrarte.':'Compártelo únicamente con el administrador si deseas acceder a la prueba privada.'}`,{inline_keyboard:[]});
 if(!isPilot(id))return send(id,'Genia está en piloto cerrado. Usa /id para obtener tu identificador y solicitar acceso. No envíes datos ni documentos reales.',{inline_keyboard:[]});
 const record=store.get(id),role=roleFor(id,record);
 const interruptsVoice=['/cancelar','/voz cancelar','/ia desactivar','/voz'].includes(text);
 if(voicePractice.processing(id,record?.generation)&&!interruptsVoice)return send(id,'La transcripción sigue en proceso. Puedes esperar el resultado o usar /voz cancelar.');
 if(!canInterpret(text)&&!text.startsWith('/consulta '))conversation.cancel(id);
 let continuesConversation=false;
 const ask=(query,options)=>{continuesConversation=true;return naturalQuery(id,record,query,options);};
 try{return await routeMessage(m,id,text,record,role,ask);}
 finally{if(!continuesConversation)conversation.cancel(id);}
}
async function routeMessage(m,id,text,record,role,ask){
 const memory=role==='candidate'&&record?.consent===PRIVACY_VERSION?memoryProposal(text):null;
 if(memory&&await candidateChat.proposeMemory(id,memory.field,memory.value,(recipient,message)=>send(recipient,message)))return;
 const action=record?.consent===PRIVACY_VERSION?assistantAction(text,role):null;
 if(action==='capabilities')return send(id,capabilityAnswer(role,{sources:role==='candidate'?externalConnect.sources():[],cvAnalysis:process.env.CV_ANALYSIS_ENABLED==='true'}));
 if(role==='candidate'&&action){
  const status=candidateStatus(id,record,action,{agent,external:externalConnect,planSession});
  if(typeof status==='string')return send(id,status);
  if((action==='continuePlan'||action.startsWith('planStep:'))&&status){
   if(candidateChat.pending(id))return send(id,'Termina o cancela el paso pendiente antes de continuar.');
   if(!status.next)return send(id,status.message);
   if(['/empleo','mis postulaciones externas'].includes(status.next))return externalChat.handle(id,record.generation,status.next,(recipient,message)=>send(recipient,message),{blocked:false});
   if(status.next!=='/cv')return candidateChat.handle(id,status.next,(recipient,message)=>send(recipient,message));
   text='/cv';
  }
  if(candidateChat.pending(id))return send(id,'Termina o cancela la acción pendiente con /cancelar antes de iniciar otra.');
  const aliases={dossier:'mi expediente',memory:'mi memoria',cv:'/cv',externalHistory:'/postulaciones_externas',internalHistory:'mis postulaciones'};
  if(['dossier','memory','internalHistory'].includes(action)){
   if(await candidateChat.handle(id,aliases[action],(recipient,message)=>send(recipient,message)))return;
  }else if(Object.hasOwn(aliases,action))text=aliases[action];
 }
 if(['/cancelar','cancelar','/olvidar_chat','/eliminar','/ia nube desactivar','/ia desactivar'].includes(text.trim().toLowerCase())){externalChat.clear(id);externalAlerts.clear(id);planSession.clear(id);}
 if(role==='candidate'&&record?.consent===PRIVACY_VERSION&&await externalAlerts.handle(id,record.generation,text,(recipient,message)=>send(recipient,message,{inline_keyboard:[]}),{blocked:candidateChat.pending(id)}))return;
 if(role==='candidate'&&record?.consent===PRIVACY_VERSION){
  let routed=false;
  const handled=await externalChat.handle(id,record.generation,text,(recipient,message)=>{if(!routed)conversation.cancel(id);return send(recipient,message,{inline_keyboard:[]});},{blocked:candidateChat.pending(id),defer:true});
  routed=true;if(handled)return;
 }
 if(['/olvidar_chat','/cancelar','/ia desactivar'].includes(text))contextMemory.clear(id);
 if(text==='/ia desactivar'&&record?.consent===PRIVACY_VERSION&&conversationalRole(role))cloudConsent.clear(id,record.generation+':'+role);

// Voice practice: only an explicit advice request may route reviewed text to local Ollama.
 if(['/cancelar','/voz cancelar','/ia desactivar'].includes(text))voicePractice.cancel(id);
 if(text==='/voz cancelar')return send(id,'Práctica de voz cancelada. No se guardó ningún resultado.');
 if(text==='/voz'||text==='/voz aceptar'||text==='/voz revisar aceptar'||text==='/voz repetir'||text==='/voz escuchar'||text==='/voz consejo'||text==='/voz consejo escuchar'||m.voice){
  if(role!=='candidate'||record?.consent!==PRIVACY_VERSION)return send(id,'La práctica de voz requiere una cuenta de candidato y el aviso del piloto.');
  const vs=voiceSettings();if(!vs.enabled)return send(id,'Práctica de voz desactivada hasta validar el motor local. Puedes practicar por escrito.');
  const g=record.generation;
  if(text==='/voz'){voicePractice.cancel(id);const advice=voiceAdviceEnabled();await send(id,voiceNotice+(speechSettings().enabled?' Puedes escuchar cada pregunta con /voz escuchar; la voz es sintética.':'')+(advice?'\n\n'+adviceNotice+(spokenAdviceEnabled()?' /voz consejo escuchar también autoriza generar y enviar una nota de voz sintética del consejo a tu chat privado de Telegram. Telegram conserva ese mensaje.':''):''));voicePractice.offer(id,g,{advice,spoken:spokenAdviceEnabled()});return;}
  if(text==='/voz aceptar'){try{await checkVoiceEngine(vs);}catch{return send(id,'Motor de voz aún no disponible.');}const question=voicePractice.accept(id,g);if(!question)return send(id,'Escribe /voz y lee el aviso antes de aceptar.');return send(id,'Pregunta 1 de 3: '+question+'\nEnvía una nota de voz OGG de hasta 60 segundos y 2 MB.');}
  if(text==='/voz revisar aceptar'||text==='/voz repetir'){const next=voicePractice.decide(id,g,text==='/voz revisar aceptar');if(!next)return send(id,'No hay transcripción pendiente. Usa /voz para comenzar.');return send(id,next.done?'Práctica completada. No se guardaron respuestas, notas ni calificaciones. Puedes repetirla cuando quieras.':'Siguiente nota de voz: '+next.question);}
  if(text==='/voz consejo'||text==='/voz consejo escuchar'){
   const spoken=text==='/voz consejo escuchar';
   if(spoken&&(!spokenAdviceEnabled()||!voicePractice.spokenAllowed(id,g)))return send(id,'El consejo hablado no está habilitado o no fue anunciado en esta práctica. Reinicia con /voz para leer el aviso.');
   if(!voiceAdviceEnabled())return send(id,'Orientación IA de voz desactivada. Puedes continuar la práctica sin IA.');
   const review=voicePractice.review(id,g);if(!review||!allowedTranscript(review.transcript))return send(id,'Para pedir un consejo, revisa primero una transcripción ficticia breve (hasta 400 caracteres, sin datos personales). Si no es adecuada, usa /voz repetir o continúa sin consejo.');
   if(inferenceSlot.busy||!conversation.available()||!aiQuota(id).ok)return send(id,'Motor local ocupado. Puedes pedir el consejo después o continuar la práctica.');
   const eligible=()=>{const u=store.get(id);return u?.generation===g&&u.consent===PRIVACY_VERSION&&isPilot(id)&&roleFor(id,u)==='candidate'&&voiceAdviceEnabled()&&voicePractice.reviewCurrent(id,g,review.nonce)&&(!spoken||(spokenAdviceEnabled()&&voicePractice.spokenAllowed(id,g)));};
   if(!beginInference())return send(id,'Motor local ocupado. Intenta después.');const work=conversation.start(id,async({signal,current})=>{await send(id,'Preparando una sugerencia privada de práctica. Puedes continuar sin ella o cancelar.');if(!current())return;const answer=await coachVoice(review.question,review.transcript,{signal});if(!current())return;await send(id,'Consejo de práctica Genia (no es una evaluación):\n'+answer+'\n\n/voz revisar aceptar para continuar o /voz repetir.');if(spoken&&current()){try{const audio=await synthesizeAdvice(answer,{signal});if(current())await sendSpokenAdvice(token,id,audio,{signal});}catch{if(current())await send(id,'No pude entregar el consejo hablado. El texto anterior sigue disponible.');}}},{eligible,onError:async()=>send(id,'No pude generar el consejo. Puedes continuar sin IA o volver a intentarlo.')});
   if(!work){endInference();return;}void work.catch(()=>console.error('Orientación de voz: respuesta no enviada')).finally(()=>{endInference();});return;
  }
  if(text==='/voz escuchar'){
   const question=voicePractice.question(id,g),ss=speechSettings();if(!question)return send(id,'Inicia una práctica y revisa cualquier transcripción pendiente antes de escuchar la siguiente pregunta.');
   if(!ss.enabled)return send(id,'La voz sintética todavía no está habilitada. Pregunta: '+question);
   if(inferenceSlot.busy||!conversation.available()||!aiQuota(id).ok)return send(id,'Motor local ocupado. Pregunta: '+question);
   const eligible=()=>{const u=store.get(id);return u?.generation===g&&u.consent===PRIVACY_VERSION&&isPilot(id)&&roleFor(id,u)==='candidate'&&voiceSettings().enabled&&speechSettings().enabled&&voicePractice.question(id,g)===question;};
   if(!beginInference())return send(id,'Motor local ocupado. Intenta después.');const work=conversation.start(id,async({signal,current})=>{await send(id,'Preparando pregunta hablada. Texto: '+question);if(!current())return;const audio=await synthesizeQuestion(question,{settings:ss,signal});if(current())await sendSpokenQuestion(token,id,audio,{signal});},{eligible,onError:async()=>send(id,'No pude generar o entregar el audio. Puedes responder a la pregunta escrita: '+question)});
   if(!work){endInference();return;}void work.catch(()=>console.error('Síntesis: respuesta no enviada')).finally(()=>{endInference();});return;
  }
  if(!voicePractice.active(id,g))return send(id,'Antes de enviar audio, escribe /voz y acepta el aviso.');
  if(inferenceSlot.busy||!conversation.available()||!aiQuota(id).ok)return send(id,'Motor local ocupado. Intenta después.');
  let v;try{v=validateVoice(m.voice);}catch{return send(id,'Envía una nota de voz OGG de 1 a 60 segundos, máximo 2 MB.');}
  const nonce=voicePractice.take(id,g);if(!nonce)return send(id,'Revisa primero la transcripción pendiente o inicia otra práctica con /voz.');
  const eligible=()=>{const u=store.get(id);return u?.generation===g&&u.consent===PRIVACY_VERSION&&isPilot(id)&&roleFor(id,u)==='candidate'&&voiceSettings().enabled&&voicePractice.processing(id,g,nonce);};
  if(!beginInference()){voicePractice.retry(id,g,nonce);return send(id,'Motor local ocupado. Intenta después.');}
  const work=conversation.start(id,async({signal,current})=>{await send(id,'Transcribiendo localmente. No se enviará el audio a Ollama. /voz cancelar para salir.');if(!current())return;const bytes=await downloadVoice(token,v,{signal});const transcript=await transcribeVoice(bytes,{settings:vs,signal});if(!current())return;await send(id,'Transcripción automática; verifica el texto:\n'+transcript+'\n\n/voz revisar aceptar para continuar o /voz repetir para grabar otra nota.'+(voiceAdviceEnabled()&&allowedTranscript(transcript)?' Si revisaste el texto y aceptas enviarlo a Ollama local, /voz consejo para orientación privada.':''));if(current())voicePractice.finish(id,g,nonce,transcript);},{eligible,onError:async()=>send(id,'No pude transcribir esta nota. Puedes intentar otra o cancelar la práctica.')});
  if(!work){endInference();voicePractice.retry(id,g,nonce);return;}void work.catch(()=>console.error('Voz: respuesta no enviada')).finally(()=>{voicePractice.retry(id,g,nonce);endInference();});return;
 }

 if(text==='/olvidar_chat')return send(id,'Contexto temporal eliminado. Tu perfil profesional y candidaturas no se modificaron.');
 if(['/ia nube','/ia nube aceptar','/ia nube desactivar'].includes(text)){
  if(text==='/ia nube desactivar'){if(!record||!cloudConsent.clear(id,record.generation+':'+role))return send(id,'No se modificó el permiso.');contextMemory.clear(id);return send(id,'Asistente IA desactivado. Puedes reactivarlo desde Ayuda.');}
  if(!conversationalRole(role)||record?.consent!==PRIVACY_VERSION||!isPilot(id)||process.env.TALVIA_GROQ_ENABLED!=='true')return send(id,'Modo nube no disponible. Comprueba el registro, el aviso del piloto y la configuración del servidor.');
  const g=record.generation+':'+role;
  if(text==='/ia nube'){if(cloudConsent.enabled(id,g))return send(id,'Genia ya está activada. Puedes conversar sin repetir la autorización.');await send(id,cloudNotice);cloudConsent.notice(id,g);contextMemory.clear(id);return;}
  if(!cloudConsent.accept(id,g))return send(id,'Escribe /ia nube para leer primero el aviso.');
  contextMemory.clear(id);return send(id,'Genia activada. Tu permiso se conserva al reiniciar. Ya puedes conversar normalmente con datos ficticios.');
 }
 if(['/ia activar','/ia aceptar','/ia desactivar','/ia estado'].includes(text)){if(!conversationalRole(role)||record?.consent!==PRIVACY_VERSION)return send(id,'Abre Genia y acepta el aviso del piloto primero.');if(text==='/ia estado'&&process.env.TALVIA_GROQ_ENABLED==='true')return send(id,'GroqCloud: '+(cloudConsent.enabled(id,record.generation+':'+role)?'autorizado':'pendiente de autorización. Usa /ia nube')+'. Ollama: '+(process.env.AI_ENABLED==='true'?'habilitado':'desactivado')+'.');if(text!=='/ia desactivar'&&text!=='/ia estado'&&process.env.TALVIA_GROQ_ENABLED==='true'&&process.env.AI_ENABLED!=='true'){await send(id,cloudNotice);cloudConsent.notice(id,record.generation+':'+role);contextMemory.clear(id);return;}if(text==='/ia estado')return send(id,'IA local: '+(process.env.AI_ENABLED==='true'?'habilitada en servidor':'desactivada en servidor')+'. Conversación natural: '+(agent.chatConsent.preference(id,record.generation)===false?'desactivada por ti':'disponible por defecto tras el aviso de registro')+'.');if(text!=='/ia desactivar')await send(id,chatNotice);const ok=agent.chatConsent.set(id,record.generation,text!=='/ia desactivar');return send(id,ok?(text==='/ia desactivar'?'Conversación natural desactivada. Los comandos habituales siguen funcionando.':'Conversación natural habilitada para cuando Ollama esté disponible.'):'No se modificó tu preferencia.');}
 if(text==='/ia'||text.startsWith('/ia '))return aiHelp(id,text.slice(3));
 if(text==='/cancelar'&&role==='candidate')agent.dossier.cancel(id,record?.generation||'');
 if(text==='/documento'||text.startsWith('/documento ')){if(role!=='candidate'||record?.consent!==PRIVACY_VERSION)return send(id,'Completa tu registro de candidato primero.');const m=text.match(/^\/documento\s+(certificado|estudios|experiencia)\s+(.+)$/i);if(!m)return send(id,'Ejemplo: /documento certificado Certificación ficticia de programación. Tipos: certificado, estudios, experiencia. Solo documentos ficticios, PDF hasta 5 MB, sin datos de terceros o identidad.');try{if(!agent.dossier.begin(id,record.generation,m[1].toLowerCase(),m[2]))return send(id,'No se pudo iniciar.');}catch{return send(id,'Indica tipo y título de 3 a 120 caracteres.');}return send(id,'Envía el PDF ficticio en los próximos 15 minutos. Al enviarlo autorizas su revisión interna y una copia en el chat privado del administrador. La revisión no acredita autenticidad oficial. Las empresas solo reciben el título y tipo si los autorizas después. /cancelar para salir.');}
 if(text.startsWith('/revisar_documento')){if(role!=='admin'||record?.consent!==PRIVACY_VERSION)return send(id,'Función administrativa.');const ref=text.trim().split(/\s+/)[1];if(!/^[a-f0-9-]{36}$/.test(ref||''))return send(id,'Usa /revisar_documento seguido de la referencia de la cola administrativa.');const d=agent.dossier.reviewFile(id,record.generation,ref);if(!d)return send(id,'Documento no disponible.');if(!pdfScanEnabled())return send(id,'Revisión de PDF deshabilitada hasta certificar el escáner local.');if(mfaRequired()&&!mfa.consumeDocument(id,record.generation,ref,d.revision))return send(id,'Autoriza primero este documento en el panel administrativo con segundo factor.');try{const bytes=await fetchCv(token,d.fileId);const digest=credentialDigest(bytes,d.size);await requirePdfScan(bytes);if(agent.dossier.reviewFile(id,record.generation,ref)?.revision!==d.revision)return send(id,'Documento retirado o modificado.');await api('sendDocument',{chat_id:id,document:d.fileId,protect_content:true,caption:'Documento ficticio de revisión interna. Escaneo local sin detección; no garantiza que sea seguro. Revisa de forma aislada. No acredita autenticidad.'});if(!agent.dossier.inspected(id,record.generation,ref,d.revision,digest,true))return send(id,'Documento modificado. No se habilitó la revisión.');return send(id,'Archivo entregado. Revisa manualmente y registra el resultado en Admin.');}catch{return send(id,'No se pudo validar el PDF o entregarlo para revisión. No lo marques como revisado.');}}
 if(m.document&&role==='candidate'&&agent.dossier.pending(id,record?.generation||'')){try{const ref=agent.dossier.receive(id,record.generation,m.document);return send(id,ref?'Documento registrado y pendiente de revisión interna. Consulta Mi perfil.':'No se registró: plazo vencido o límite de 10 documentos. Usa /documento para reiniciar o retira uno.');}catch{return send(id,'Envía un documento PDF ficticio de hasta 5 MB.');}}
 if(text==='/cv'||/^(generar cv|mi cv pdf|generar curr[ií]culum)$/i.test(text.trim())){if(role!=='candidate'||record?.consent!==PRIVACY_VERSION)return send(id,'Completa tu registro de candidato primero.');let pdf;try{pdf=resumePdf(record.profile);}catch(e){return send(id,e.message);}const form=new FormData();form.set('chat_id',String(id));form.set('document',new Blob([pdf],{type:'application/pdf'}),'Genia-CV.pdf');form.set('caption','CV ficticio generado con tus datos declarados. Revisa antes de compartir. No contiene contacto ni referencias privadas.');try{const response=await fetch('https://api.telegram.org/bot'+token+'/sendDocument',{method:'POST',body:form,redirect:'error',signal:AbortSignal.timeout(25000)});if(!response.ok||!(await response.json()).ok)throw Error();}catch{return send(id,'No pude enviar el PDF. Intenta otra vez.');}return;}
 if(text==='/video'||/^(mi video|video de presentaci[oó]n)$/i.test(text.trim())){if(role!=='candidate'||record?.consent!==PRIVACY_VERSION)return send(id,'Completa el registro de candidato primero.');if(presentation.begin(id,record.generation))return send(id,videoGuide);}
 if(m.video){if(role!=='candidate'||record?.consent!==PRIVACY_VERSION)return send(id,'Video exclusivo de candidatos registrados.');try{if(!presentation.receive(id,record.generation,m.video))return send(id,'Escribe /video primero para autorizar el registro.');}catch{return send(id,'Envía un video MP4 de 45 a 60 segundos y máximo 15 MB.');}return send(id,'Video de presentación registrado. Revisa Mi perfil. No se comparte con empresas automáticamente; escribe «postular 1 con video» en una búsqueda para autorizarlo.');}
 if(text==='/consulta'||text.startsWith('/consulta ')){if(!conversationalRole(role)||record?.consent!==PRIVACY_VERSION)return send(id,'Abre Genia y acepta el aviso del piloto primero.');if(process.env.AI_ENABLED!=='true'&&process.env.TALVIA_GROQ_ENABLED!=='true')return send(id,'IA desactivada. Puedes escribir «búscame vacantes» o «mi memoria».');return ask(text.slice(9).trim(),{explicit:true});}
 if(role==='candidate'&&record?.consent===PRIVACY_VERSION&&process.env.AI_ENABLED==='true'&&agent.chatConsent.enabled(id,record.generation)&&!candidateChat.pending(id)&&/^(?:completar perfil|completa mi perfil|siguiente pregunta|continuar perfil)$/i.test(text.trim()))return candidateChat.readIntent(id,{intent:'enrich',field:null,variant:0},(recipient,message)=>send(recipient,message));
 if(role==='candidate'&&!(record?.consent===PRIVACY_VERSION&&(process.env.TALVIA_GROQ_ENABLED==='true'||(process.env.AI_ENABLED==='true'&&agent.chatConsent.preference(id,record.generation)!==false))&&candidateUsesConversation(text,candidateChat.pendingKind(id)))&&await candidateChat.handle(id,text,(recipient,message)=>send(recipient,message)))return;
 if(text==='/analizar'){if(role!=='candidate'||record?.consent!==PRIVACY_VERSION||!record.cv?.fileId)return send(id,'Registra primero un CV ficticio desde tu cuenta de candidato.');if(process.env.CV_ANALYSIS_ENABLED!=='true')return send(id,'Lectura de PDF desactivada en el piloto.');if(!pdfScanEnabled())return send(id,'Lectura bloqueada hasta habilitar el escáner local.');if(inferenceSlot.busy||!aiQuota(id).ok)return send(id,'Hay un análisis en curso o alcanzaste el límite de consultas. Intenta después.');if(!beginInference())return send(id,'Procesamiento ocupado. Intenta después.');const e={generation:record.generation,revision:record.revisions.cv};const current=()=>{const fresh=store.get(id);return isPilot(id)&&fresh?.generation===e.generation&&fresh.consent===PRIVACY_VERSION&&roleFor(id,fresh)==='candidate'&&fresh.revisions.cv===e.revision;};try{await send(id,'Leyendo PDF ficticio localmente, sin enviar su contenido a Groq ni a Ollama. Revisa el resultado en Mi perfil.');}catch{endInference();return;}void(async()=>{try{if(!current())return;const bytes=await fetchCv(token,record.cv.fileId);if(!current())return;const proposal=await readCvLocally(bytes,{scan:requirePdfScan});if(current()&&store.cv(id,{...record.cv,status:'review',proposal},e))await send(id,'Lectura lista. Identifiqué '+Object.keys(proposal).length+' campos profesionales del PDF. Abre Mi perfil: los campos vacíos se completarán en borrador. Revisa, corrige y guarda los datos correctos.');}catch{try{if(current()&&store.cv(id,{...record.cv,status:'analysis_failed',proposal:null},e))await send(id,'No se pudo leer el PDF. Comprueba que contenga texto seleccionable y campos profesionales reconocibles. Si el escáner lo bloquea, no intentes eludirlo.');}catch{}}finally{endInference();}})();return;}
 if(text.startsWith('/start')||text==='/perfil'){if(process.env.TALVIA_GROQ_ENABLED!=='true'&&conversationalRole(role)&&record?.consent===PRIVACY_VERSION&&agent.chatConsent.preference(id,record.generation)===null){await send(id,chatNotice);agent.chatConsent.initialize(id,record.generation);}const messages={candidate:'Soy tu asistente de empleo. Abre Mi perfil para tus datos o pregúntame directamente. Aquí en el chat escribe «búscame vacantes», «mis preferencias», «mis postulaciones» o «completar perfil». Para oportunidades de otras plataformas, escribe /empleo. No cobramos a candidatos. '+(record&&presentation.metadata(id,record.generation)?'Tu video está registrado.':'Si deseas, prepara tu video profesional de un minuto con /video; es opcional.'),company:'Abre tu espacio empresarial y registra tu solicitud ficticia.',admin:'Abre tu centro de operaciones administrativo.'};return send(id,'Bienvenido a Genia. '+(registrationOpen()?'Registro abierto en beta de pruebas. Utiliza únicamente datos ficticios. ':'')+(messages[role]||'Abre la Mini App, acepta el aviso y elige tu tipo de cuenta.'));}
 if(text==='/privacidad')return send(id,'Piloto: registramos datos profesionales con tu autorización. No envíes INE, CURP, datos bancarios ni información sensible. Puedes eliminar tu perfil desde la Mini App; tus mensajes de Telegram requieren eliminación aparte.');
 if(m.document){if(role!=='candidate')return send(id,'El registro de CV es exclusivo de cuentas de candidato.');if(store.get(id)?.consent!==PRIVACY_VERSION)return send(id,'Antes de registrar tu CV, acepta el aviso desde la Mini App.');const d=m.document;if(!/\.pdf$/i.test(d.file_name||'')||d.mime_type!=='application/pdf'||!Number.isSafeInteger(d.file_size)||d.file_size<=0||d.file_size>10*1024*1024)return send(id,'Por ahora solo aceptamos PDF de hasta 10 MB.');if(typeof d.file_id!=='string'||!d.file_id)return send(id,'No se pudo identificar el documento. Vuelve a enviarlo.');if(!store.cv(id,{name:d.file_name.slice(0,240),size:d.file_size,fileId:d.file_id,status:'received'},{generation:record.generation}))return send(id,'El perfil cambió. Acepta el aviso de nuevo antes de registrar el CV.');return send(id,process.env.CV_ANALYSIS_ENABLED==='true'&&pdfScanEnabled()?'CV ficticio registrado. Escribe /analizar para leerlo localmente y revisar la propuesta en Mi perfil. El PDF no se envía a la IA externa.':'CV registrado. La lectura local está pendiente de activación. Completa tu perfil en la Mini App.');}
 if(text==='/ayuda'&&role==='candidate')return send(id,'Puedes escribir: búscame vacantes, búscame vacantes de backend, mis preferencias, mis postulaciones o completar perfil. Para recordar datos guardados escribe «mi memoria» y para corregirlos «editar experiencia». Para conversar con GroqCloud escribe /ia nube y acepta el aviso. Pídeme orientación profesional o escribe completar perfil. /olvidar_chat elimina el contexto temporal. /ia desactivar permite elegir solo comandos; /ia activar la restaura. Para generar tu CV escribe /cv. Para registrar constancias usa /documento. Consulta «mi expediente» y gestiona qué compartir en Genia 360 desde Mi perfil. Para seguimiento escribe «mis postulaciones», luego «detalle 1» o «responder 1». Usa «estado del agente», «activar agente 2» o «pausar agente» para gestionar la automatización; «activar avisos» habilita notificaciones. Usa /video para registrar tu presentación opcional. Usa /cancelar para cancelar una acción pendiente. Abre Mi perfil para editar tus datos ficticios.');
 if(text==='/ayuda')return send(id,'Abre Genia o usa /privacidad. Puedes escribir preguntas naturales o «resumen de operaciones» para consultar cifras reales de tu espacio. Temas: '+helpTopicsFor(role).map(k=>'/ia '+k).join(', ')+'.');
 const summary=operationAnswer(id,record,text,agent.operations);if(summary!==null)return send(id,summary);
 if(conversationalRole(role)&&record?.consent===PRIVACY_VERSION&&process.env.TALVIA_GROQ_ENABLED==='true'&&canInterpret(text))return ask(text);
 if(conversationalRole(role)&&record?.consent===PRIVACY_VERSION&&process.env.AI_ENABLED==='true'&&canInterpret(text)){
  const pref=agent.chatConsent.preference(id,record.generation);
  if(pref===null){await send(id,chatNotice);if(agent.chatConsent.initialize(id,record.generation))return ask(text);}
  if(pref)return ask(text);
 }
 if(isGreeting(text))return send(id,roleWelcome(record?.consent===PRIVACY_VERSION?role:null));
 const inferred=inferTopic(text,helpTopicsFor(role));if(inferred)return send(id,helpTopic(inferred));
 return send(id,'Usa /start para abrir tu espacio o /ia para consultar los temas de ayuda disponibles. Escribe una pregunta breve sin datos personales.');
}
async function flushNotifications(){for(const row of notifications.due()){if(!notifications.deliverable(row)){notifications.done(row.id);continue;}try{await send(row.recipient,notifications.text(row));notifications.done(row.id);}catch(e){if(e.status===403||e.status===400)notifications.done(row.id);else notifications.retry(row,e.retryAfter||30);if(e.status===429||e.status===401)break;}}}
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let stopping=false;
for(const sig of ['SIGTERM','SIGINT'])process.once(sig,()=>{stopping=true;store.db.close();process.exit(0);});
let delay=1000;
while(!stopping){try{await api('setMyCommands',{commands:[{command:'start',description:'Iniciar'},{command:'perfil',description:'Mi espacio Genia'},{command:'privacidad',description:'Privacidad'},{command:'ayuda',description:'Ayuda'},{command:'id',description:'Mi identificador de Telegram'},{command:'ia',description:'Preferencias del asistente'},{command:'empleo',description:'Buscar vacantes externas'},{command:'postulaciones_externas',description:'Mis candidaturas externas'},{command:'alertas_empleo',description:'Alertas de vacantes externas'},{command:'cv',description:'Generar currículum'},{command:'video',description:'Presentación profesional'},{command:'documento',description:'Registrar constancia profesional'},{command:'olvidar_chat',description:'Limpiar contexto temporal de IA'},{command:'voz',description:'Práctica profesional por voz (piloto)'}]});await api('setChatMenuButton',{menu_button:{type:'web_app',text:'Abrir Genia',web_app:{url}}});
 console.log('Telegram: comandos y menú configurados');break;
}catch(e){if(e.status===401||e.status===403){console.error('Telegram: credenciales rechazadas');process.exit(1);}console.error('Telegram: configuración temporalmente no disponible');await sleep(Math.max(delay,Math.min(120000,(e.retryAfter||0)*1000)));delay=Math.min(delay*2,30000);}}
let offset=0,nextAutoCheck=0,nextFollowupCheck=0,nextExternalCheck=0;delay=1000;
while(!stopping){try{const updates=await api('getUpdates',{offset,timeout:25,allowed_updates:['message']});delay=1000;try{heartbeat(process.env.DATA_DIR||'./data',Date.now(),releaseRevision);}catch{console.error('No se pudo actualizar el estado local del bot');}for(const u of updates){try{if(u.message)await handle(u.message);}catch{console.error('No se pudo procesar un mensaje');}offset=u.update_id+1;}try{if(Date.now()>=nextAutoCheck){nextAutoCheck=Date.now()+60000;agent.autoTick();}}catch{console.error('Agente automático: ciclo interrumpido');}try{if(Date.now()>=nextFollowupCheck){nextFollowupCheck=Date.now()+15*60000;agent.followup.remind();agent.interviews.remind();contextMemory.prune();voicePractice.prune();}}catch{console.error('Seguimiento: revisión interrumpida');}try{if(Date.now()>=nextExternalCheck){nextExternalCheck=Date.now()+15*60000;await externalAlerts.tick();}}catch{console.error('Alertas externas: revisión interrumpida');}try{await flushNotifications();}catch{console.error('Notificaciones: reintento posterior');}}catch(e){if(e.status===401||e.status===403){console.error('Telegram: credenciales rechazadas');process.exit(1);}if(e.status===409)console.error('Telegram: conflicto polling; comprueba que no exista otra instancia');else console.error('Telegram: error temporal de conexión');await sleep(Math.max(delay,e.status===409?30000:0,Math.min(120000,(e.retryAfter||0)*1000)));delay=Math.min(delay*2,30000);}}
