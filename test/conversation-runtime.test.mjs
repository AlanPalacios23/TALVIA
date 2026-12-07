import {test} from 'node:test';import assert from 'node:assert/strict';import {createConversationRuntime} from '../conversation-runtime.mjs';
test('IA no bloquea recepción, descarta consultas antiguas y recupera tras fallo',async()=>{let now=0,release,called=0,eligible=true;const runtime=createConversationRuntime({clock:()=>now,cooldownMs:30});const first=runtime.start(1,async({signal,current})=>{await new Promise(r=>release=r);assert.equal(signal.aborted,true);if(current())called++;});assert.equal(runtime.available(),false);assert.equal(runtime.start(2,async()=>{}),null);runtime.cancel(2);assert.equal(runtime.available(),false);runtime.cancel(1);release();await first;assert.equal(called,0);assert.equal(runtime.available(),true);await runtime.start(1,async()=>{throw Error('offline');},{onError:async()=>{called++;}});assert.equal(called,1);assert.equal(runtime.available(),false);now=31;assert.equal(runtime.available(),true);const last=runtime.start(1,async({current})=>{eligible=false;assert.equal(current(),false);},{eligible:()=>eligible});await last;assert.equal(runtime.available(),true);});
test('stale failures do not impose a global cooldown or notify another account',async()=>{
 let eligible=true,release,errors=0,completed=0;
 const runtime=createConversationRuntime({clock:()=>0,cooldownMs:30000});
 const first=runtime.start(1,async()=>{await new Promise(r=>release=r);throw Error('late failure');},{eligible:()=>eligible,onError:async()=>{errors++;}});
 eligible=false;release();await first;
 assert.equal(errors,0);assert.equal(runtime.available(),true);
 await runtime.start(2,async()=>{completed++;});assert.equal(completed,1);
});
test('canceled failures release the runtime without a cooldown',async()=>{
 let release,errors=0;const runtime=createConversationRuntime({clock:()=>0});
 const first=runtime.start(1,async()=>{await new Promise(r=>release=r);throw Error('canceled');},{onError:async()=>{errors++;}});
 runtime.cancel(1);release();await first;
 assert.equal(errors,0);assert.equal(runtime.available(),true);
});
test('runtime distinguishes active work, cooldown and recovery',async()=>{
 let now=1000,release;const r=createConversationRuntime({clock:()=>now,cooldownMs:30000});
 assert.deepEqual(r.state(),{status:'ready'});const p=r.start(42,async()=>{await new Promise(done=>release=done);throw Error('offline');});
 assert.deepEqual(r.state(),{status:'busy'});release();await p;
 assert.deepEqual(r.state(),{status:'cooldown',retryMs:30000});now+=17000;assert.deepEqual(r.state(),{status:'cooldown',retryMs:13000});now+=13000;assert.deepEqual(r.state(),{status:'ready'});
});

test('one follow-up from the same session runs after the first reply, in arrival order',async()=>{
 const runtime=createConversationRuntime(),events=[];
 let release;
 const running=runtime.start(4,async()=>{
  events.push('first');
  await new Promise(resolve=>release=resolve);
  events.push('first delivered');
 },{scope:'grant-1'});
 assert.equal(runtime.follow(5,'grant-1',()=>assert.fail()),false);
 assert.equal(runtime.follow(4,'other-grant',()=>assert.fail()),false);
 assert.equal(runtime.follow(4,'grant-1',({current})=>{assert.ok(current());events.push('second');}),true);
 assert.equal(runtime.follow(4,'grant-1',()=>assert.fail()),false);
 assert.deepEqual(events,['first']);
 release();await running;
 assert.deepEqual(events,['first','first delivered','second']);
 assert.ok(runtime.available());
});

test('cancel, revoked access and provider failure each discard the waiting turn',async()=>{
 for(const reason of ['cancel','revoke','outage']){
  const runtime=createConversationRuntime();let release,eligible=true,delivered=false;
  const running=runtime.start(2,async()=>{await new Promise(resolve=>release=resolve);if(reason==='outage')throw Error('offline');},{scope:'grant',eligible:()=>eligible});
  assert.ok(runtime.follow(2,'grant',()=>{delivered=true;}));
  if(reason==='cancel')runtime.cancel(2);
  if(reason==='revoke')eligible=false;
  release();await running;
  assert.equal(delivered,false);
  assert.equal(runtime.state().status,reason==='outage'?'cooldown':'ready');
 }
});
test('revoked session cannot enqueue a new follow-up while the previous request is still in flight',async()=>{
 const r=createConversationRuntime();let eligible=true,release,delivered=false;
 const running=r.start(7,async()=>{await new Promise(done=>release=done);},{scope:'grant',eligible:()=>eligible});
 eligible=false;assert.equal(r.canFollow(7,'grant'),false);assert.equal(r.follow(7,'grant',()=>{delivered=true;}),false);
 release();await running;assert.equal(delivered,false);assert.equal(r.state().status,'ready');
});
