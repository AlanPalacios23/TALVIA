// Telegram typing is transient (up to five seconds). Never send a waiting message.
export function startTyping(send,{signal,current=()=>true,intervalMs=4000,schedule=setInterval,unschedule=clearInterval}={}){
 let closed=false,pending=null,timer;
 const stop=()=>{if(closed)return;closed=true;if(timer!==undefined)unschedule(timer);signal?.removeEventListener('abort',stop);pending?.abort();};
 const tick=()=>{
  if(closed)return;
  if(signal?.aborted||!current()){stop();return;}
  if(pending)return;
  const controller=new AbortController();pending=controller;
  const deadline=AbortSignal.any([controller.signal,AbortSignal.timeout(2500)]);
  void Promise.resolve().then(()=>{if(!closed&&current()&&!deadline.aborted)return send(deadline);}).catch(()=>{}).finally(()=>{if(pending===controller)pending=null;});
 };
 if(signal?.aborted){stop();return stop;}
 signal?.addEventListener('abort',stop,{once:true});
 timer=schedule(tick,intervalMs);timer?.unref?.();tick();return stop;
}
