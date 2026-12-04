import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {createVoiceEvents} from '../voice-events.mjs';
import {readVoiceEvents} from '../public/voice-events.mjs';
class ResponseStub extends EventEmitter{
 constructor(){super();this.frames=[];this.writableEnded=false;this.destroyed=false;this.accept=true;}
 writeHead(status,headers){this.status=status;this.headers=headers;}
 write(s){this.frames.push(s);return this.accept;}
 end(){this.writableEnded=true;this.emit('close');}
}
const wait=ms=>new Promise(r=>setTimeout(r,ms));
test('event stream sends only authorized revisions and closes on revoked access',async()=>{
 let state={id:'s',revision:0,state:'thinking'},now=0;const hub=createVoiceEvents({lookup:(id,g,s)=>id===1&&g==='g'&&s==='s'?state:null,interval:5,clock:()=>now});
 const res=new ResponseStub();assert.equal(hub.open(2,'g','s',new ResponseStub()),false);assert.equal(hub.open(1,'g','s',res),true);
 assert.equal(hub.open(1,'g','s',new ResponseStub()),false);assert.equal(res.status,200);assert.equal(res.headers['cache-control'],'private, no-store, no-transform');
 assert.match(res.frames[0],/thinking/);await wait(15);assert.equal(res.frames.length,1);
 state={id:'s',revision:1,state:'answered'};await wait(15);assert.match(res.frames.at(-1),/answered/);
 state=null;await wait(15);assert.match(res.frames.at(-1),/event: closed/);assert.equal(hub.size(),0);assert.equal(res.writableEnded,true);
});
test('event stream enforces capacity, expiry and backpressure',async()=>{
 let now=0;const hub=createVoiceEvents({lookup:()=>({revision:1}),clock:()=>now,interval:5,ttl:20,capacity:1});
 const r=new ResponseStub();assert.equal(hub.open(1,'g','s',r),true);assert.equal(hub.open(2,'g','s',new ResponseStub()),false);now=21;await wait(15);assert.equal(hub.size(),0);
 const blocked=new ResponseStub();blocked.accept=false;assert.equal(hub.open(1,'g','s',blocked),true);assert.equal(blocked.writableEnded,true);assert.equal(hub.size(),0);
 const fresh=new ResponseStub();hub.open(1,'g','s',fresh);hub.closeAll();assert.equal(fresh.writableEnded,true);
});
test('browser stream parser handles split UTF-8, multiple frames and rejects oversized frame',async()=>{
 const encoder=new TextEncoder(),raw=encoder.encode('event: state\ndata: {"answer":"orientación"}\n\nevent: closed\ndata: {}\n\n');const seen=[];
 const stream=new ReadableStream({start(c){for(let i=0;i<raw.length;i+=3)c.enqueue(raw.slice(i,i+3));c.close();}});
 await readVoiceEvents(new Response(stream,{headers:{'content-type':'text/event-stream'}}),(k,v)=>seen.push([k,v]));assert.deepEqual(seen,[['state',{answer:'orientación'}],['closed',{}]]);
 await assert.rejects(()=>readVoiceEvents(new Response('x'.repeat(40),{headers:{'content-type':'text/event-stream'}}),()=>{}, {maxFrame:20}),/grande/);
});
