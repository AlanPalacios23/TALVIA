import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,mkdirSync,writeFileSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawn} from 'node:child_process';
import {request as httpRequest} from 'node:http';
import {once} from 'node:events';
import {createHmac} from 'node:crypto';
import {totp} from '../admin-mfa.mjs';
import {openStore} from '../store.mjs';
import {openJobs} from '../jobs.mjs';
import {openAgent} from '../agent.mjs';
import {initKey,encryptedSnapshot,decrypt,readKey} from '../encrypted-backup.mjs';
import {rehearseUpgrade} from '../upgrade-rehearsal.mjs';

const token='123456:synthetic_integration_token';
const flags={TALVIA_GROQ_ENABLED:'false',EXTERNAL_JOBS_ENABLED:'false',EXTERNAL_ALERTS_ENABLED:'false',ADMIN_MFA_REQUIRED:'false',AI_ENABLED:'false',CV_ANALYSIS_ENABLED:'false',AUTO_APPLY_ENABLED:'false',VOICE_PRACTICE_ENABLED:'false',VOICE_TTS_ENABLED:'false',VOICE_COACH_ENABLED:'false',VOICE_COACH_TTS_ENABLED:'false',VOICE_LIVE_ENABLED:'false',OPEN_REGISTRATION:'false',PILOT_IDS:'1,2,3,5',ADMIN_IDS:'5'};
function signed(id){const p=new URLSearchParams({auth_date:String(Math.floor(Date.now()/1000)),user:JSON.stringify({id,first_name:'Prueba'})});const data=[...p].sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>k+'='+v).join('\n');const secret=createHmac('sha256','WebAppData').update(token).digest();p.set('hash',createHmac('sha256',secret).update(data).digest('hex'));return p.toString();}
async function start(dir,override={}){const proc=spawn(process.execPath,['server.mjs'],{env:{...process.env,...flags,DATA_DIR:dir,BOT_TOKEN:token,PORT:'0',...override},stdio:['ignore','pipe','pipe']});let output='',err='';proc.stderr.on('data',x=>{err+=x.toString().slice(0,4000);});let timer;
 try{const port=await new Promise((resolve,reject)=>{timer=setTimeout(()=>reject(Error('Servidor de prueba no inició')),10000);proc.once('error',reject);proc.once('exit',code=>reject(Error('Servidor de prueba terminó: '+code+' '+err)));proc.stdout.on('data',x=>{output+=x.toString();const m=output.match(/Mini App local iniciada en puerto (\d+)/);if(m)resolve(Number(m[1]));});});return {proc,base:'http://127.0.0.1:'+port};}
 catch(e){proc.kill('SIGKILL');throw e;}finally{clearTimeout(timer);}
}
async function stop(proc){if(!proc||proc.exitCode!==null||proc.signalCode!==null)return;const exited=once(proc,'exit');proc.kill('SIGTERM');const timer=setTimeout(()=>proc.kill('SIGKILL'),5000);try{const [code,signal]=await exited;assert.equal(code,0,'cierre ordenado de servidor: '+signal);}finally{clearTimeout(timer);}}
test('HTTP integration: signed roles, commercial simulation, restart persistence and privacy', {timeout:40000},async()=>{
 const dir=mkdtempSync(join(tmpdir(),'talvia-http-commercial-'));const old=Object.fromEntries(Object.keys(flags).map(k=>[k,process.env[k]]));Object.assign(process.env,flags);
 let child;
 try{
  const store=openStore(dir);let g,ref;
  try{const jobs=openJobs(store.db),agent=openAgent(store.db,jobs);for(const id of [1,2,3,5]){store.consent(id,'0.1');if(id!==5)store.selectRole(id,id===2?'candidate':'company');}g=id=>generations[id];const generations=Object.fromEntries([1,2,3,5].map(id=>[id,store.get(id).generation]));for(const id of [1,3])store.company(id,{name:'Empresa ficticia',status:'approved'});store.profile(2,{name:'Prueba',headline:'Backend'});const job=jobs.publish(1,g(1),{title:'Backend',city:'Tala',modality:'Remoto',description:'Prueba',salary:''});ref=agent.submit(2,g(2),job,0,1,true);assert.ok(ref);const a=agent.commercial.agreement(1,g(1));assert.equal(agent.commercial.acceptAgreement(1,g(1),a.policy,a.companyRevision,true),true);assert.equal(agent.commercial.quote(1,g(1),ref,'core',true),true);assert.equal(agent.followup.update(1,g(1),ref,0,'reviewing',''),true);assert.equal(agent.followup.update(1,g(1),ref,1,'offer','Oferta ficticia'),true);assert.equal(agent.followup.decideOffer(2,g(2),ref,2,'accept',true),true);assert.equal(agent.followup.update(1,g(1),ref,3,'hired',''),true);}finally{store.db.close();}
  let running=await start(dir);child=running.proc;
  async function call(path,id,status,method='GET',body,version){const headers={};if(id!==null){headers['x-telegram-init-data']=signed(id);headers['x-talvia-account']=version??g(id)??'unknown';}if(body!==undefined)headers['content-type']='application/json';const res=await fetch(running.base+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(5000)});assert.equal(res.status,status,method+' '+path+' role '+id);return res.json();}
  const detail='/api/commercial/case/'+ref,lab='/api/commercial/payment-lab/'+ref;
  const health=await call('/health',null,200);assert.equal(health.resources,undefined);await call('/ready',null,200);
  await call('/api/admin/diagnostics',2,403);const diag=await call('/api/admin/diagnostics',5,200);assert.ok(diag.resources.host.totalRamMiB>0);assert.ok(diag.api.requests>0);
  await call('/api/admin/company-review',5,409,'POST',{ref:g(1),revision:1,status:'suspended',reason:'Prueba ficticia'},'stale');
  for(const file of ['/','/app.js','/style.css','/voice-vad.mjs','/voice-events.mjs']){const response=await fetch(running.base+file);assert.equal(response.status,200);const content=await response.text();assert.ok(content.length>0);assert.match(response.headers.get('content-security-policy'),/object-src 'none'/);assert.equal(response.headers.get('cache-control'),'no-store');const head=await fetch(running.base+file,{method:'HEAD'});assert.equal(head.status,200);assert.equal(Number(head.headers.get('content-length')),Buffer.byteLength(content));assert.equal(await head.text(),'');}
  await call(detail,null,401);await call(detail,3,404);await call('/api/commercial/summary',2,403);await call('/api/voice-live',2,403);await call(lab,1,403);
  await call('/api/role',2,409,'POST',{role:'company'},'stale');
  await call('/api/jobs',1,409,'POST',{title:'Obsoleta'},'stale');
  const candidate=await call(detail,2,200);assert.equal(candidate.case.fee,undefined);
  await call(detail,2,409,'POST',{action:'confirm',revision:1,decision:'joined',confirm:true},'stale');
  await call(detail,2,200,'POST',{action:'confirm',revision:1,decision:'joined',confirm:true});
  await call(detail,5,200,'POST',{action:'review',revision:2,decision:'review',confirm:true});
  await call(detail,5,200,'POST',{action:'issue-statement',revision:3,confirm:true});
  await call(lab,5,200,'POST',{action:'begin',revision:1,confirm:true});
  const first=await call(lab,5,200);assert.equal(first.payment.status,'pending');
  await call(detail,5,409,'POST',{action:'settle-statement',revision:1,amount:699900,externalRef:'SIM-HTTP-MANUAL',confirm:true});
  await stop(child);child=null;running=await start(dir);child=running.proc;
  assert.equal((await call(lab,5,200)).payment.session,first.payment.session);
  await call(lab,5,200,'POST',{action:'simulate',confirm:true});await call(lab,5,409,'POST',{action:'simulate',confirm:true});
  assert.equal((await call('/api/commercial/summary',1,200)).amounts.settled,699900);assert.equal((await call('/api/commercial/summary',3,200)).amounts.settled,0);
  assert.equal((await call('/api/commercial/reconciliation',5,200)).totalIssues,0);
  // Restore a populated, encrypted backup into an isolated temporary directory, then exercise its API.
  const key=join(dir,'fixture.key'),restoredDir=join(dir,'restored');initKey(key);const archive=encryptedSnapshot(dir,join(dir,'backups'),key);const archived=readFileSync(archive);
  assert.deepEqual(rehearseUpgrade(archive,key),{ok:true,passes:2});mkdirSync(restoredDir,{mode:0o700});writeFileSync(join(restoredDir,'recruitment.db'),decrypt(archived,readKey(key)),{mode:0o600});
  await stop(child);child=null;running=await start(restoredDir);child=running.proc;
  assert.equal((await call(lab,5,200)).payment.status,'settled');assert.equal((await call('/api/commercial/summary',1,200)).amounts.settled,699900);await call(detail,3,404);await call(lab,1,403);assert.equal((await call('/api/commercial/reconciliation',5,200)).totalIssues,0);
  await call('/api/me',2,200,'DELETE');await call(detail,1,404);assert.equal((await call('/api/commercial/summary',5,200)).amounts.settled,0);
  await stop(child);child=null;running=await start(dir);child=running.proc;
  assert.equal((await call('/api/commercial/summary',1,200)).amounts.settled,699900);assert.deepEqual(readFileSync(archive),archived);
  await call('/api/me',2,200,'DELETE');await call(detail,1,404);assert.equal((await call('/api/commercial/summary',5,200)).amounts.settled,0);
 }finally{try{await stop(child);}finally{for(const [k,v] of Object.entries(old))if(v===undefined)delete process.env[k];else process.env[k]=v;rmSync(dir,{recursive:true,force:true});}}
});

