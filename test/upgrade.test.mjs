import {test} from 'node:test';import assert from 'node:assert/strict';import {checkFlags,checkProcesses} from '../scripts/upgrade-check.mjs';
test('actualización rechaza flags activos y procesos ajenos',()=>{assert.doesNotThrow(()=>checkFlags({AI_ENABLED:'false'}));for(const k of ['AI_ENABLED','CV_ANALYSIS_ENABLED','AUTO_APPLY_ENABLED','VOICE_PRACTICE_ENABLED','VOICE_TTS_ENABLED','VOICE_COACH_ENABLED'])assert.throws(()=>checkFlags({[k]:'true'}));const root=process.cwd(),p=name=>({name,pm2_env:{pm_cwd:root,status:'online'}});assert.doesNotThrow(()=>checkProcesses([p('talvia-bot'),p('talvia-miniapp')],root));assert.throws(()=>checkProcesses([p('talvia-bot'),p('talvia-miniapp'),p('talaeats')],root));assert.throws(()=>checkProcesses([p('talvia-bot'),p('talvia-miniapp')],root,'stopped'));});
import {requirePrivateRelease,requireReleaseAccess} from '../config.mjs';
test('controlled upgrade requires private registration',()=>{assert.throws(()=>requirePrivateRelease({OPEN_REGISTRATION:'true'}));assert.doesNotThrow(()=>requirePrivateRelease({OPEN_REGISTRATION:'false'}));assert.doesNotThrow(()=>requirePrivateRelease({}));});

test('open test beta requires verified administrative MFA and keeps experimental automation closed',()=>{
 const env={OPEN_REGISTRATION:'true',ADMIN_MFA_REQUIRED:'true',ADMIN_IDS:'1,2',CV_ANALYSIS_ENABLED:'true',PDF_SCAN_ENABLED:'true'},seen=[];
 const opts={readKey:id=>{seen.push(id);return Buffer.alloc(20);}};
 assert.doesNotThrow(()=>requireReleaseAccess(env,opts));assert.deepEqual(seen,['1','2']);
 assert.doesNotThrow(()=>requireReleaseAccess({OPEN_REGISTRATION:'false'}));
 for(const patch of [{ADMIN_MFA_REQUIRED:'false'},{ADMIN_IDS:''},{ADMIN_IDS:'1,x'},{PDF_SCAN_ENABLED:'false'},{AUTO_APPLY_ENABLED:'true'},{VOICE_LIVE_ENABLED:'true'}])assert.throws(()=>requireReleaseAccess({...env,...patch},opts));
 assert.throws(()=>requireReleaseAccess(env));assert.throws(()=>requireReleaseAccess(env,{readKey:()=>Buffer.alloc(0)}));
});
