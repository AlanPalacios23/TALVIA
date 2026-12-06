import {groqSettings} from '../groq-chat.mjs';
import {openInferenceGate} from '../inference-gate.mjs';
import {aiSettings,listModels,assist,CPU_INFERENCE} from '../ai.mjs';
import {classifyRequest} from '../conversation-ai.mjs';
import {roleAssistant} from '../role-assistant.mjs';
let stage='configuración',gate,release;
async function check(label,fn){stage=label;const start=performance.now();const out=await fn();console.log('PASS: '+label+' ('+((performance.now()-start)/1000).toFixed(1)+' s)');return out;}
try{
 if(process.argv.includes('--groq')){
  const settings=groqSettings();const recent=[];
  for(const query of ['Quiero mejorar mi CV ficticio','Me interesa desarrollar aplicaciones con Python y SQL','Quiero especializarme en bases de datos']){const answer=await check('GroqCloud conversación ficticia',()=>roleAssistant('candidate',query,{settings:{...aiSettings(),enabled:false},cloud:true,cloudOnly:true,cloudSettings:settings,recent}));console.log('Pregunta ficticia: '+query+'\nRespuesta IA: '+answer);recent.push({query,answer});}
  if(process.argv.includes('--role-context'))for(const [role,query,next] of [['company','¿Cómo preparo una vacante ficticia?','¿Qué información debo revisar después?'],['admin','¿Cómo reviso una solicitud empresarial ficticia?','¿Cuál sería el siguiente paso?']]){const options={settings:{...aiSettings(),enabled:false},cloud:true,cloudOnly:true,cloudSettings:settings};const answer=await check('GroqCloud orientación ficticia '+role,()=>roleAssistant(role,query,options));await check('GroqCloud seguimiento ficticio '+role,()=>roleAssistant(role,next,{...options,recent:[{query,answer}]}));}
 }else{
 const settings=aiSettings();const override=process.argv.find(x=>x.startsWith('--model='));
 if(override){const model=override.slice(8);if(!/^[a-zA-Z0-9][a-zA-Z0-9._:/-]{0,100}$/.test(model))throw Error('Modelo inválido');settings.model=model;}
 const live={...settings,enabled:true};
 await check('Ollama local y modelo disponible: '+settings.model,async()=>{if(!(await listModels(settings)).includes(settings.model))throw Error('Modelo no instalado');});
 if(['--roles','--role-context','--generate','--conversation','--cv-conversation'].some(flag=>process.argv.includes(flag))){stage='reserva de inferencia local';gate=openInferenceGate();release=gate.acquire();if(!release)throw Error('Motor local ocupado');}
 if(process.argv.includes('--roles')){for(const role of ['admin','company','candidate'])await check('saludo natural '+role,async()=>{const answer=await roleAssistant(role,'Holaa',{settings:live});console.log('Respuesta ficticia '+role+': '+answer);});}
 if(process.argv.includes('--role-context')){for(const role of ['company','admin'])await check('seguimiento natural '+role,async()=>{const query=role==='company'?'¿Cómo publico una vacante?':'¿Cómo reviso una empresa?';const answer=await roleAssistant(role,query,{settings:live});const next=await roleAssistant(role,'¿Y cuál sería el siguiente paso?',{settings:live,recent:[{query,answer}]});console.log('Respuesta ficticia '+role+': '+answer+' / '+next);});}
 if(process.argv.includes('--conversation')){
  const recent=[];
  for(const query of ['Hola quien eres ?','Cómo puedo mejorar mi perfil profesional?','¿Y cómo puedo explicar mis proyectos?']){
   const answer=await check('conversación natural de candidato',()=>roleAssistant('candidate',query,{settings:live,recent}));console.log('Pregunta ficticia: '+query+'\nRespuesta IA: '+answer);recent.push({query,answer});
  }
 }
 if(process.argv.includes('--cv-conversation')){
  const recent=[];
  for(const query of ['Me ayudas a revisar la información de mi CV','Me gustaría trabajar en ingeniería de software','Me gustaría trabajar como desarrollador de aplicaciones. Tengo conocimientos en Python, JavaScript, CSS y análisis de datos.','En programación de bases de datos.']){
   const answer=await check('seguimiento profesional de CV',()=>roleAssistant('candidate',query,{settings:live,recent}));console.log('Pregunta ficticia: '+query+'\nRespuesta IA: '+answer);recent.push({query,answer});
  }
 }
 if(process.argv.includes('--generate')){
  console.log('Límite por inferencia: '+CPU_INFERENCE.timeoutMs/1000+' s; contexto '+CPU_INFERENCE.numCtx+'; máximo '+CPU_INFERENCE.conversationTokens+' tokens; seguimiento '+CPU_INFERENCE.followupTokens+' tokens (96 para orientación directa).');
  await check('generación de ayuda',()=>assist('ayuda',{settings:live}));
  await check('interpretación de búsqueda natural',async()=>{const v=await classifyRequest('Quisiera encontrar empleo de programación',{settings:live});if(v.intent!=='search'||!v.query.trim())throw Error('Clasificación inesperada');});
  const generated=await check('orientación generativa',async()=>{const v=await classifyRequest('Dame un consejo general para preparar una entrevista profesional',{settings:live,context:{recent:[],missing:['experience']}});if(v.intent!=='coach'||!v.answer)throw Error('Orientación generativa no disponible');return v;});
  await check('orientación de seguimiento contextual',async()=>{const v=await classifyRequest('¿Y cómo explico mis resultados?',{settings:live,context:{recent:[{query:'Dame un consejo general para preparar una entrevista profesional',answer:generated.answer}],missing:['experience']}});if(v.intent!=='coach'||!v.answer)throw Error('Seguimiento contextual no disponible');console.log('Ejemplo ficticio de seguimiento: '+v.answer);});
  await check('preguntas profesionales',async()=>{const v=await classifyRequest('Quiero completar mi perfil profesional con preguntas',{settings:live,context:{recent:[],missing:['experience','skills']}});if(v.intent!=='enrich')throw Error('Preguntas dinámicas no disponibles');});
 }
 }
}catch(e){const kind=e.name==='TimeoutError'||e.name==='AbortError'?'tiempo máximo excedido':e instanceof SyntaxError?'JSON inválido':['Respuesta Groq demasiado larga','Respuesta Groq bloqueada por filtro','Groq no habilitado','Clave Groq no configurada','Groq temporalmente no disponible','Groq rechazó la consulta','Respuesta Groq incompleta','Modelo no instalado','Clasificación inesperada','Orientación generativa no disponible','Seguimiento contextual no disponible','Preguntas dinámicas no disponibles','Respuesta IA incompleta','Orientación contextual inválida','Modelo no disponible','Ollama no disponible','Respuesta vacía','Modelo inválido','Motor local ocupado','Respuesta repetida'].includes(e.message)?e.message:'error de conexión o ejecución';console.error('FAIL: '+stage+' — '+kind+'. No se instalaron modelos ni se cambió la configuración.');process.exitCode=1;}finally{try{release?.();}finally{gate?.close();}}