test('HTTP MFA protects admin diagnostics and commercial routes, with restart and explicit lock', {timeout:30000},async()=>{
 const dir=mkdtempSync(join(tmpdir(),'talvia-http-mfa-'));let child;const key=Buffer.from('12345678901234567890');
 try{const folder=join(dir,'.config','talvia','mfa');mkdirSync(folder,{recursive:true,mode:0o700});writeFileSync(join(folder,'5.key'),key,{mode:0o600});
 const store=openStore(dir);let g;try{store.consent(5,'0.1');g=store.get(5).generation;}finally{store.db.close();}
 let running=await start(dir,{HOME:dir,ADMIN_MFA_REQUIRED:'true'});child=running.proc;
 const init=signed(5);let session;
 async function call(path,status,method='GET',body){const res=await fetch(running.base+path,{method,headers:{'x-telegram-init-data':init,'x-talvia-account':g,...(session?{'x-talvia-mfa':session}:{}),...(body!==undefined?{'content-type':'application/json'}:{})},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(5000)});assert.equal(res.status,status,path);return res.json();}
 assert.equal((await call('/api/me',200)).adminMfaRequired,true);assert.equal((await call('/api/admin',403)).code,'MFA_REQUIRED');await call('/api/commercial/summary',403);
 const code=totp(key,Math.floor(Date.now()/30000));session=(await call('/api/admin/mfa',200,'POST',{code})).token;assert.ok(session);await call('/api/admin/diagnostics',200);await call('/api/commercial/summary',200);
 await call('/api/admin/mfa',403,'POST',{code});await call('/api/admin/mfa/lock',200,'POST',{});await call('/api/admin',403);
 await stop(child);child=null;running=await start(dir,{HOME:dir,ADMIN_MFA_REQUIRED:'true'});child=running.proc;await call('/api/admin',403);await call('/api/admin/mfa',403,'POST',{code});
 }finally{try{await stop(child);}finally{rmSync(dir,{recursive:true,force:true});}}
});

