// Decode only the documented event protocol, with a bounded incomplete frame.
export async function readVoiceEvents(response,onEvent,{signal,maxFrame=16000}={}){
 if(!response.ok||!response.body||!response.headers.get('content-type')?.startsWith('text/event-stream'))throw Error('Canal no disponible');
 const reader=response.body.getReader(),decoder=new TextDecoder();let buffer='';
 try{while(true){signal?.throwIfAborted();const {done,value}=await reader.read();if(done)break;buffer+=decoder.decode(value,{stream:true});let end;
  while((end=buffer.indexOf('\n\n'))>=0){if(end>maxFrame)throw Error('Evento demasiado grande');const frame=buffer.slice(0,end);buffer=buffer.slice(end+2);const lines=frame.split('\n'),event=lines.find(x=>x.startsWith('event: '))?.slice(7),data=lines.find(x=>x.startsWith('data: '))?.slice(6);if(!['state','closed'].includes(event)||data===undefined)continue;const v=JSON.parse(data);if(onEvent(event,v)===false)return;}
  if(buffer.length>maxFrame)throw Error('Evento demasiado grande');
 }}finally{await reader.cancel().catch(()=>{});}
}
