import {openStore} from './store.mjs'; import {PRIVACY_VERSION,isPilot} from './core.mjs';
import {appUrl} from './config.mjs';
import {heartbeat} from './observability.mjs';
import {assist,topicOf,helpTopic,inferTopic} from './ai.mjs';
import {createLimiter} from './limits.mjs';
import {roleFor,helpTopicsFor} from './roles.mjs';
const token=process.env.BOT_TOKEN,url=appUrl(process.env.APP_URL); if(!token||!url||!url.startsWith('https://'))throw Error('Configura BOT_TOKEN y APP_URL HTTPS');const store=openStore();
async function api(method,p={}){const r=await fetch(`https://api.telegram.org/bot${token}/${method}`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(p),signal:AbortSignal.timeout(40000)});const data=await r.json();if(!r.ok||!data.ok){const e=Error('Telegram: '+method+' '+r.status);e.status=r.status;e.retryAfter=data.parameters?.retry_after;throw e;}return data.result;}
const menu={inline_keyboard:[[{text:'Abrir TALVIA',web_app:{url}}]]};
const send=(id,text,markup=menu)=>api('sendMessage',{chat_id:id,text,reply_markup:markup});
const aiQuota=createLimiter({limit:2,windowMs:60000});let aiBusy=false;
async function aiHelp(id,text){const record=store.get(id),role=roleFor(id,record),allowed=helpTopicsFor(role);const topic=topicOf(text);if(!topic||!allowed.includes(topic))return send(id,'Temas disponibles: '+allowed.map(k=>'/ia '+k).join(', ')+'. No escribas datos personales.');if(process.env.AI_ENABLED!=='true')return send(id,helpTopic(topic)+'\nAsistente IA desactivado en este piloto.');if(store.get(id)?.consent!==PRIVACY_VERSION)return send(id,'Acepta el aviso del piloto antes de usar la IA.');if(aiBusy||!aiQuota(id).ok)return send(id,'Asistente ocupado. Intenta más tarde.');aiBusy=true;try{await send(id,'Consultando asistente local…');}catch{aiBusy=false;throw Error('No se pudo notificar');}
 void (async()=>{try{let answer;try{answer=await assist(topic);}catch{answer=helpTopic(topic);}if(store.get(id)?.consent===PRIVACY_VERSION&&isPilot(id)&&helpTopicsFor(roleFor(id,store.get(id))).includes(topic))await send(id,'Asistente TALVIA (piloto):\n'+answer+'\n\nInformación oficial: '+helpTopic(topic));}catch{console.error('Telegram: respuesta IA no enviada');}finally{aiBusy=false;}})();
}
async function handle(m){if(m.chat?.type!=='private'||!m.from)return;const id=m.from.id;const text=m.text||'';
 if(text==='/id')return send(id,`Tu ID de Telegram: ${id}. Compártelo únicamente con el administrador de TALVIA si deseas acceder al piloto.`,{inline_keyboard:[]});
 if(!isPilot(id))return send(id,'TALVIA está en piloto cerrado. Usa /id para obtener tu identificador y solicitar acceso. No envíes datos ni documentos reales.',{inline_keyboard:[]});
 if(text==='/ia'||text.startsWith('/ia '))return aiHelp(id,text.slice(3));
 const record=store.get(id),role=roleFor(id,record);
 if(text.startsWith('/start')||text==='/perfil'){const messages={candidate:'Abre tu espacio de candidato y completa tu perfil. No cobramos a candidatos.',company:'Abre tu espacio empresarial y registra tu solicitud ficticia.',admin:'Abre tu centro de operaciones administrativo.'};return send(id,'Bienvenido a TALVIA. '+(messages[role]||'Abre la Mini App, acepta el aviso y elige tu tipo de cuenta.'));}
 if(text==='/privacidad')return send(id,'Piloto: registramos datos profesionales con tu autorización. No envíes INE, CURP, datos bancarios ni información sensible. Puedes eliminar tu perfil desde la Mini App; tus mensajes de Telegram requieren eliminación aparte.');
 if(m.document){if(role!=='candidate')return send(id,'El registro de CV es exclusivo de cuentas de candidato.');if(store.get(id)?.consent!==PRIVACY_VERSION)return send(id,'Antes de registrar tu CV, acepta el aviso desde la Mini App.');const d=m.document;if(!/\.pdf$/i.test(d.file_name||'')||d.mime_type!=='application/pdf'||!Number.isSafeInteger(d.file_size)||d.file_size<=0||d.file_size>10*1024*1024)return send(id,'Por ahora solo aceptamos PDF de hasta 10 MB.');if(typeof d.file_id!=='string'||!d.file_id)return send(id,'No se pudo identificar el documento. Vuelve a enviarlo.');if(!store.cv(id,{name:d.file_name.slice(0,240),size:d.file_size,fileId:d.file_id,status:'received'},{generation:record.generation}))return send(id,'El perfil cambió. Acepta el aviso de nuevo antes de registrar el CV.');return send(id,'CV registrado. En esta versión piloto guardamos la referencia del archivo en Telegram; todavía no extraemos su contenido. Completa tu perfil en la Mini App.');}
 if(text==='/ayuda')return send(id,'Abre TALVIA o usa /privacidad. Temas: '+helpTopicsFor(role).map(k=>'/ia '+k).join(', ')+'.');
 const inferred=inferTopic(text,helpTopicsFor(role));if(inferred)return aiHelp(id,inferred);
 return send(id,'Usa /start para abrir tu espacio o /ia para consultar los temas de ayuda disponibles. Escribe una pregunta breve sin datos personales.');}
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let stopping=false;
for(const sig of ['SIGTERM','SIGINT'])process.once(sig,()=>{stopping=true;store.db.close();process.exit(0);});
let delay=1000;
while(!stopping){try{await api('setMyCommands',{commands:[{command:'start',description:'Iniciar'},{command:'perfil',description:'Mi espacio TALVIA'},{command:'privacidad',description:'Privacidad'},{command:'ayuda',description:'Ayuda'},{command:'id',description:'Mi identificador de Telegram'},{command:'ia',description:'Ayuda con asistente local'}]});await api('setChatMenuButton',{menu_button:{type:'web_app',text:'Abrir TALVIA',web_app:{url}}});
 console.log('Telegram: comandos y menú configurados');break;
}catch(e){if(e.status===401||e.status===403){console.error('Telegram: credenciales rechazadas');process.exit(1);}console.error('Telegram: configuración temporalmente no disponible');await sleep(Math.max(delay,Math.min(120000,(e.retryAfter||0)*1000)));delay=Math.min(delay*2,30000);}}
let offset=0;delay=1000;
while(!stopping){try{const updates=await api('getUpdates',{offset,timeout:25,allowed_updates:['message']});delay=1000;try{heartbeat(process.env.DATA_DIR||'./data');}catch{console.error('No se pudo actualizar el estado local del bot');}for(const u of updates){try{if(u.message)await handle(u.message);}catch{console.error('No se pudo procesar un mensaje');}offset=u.update_id+1;}}catch(e){if(e.status===401||e.status===403){console.error('Telegram: credenciales rechazadas');process.exit(1);}if(e.status===409)console.error('Telegram: conflicto polling; comprueba que no exista otra instancia');else console.error('Telegram: error temporal de conexión');await sleep(Math.max(delay,e.status===409?30000:0,Math.min(120000,(e.retryAfter||0)*1000)));delay=Math.min(delay*2,30000);}}
