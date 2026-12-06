import test from 'node:test';
import {createHmac} from 'node:crypto';
import {openPaymentLab} from '../payment-lab.mjs';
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
 const agreement=a.commercial.agreement(1,g(1));assert.equal(a.commercial.acceptAgreement(1,g(1),agreement.policy,agreement.companyRevision,true),true);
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

test('versioned agreement requires approved company, correct revision and explicit consent',()=>fixture(({s,a,g,ref})=>{
 const c=a.commercial;const terms=c.agreement(3,g(3));assert.equal(terms.accepted,null);assert.equal(c.agreement(2,g(2)),null);
 assert.equal(c.acceptAgreement(3,g(3),'outdated',terms.companyRevision,true),false);
 assert.equal(c.acceptAgreement(3,g(3),terms.policy,terms.companyRevision+1,true),false);
 assert.equal(c.acceptAgreement(3,g(3),terms.policy,terms.companyRevision,false),false);
 assert.equal(c.acceptAgreement(3,g(3),terms.policy,terms.companyRevision,true),true);
 assert.ok(c.agreement(3,g(3)).accepted!==null);
 s.db.prepare('DELETE FROM commercial_agreements WHERE owner=?').run('1');
 assert.equal(c.quote(1,g(1),ref,'core',true),false);
}));
test('replacement requests require reviewed hiring and admin revision control',()=>fixture(({a,g,ref,hire})=>{
 const c=a.commercial;c.quote(1,g(1),ref,'premium',true);
 assert.equal(c.requestGuarantee(1,g(1),ref,1,'left',true),false);hire();c.confirm(2,g(2),ref,1,'joined',true);c.review(5,g(5),ref,2,'review',true);
 assert.equal(c.requestGuarantee(3,g(3),ref,3,'left',true),false);
 assert.equal(c.requestGuarantee(1,g(1),ref,3,'left',true),true);assert.equal(c.requestGuarantee(1,g(1),ref,3,'left',true),false);
 assert.equal(c.decideGuarantee(1,g(1),ref,1,'approved',true),false);assert.equal(c.decideGuarantee(5,g(5),ref,1,'fulfilled',true),false);
 assert.equal(c.decideGuarantee(5,g(5),ref,1,'approved',true),true);assert.equal(c.decideGuarantee(5,g(5),ref,1,'declined',true),false);
 assert.equal(c.decideGuarantee(5,g(5),ref,2,'fulfilled',true),true);assert.equal(c.get(1,g(1),ref,'company').case.guarantee.status,'fulfilled');
 assert.equal(c.get(2,g(2),ref,'candidate').case.guarantee,undefined);
}));
test('statement issue and reconciliation are simulated, exact and nonduplicating',()=>fixture(({s,a,g,ref,hire})=>{
 const c=a.commercial;c.quote(1,g(1),ref,'core',true);assert.equal(c.issueStatement(5,g(5),ref,1,true),false);hire();c.confirm(2,g(2),ref,1,'joined',true);c.review(5,g(5),ref,2,'review',true);
 assert.equal(c.issueStatement(1,g(1),ref,3,true),false);assert.equal(c.issueStatement(5,g(5),ref,3,true),true);assert.equal(c.issueStatement(5,g(5),ref,3,true),false);
 const statement=c.get(1,g(1),ref,'company').case.statement;assert.equal(statement.amount,699900);assert.match(statement.document,/^SIM-/);
 assert.equal(c.settleStatement(5,g(5),ref,1,699899,'SIM-TEST-12345',true),false);
 assert.equal(c.settleStatement(5,g(5),ref,1,699900,'REAL-12345',true),false);
 assert.equal(c.settleStatement(1,g(1),ref,1,699900,'SIM-TEST-12345',true),false);
 assert.equal(c.settleStatement(5,g(5),ref,1,699900,'SIM-TEST-12345',true),true);
 assert.equal(c.settleStatement(5,g(5),ref,1,699900,'SIM-TEST-12345',true),false);
 assert.equal(c.voidStatement(5,g(5),ref,2,true),false);assert.equal(c.get(1,g(1),ref,'company').case.statement.status,'settled');
 assert.equal(c.get(2,g(2),ref,'candidate').case.statement,undefined);
 s.remove(2,g(2));assert.equal(s.db.prepare('SELECT count(*) AS n FROM commercial_statements').get().n,0);
}));

