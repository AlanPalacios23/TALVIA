import test from 'node:test';
import assert from 'node:assert/strict';
import {createLiveVoice,liveEnabled} from '../live-voice.mjs';
import {validBrowserAudio} from '../voice-practice.mjs';
const audio=Buffer.from('OggSsynthetic fixture');
const tick=()=>new Promise(r=>setImmediate(r));
const setup=(opts={})=>createLiveVoice({enabled:()=>true,eligible:(id,g)=>id==='1'&&g==='g'||id==='2'&&g==='h',transcribe:async()=> 'Proyecto ficticio con una API.',coach:async()=> 'Describe tu acción y el resultado.',speakQuestion:async()=>audio,speakAdvice:async()=>audio,...opts});
test('live session is disabled by default and requires explicit opt-in',()=>{
 assert.equal(liveEnabled({}),false);
 const flags=Object.fromEntries(['VOICE_LIVE_ENABLED','VOICE_COACH_TTS_ENABLED','VOICE_COACH_ENABLED','VOICE_PRACTICE_ENABLED','VOICE_TTS_ENABLED','AI_ENABLED'].map(k=>[k,'true']));
 assert.equal(liveEnabled(flags),true);
 for(const k of Object.keys(flags))assert.equal(liveEnabled({...flags,[k]:'false'}),false);
 const v=setup();assert.equal(v.start(1,'g',false),null);assert.equal(v.start(1,'wrong',true),null);
});
test('supported audio signatures and bounded size',()=>{
 assert.equal(validBrowserAudio(audio,'ogg'),true);
 assert.equal(validBrowserAudio(Buffer.from([0x1a,0x45,0xdf,0xa3,0,0]),'webm'),true);
 assert.equal(validBrowserAudio(Buffer.from('0000ftypabcd'),'mp4'),true);
 assert.equal(validBrowserAudio(audio,'mp4'),false);
 assert.equal(validBrowserAudio(Buffer.alloc(2*1024*1024+1),'ogg'),false);
});
test('private turn flow requires review, consent and revision',async()=>{
 const v=setup();const s=v.start(1,'g',true),id=s.id;
 assert.equal(v.get(2,'h',id),null);assert.equal(v.question(1,'g',id,0),true);await tick();
 let x=v.get(1,'g',id);assert.equal(x.hasAudio,true);assert.deepEqual(v.audio(1,'g',id),audio);
 assert.equal(v.upload(1,'g',id,0,audio,'ogg'),false);
 assert.equal(v.upload(1,'g',id,x.revision,audio,'ogg'),true);await tick();
 x=v.get(1,'g',id);assert.equal(x.state,'review');
 assert.equal(v.review(1,'g',id,x.revision,x.transcript,false),false);
 assert.equal(v.review(1,'g',id,x.revision,'user@example.com',true),false);
 assert.equal(v.review(1,'g',id,x.revision,x.transcript,true),true);await tick();
 x=v.get(1,'g',id);assert.equal(x.state,'answered');assert.equal(x.transcript,'');assert.ok(x.answer);assert.equal(v.audio(2,'h',id),null);
 const next=v.advance(1,'g',id,x.revision);assert.equal(next.step,2);assert.equal(next.answer,'');assert.equal(next.hasAudio,false);
});
test('cancellation discards stale completion, and only one job runs at once',async()=>{
 let resolve,signal;const v=setup({transcribe:async(_,o)=>{signal=o.signal;return new Promise(r=>resolve=r);}});
 const a=v.start(1,'g',true),b=v.start(2,'h',true);
 assert.equal(v.upload(1,'g',a.id,0,audio,'ogg'),true);
 assert.equal(v.upload(2,'h',b.id,0,audio,'ogg'),false);
 assert.equal(v.stop(1,'g',a.id),true);assert.equal(signal.aborted,true);
 resolve('Respuesta ficticia.');await tick();
 assert.equal(v.get(1,'g',a.id),null);
 assert.equal(v.question(2,'h',b.id,0),true);await tick();
});
test('expired or revoked accounts cannot read audio or resume sessions',async()=>{
 let now=0,allowed=true;const v=setup({clock:()=>now,ttl:100,eligible:()=>allowed});
 const a=v.start(1,'g',true);now=100;assert.equal(v.get(1,'g',a.id),null);
 const b=v.start(1,'g',true);allowed=false;assert.equal(v.audio(1,'g',b.id),null);assert.equal(v.get(1,'g',b.id),null);
});
test('text fallback survives failed speech synthesis',async()=>{
 const v=setup({speakAdvice:async()=>{throw Error('Piper');}});const s=v.start(1,'g',true);
 v.upload(1,'g',s.id,0,audio,'ogg');await tick();const x=v.get(1,'g',s.id);
 v.review(1,'g',s.id,x.revision,x.transcript,true);await tick();
 const y=v.get(1,'g',s.id);assert.equal(y.state,'answered');assert.equal(y.hasAudio,false);assert.ok(y.answer);
});

