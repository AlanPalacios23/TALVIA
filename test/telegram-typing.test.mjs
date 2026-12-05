import test from 'node:test';
import assert from 'node:assert/strict';
import {startTyping} from '../telegram-typing.mjs';
const flush=()=>new Promise(resolve=>setImmediate(resolve));
test('typing starts immediately, refreshes every four seconds, and stops before final reply',async()=>{
 let tick,cleared=0,calls=0;
 const stop=startTyping(async()=>{calls++;},{schedule:(fn,ms)=>{assert.equal(ms,4000);tick=fn;return 1;},unschedule:id=>{assert.equal(id,1);cleared++;}});
 await flush();assert.equal(calls,1);tick();await flush();assert.equal(calls,2);
 stop();stop();tick();await flush();assert.equal(calls,2);assert.equal(cleared,1);
});
test('typing does not overlap requests, stops on cancellation and tolerates transport failure',async()=>{
 let tick,calls=0,request;
 const controller=new AbortController();
 startTyping(signal=>{calls++;request=signal;return new Promise((_,reject)=>signal.addEventListener('abort',()=>reject(signal.reason),{once:true}));},{signal:controller.signal,schedule:fn=>{tick=fn;return 1;},unschedule:()=>{}});
 await flush();tick();await flush();assert.equal(calls,1);
 controller.abort();await flush();assert.equal(request.aborted,true);tick();await flush();assert.equal(calls,1);
 let retry=0;const stop=startTyping(async()=>{retry++;throw Error('network');},{schedule:fn=>{tick=fn;return 1;},unschedule:()=>{}});
 await flush();tick();await flush();stop();assert.equal(retry,2);
});
test('typing never starts for an already aborted or stale conversation',async()=>{
 let calls=0;const controller=new AbortController();controller.abort();
 startTyping(async()=>{calls++;},{signal:controller.signal});
 startTyping(async()=>{calls++;},{current:()=>false,schedule:()=>1,unschedule:()=>{}});
 await flush();assert.equal(calls,0);
});