test('HTTP bounded concurrency: parallel health and authenticated reads, rate-limit isolation and recovery', {timeout:30000},async()=>{
 const dir=mkdtempSync(join(tmpdir(),'talvia-http-concurrency-'));let child;
 try{const store=openStore(dir);try{for(const id of [1,2])store.consent(id,'0.1');}finally{store.db.close();}
 const running=await start(dir);child=running.proc;
 const request=async(path,id)=>{const start=performance.now();const res=await fetch(running.base+path,{headers:id?{'x-telegram-init-data':signed(id)}:{},signal:AbortSignal.timeout(5000)});const data=await res.json();return {code:res.status,data,ms:performance.now()-start,retry:res.headers.get('retry-after')};};
 const samples=[];for(let i=0;i<3;i++){const results=await Promise.all(Array.from({length:24},()=>request('/health')));assert.ok(results.every(r=>r.code===200&&r.data.ok===true));samples.push(...results.map(r=>r.ms));}
 const reads=[];for(let i=0;i<4;i++)reads.push(...await Promise.all(Array.from({length:16},()=>request('/api/me',1))));
 assert.equal(reads.filter(x=>x.code===200).length,60);assert.equal(reads.filter(x=>x.code===429&&Number(x.retry)>0).length,4);
 assert.equal((await request('/api/me',2)).code,200);assert.equal((await request('/ready')).code,200);
 samples.sort((a,b)=>a-b);console.log('HTTP fixture: '+samples.length+' health requests, client P95 '+Math.round(samples[Math.ceil(samples.length*.95)-1])+' ms; 64 authenticated reads, 4 correctly limited. Not a production benchmark.');
 }finally{try{await stop(child);}finally{rmSync(dir,{recursive:true,force:true});}}
});

