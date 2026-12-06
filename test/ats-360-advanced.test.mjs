import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openStore} from '../store.mjs';
import {openJobs} from '../jobs.mjs';
import {openAgent} from '../agent.mjs';
import {openPresentation} from '../presentation.mjs';
import {openDossier} from '../dossier.mjs';
import {openCandidateChat} from '../candidate-chat.mjs';

async function fixture(fn){
 const dir=mkdtempSync(join(tmpdir(),'talvia-ats-'));
 const previous=Object.fromEntries(['PILOT_IDS','ADMIN_IDS','OPEN_REGISTRATION'].map(k=>[k,process.env[k]]));
 Object.assign(process.env,{PILOT_IDS:'1,2,3,4',ADMIN_IDS:'',OPEN_REGISTRATION:'false'});
 const s=openStore(dir);
 try{
  const j=openJobs(s.db),a=openAgent(s.db,j);
  for(const id of [1,2,3,4]){s.consent(id,'0.1');s.selectRole(id,id%2?'company':'candidate');}
  const g=id=>s.get(id).generation;
  for(const id of [1,3])s.company(id,{name:'Empresa ficticia '+id,status:'approved'});
  for(const id of [2,4])s.profile(id,{name:'Prueba '+id,headline:'Backend',languages:'Inglés B1',contact:'PRIVATE'});
  const vacancy=(owner,title)=>j.publish(owner,g(owner),{title,city:'Tala',modality:'Remoto',description:'Prueba',salary:''});
  const job=vacancy(1,'Backend'),job2=vacancy(1,'Frontend'),other=vacancy(3,'Otro');
  const submit=(id,key)=>a.submit(id,g(id),key,0,1,true);
  const ref=submit(2,job),ref2=submit(4,job2),ref3=submit(2,other);
  assert.ok(ref&&ref2&&ref3);
  await fn({s,j,a,g,job,job2,other,ref,ref2,ref3});
 }finally{s.db.close();for(const [k,v] of Object.entries(previous)){if(v===undefined)delete process.env[k];else process.env[k]=v;}rmSync(dir,{recursive:true,force:true});}
}
test('ATS combines vacancy and interview filters without disclosing other companies',()=>fixture(({a,g,job,job2,other,ref})=>{
 const p=a.operations.company(1,g(1),{job,stage:'sent',interview:'none'});
 assert.equal(p.matching,1);assert.equal(p.items[0].ref,ref);
 assert.deepEqual(new Set(p.vacancies.map(v=>v.id)),new Set([job,job2]));
 assert.equal(a.operations.company(1,g(1),{job:other}).matching,0);
 assert.equal(a.operations.company(1,g(1),{interview:'confirmed'}).matching,0);
 assert.throws(()=>a.operations.company(1,g(1),{interview:'invalid'}));
 assert.equal(a.operations.company(2,g(2),{}),null);
}));
test('offer requires candidate confirmation and revision; only employer records hiring',()=>fixture(({a,g,ref})=>{
 const f=a.followup;
 assert.equal(f.update(1,g(1),ref,0,'reviewing',''),true);
 assert.equal(f.update(1,g(1),ref,1,'offer','Oferta ficticia'),true);
 assert.equal(f.update(1,g(1),ref,2,'hired',''),false);
 assert.equal(f.decideOffer(4,g(4),ref,2,'accept',true),false);
 assert.equal(f.decideOffer(2,g(2),ref,2,'accept',false),false);
 assert.equal(f.decideOffer(2,g(2),ref,1,'accept',true),false);
 assert.equal(f.decideOffer(2,g(2),ref,2,'accept',true),true);
 assert.equal(f.decideOffer(2,g(2),ref,2,'decline',true),false);
 assert.equal(f.update(3,g(3),ref,3,'hired',''),false);
 assert.equal(f.update(1,g(1),ref,3,'hired',''),true);
 assert.equal(f.detail(2,g(2),ref).stage,'hired');
 assert.equal(a.operations.company(1,g(1)).counts.stages.hired,1);
}));
test('declined offer stops additional sharing but keeps candidate process history',()=>fixture(({a,g,ref})=>{
 const p={confirm:true,revision:0,profileRevision:1,fields:['languages'],documents:[]};
 assert.equal(a.dossier.share(2,g(2),ref,p),true);
 assert.equal(a.followup.update(1,g(1),ref,0,'reviewing',''),true);
 assert.equal(a.followup.update(1,g(1),ref,1,'offer','Oferta ficticia'),true);
 assert.equal(a.followup.decideOffer(2,g(2),ref,2,'decline',true),true);
 assert.equal(a.dossier.company(1,g(1),ref),null);
 const d=a.record360(2,g(2),ref,'candidate');
 assert.equal(d.stage,'offer_declined');assert.deepEqual(d.fields,{});
 assert.equal(d.profile.contact,undefined);
 assert.equal(a.record360(3,g(3),ref),null);
 assert.equal(a.dossier.share(2,g(2),ref,{...p,revision:1}),false);
}));
test('candidate can revoke an inactive grant without fresh profile revision; stale writes fail',()=>fixture(({a,j,g,job,ref})=>{
 const p={confirm:true,revision:0,profileRevision:1,fields:['languages'],documents:[]};
 assert.equal(a.dossier.share(2,g(2),ref,p),true);
 j.close(1,g(1),job);
 assert.equal(a.record360(1,g(1),ref),null);
 assert.equal(a.record360(2,g(2),ref,'candidate').available,false);
 assert.equal(a.dossier.options(2,g(2)).submissions.find(x=>x.ref===ref).available,false);
 assert.equal(a.dossier.revoke(4,g(4),ref,1),false);
 assert.equal(a.dossier.revoke(2,g(2),ref,1),true);
 assert.equal(a.dossier.revoke(2,g(2),ref,1),false);
 assert.equal(a.dossier.options(2,g(2)).submissions.find(x=>x.ref===ref).shared.revision,2);
}));

