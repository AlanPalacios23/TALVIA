import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openStore} from '../store.mjs';
import {openJobs} from '../jobs.mjs';
import {openAgent} from '../agent.mjs';
async function fixture(fn){
 const dir=mkdtempSync(join(tmpdir(),'talvia-commercial-')),previous=Object.fromEntries(['PILOT_IDS','ADMIN_IDS','OPEN_REGISTRATION'].map(k=>[k,process.env[k]]));
 Object.assign(process.env,{PILOT_IDS:'1,2,3,4,5',ADMIN_IDS:'5',OPEN_REGISTRATION:'false'});
 const s=openStore(dir);try{const j=openJobs(s.db),a=openAgent(s.db,j);
 for(const id of [1,2,3,4,5]){s.consent(id,'0.1');if(id!==5)s.selectRole(id,id%2?'company':'candidate');}
 const g=id=>s.get(id).generation;
 for(const id of [1,3])s.company(id,{name:'Empresa ficticia',status:'approved'});
 for(const id of [2,4])s.profile(id,{name:'Prueba',headline:'Backend'});
 const job=j.publish(1,g(1),{title:'Backend',city:'Tala',modality:'Remoto',description:'Prueba',salary:''}),ref=a.submit(2,g(2),job,0,1,true);assert.ok(ref);
 function hire(){assert.equal(a.followup.update(1,g(1),ref,0,'reviewing',''),true);assert.equal(a.followup.update(1,g(1),ref,1,'offer','Oferta ficticia'),true);assert.equal(a.followup.decideOffer(2,g(2),ref,2,'accept',true),true);assert.equal(a.followup.update(1,g(1),ref,3,'hired',''),true);}
 await fn({s,j,a,g,job,ref,hire});}finally{s.db.close();for(const [k,v] of Object.entries(previous)){if(v===undefined)delete process.env[k];else process.env[k]=v;}rmSync(dir,{recursive:true,force:true});}
}
test('success-fee simulation snapshots server price and prevents duplicate quotes or cross-company access',()=>fixture(({a,g,ref})=>{
 const c=a.commercial;assert.equal(c.quote(3,g(3),ref,'basic',true),false);assert.equal(c.quote(1,g(1),ref,'core',false),false);assert.equal(c.quote(1,g(1),ref,'invalid',true),false);
 assert.equal(c.quote(1,g(1),ref,'core',true),true);assert.equal(c.quote(1,g(1),ref,'premium',true),false);
 const d=c.get(1,g(1),ref,'company');assert.equal(d.case.fee,699900);assert.equal(d.case.currency,'MXN');assert.equal(d.simulation,true);
 assert.equal(c.get(3,g(3),ref,'company'),null);assert.equal(c.list(3,g(3),'company').items.length,0);assert.equal(c.get(2,g(2),ref,'candidate').case.fee,undefined);
 assert.equal(c.confirm(2,g(2),ref,1,'joined',true),false);assert.equal(c.review(5,g(5),ref,1,'review',true),false);
}));
test('only candidate confirms incorporation after hired, followed by admin review even after vacancy closure',()=>fixture(({a,j,g,job,ref,hire})=>{
 const c=a.commercial;c.quote(1,g(1),ref,'basic',true);hire();j.close(1,g(1),job);
 assert.equal(c.confirm(4,g(4),ref,1,'joined',true),false);assert.equal(c.confirm(2,g(2),ref,1,'joined',false),false);assert.equal(c.confirm(2,g(2),ref,1,'joined',true),true);
 assert.equal(c.review(1,g(1),ref,2,'review',true),false);assert.equal(c.review(5,g(5),ref,1,'review',true),false);assert.equal(c.review(5,g(5),ref,2,'review',true),true);assert.equal(c.get(1,g(1),ref,'company').case.status,'reviewed');assert.equal(c.review(5,g(5),ref,3,'review',true),false);
}));
test('disputed incorporation cannot be reviewed as success and erasure removes pilot case',()=>fixture(({s,a,g,ref,hire})=>{
 const c=a.commercial;c.quote(1,g(1),ref,'premium',true);hire();assert.equal(c.confirm(2,g(2),ref,1,'not_joined',true),true);assert.equal(c.review(5,g(5),ref,2,'review',true),false);assert.equal(c.review(5,g(5),ref,2,'void',true),true);assert.equal(c.get(1,g(1),ref,'company').case.status,'void');
 s.remove(2,g(2));assert.equal(c.get(1,g(1),ref,'company'),null);assert.equal(s.db.prepare('SELECT count(*) AS n FROM commercial_cases').get().n,0);
}));