test('interrupt preserves session and blocks stale output until work releases its lease',async()=>{
 let finish,signal,locked=false;const v=setup({acquire:()=>{if(locked)return null;locked=true;return ()=>{locked=false;};},transcribe:async(_,o)=>{signal=o.signal;return new Promise(r=>finish=r);}});
 const s=v.start(1,'g',true);assert.equal(v.upload(1,'g',s.id,0,audio,'ogg'),true);
 const running=v.get(1,'g',s.id);assert.equal(v.interrupt(2,'h',s.id,running.revision),null);
 assert.equal(v.interrupt(1,'g',s.id,0),null);
 const resumed=v.interrupt(1,'g',s.id,running.revision);assert.equal(resumed.state,'ready');assert.equal(signal.aborted,true);assert.equal(locked,true);
 assert.equal(v.question(1,'g',s.id,resumed.revision),false);
 finish('Stale result');await tick();assert.equal(locked,false);assert.equal(v.get(1,'g',s.id).transcript,'');
 assert.equal(v.question(1,'g',s.id,resumed.revision),true);await tick();assert.equal(v.get(1,'g',s.id).hasAudio,true);
});
test('interrupting coaching restores reviewed transcript without delivering stale advice',async()=>{
 let finish;const v=setup({coach:async()=>new Promise(r=>finish=r)});const s=v.start(1,'g',true);
 v.upload(1,'g',s.id,0,audio,'ogg');await tick();const review=v.get(1,'g',s.id);
 v.review(1,'g',s.id,review.revision,review.transcript,true);
 const interrupted=v.interrupt(1,'g',s.id,v.get(1,'g',s.id).revision);
 assert.equal(interrupted.state,'review');assert.equal(interrupted.transcript,review.transcript);
 finish('Stale advice');await tick();assert.equal(v.get(1,'g',s.id).answer,'');
});

test('coaching text becomes available before audio and survives synthesis interruption',async()=>{
 let finish;const v=setup({speakAdvice:async()=>new Promise(r=>finish=r)});const s=v.start(1,'g',true);
 v.upload(1,'g',s.id,0,audio,'ogg');await tick();const x=v.get(1,'g',s.id);
 v.review(1,'g',s.id,x.revision,x.transcript,true);await tick();
 const y=v.get(1,'g',s.id);assert.equal(y.state,'synthesizing');assert.ok(y.answer);assert.equal(y.hasAudio,false);assert.equal(y.transcript,'');
 const z=v.interrupt(1,'g',s.id,y.revision);assert.equal(z.state,'answered');assert.equal(z.answer,y.answer);
 finish(audio);await tick();assert.equal(v.get(1,'g',s.id).hasAudio,false);
});

