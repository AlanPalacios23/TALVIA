import {version,revision,matchesRelease} from '../release.mjs';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const port=Number(process.env.PORT||18220);
const base='http://127.0.0.1:'+port;
try{
 const get=p=>fetch(base+p,{signal:AbortSignal.timeout(5000)});
 const health=await get('/health');assert.equal(health.status,200);const data=await health.json();assert.equal(data.ok,true);assert.ok(matchesRelease(data));console.log('PASS: health v'+version+' revision '+revision);
 const ready=await get('/ready');assert.equal(ready.status,200);const state=await ready.json();assert.equal(state.ready,true);assert.ok(matchesRelease(state));console.log('PASS: SQLite readiness');
 for(const [p,name,type] of [['/','index.html','text/html'],['/app.js','app.js','javascript'],['/style.css','style.css','text/css']]){const r=await get(p);assert.equal(r.status,200);assert.ok(r.headers.get('content-type')?.includes(type));assert.equal(r.headers.get('cache-control'),'no-store');assert.equal(r.headers.get('x-content-type-options'),'nosniff');const expected=await readFile(new URL('../public/'+name,import.meta.url));assert.ok(Buffer.from(await r.arrayBuffer()).equals(expected),'Recurso activo distinto: '+p);console.log('PASS: recurso coincide con candidato '+p);}
 const denied=await get('/api/me');assert.equal(denied.status,401);console.log('PASS: perfil sin firma rechazado');
 const admin=await get('/api/admin');assert.equal(admin.status,401);console.log('PASS: admin sin firma rechazado');
}catch{console.error('FAIL: smoke local; revisa procesos TALVIA y puerto configurado');process.exitCode=1;}
