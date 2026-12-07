import {readModelJson,ModelStreamUnavailable} from './model-response.mjs';
const ENDPOINT='https://api.groq.com/openai/v1/chat/completions';
export function groqSettings(env=process.env){
 const enabled=env.TALVIA_GROQ_ENABLED==='true';
 const key=env.GROQ_API_KEY||'';
 if(enabled&&!/^gsk_[A-Za-z0-9_-]{16,200}$/.test(key))throw Error('Clave Groq no configurada');
 return {enabled,key};
}
export class GroqUnavailable extends Error{constructor(){super('Groq temporalmente no disponible');}}
export async function groqChat(messages,{settings=groqSettings(),fetcher=fetch,signal}={}){
 if(!settings.enabled||!/^gsk_[A-Za-z0-9_-]{16,200}$/.test(settings.key))throw Error('Groq no habilitado');
 signal?.throwIfAborted();
 const timeout=AbortSignal.timeout(20000),deadline=signal?AbortSignal.any([signal,timeout]):timeout;
 let r;
 try{r=await fetcher(ENDPOINT,{method:'POST',redirect:'error',signal:deadline,headers:{authorization:'Bearer '+settings.key,'content-type':'application/json'},body:JSON.stringify({model:'openai/gpt-oss-20b',messages,reasoning_effort:'low',max_completion_tokens:512,temperature:0.3,stream:false})});}
 catch{signal?.throwIfAborted();throw new GroqUnavailable();}
 if(deadline.aborted){void r.body?.cancel().catch(()=>{});signal?.throwIfAborted();throw new GroqUnavailable();}
 if(!r.ok){void r.body?.cancel().catch(()=>{});if(r.status===429||r.status>=500)throw new GroqUnavailable();throw Error('Groq rechazó la consulta');}
 let data;try{data=await readModelJson(r,{signal:deadline});}catch(e){signal?.throwIfAborted();if(timeout.aborted||e instanceof ModelStreamUnavailable)throw new GroqUnavailable();throw e;}const choice=data.choices?.[0];
 if(choice?.finish_reason!=='stop'||choice.message?.role!=='assistant'||typeof choice.message.content!=='string'||!choice.message.content.trim()||choice.message.tool_calls?.length)throw Error('Respuesta Groq incompleta');
 signal?.throwIfAborted();if(timeout.aborted)throw new GroqUnavailable();return choice.message.content;
}
// Consent is separate from local AI consent, scoped to a single account generation and role.
// In-memory only, expires after ten minutes; a restart requires a new authorization.
export function createCloudConsent({clock=Date.now,ttl=600000,capacity=100}={}){
 const rows=new Map();function prune(){for(const [id,r] of rows)if(r.until<=clock())rows.delete(id);}
 function get(id,g){prune();const r=rows.get(String(id));return r?.g===g?r:null;}
 return {notice(id,g){prune();rows.delete(String(id));while(rows.size>=capacity)rows.delete(rows.keys().next().value);rows.set(String(id),{g,until:clock()+ttl,accepted:false});},accept(id,g){const r=get(id,g);if(!r)return false;r.accepted=true;r.until=clock()+ttl;return true;},enabled(id,g){return get(id,g)?.accepted===true;},clear(id){rows.delete(String(id));}};
}
export const cloudNotice='Modo experimental GroqCloud: solo datos ficticios. Tu pregunta y hasta cuatro intercambios recientes se enviarán a Groq (servicio externo en EE. UU.). No envíes nombres reales, documentos, contactos ni datos personales. Si Groq no está disponible, la conversación puede quedar temporalmente suspendida. La autorización dura diez minutos y puedes revocarla con /ia nube desactivar. Para aceptar escribe /ia nube aceptar.';

export function conversationProvider(env,authorized){if(env.TALVIA_GROQ_ENABLED==='true'&&authorized)return 'groq';if(env.AI_ENABLED==='true')return 'ollama';return env.TALVIA_GROQ_ENABLED==='true'?'consent':'off';}