test('financial dashboard is scoped to authorized companies and separates pending and settled simulations',()=>fixture(({s,a,g,ref,hire})=>{
 const c=a.commercial;assert.equal(c.summary(2,g(2),'candidate'),null);assert.equal(c.summary(3,g(3),'company').amounts.reviewed,0);
 c.quote(1,g(1),ref,'core',true);hire();c.confirm(2,g(2),ref,1,'joined',true);c.review(5,g(5),ref,2,'review',true);
 assert.equal(c.summary(1,g(1),'company').amounts.reviewed,699900);assert.equal(c.summary(1,g(1),'company').amounts.issued,0);
 c.issueStatement(5,g(5),ref,3,true);assert.equal(c.summary(1,g(1),'company').amounts.issued,699900);
 c.settleStatement(5,g(5),ref,1,699900,'SIM-FINANCE-001',true);const d=c.summary(5,g(5),'admin');
 assert.equal(d.amounts.issued,0);assert.equal(d.amounts.settled,699900);assert.equal(d.statements.settled,1);
 assert.equal(c.summary(3,g(3),'company').amounts.settled,0);
 s.remove(2,g(2));assert.equal(c.summary(5,g(5),'admin').amounts.settled,0);
}));
test('audit records only successful transitions, excludes candidates and erases with pilot case',()=>fixture(({s,a,g,ref,hire})=>{
 const c=a.commercial;c.quote(1,g(1),ref,'basic',true);c.quote(1,g(1),ref,'basic',true);hire();c.confirm(2,g(2),ref,1,'joined',true);c.review(5,g(5),ref,2,'review',true);
 c.requestGuarantee(1,g(1),ref,3,'left',true);c.decideGuarantee(5,g(5),ref,1,'approved',true);
 c.issueStatement(5,g(5),ref,3,true);c.voidStatement(5,g(5),ref,1,true);
 const events=c.history(1,g(1),ref,'company').events;assert.equal(events.length,7);
 assert.deepEqual(events.filter(x=>x.category==='case').map(x=>x.status),['quoted','confirmed','reviewed']);
 assert.equal(c.history(3,g(3),ref,'company'),null);assert.equal(c.history(2,g(2),ref,'candidate'),null);
 assert.equal(c.history(5,g(5),ref,'admin').events.length,7);
 s.remove(2,g(2));assert.equal(s.db.prepare('SELECT count(*) AS n FROM commercial_events').get().n,0);
}));
test('reconciliation diagnostic is admin-only and detects inconsistent simulated statement amounts',()=>fixture(({s,a,g,ref,hire})=>{
 const c=a.commercial;c.quote(1,g(1),ref,'premium',true);hire();c.confirm(2,g(2),ref,1,'joined',true);c.review(5,g(5),ref,2,'review',true);c.issueStatement(5,g(5),ref,3,true);
 assert.equal(c.reconciliation(1,g(1),'company'),null);assert.deepEqual(c.reconciliation(5,g(5),'admin').issues,[]);
 s.db.prepare('UPDATE commercial_statements SET amount=amount-1 WHERE ref=?').run(ref);
 const d=c.reconciliation(5,g(5),'admin');assert.equal(d.checked,1);assert.equal(d.totalIssues,1);assert.deepEqual(d.issues,[{ref,flags:['amount_mismatch']}]);
}));

