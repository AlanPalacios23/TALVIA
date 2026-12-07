import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openStore} from '../store.mjs';
import {openJobs} from '../jobs.mjs';
import {openAgent} from '../agent.mjs';
function fixture(fn){
 const dir=mkdtempSync(join(tmpdir(),'talvia-history-')),s=openStore(dir);
 const prev=Object.fromEntries(['PILOT_IDS','ADMIN_IDS','OPEN_REGISTRATION'].map(k=>[k,process.env[k]]));
 Object.assign(process.env,{PILOT_IDS:'1,2,3,4',ADMIN_IDS:'',OPEN_REGISTRATION:'false'});
 let now=Date.parse('2026-12-01T10:00:00Z');
 try{
  const j=openJobs(s.db),a=openAgent(s.db,j,{clock:()=>now});
  for(const id of [1,2,3,4]){s.consent(id,'0.1');s.selectRole(id,id%2?'company':'candidate');}
  const g=id=>s.get(id).generation;
  for(const id of [1,3])s.company(id,{name:'Empresa '+id,status:'approved'});
  for(const id of [2,4])s.profile(id,{name:'Prueba '+id,headline:'Backend'});
  const job=j.publish(1,g(1),{title:'Backend',city:'Tala',modality:'Remoto',salary:'',description:'Prueba'});
  const ref=a.submit(2,g(2),job,0,1,true);
  s.db.prepare('UPDATE agent_submissions SET created=? WHERE ref=?').run('2026-11-29 10:00:00',ref);
  fn({s,j,a,g,job,ref,advance:t=>{now=Date.parse(t);}});
 }finally{s.db.close();for(const [k,v] of Object.entries(prev)){if(v===undefined)delete process.env[k];else process.env[k]=v;}rmSync(dir,{recursive:true,force:true});}
}
test('private interview report requires elapsed confirmed slot, separate authorization and current revision',()=>fixture(({a,g,ref,advance})=>{
 const r=a.reports,p={revision:0,slotRevision:2,summary:'Revisamos un proyecto ficticio y próximos pasos.',confirm:true};
 assert.equal(r.save(2,g(2),ref,p),false);
 assert.equal(a.followup.update(1,g(1),ref,0,'interview_requested','Entrevista'),true);
 assert.equal(a.interviews.propose(1,g(1),ref,0,'2026-12-01T12:00Z',30,''),true);
 assert.equal(a.interviews.decide(2,g(2),ref,1,'confirm'),true);
 assert.equal(r.save(2,g(2),ref,p),false);
 advance('2026-12-01T13:00:00Z');
 assert.equal(r.save(4,g(4),ref,p),false);
 assert.equal(r.save(2,g(2),ref,{...p,confirm:false}),false);
 assert.equal(r.save(2,g(2),ref,p),true);
 assert.equal(r.company(1,g(1),ref),null);
 assert.equal(r.share(2,g(2),ref,{revision:1,confirm:true}),true);
 assert.equal(r.company(3,g(3),ref),null);
 assert.equal(a.record360(1,g(1),ref).interviewReport.summary,p.summary);
 assert.equal(r.share(2,g(2),ref,{revision:1,confirm:true}),false);
 assert.equal(r.save(2,g(2),ref,{...p,revision:2,summary:'Nuevo resumen ficticio de la entrevista.'}),true);
 assert.equal(r.company(1,g(1),ref),null);
 assert.equal(r.share(2,g(2),ref,{revision:3,confirm:true}),true);
 assert.equal(r.revoke(2,g(2),ref,{revision:4,confirm:true,remove:true}),true);
 assert.equal(r.candidate(2,g(2),ref).summary,'');
 assert.equal(r.company(1,g(1),ref),null);
}));
test('closed job removes shared report; candidate can erase and withdrawal removes stored row',()=>fixture(({s,j,a,g,job,ref,advance})=>{
 a.followup.update(1,g(1),ref,0,'interview_requested','Entrevista');
 a.interviews.propose(1,g(1),ref,0,'2026-12-01T12:00Z',30,'');
 a.interviews.decide(2,g(2),ref,1,'confirm');advance('2026-12-01T13:00:00Z');
 assert.throws(()=>a.reports.save(2,g(2),ref,{revision:0,slotRevision:2,summary:'correo user@example.com',confirm:true}));
 assert.equal(a.reports.save(2,g(2),ref,{revision:0,slotRevision:2,summary:'Resumen ficticio de temas técnicos.',confirm:true}),true);
 a.reports.share(2,g(2),ref,{revision:1,confirm:true});
 j.close(1,g(1),job);assert.equal(a.reports.company(1,g(1),ref),null);
 assert.equal(a.reports.revoke(2,g(2),ref,{revision:2,confirm:true,remove:true}),true);
 a.withdraw(2,g(2),ref);assert.equal(s.db.prepare('SELECT count(*) AS n FROM interview_reports').get().n,0);
}));
test('historical metrics include closed jobs, distinguish offers and hiring, isolate companies and honor deletion',()=>fixture(({j,a,g,job,ref,advance})=>{
 const f=a.followup;f.update(1,g(1),ref,0,'reviewing','');f.update(1,g(1),ref,1,'offer','Oferta ficticia');
 f.decideOffer(2,g(2),ref,2,'accept',true);
 assert.equal(a.operations.historical(1,g(1),2).totals.hired,0);
 advance('2026-12-02T10:00:00Z');f.update(1,g(1),ref,3,'hired','');
 j.close(1,g(1),job);
 const h=a.operations.historical(1,g(1),2);
 assert.deepEqual(h.totals,{applications:1,offers:1,accepted:1,declined:0,hired:1,averageDaysToHire:3});
 assert.equal(h.series[0].month,'2026-11');assert.equal(h.series[0].applications,1);
 assert.equal(h.series[1].hired,1);
 assert.equal(a.operations.historical(3,g(3),2).totals.hired,0);
 assert.equal(a.operations.historical(2,g(2),2),null);
 assert.throws(()=>a.operations.historical(1,g(1),25));
 a.withdraw(2,g(2),ref);assert.equal(a.operations.historical(1,g(1),2).totals.hired,0);
}));

