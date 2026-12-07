import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {metrics,resourceMonitor} from '../observability.mjs';
test('request metrics bound latency buckets and count completed and aborted requests exactly once',()=>{
 let now=0;const m=metrics(()=>now),a=m.begin(),b=m.begin();assert.equal(m.snapshot().active,2);
 a(200,7);a(null,8);b(null,10);b(200,10);assert.equal(m.snapshot().active,0);assert.equal(m.snapshot().peak,2);assert.equal(m.snapshot().aborted,1);assert.equal(m.snapshot().requests,1);
 for(let i=0;i<18;i++)m.record(200,20);m.record(503,3000);now=5000;const s=m.snapshot();assert.equal(s.requests,20);assert.equal(s.p95UpperMs,25);assert.equal(s.p99UpperMs,5000);assert.equal(s.status['5xx'],1);assert.equal(s.uptimeSeconds,5);
});
test('resource monitor exposes bounded numeric host diagnostics and closes cleanly',()=>{
 const dir=mkdtempSync(join(tmpdir(),'talvia-resource-test-'));let monitor;try{monitor=resourceMonitor(dir);const s=monitor.snapshot();assert.ok(s.process.rssMiB>0);assert.ok(s.host.totalRamMiB>0);assert.ok(s.host.disk.totalMiB>0);assert.ok(s.host.disk.freeMiB>=0);assert.equal(typeof s.sampledAt,'number');assert.equal(Object.hasOwn(s,'env'),false);}finally{monitor?.close();rmSync(dir,{recursive:true,force:true});}
});