test('chat offer decision requires a confirmation code',()=>fixture(async({s,j,a,g,ref})=>{
 const f=a.followup;f.update(1,g(1),ref,0,'reviewing','');f.update(1,g(1),ref,1,'offer','Oferta ficticia');
 const chat=openCandidateChat(s.db,s,j,a);const out=[],send=async(_,message)=>out.push(message);
 await chat.handle(2,'mis postulaciones',send);
 const rows=a.own(2,g(2)).slice(0,20);const n=rows.findIndex(x=>x.ref===ref)+1;
 await chat.handle(2,'aceptar oferta '+n,send);
 const code=out.at(-1).match(/\/confirmar ([a-f0-9]+)/)[1];
 assert.equal(f.detail(2,g(2),ref).stage,'offer');
 await chat.handle(2,'/confirmar 00000000',send);
 assert.equal(f.detail(2,g(2),ref).stage,'offer');
 await chat.handle(2,'/confirmar '+code,send);
 assert.equal(f.detail(2,g(2),ref).stage,'offer_accepted');
}));

test('terminal rejection removes video access while preserving candidate video',()=>fixture(({s,a,g,job2,ref2})=>{
 const p=openPresentation(s.db);assert.equal(p.begin(4,g(4)),true);assert.equal(p.receive(4,g(4),{file_id:'fixture',mime_type:'video/mp4',duration:60,file_size:100}),true);
 const v=p.metadata(4,g(4));assert.equal(a.submit(4,g(4),job2,0,1,true,v.version),ref2);
 assert.ok(p.companyVideo(1,g(1),ref2));assert.equal(a.followup.update(1,g(1),ref2,0,'reviewing',''),true);
 assert.equal(a.followup.update(1,g(1),ref2,1,'not_selected',''),true);assert.equal(p.companyVideo(1,g(1),ref2),null);assert.equal(a.record360(1,g(1),ref2).hasVideo,false);assert.ok(p.metadata(4,g(4)));
}));
test('expired document intake is not reported as pending',()=>fixture(({s,g})=>{let now=1000;const d=openDossier(s.db,{clock:()=>now});assert.equal(d.begin(2,g(2),'certificado','Documento ficticio'),true);assert.equal(d.pending(2,g(2)),true);now+=900001;assert.equal(d.pending(2,g(2)),false);assert.equal(d.receive(2,g(2),{file_id:'fixture',mime_type:'application/pdf',file_name:'fixture.pdf',file_size:20}),null);}));
test('company revision and candidate access changes prevent reuse of previous dossier grants',()=>fixture(({s,a,g,ref})=>{
 const p={confirm:true,revision:0,profileRevision:1,fields:['languages'],documents:[]};
 assert.equal(a.dossier.share(2,g(2),ref,p),true);
 assert.deepEqual(a.dossier.company(1,g(1),ref).fields,{languages:'Inglés B1'});
 assert.equal(a.dossier.company(3,g(3),ref),null);
 process.env.PILOT_IDS='1,3,4';assert.equal(a.dossier.company(1,g(1),ref),null);
 process.env.PILOT_IDS='1,2,3,4';assert.ok(a.dossier.company(1,g(1),ref));
 s.company(1,{name:'Empresa revisada',status:'approved'});
 assert.equal(a.dossier.company(1,g(1),ref),null);assert.equal(a.dossier.share(2,g(2),ref,{...p,revision:1}),false);
 assert.equal(a.dossier.revoke(2,g(2),ref,1),true);
}));
