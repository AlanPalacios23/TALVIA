// One model request at a time, stale results discarded on new messages.
export function createConversationRuntime({clock=Date.now,cooldownMs=30000}={}){
 let task=null,blockedUntil=0;
 return {
 available(){return !task&&clock()>=blockedUntil;},
 cancel(id){if(task&&task.id===String(id))task.controller.abort();},
 start(id,work,{eligible=()=>true,onError=async()=>{}}={}){
  if(!this.available())return null;
  const t={id:String(id),controller:new AbortController()};task=t;
  const current=()=>task===t&&!t.controller.signal.aborted&&eligible();
  return (async()=>{try{if(current())await work({signal:t.controller.signal,current});}catch(e){if(!t.controller.signal.aborted){blockedUntil=clock()+cooldownMs;if(current())await onError();}}finally{if(task===t)task=null;}})();
 }
 };
}
