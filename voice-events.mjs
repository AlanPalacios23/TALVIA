// Authenticated, bounded SSE state delivery. No credentials in URLs.
export function createVoiceEvents({lookup,clock=Date.now,interval=250,ttl=25000,capacity=20}={}){
 const connections=new Map();
 function open(owner,generation,id,res){
  const key=String(owner);
  if(connections.has(key)||connections.size>=capacity)return false;
  const initial=lookup(owner,generation,id);if(!initial)return false;
  let closed=false,last=-1,timer=null;const deadline=clock()+ttl;
  const close=()=>{if(closed)return;closed=true;clearInterval(timer);connections.delete(key);if(!res.destroyed&&!res.writableEnded)res.end();};
  const write=(event,value)=>{if(closed)return false;try{if(!res.write('event: '+event+'\ndata: '+JSON.stringify(value)+'\n\n')){close();return false;}return true;}catch{close();return false;}};
  const poll=()=>{try{if(clock()>=deadline){close();return;}const s=lookup(owner,generation,id);if(!s){write('closed',{});close();return;}if(s.revision!==last){last=s.revision;write('state',s);}}catch{close();}};
  connections.set(key,close);res.once('close',close);res.once('error',close);
  res.writeHead(200,{'content-type':'text/event-stream; charset=utf-8','cache-control':'private, no-store, no-transform','x-accel-buffering':'no','connection':'keep-alive'});
  if(typeof res.flushHeaders==='function')res.flushHeaders();
  timer=setInterval(poll,interval);timer.unref?.();poll();return true;
 }
 return {open,closeAll(){for(const close of connections.values())close();},size:()=>connections.size};
}
