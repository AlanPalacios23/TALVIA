import {readModelJson,modelContent} from './model-response.mjs';
const defaultUrl='http://127.0.0.1:11434';
export function localOllama(value=defaultUrl){
 const u=new URL(value);if(u.origin!==defaultUrl||u.pathname!=='/'||u.username||u.password||u.search||u.hash)throw Error('Ollama debe ser local');return u.origin;
}
const topics={
 perfil:'En TALVIA, abre Mi perfil, completa campos ficticios y pulsa Guardar perfil.',
 cv:'En el piloto puedes enviar un PDF ficticio de hasta 10 MB al bot después de aceptar el aviso; se registra su referencia y puedes solicitar /analizar si el análisis local está habilitado.',
 empresa:'En Empresa puedes registrar una solicitud ficticia; queda pendiente de revisión administrativa. Consulta su estado y motivo en Empresa; una aprobación interna del piloto no acredita legalmente a la organización ni da acceso a perfiles ajenos.',
 privacidad:'El piloto usa datos ficticios. Puedes eliminar tu perfil desde la Mini App. Esto no elimina mensajes de Telegram ni respaldos históricos.',
 ayuda:'TALVIA es una beta de pruebas. Usa /perfil, /privacidad o /ayuda. Hay vacantes ficticias, candidaturas autorizadas, seguimiento y agenda interna de entrevistas. No hay llamadas de voz ni contratación comercial habilitada.'
};
export const topicList=Object.keys(topics);
export function inferTopic(text,allowed=topicList){if(typeof text!=='string'||text.length>250)return null;const t=text.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();const patterns={perfil:/\b(perfil|experiencia|estudios|habilidades)\b/,cv:/\b(cv|curriculum|pdf)\b/,empresa:/\b(empresa|registro empresarial|verificacion|solicitud)\b/,privacidad:/\b(privacidad|eliminar|borrar|datos personales)\b/,ayuda:/\b(ayuda|hola|funciona|comenzar|empezar)\b/};const hits=allowed.filter(k=>patterns[k]?.test(t));return hits.length===1?hits[0]:null;}
export function topicOf(value){const key=String(value||'').trim().toLowerCase();return Object.hasOwn(topics,key)?key:null;}
export function aiSettings(env=process.env){const url=localOllama(env.OLLAMA_URL||defaultUrl);const model=env.OLLAMA_MODEL||'qwen3.5:4b';if(!/^[a-zA-Z0-9][a-zA-Z0-9._:/-]{0,100}$/.test(model))throw Error('Modelo inválido');return {url,model,enabled:env.AI_ENABLED==='true'};}
export async function listModels(settings=aiSettings(),fetcher=fetch){const r=await fetcher(localOllama(settings.url)+'/api/tags',{signal:AbortSignal.timeout(10000),redirect:'error'});if(!r.ok)throw Error('Ollama no disponible');const j=await readModelJson(r,{maxBytes:512*1024});return Array.isArray(j.models)?j.models.slice(0,1000).map(x=>x?.name||x?.model).filter(x=>typeof x==='string'):[];}
export const CPU_INFERENCE=Object.freeze({timeoutMs:150000,numCtx:2048,helpTokens:64,conversationTokens:128,followupTokens:160,keepAlive:'30s'});
export async function assist(topic,{settings=aiSettings(),fetcher=fetch}={}){
 if(!settings.enabled)throw Error('IA desactivada');if(!topicOf(topic))throw Error('Tema no disponible');
 const r=await fetcher(localOllama(settings.url)+'/api/chat',{method:'POST',redirect:'error',headers:{'content-type':'application/json'},signal:AbortSignal.timeout(CPU_INFERENCE.timeoutMs),body:JSON.stringify({model:settings.model,stream:false,think:false,keep_alive:CPU_INFERENCE.keepAlive,options:{num_predict:CPU_INFERENCE.helpTokens,num_ctx:CPU_INFERENCE.numCtx,temperature:0.1},messages:[{role:'system',content:'Eres un asistente de ayuda de TALVIA en español. Reformula solo el texto proporcionado en una frase breve. No inventes funciones, vacantes ni hechos, no evalúes candidatos y no solicites datos personales.'},{role:'user',content:topics[topic]}]})});
 if(!r.ok)throw Error('Ollama no disponible');const j=await readModelJson(r);const answer=modelContent(j);if(typeof answer!=='string'||!answer.trim())throw Error('Respuesta vacía');return answer.trim().slice(0,900);
}
export function helpTopic(topic){return topics[topic]||topics.ayuda;}
