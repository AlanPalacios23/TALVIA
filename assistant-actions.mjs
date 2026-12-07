// Local capability and status routing. No private records are sent to a model.
import {canInterpret} from './chat-consent.mjs';
import {isPilot,PRIVACY_VERSION} from './core.mjs';
import {roleFor} from './roles.mjs';
import {missingFields,memoryFields} from './professional-memory.mjs';
const norm=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim().replace(/^[¿¡]+|[?!.]+$/g,'').trim().replace(/\s+/g,' ');
export function assistantAction(text,role){
 if(!canInterpret(text))return null;
 const q=norm(text);
 if(/^(?:quien eres|que puedes hacer(?: por mi)?|en que me puedes ayudar|cuales son tus funciones|como puedes ayudarme|que sabes hacer|que funciones tienes)$/.test(q))return 'capabilities';
 if(role!=='candidate')return null;
 if(/^(?:que me falta (?:en|para completar) mi perfil|como esta mi perfil|revisa (?:el estado de )?mi perfil|que campos me faltan|mi perfil esta completo|que me falta para buscar empleo)$/.test(q))return 'profileStatus';
 if(/^(?:como van mis candidaturas|como van mis postulaciones|como va mi busqueda de empleo|dame un resumen de mis postulaciones|cuantas (?:postulaciones|candidaturas) tengo|en que estado estan mis (?:postulaciones|candidaturas))$/.test(q))return 'applicationStatus';
 if(/^(?:puedes (?:mostrarme|consultar) mi expediente|muestrame mi expediente|como esta mi expediente|consulta mi expediente|mi genia 360)$/.test(q))return 'dossier';
 if(/^(?:puedes (?:mostrarme|recordarme) lo que sabes de mi|muestrame mis datos guardados|que datos (?:tienes|guardaste) de mi)$/.test(q))return 'memory';
 if(/^(?:puedes (?:generar(?:me)?|crear(?:me)?|hacer(?:me)?)|genera(?:me)?|crea(?:me)?|hazme|quiero (?:generar|descargar|crear)) (?:mi|un|el) (?:cv|curriculum)(?: en pdf)?$/.test(q))return 'cv';
 if(/^(?:muestrame mis candidaturas externas|como van mis candidaturas externas|como van mis postulaciones externas|consulta mis postulaciones externas)$/.test(q))return 'externalHistory';
 if(/^(?:muestrame mis postulaciones|consulta mis postulaciones|quiero ver mis candidaturas)$/.test(q))return 'internalHistory';
 return null;
}
export function capabilityAnswer(role,{sources=[],cvAnalysis=false}={}){
 const base='Soy Genia, tu asistente de reclutamiento con IA. ';
 if(role==='candidate'){
  const providers=[...new Set(sources.map(s=>s.provider))].filter(p=>['Jooble','Greenhouse','Lever'].includes(p));
  return base+(providers.length?'Puedo buscar ofertas reales en '+providers.join(', ')+', comparar sus requisitos con tus habilidades y preparar candidaturas privadas. ':'Puedo consultar vacantes internas de prueba; la búsqueda externa no está habilitada. ')+'También puedo generar tu CV, consultar tus postulaciones y ayudarte con Genia 360. '+(cvAnalysis?'Puedo leer tu PDF ficticio y proponerte campos para revisar. ':'')+'No envío solicitudes externas automáticamente. Cuéntame qué quieres conseguir y empezamos.';
 }
 if(role==='company')return base+'Puedo mostrar el resumen de tu reclutamiento y las métricas históricas de tu empresa aprobada, ayudarte a preparar vacantes, entrevistas y ofertas. Las decisiones de selección son humanas y los cambios se revisan en tu espacio empresarial.';
 if(role==='admin')return base+'Puedo orientarte sobre revisión de empresas, operaciones, seguridad y simulación comercial. Las consultas protegidas y los cambios administrativos requieren entrar al panel con las autorizaciones correspondientes.';
 return base+'Abre Genia y elige tu espacio para empezar.';
}
export function candidateStatus(id,record,action,{agent,external,env=process.env}={}){
 if(!isPilot(id)||record?.consent!==PRIVACY_VERSION||roleFor(id,record)!=='candidate'||!record.generation)return null;
 if(action==='profileStatus'){
  const missing=missingFields(record.profile||{}),nameMissing=!String(record.profile?.name||'').trim();
  const todo=[...(nameMissing?['Nombre']:[]),...missing.map(k=>memoryFields[k].label)];
  return todo.length?'Estos campos siguen sin completar en tu perfil guardado: '+todo.join(', ')+'. '+(nameMissing?'Empieza por Mi perfil para guardar tu nombre ficticio. ':'Podemos avanzar con «completar perfil». ')+(env.CV_ANALYSIS_ENABLED==='true'?'Si tienes un CV ficticio, envíalo y escribe /analizar para revisar los datos extraídos.':'Puedes corregirlos en Mi perfil.'):'Los campos profesionales principales y el nombre están completos. Revisa que estén actualizados; puedes pedirme generar tu CV o buscar vacantes.';
 }
 if(action==='applicationStatus'){
  const internal=agent.own(id,record.generation),externalRows=external.applications.list(id,record.generation);
  const drafts=externalRows.filter(r=>r.status==='prepared').length;
  const sent=externalRows.filter(r=>r.status==='sent_declared'||r.status==='interview_declared').length;
  const pending=internal.filter(r=>r.status==='sent'&&['info_requested','exercise_requested','interview_requested','offer'].includes(r.followup?.stage)).length;
  return ['En tu historial reciente de Genia:', 'Candidaturas internas: '+internal.length+(internal.length===100?' (límite de consulta)':''), 'Externas preparadas, sin enviar: '+drafts, 'Externas con envío o entrevista registrados por ti: '+sent+(externalRows.length===100?' (hasta 100 registros recientes)':''),pending?'Hay '+pending+' procesos internos con información, entrevista u oferta pendiente de revisión. Consulta «mis postulaciones».':drafts?'Puedes revisar tus borradores en Empleo antes de enviarlos.':internal.length||externalRows.length?'Consulta los detalles para conocer el estado de cada proceso.':'Todavía no tienes candidaturas registradas. Puedo ayudarte a buscar y preparar la primera.'].join('\n');
 }
 return null;
}
