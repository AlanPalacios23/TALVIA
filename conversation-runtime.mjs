// Keep one provider request active and one same-session follow-up waiting in memory.
export function createConversationRuntime({clock=Date.now,cooldownMs=30000}={}){
 let task=null,blockedUntil=0;
 function canFollow(id,scope){
  return !!(scope && task?.id===String(id) && task.scope===scope &&
   !task.controller.signal.aborted && !task.next && task.accepting && task.eligible());
 }
 return {
  state(){const now=clock();return task?{status:'busy'}:now<blockedUntil?{status:'cooldown',retryMs:blockedUntil-now}:{status:'ready'};},
  available(){return this.state().status==='ready';},
  cancel(id){if(task?.id===String(id)){task.next=null;task.controller.abort();}},
  canFollow,
  follow(id,scope,work){if(!canFollow(id,scope))return false;task.next=work;return true;},
  start(id,work,{eligible=()=>true,onError=async()=>{},scope=null}={}){
   if(!this.available())return null;
   const t={id:String(id),controller:new AbortController(),scope,next:null,accepting:true,eligible};
   task=t;
   const current=()=>task===t&&!t.controller.signal.aborted&&eligible();
   return (async()=>{
    try{
     let turn=work;
     while(turn&&current()){
      await turn({signal:t.controller.signal,current});
      turn=t.next;
      t.next=null;
     }
    }catch(error){
     t.accepting=false;t.next=null;
     if(current()){blockedUntil=clock()+cooldownMs;await onError(error);}
    }finally{if(task===t)task=null;}
   })();
  }
 };
}
