// Bounded Ollama JSON response reader; never log or persist model payloads.
export class ModelStreamUnavailable extends Error{constructor(){super('Flujo de respuesta interrumpido');}}
export async function readModelJson(response,{maxBytes=128*1024,signal}={}){
 if(!response?.ok||!Number.isSafeInteger(maxBytes)||maxBytes<1||maxBytes>1024*1024)throw Error('Modelo no disponible');
 signal?.throwIfAborted();
 // Injected test doubles may expose json() only; real fetch always supplies a stream.
 if(!response.body){if(typeof response.json!=='function'||response instanceof Response)throw Error('Respuesta IA vacía');const value=await response.json();signal?.throwIfAborted();if(Buffer.byteLength(JSON.stringify(value)??'')>maxBytes)throw Error('Respuesta IA demasiado grande');return object(value);}
 const length=response.headers?.get('content-length');if(length!==null&&length!==undefined&&Number(length)>maxBytes){void response.body.cancel().catch(()=>{});throw Error('Respuesta IA demasiado grande');}
 const reader=response.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true});let size=0,text='';
 const cancel=()=>{void reader.cancel().catch(()=>{});};signal?.addEventListener('abort',cancel,{once:true});
 try{while(true){signal?.throwIfAborted();let frame;try{frame=await reader.read();}catch{signal?.throwIfAborted();throw new ModelStreamUnavailable();}const {done,value}=frame;signal?.throwIfAborted();if(done){text+=decoder.decode();break;}size+=value.byteLength;if(size>maxBytes)throw Error('Respuesta IA demasiado grande');text+=decoder.decode(value,{stream:true});}
 return object(JSON.parse(text));}finally{signal?.removeEventListener('abort',cancel);cancel();}
}
function object(value){if(!value||typeof value!=='object'||Array.isArray(value)||value.error)throw Error('Respuesta IA inválida');return value;}
export function modelContent(value){if(value.done===false||value.done_reason!==undefined&&value.done_reason!=='stop'||value.message?.role!==undefined&&value.message.role!=='assistant'||typeof value.message?.content!=='string'||!value.message.content.trim())throw Error('Respuesta IA incompleta');return value.message.content;}
