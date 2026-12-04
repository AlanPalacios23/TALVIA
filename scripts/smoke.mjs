import assert from 'node:assert/strict';
const port=Number(process.env.PORT||18220);
const base='http://127.0.0.1:'+port;
try{
 const get=p=>fetch(base+p,{signal:AbortSignal.timeout(5000)});
 const health=await get('/health');assert.equal(health.status,200);const data=await health.json();assert.equal(data.ok,true);assert.equal(data.version,'0.1.2');console.log('PASS: health v0.1.2');
 const root=await get('/');assert.equal(root.status,200);assert.match(await root.text(),/TALVIA/);console.log('PASS: Mini App HTML');
 const denied=await get('/api/me');assert.equal(denied.status,401);console.log('PASS: perfil sin firma rechazado');
 const admin=await get('/api/admin');assert.equal(admin.status,401);console.log('PASS: admin sin firma rechazado');
}catch{console.error('FAIL: smoke local; revisa procesos TALVIA y puerto configurado');process.exitCode=1;}
