import test from 'node:test';
import assert from 'node:assert/strict';
import {certificationOptions,certificationSteps,runCertification} from '../certification-runner.mjs';
const expected={version:'1.0.0',revision:'a'.repeat(40)};
test('certification requires explicit opt-in for load and providers, never invokes payment or deployment',async()=>{
 assert.deepEqual(certificationSteps().map(x=>x.id),['smoke_local','public_telegram','recovery_status']);
 for(const args of [['--apply'],['--load','--load'],['--stripe']])assert.throws(()=>certificationOptions(args));
 const options=certificationOptions(['--load','--groq','--cv']),calls=[];
 const result=await runCertification({...expected,options,run:async step=>{calls.push(step.id);return true;}});
 assert.equal(result.ok,true);assert.equal(result.attestationOnly,true);
 assert.deepEqual(calls,['smoke_local','public_telegram','recovery_status','kali_load','groq_fixture','cv_fixture']);
 assert.ok(result.manualRequired.includes('stripe_sandbox'));assert.ok(result.manualRequired.includes('telegram_candidate'));
});
test('certification blocks optional probes after a failed baseline and reports only sanitized evidence',async()=>{
 const called=[];const report=await runCertification({...expected,options:{load:true,groq:true},run:step=>{called.push(step.id);if(step.id==='public_telegram')throw Error('PRIVATE_TOKEN');return true;}});
 assert.equal(report.ok,false);assert.deepEqual(called,['smoke_local','public_telegram']);assert.deepEqual(report.checks.map(x=>x.status),['pass','fail','blocked','blocked','blocked']);assert.doesNotMatch(JSON.stringify(report),/PRIVATE_TOKEN/);
 await assert.rejects(runCertification({...expected,revision:null,run:()=>true}));
});