test('optional speech segments become available in order before synthesis completes',async()=>{
 let second, calls=0;const v=setup({coach:async()=> 'Describe el contexto. Explica tu acción. Menciona el resultado.',speakAdvice:async()=>{calls++;if(calls===2)return new Promise(r=>second=r);return audio;}});
 const s=v.start(1,'g',true,true);v.upload(1,'g',s.id,0,audio,'ogg');await tick();const x=v.get(1,'g',s.id);
 v.review(1,'g',s.id,x.revision,x.transcript,true);await tick();
 const y=v.get(1,'g',s.id);assert.equal(y.state,'synthesizing');assert.equal(y.parts,1);assert.ok(y.partVersion);
 assert.deepEqual(v.part(1,'g',s.id,0,y.partVersion),audio);assert.equal(v.part(2,'h',s.id,0,y.partVersion),null);assert.equal(v.part(1,'g',s.id,0,'stale'),null);assert.equal(v.part(1,'g',s.id,1,y.partVersion),null);
 second(audio);await tick();const z=v.get(1,'g',s.id);assert.equal(z.state,'answered');assert.equal(z.parts,3);
 v.advance(1,'g',s.id,z.revision,true);assert.equal(v.part(1,'g',s.id,0,y.partVersion),null);
});
test('interrupted progressive synthesis clears all previously generated parts',async()=>{
 let finish,calls=0;const v=setup({coach:async()=> 'Describe el contexto. Explica el resultado.',speakAdvice:async()=>++calls===1?audio:new Promise(r=>finish=r)});
 const s=v.start(1,'g',true,true);v.upload(1,'g',s.id,0,audio,'ogg');await tick();const x=v.get(1,'g',s.id);v.review(1,'g',s.id,x.revision,x.transcript,true);await tick();
 const y=v.get(1,'g',s.id);assert.equal(y.parts,1);const z=v.interrupt(1,'g',s.id,y.revision);assert.equal(z.parts,0);assert.ok(z.answer);
 finish(audio);await tick();assert.equal(v.part(1,'g',s.id,0,y.partVersion),null);
});

test('model progress does not expose raw tokens and canceled generation discards its result',async()=>{
 let finish,progress;const v=setup({coach:async(_,text,opts)=>{assert.equal(opts.stream,true);progress=opts.onProgress;return new Promise(r=>finish=r);}});
 const s=v.start(1,'g',true);v.upload(1,'g',s.id,0,audio,'ogg');await tick();const review=v.get(1,'g',s.id);
 v.review(1,'g',s.id,review.revision,review.transcript,true);const thinking=v.get(1,'g',s.id);assert.equal(thinking.generating,false);
 progress({characters:10});const generating=v.get(1,'g',s.id);assert.equal(generating.generating,true);assert.equal(generating.answer,'');assert.ok(generating.revision>thinking.revision);
 const canceled=v.interrupt(1,'g',s.id,generating.revision);assert.equal(canceled.generating,false);assert.equal(canceled.state,'review');
 progress({characters:40});finish('Describe el resultado.');await tick();
 assert.equal(v.get(1,'g',s.id).answer,'');assert.equal(v.get(1,'g',s.id).generating,false);
});

test('audio validator rejects prototype and non-string formats',()=>{for(const f of ['constructor','toString','__proto__',null,{},['ogg']])assert.equal(validBrowserAudio(audio,f),false);});
test('eligibility failure during inference fails closed and releases shared lease',async()=>{let allowed=true,finish,released=0;const v=setup({eligible:()=>{if(!allowed)throw Error('storage unavailable');return true;},acquire:()=>()=>{released++;},transcribe:async()=>new Promise(r=>finish=r)});const s=v.start(1,'g',true);assert.equal(v.upload(1,'g',s.id,0,audio,'ogg'),true);allowed=false;finish('Late result');await tick();assert.equal(released,1);assert.equal(v.get(1,'g',s.id),null);allowed=true;assert.ok(v.start(1,'g',true));});
