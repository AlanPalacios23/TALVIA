import test from 'node:test';
import assert from 'node:assert/strict';
import {loadCheck,loadOptions} from '../load-check.mjs';
test('load diagnostic bounds requests and sends no credentials or external traffic',async()=>{
 assert.deepEqual(loadOptions(['--waves=2','--concurrency=3']),{waves:2,concurrency:3,intervalMs:250});
 for(const arg of ['--waves=61','--concurrency=33','--interval-ms=0','--url=https://example.com'])assert.throws(()=>loadOptions([arg]));
 let calls=0,waits=0;
 const result=await loadCheck({waves:3,concurrency:6,fetcher:async(url,o)=>{
  calls++;assert.match(url,/^http:\/\/127\.0\.0\.1:18220\//);assert.equal(o.method,'GET');assert.equal(o.headers,undefined);assert.equal(o.redirect,'error');
  return url.endsWith('/health')?Response.json({ok:true}):url.endsWith('/ready')?Response.json({ready:true}):Response.json({error:'Sin firma'},{status:401});
 },wait:async()=>{waits++;}});
 assert.equal(result.ok,true);assert.equal(result.total,18);assert.equal(result.failed,0);assert.equal(calls,18);assert.equal(waits,2);
});
test('load diagnostic stops after an unhealthy wave or authorization regression',async()=>{
 for(const mode of ['health','auth','network']){
  let calls=0;
  const result=await loadCheck({waves:5,concurrency:3,fetcher:async(url)=>{
   calls++;if(mode==='network')throw Error('offline');
   if(url.endsWith('/health'))return Response.json({ok:mode!=='health'});
   if(url.endsWith('/ready'))return Response.json({ready:true});
   return Response.json({}, {status:mode==='auth'?200:401});
  },wait:async()=>assert.fail('must stop after failure')});
  assert.equal(result.ok,false);assert.equal(result.total,3);assert.equal(calls,3);assert.ok(result.failed>0);
 }
});
