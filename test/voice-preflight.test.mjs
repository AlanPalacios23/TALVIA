import test from 'node:test';
import assert from 'node:assert/strict';
import {validateVoiceFlags,preflightVoice} from '../voice-preflight.mjs';
const flags=Object.fromEntries(['AI_ENABLED','VOICE_PRACTICE_ENABLED','VOICE_TTS_ENABLED','VOICE_COACH_ENABLED','VOICE_COACH_TTS_ENABLED','VOICE_LIVE_ENABLED'].map(k=>[k,'true']));
test('voice preflight rejects invalid flags and missing dependencies',()=>{
 assert.deepEqual(validateVoiceFlags({}),{stt:false,tts:false,coach:false,live:false});
 assert.throws(()=>validateVoiceFlags({VOICE_LIVE_ENABLED:'TRUE'}));
 for(const k of Object.keys(flags).filter(k=>k!=='VOICE_LIVE_ENABLED'))assert.throws(()=>validateVoiceFlags({...flags,[k]:'false'}));
 assert.equal(validateVoiceFlags(flags).live,true);
});
test('voice preflight checks only enabled engines and propagates failures',async()=>{
 let calls=0;const check=async s=>{assert.equal(s.enabled,true);calls++;};
 await preflightVoice({}, {checkStt:check,checkTts:check});assert.equal(calls,0);
 await preflightVoice({VOICE_PRACTICE_ENABLED:'true'}, {checkStt:check,checkTts:check});assert.equal(calls,1);
 await preflightVoice(flags,{checkStt:check,checkTts:check});assert.equal(calls,3);
 await assert.rejects(()=>preflightVoice(flags,{checkStt:async()=>{throw Error('motor ausente');},checkTts:check}),/motor ausente/);
});
