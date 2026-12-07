import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openStore} from '../store.mjs';
import {PRIVACY_VERSION} from '../core.mjs';
import {openExternalApplications} from '../external-applications.mjs';
const job={id:'/jdp/123',provider:'Jooble',title:'Desarrollador SQL',company:'Empresa ficticia',location:'Jalisco',salary:'18000 MXN/mes',updated:'2026-12-05',url:'https://mx.jooble.org/jdp/123'};
test('external applications are prepared locally, scoped, deduplicated and never submitted automatically',()=>{
 const dir=mkdtempSync(join(tmpdir(),'talvia-external-apply-'));const previous={PILOT_IDS:process.env.PILOT_IDS,ADMIN_IDS:process.env.ADMIN_IDS,OPEN_REGISTRATION:process.env.OPEN_REGISTRATION};Object.assign(process.env,{PILOT_IDS:'1,2',ADMIN_IDS:'',OPEN_REGISTRATION:'false'});
 let s;try{
  s=openStore(dir);for(const id of [1,2]){s.consent(id,PRIVACY_VERSION);s.selectRole(id,'candidate');const u=s.get(id);assert.ok(s.profile(id,{name:'Candidato ficticio '+id,headline:'Desarrollador',skills:'SQL',experience:'Proyecto de prueba',education:'Estudios de prueba',contact:'correo@example.com',references:'Privado'},{generation:u.generation,revision:u.revisions.profile}));}
  const g=s.get(1).generation,g2=s.get(2).generation;let now=1000;let a=openExternalApplications(s,{clock:()=>now});
  assert.deepEqual(a.remember(1,g,[{...job,url:'https://evil.example/jdp/123'}]),[]);
  const remembered=a.remember(1,g,[{...job,privateMetadata:'not public',salary:'x'.repeat(200)}])[0];assert.equal(remembered.privateMetadata,undefined);assert.equal(remembered.salary.length,120);
  const token=a.remember(1,g,[job])[0].offerToken;
  assert.equal(a.prepare(2,g2,token,true),null);assert.equal(a.prepare(1,g,token,false),null);
  const row=a.prepare(1,g,token,true);assert.ok(row);assert.equal(row.status,'prepared');assert.equal(a.prepare(1,g,token,true).ref,row.ref);
  assert.equal(a.list(1,g).length,1);assert.deepEqual(a.list(2,g2),[]);
  assert.equal(a.draft(2,g2,row.ref),null);
  const draft=a.draft(1,g,row.ref);assert.match(draft.message,/SQL/);assert.doesNotMatch(draft.message,/correo@example.com|Privado/);assert.equal(draft.delivery,'external_portal');
  assert.equal(a.change(1,g,row.ref,row.revision,'interview_declared',true),null);assert.equal(a.change(1,g,row.ref,row.revision,'sent_declared',false),null);
  const sent=a.change(1,g,row.ref,row.revision,'sent_declared',true);assert.equal(sent.status,'sent_declared');
  assert.equal(a.change(1,g,row.ref,row.revision,'closed',true),null);
  s.db.close();s=openStore(dir);a=openExternalApplications(s,{clock:()=>now});assert.equal(a.list(1,g)[0].status,'sent_declared');assert.equal(a.list(1,g)[0].job.salary,job.salary);assert.equal(a.list(1,g)[0].job.updated,job.updated);
  const interview=a.change(1,g,row.ref,sent.revision,'interview_declared',true);assert.ok(interview);
  assert.equal(a.remove(2,g2,row.ref,interview.revision),false);
  const token2=a.remember(1,g,[job])[0].offerToken;now+=16*60000;assert.equal(a.prepare(1,g,token2,true),null);
  assert.ok(s.profile(1,{headline:'Analista'},{generation:g,revision:s.get(1).revisions.profile}));
  assert.equal(a.draft(1,g,row.ref),null);
  assert.equal(a.detail(1,g,row.ref).message,null);
  assert.equal(a.detail(1,g,row.ref).status,'interview_declared');
  assert.equal(a.detail(2,g2,row.ref),null);
  const closed=a.change(1,g,row.ref,interview.revision,'closed',true);assert.ok(closed);
  assert.ok(a.remove(1,g,row.ref,closed.revision));
  assert.ok(s.remove(1,g));assert.equal(s.db.prepare('SELECT count(*) n FROM external_applications').get().n,0);assert.equal(a.draft(1,g,row.ref),null);
 }finally{s?.db.close();for(const [k,v] of Object.entries(previous)){if(v===undefined)delete process.env[k];else process.env[k]=v;}rmSync(dir,{recursive:true,force:true});}
});