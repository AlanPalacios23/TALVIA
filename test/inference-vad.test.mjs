import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {openInferenceGate,createInferenceSlot} from '../inference-gate.mjs';
import {createSilenceDetector,rmsLevel} from '../public/voice-vad.mjs';
test('inference lock excludes another connection and an independent Node process',()=>{
 const dir=mkdtempSync(join(tmpdir(),'talvia-gate-'));const a=openInferenceGate(dir),b=openInferenceGate(dir);
 const child=()=>spawnSync(process.execPath,['--input-type=module','-e',"import {openInferenceGate} from './inference-gate.mjs';const g=openInferenceGate(process.argv[1]);const r=g.acquire();if(r){r();g.close();process.exit(0);}g.close();process.exit(7);",dir],{cwd:new URL('../',import.meta.url),timeout:5000});
 try{const release=a.acquire();assert.equal(typeof release,'function');assert.equal(a.acquire(),null);assert.equal(b.acquire(),null);assert.equal(child().status,7);release();assert.equal(child().status,0);const second=b.acquire();assert.equal(typeof second,'function');release();assert.equal(a.acquire(),null);second();const third=a.acquire();assert.equal(typeof third,'function');third();}finally{a.close();b.close();rmSync(dir,{recursive:true,force:true});}
});
test('energy detector does not end a silent or brief noisy recording',()=>{
 const d=createSilenceDetector();for(let t=0;t<2000;t+=50)assert.equal(d.sample(0,t),false);
 for(let t=2000;t<2150;t+=50)assert.equal(d.sample(.1,t),false);
 for(let t=2150;t<4000;t+=50)assert.equal(d.sample(0,t),false);
 assert.equal(d.heard,false);assert.equal(rmsLevel(new Float32Array([.5,-.5])),.5);
});
test('energy detector ends after sustained sound and subsequent silence, not a clock gap',()=>{
 const d=createSilenceDetector();for(let t=0;t<=350;t+=50)assert.equal(d.sample(.1,t),false);
 assert.equal(d.heard,true);
 for(let t=400;t<=900;t+=50)assert.equal(d.sample(0,t),false);
 assert.equal(d.sample(0,5000),false);
 for(let t=5050;t<6500;t+=50)assert.equal(d.sample(0,t),false);
 assert.equal(d.sample(0,6500),true);
});

test('cloud-only bot slot is independent of an occupied local engine without allowing concurrent bot tasks',()=>{
 const dir=mkdtempSync(join(tmpdir(),'talvia-cloud-gate-'));const a=openInferenceGate(dir),b=openInferenceGate(dir);
 try{const release=a.acquire(),slot=createInferenceSlot(b);assert.equal(slot.begin(),false);assert.equal(slot.busy,false);assert.equal(slot.begin({local:false}),true);assert.equal(slot.busy,true);assert.equal(slot.begin({local:false}),false);slot.end();assert.equal(slot.busy,false);assert.equal(slot.begin(),false);release();assert.equal(slot.begin(),true);slot.end();}finally{a.close();b.close();rmSync(dir,{recursive:true,force:true});}
});
