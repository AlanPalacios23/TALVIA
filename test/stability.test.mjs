import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {spawn} from 'node:child_process';
import {createHmac} from 'node:crypto';
import {appUrl,loadLocalEnv} from '../config.mjs';
const url='https://talvia.alan-palacios-dev.com';
test('URL oficial normalizada',()=>assert.equal(appUrl(url+'/'),url));
test('rechaza URL de ejemplo, HTTP, credenciales y ruta',()=>{for(const x of ['https://reclutamiento.example.com','http://talvia.alan-palacios-dev.com','https://u@talvia.alan-palacios-dev.com',url+'/otra',url+'?x=1'])assert.throws(()=>appUrl(x));});
test('env local prevalece sobre valores PM2 antiguos',()=>{const d=mkdtempSync(join(tmpdir(),'talvia-env-'));try{const p=join(d,'.env');writeFileSync(p,'APP_URL='+url+'\nPILOT_IDS=123\n',{mode:0o600});const env={APP_URL:'https://reclutamiento.example.com',ADMIN_IDS:'9'};loadLocalEnv(p,env);assert.equal(env.APP_URL,url);assert.equal(env.PILOT_IDS,'123');assert.equal(env.ADMIN_IDS,undefined);}finally{rmSync(d,{recursive:true,force:true});}});
test('flujo HTTP firmado, aislamiento, consentimiento y borrado', {timeout:20000},async()=>{
 const dir=mkdtempSync(join(tmpdir(),'talvia-api-'));const token='fake-integration-token';
 const child=spawn(process.execPath,['server.mjs'],{env:{...process.env,BOT_TOKEN:token,PORT:'0',DATA_DIR:dir,PILOT_IDS:'11,22,44',ADMIN_IDS:'11'},stdio:['ignore','pipe','pipe']});
 try{
 const port=await new Promise((resolve,reject)=>{child.once('error',reject);child.once('exit',c=>reject(Error('server exit '+c)));let s='';child.stdout.on('data',b=>{s+=b;const m=s.match(/puerto (\d+)/);if(m)resolve(m[1]);});});
 const base='http://127.0.0.1:'+port;
 function sign(id){const p=new URLSearchParams({auth_date:String(Math.floor(Date.now()/1000)),user:JSON.stringify({id,first_name:'Test'})});const data=[...p].sort().map(([k,v])=>k+'='+v).join('\n');p.set('hash',createHmac('sha256',createHmac('sha256','WebAppData').update(token).digest()).update(data).digest('hex'));return p.toString();}
 const sessions=new Map();
 async function req(path,id,method='GET',body,override={}){const s=sessions.get(id),k=path.split('/').at(-1);const r=await fetch(base+path,{method,headers:{'x-telegram-init-data':id?sign(id):'','content-type':'application/json',...(s?.accountVersion?{'x-talvia-account':s.accountVersion}:{}),...(s?.revisions&&k in s.revisions?{'x-talvia-revision':String(s.revisions[k])}:{}),...override},...(body?{body:JSON.stringify(body)}:{})});const j=await r.json();if(path==='/api/me'&&method==='GET'&&r.ok)sessions.set(id,j);return [r.status,j];}
 assert.equal((await req('/health'))[1].version,'0.3.2');
 assert.equal((await req('/ready'))[1].ready,true);
 assert.equal((await req('/api/me'))[0],401);
 assert.equal((await req('/api/me',33))[0],403);
 assert.equal((await req('/api/profile',11,'PUT',{name:'Test'}))[0],403);
 assert.equal((await req('/api/consent',11,'POST',{accept:false}))[0],400);
 assert.equal((await req('/api/consent',11,'POST',{accept:true}))[0],200);
 assert.equal((await req('/api/consent',22,'POST',{accept:true}))[0],200);
 assert.equal((await req('/api/consent',44,'POST',{accept:true}))[0],200);
 assert.equal((await req('/api/me',22))[1].role,null);
 assert.equal((await req('/api/profile',22,'PUT',{name:'X'}))[0],403);
 assert.equal((await req('/api/role',22,'POST',{role:'admin'}))[0],400);
 assert.equal((await req('/api/role',11,'POST',{role:'candidate'}))[0],403);
 assert.equal((await req('/api/role',22,'POST',{role:'candidate'}))[0],200);
 assert.equal((await req('/api/role',22,'POST',{role:'company'}))[0],409);
 assert.equal((await req('/api/role',44,'POST',{role:'company'}))[0],200);
 assert.deepEqual((await req('/api/me',22))[1].views,['candidate','help']);
 assert.deepEqual((await req('/api/me',44))[1].views,['company','help']);
 assert.deepEqual((await req('/api/me',11))[1].views,['admin','help']);
 assert.equal((await req('/api/profile',22,'PUT',{name:'Ficticio',admin:true}))[0],200);
 assert.equal((await req('/api/me',22))[1].profile.name,'Ficticio');
 assert.equal((await req('/api/profile',22,'PUT',{name:'Stale'},{'x-talvia-revision':'0'}))[0],409);
 assert.equal((await req('/api/me',22))[1].profile.name,'Ficticio');
 assert.equal((await req('/api/cv',22,'DELETE'))[0],200);
 assert.equal((await req('/api/cv',44,'DELETE'))[0],403);
 assert.equal((await req('/api/profile',22,'PUT',{name:'x'.repeat(25000)}))[0],413);
 const wrong=await fetch(base+'/api/profile',{method:'PUT',headers:{'x-telegram-init-data':sign(22),'content-type':'text/plain','x-talvia-account':sessions.get(22).accountVersion,'x-talvia-revision':String(sessions.get(22).revisions.profile)},body:'test'});assert.equal(wrong.status,415);
 assert.equal((await req('/api/profile',44,'PUT',{name:'X'}))[0],403);
 assert.equal((await req('/api/profile',11,'PUT',{name:'X'}))[0],403);
 assert.equal((await req('/api/company',22,'PUT',{name:'Empresa',contact:'Test',description:''}))[0],403);
 assert.equal((await req('/api/company',11,'PUT',{name:'Empresa',contact:'Test',description:''}))[0],403);
 assert.equal((await req('/api/company',44,'PUT',{name:'Empresa',contact:'Test',description:''}))[0],200);
 assert.equal((await req('/api/me',44))[1].company.status,'pending');
 assert.equal((await req('/api/me',22))[1].company,null);
 assert.deepEqual((await req('/api/me',44))[1].profile,{});
 assert.equal((await req('/api/admin',22))[0],403);
 assert.equal((await req('/api/admin',44))[0],403);
 assert.equal((await req('/api/admin',11))[0],200);
 assert.equal((await req('/api/admin/diagnostics',22))[0],403);
 const diag=(await req('/api/admin/diagnostics',11))[1];assert.ok(diag.api.requests>0);assert.equal(diag.bot.online,false);
 assert.equal((await req('/api/me',11))[1].admin,true);
 assert.equal((await req('/api/me',22))[1].admin,false);
 assert.equal((await req('/api/me',22,'DELETE'))[0],200);
 assert.equal((await req('/api/me',22))[1].consented,false);

 let limited=false;for(let i=0;i<65;i++){const r=await req('/api/me',22);if(r[0]===429){limited=true;break;}}assert.equal(limited,true);
 }finally{if(child.exitCode===null){child.kill();await new Promise(r=>child.once('exit',r));}rmSync(dir,{recursive:true,force:true});}
});
