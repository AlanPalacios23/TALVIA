import {version,revision,matchesRelease} from '../release.mjs';
import assert from 'node:assert/strict';
const port=Number(process.env.PORT||18220);
const base='http://127.0.0.1:'+port;
try{
 const get=p=>fetch(base+p,{signal:AbortSignal.timeout(5000)});
 const health=await get('/health');assert.equal(health.status,200);const data=await health.json();assert.equal(data.ok,true);assert.ok(matchesRelease(data));console.log('PASS: health v'+version+' revision '+revision);
 const ready=await get('/ready');assert.equal(ready.status,200);const state=await ready.json();assert.equal(state.ready,true);assert.ok(matchesRelease(state));console.log('PASS: SQLite readiness');
 const root=await get('/');assert.equal(root.status,200);assert.match(await root.text(),/TALVIA/);console.log('PASS: Mini App HTML');
 for(const [p,type] of [['/app.js','javascript'],['/style.css','text/css']]){const r=await get(p);assert.equal(r.status,200);assert.ok(r.headers.get('content-type').includes(type));console.log('PASS: '+p);}
 const denied=await get('/api/me');assert.equal(denied.status,401);console.log('PASS: perfil sin firma rechazado');
 const admin=await get('/api/admin');assert.equal(admin.status,401);console.log('PASS: admin sin firma rechazado');
}catch{console.error('FAIL: smoke local; revisa procesos TALVIA y puerto configurado');process.exitCode=1;}