test('historical metrics remove revoked pilot access and obsolete company revisions',()=>fixture(({s,a,g})=>{assert.equal(a.operations.historical(1,g(1),2).totals.applications,1);process.env.PILOT_IDS='1,3,4';assert.equal(a.operations.historical(1,g(1),2).totals.applications,0);process.env.PILOT_IDS='1,2,3,4';assert.equal(a.operations.historical(1,g(1),2).totals.applications,1);s.company(1,{name:'Nueva revisión',status:'approved'});assert.equal(a.operations.historical(1,g(1),2).totals.applications,0);}));
test('revoked candidate access and company revisions hide previously authorized interview reports',()=>fixture(({s,a,g,ref,advance})=>{
 const r=a.reports;
 assert.equal(a.followup.update(1,g(1),ref,0,'interview_requested','Entrevista'),true);
 assert.equal(a.interviews.propose(1,g(1),ref,0,'2026-12-01T12:00Z',30,''),true);
 assert.equal(a.interviews.decide(2,g(2),ref,1,'confirm'),true);
 advance('2026-12-01T13:00:00Z');
 assert.equal(r.save(2,g(2),ref,{revision:0,slotRevision:2,summary:'Resumen ficticio de proyectos.',confirm:true}),true);
 assert.equal(r.share(2,g(2),ref,{revision:1,confirm:true}),true);
 assert.ok(r.company(1,g(1),ref));assert.equal(r.company(4,g(4),ref),null);
 process.env.PILOT_IDS='1,3,4';assert.equal(r.company(1,g(1),ref),null);
 process.env.PILOT_IDS='1,2,3,4';assert.ok(r.company(1,g(1),ref));
 s.company(1,{name:'Empresa nueva revisión',status:'approved'});
 assert.equal(r.company(1,g(1),ref),null);assert.equal(r.candidate(2,g(2),ref).canShare,false);
 assert.equal(r.revoke(2,g(2),ref,{revision:2,confirm:true,remove:true}),true);
 assert.equal(r.candidate(2,g(2),ref).summary,'');
}));