test('HTTP JSON buffering saturates at sixteen readers and recovers after aborted connections',{timeout:30000},async()=>{
 const dir=mkdtempSync(join(tmpdir(),'talvia-http-body-pressure-'));let child;const pending=[];
 try{const store=openStore(dir);try{store.consent(5,'0.1');}finally{store.db.close();}
 const running=await start(dir);child=running.proc;
 const opts={method:'POST',headers:{'x-telegram-init-data':signed(1),'content-type':'application/json','content-length':'15'}};
 for(let i=0;i<16;i++){const req=httpRequest(running.base+'/api/consent',opts,res=>res.resume());req.on('error',()=>{});req.write('{');pending.push(req);}
 const diagnostics=async()=>{const res=await fetch(running.base+'/api/admin/diagnostics',{headers:{'x-telegram-init-data':signed(5)},signal:AbortSignal.timeout(5000)});assert.equal(res.status,200);return (await res.json()).api;};
 let active=0;for(let i=0;i<30;i++){active=(await diagnostics()).active;if(active>=17)break;await new Promise(r=>setTimeout(r,25));}assert.ok(active>=17,'sixteen incomplete requests reached server');
 const send=()=>fetch(running.base+'/api/consent',{method:'POST',headers:{'x-telegram-init-data':signed(2),'content-type':'application/json'},body:JSON.stringify({accept:true}),signal:AbortSignal.timeout(5000)});
 assert.equal((await send()).status,503);for(const req of pending)req.destroy();
 let drained=false;for(let i=0;i<30;i++){if((await diagnostics()).active<=1){drained=true;break;}await new Promise(r=>setTimeout(r,25));}assert.equal(drained,true);assert.equal((await send()).status,200);
 }finally{for(const req of pending)req.destroy();try{await stop(child);}finally{rmSync(dir,{recursive:true,force:true});}}
});
test('HTTP consent received before account deletion cannot recreate that account',{timeout:30000},async()=>{
 const dir=mkdtempSync(join(tmpdir(),'talvia-http-consent-race-'));let child,pending;
 try{const store=openStore(dir);let generation;try{store.consent(1,'0.1');store.consent(5,'0.1');generation=store.get(1).generation;}finally{store.db.close();}
 const running=await start(dir);child=running.proc;
 const body=JSON.stringify({accept:true});
 const delayed=new Promise((resolve,reject)=>{pending=httpRequest(running.base+'/api/consent',{method:'POST',headers:{'x-telegram-init-data':signed(1),'x-talvia-account':generation,'content-type':'application/json','content-length':Buffer.byteLength(body)}},res=>{res.resume();res.once('end',()=>resolve(res.statusCode));});pending.once('error',reject);pending.write(body.slice(0,1));});
 let active=false;for(let i=0;i<30;i++){const res=await fetch(running.base+'/api/admin/diagnostics',{headers:{'x-telegram-init-data':signed(5)},signal:AbortSignal.timeout(5000)});if((await res.json()).api.active>=2){active=true;break;}await new Promise(r=>setTimeout(r,25));}assert.equal(active,true);
 const removed=await fetch(running.base+'/api/me',{method:'DELETE',headers:{'x-telegram-init-data':signed(1),'x-talvia-account':generation}});assert.equal(removed.status,200);await removed.json();
 pending.end(body.slice(1));assert.equal(await delayed,409);
 const me=await fetch(running.base+'/api/me',{headers:{'x-telegram-init-data':signed(1)}});assert.equal((await me.json()).consented,false);
 }finally{pending?.destroy();try{await stop(child);}finally{rmSync(dir,{recursive:true,force:true});}}
});
