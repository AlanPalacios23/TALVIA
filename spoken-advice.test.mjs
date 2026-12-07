import test from 'node:test';
import assert from 'node:assert/strict';
import {spokenAdviceEnabled,validatedAdvice} from './voice-coach.mjs';
import {synthesizeAdvice,sendSpokenAdvice} from './voice-output.mjs';
import {createVoicePractice} from './voice-practice.mjs';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

const flags={VOICE_PRACTICE_ENABLED:'true',AI_ENABLED:'true',VOICE_COACH_ENABLED:'true',VOICE_TTS_ENABLED:'true',VOICE_COACH_TTS_ENABLED:'true'};
const advice='Describe la situación, tu acción y el resultado.';
const audio=Buffer.alloc(64);audio.write('OggS');audio.write('OpusHead',28);
test('spoken coaching requires all five flags',()=>{
 assert.equal(spokenAdviceEnabled(flags),true);
 for(const k of Object.keys(flags))assert.equal(spokenAdviceEnabled({...flags,[k]:'false'}),false);
});
test('spoken consent is bound to the announced practice and current review',()=>{
 const p=createVoicePractice();p.offer(1,'a',{advice:true});
 p.accept(1,'a');p.finish(1,'a',p.take(1,'a'),'Respuesta ficticia');
 assert.equal(p.spokenAllowed(1,'a'),false);
 p.offer(1,'a',{advice:true,spoken:true});p.accept(1,'a');
 assert.equal(p.spokenAllowed(1,'a'),false);
 p.finish(1,'a',p.take(1,'a'),'Respuesta ficticia');
 assert.equal(p.spokenAllowed(1,'a'),true);
 assert.equal(p.spokenAllowed(1,'b'),false);
 p.decide(1,'a',false);assert.equal(p.spokenAllowed(1,'a'),false);
});
test('unsafe output and disabled features cannot reach synthesis',async()=>{
 let calls=0;const checkEngine=async()=>{calls++;};
 const settings={enabled:true};
 for(const text of ['','Contáctame en user@example.com','Candidato ideal','10/10','{"x":1}'])await assert.rejects(synthesizeAdvice(text,{settings,env:flags,checkEngine}));
 await assert.rejects(synthesizeAdvice(advice,{settings,env:{},checkEngine}));
 assert.equal(calls,0);
 assert.equal(validatedAdvice(advice),advice);
});
test('synthesis reuses bounded local pipeline and removes temporary files',async()=>{
 let dir;const settings={enabled:true,bin:'/fake/piper',model:'/fake/model.onnx',config:'/fake/model.json'};
 const runner=async(bin,args,opts)=>{dir=opts.cwd;if(bin===settings.bin){await writeFile(args[args.indexOf('--output-file')+1],Buffer.alloc(100));}else{await writeFile(args.at(-1),audio);}};
 assert.deepEqual(await synthesizeAdvice(advice,{env:flags,settings,runner,checkEngine:async()=>true}),audio);
 const {stat}=await import('node:fs/promises');await assert.rejects(stat(dir),{code:'ENOENT'});
});
test('Telegram sends protected and labelled synthetic advice only when enabled',async()=>{
 let calls=0;const fetcher=async(url,opts)=>{calls++;assert.match(url,/\/sendVoice$/);assert.equal(opts.body.get('chat_id'),'42');assert.equal(opts.body.get('protect_content'),'true');assert.match(opts.body.get('caption'),/No es una evaluación/);return {ok:true,json:async()=>({ok:true})};};
 await assert.rejects(sendSpokenAdvice('fake',42,audio,{env:{},fetcher}));
 assert.equal(await sendSpokenAdvice('fake',42,audio,{env:flags,fetcher}),true);
 assert.equal(calls,1);
});