function labFixture(a,g,ref,hire){const c=a.commercial;c.quote(1,g(1),ref,'core',true);hire();c.confirm(2,g(2),ref,1,'joined',true);c.review(5,g(5),ref,2,'review',true);c.issueStatement(5,g(5),ref,3,true);return c;}
function signedLab(session,document,amount,{event='evt_lab_fixture',payment='pi_lab_fixture',live=false}={}){const secret='whsec_lab_synthetic_fixture_123456';const raw=Buffer.from(JSON.stringify({object:'event',id:event,livemode:live,type:'checkout.session.completed',data:{object:{object:'checkout.session',id:session,livemode:live,client_reference_id:document,mode:'payment',status:'complete',payment_status:'paid',currency:'mxn',amount_total:amount,payment_intent:payment}}}));const t=Math.floor(Date.now()/1000);return [raw,'t='+t+',v1='+createHmac('sha256',secret).update(t+'.').update(raw).digest('hex'),secret];}
test('payment laboratory requires admin and blocks competing manual transitions until canceled',()=>fixture(({a,g,ref,hire})=>{
 const c=labFixture(a,g,ref,hire),l=c.paymentLab;assert.equal(l.begin(1,g(1),ref,1,true),null);assert.equal(l.begin(5,g(5),ref,0,true),null);assert.equal(l.begin(5,g(5),ref,1,false),null);
 const x=l.begin(5,g(5),ref,1,true);assert.match(x.session,/^cs_test_/);assert.equal(l.begin(5,g(5),ref,1,true).session,x.session);assert.equal(l.get(2,g(2),ref),null);
 assert.equal(c.settleStatement(5,g(5),ref,1,699900,'SIM-MANUAL-TEST',true),false);assert.equal(c.voidStatement(5,g(5),ref,1,true),false);
 assert.equal(l.cancel(1,g(1),ref,true),false);assert.equal(l.cancel(5,g(5),ref,true),true);assert.equal(l.simulate(5,g(5),ref,true),null);
 assert.equal(c.voidStatement(5,g(5),ref,1,true),true);
}));
test('signed lab event validates amount and mode then settles exactly once across reopened adapter',()=>fixture(({s,a,g,ref,hire})=>{
 const c=labFixture(a,g,ref,hire),l=c.paymentLab,x=l.begin(5,g(5),ref,1,true),doc=c.get(5,g(5),ref,'admin').case.statement.document;
 assert.equal(l.receive(5,g(5),ref,...signedLab(x.session,doc,699899)),null);
 assert.equal(l.receive(5,g(5),ref,...signedLab(x.session,doc,699900,{live:true})),null);
 const args=signedLab(x.session,doc,699900);
 assert.deepEqual(l.receive(5,g(5),ref,...args),{simulation:true,status:'settled'});
 const reopened=openPaymentLab(s.db,{eligible:(id,gen,key)=>id===5&&gen===g(5)&&key===ref});
 assert.deepEqual(reopened.receive(5,g(5),ref,...args),{simulation:true,status:'duplicate'});
 assert.deepEqual(reopened.receive(5,g(5),ref,...signedLab(x.session,doc,699900,{event:'evt_second'})),{simulation:true,status:'duplicate'});
 assert.equal(reopened.receive(5,g(5),ref,...signedLab(x.session,doc,699900,{event:'evt_conflict',payment:'pi_other'})),null);
 assert.equal(c.get(5,g(5),ref,'admin').case.statement.revision,2);assert.equal(c.summary(5,g(5),'admin').amounts.settled,699900);
 assert.equal(s.db.prepare('SELECT count(*) AS n FROM commercial_payment_lab_events').get().n,2);
 assert.equal(c.reconciliation(5,g(5),'admin').totalIssues,0);
 s.remove(2,g(2));assert.equal(s.db.prepare('SELECT count(*) AS n FROM commercial_payment_lab_events').get().n,0);assert.equal(s.db.prepare('SELECT count(*) AS n FROM commercial_payment_lab').get().n,0);
}));
test('local synthetic payment action requires consent and reconciles only pending session',()=>fixture(({a,g,ref,hire})=>{
 const c=labFixture(a,g,ref,hire),l=c.paymentLab;l.begin(5,g(5),ref,1,true);
 assert.equal(l.simulate(5,g(5),ref,false),null);assert.equal(l.simulate(1,g(1),ref,true),null);
 assert.deepEqual(l.simulate(5,g(5),ref,true),{simulation:true,status:'settled'});assert.equal(l.simulate(5,g(5),ref,true),null);assert.equal(l.cancel(5,g(5),ref,true),false);
}));

test('grouped commercial totals exclude suspended and stale company revisions',()=>fixture(({s,a,g,ref,hire})=>{const c=labFixture(a,g,ref,hire);assert.equal(c.summary(5,g(5),'admin').amounts.reviewed,699900);s.company(1,{name:'Empresa ficticia',status:'approved'});assert.equal(c.summary(5,g(5),'admin').amounts.reviewed,0);assert.equal(c.summary(1,g(1),'company').amounts.issued,0);assert.equal(c.reconciliation(5,g(5),'admin').checked,0);}));
test('commercial reconciliation checks payment ledger snapshots and evidence; corrupt manual amount cannot settle',()=>fixture(({s,a,g,ref,hire})=>{
 const c=labFixture(a,g,ref,hire),l=c.paymentLab;
 s.db.prepare('UPDATE commercial_statements SET amount=amount-1 WHERE ref=?').run(ref);
 assert.equal(c.settleStatement(5,g(5),ref,1,699899,'SIM-CORRUPT-TEST',true),false);
 s.db.prepare('UPDATE commercial_statements SET amount=amount+1 WHERE ref=?').run(ref);
 assert.ok(l.begin(5,g(5),ref,1,true));assert.equal(c.reconciliation(5,g(5),'admin').totalIssues,0);
 s.db.prepare('UPDATE commercial_payment_lab SET amount=amount-1 WHERE ref=?').run(ref);
 assert.deepEqual(c.reconciliation(5,g(5),'admin').issues,[{ref,flags:['lab_snapshot_mismatch']}]);
 s.db.prepare('UPDATE commercial_payment_lab SET amount=amount+1 WHERE ref=?').run(ref);
 assert.equal(l.simulate(5,g(5),ref,true).status,'settled');assert.equal(c.reconciliation(5,g(5),'admin').totalIssues,0);
 s.db.prepare('DELETE FROM commercial_payment_lab_events WHERE ref=?').run(ref);
 assert.deepEqual(c.reconciliation(5,g(5),'admin').issues,[{ref,flags:['lab_settlement_conflict']}]);
}));
