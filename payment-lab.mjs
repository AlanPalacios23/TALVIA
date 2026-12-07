// Local synthetic payment inbox. No Stripe requests, real credentials or public routes.
import {randomBytes,createHmac} from 'node:crypto';
import {verifyTestPayment} from './payment-test-verifier.mjs';
export function openPaymentLab(db,{clock=Date.now,eligible=()=>false}={}){
 db.exec(`CREATE TABLE IF NOT EXISTS commercial_payment_lab(ref TEXT PRIMARY KEY,session TEXT NOT NULL UNIQUE,document TEXT NOT NULL UNIQUE,amount INTEGER NOT NULL,statement_revision INTEGER NOT NULL,created INTEGER NOT NULL,status TEXT NOT NULL CHECK(status IN('pending','settled','canceled')),payment_id TEXT UNIQUE,settled INTEGER);
 CREATE TABLE IF NOT EXISTS commercial_payment_lab_events(event_id TEXT PRIMARY KEY,ref TEXT NOT NULL,payment_id TEXT NOT NULL,at INTEGER NOT NULL);
 CREATE TRIGGER IF NOT EXISTS commercial_payment_lab_delete AFTER DELETE ON commercial_statements BEGIN DELETE FROM commercial_payment_lab_events WHERE ref=OLD.ref; DELETE FROM commercial_payment_lab WHERE ref=OLD.ref; END;`);
 function tx(fn){db.exec('BEGIN IMMEDIATE');try{const result=fn();db.exec('COMMIT');return result;}catch(e){db.exec('ROLLBACK');throw e;}}
 function statement(ref){return db.prepare('SELECT s.*,c.fee,c.status AS case_status FROM commercial_statements s JOIN commercial_cases c ON c.ref=s.ref WHERE s.ref=?').get(ref);}
 function row(ref){return db.prepare('SELECT * FROM commercial_payment_lab WHERE ref=?').get(ref);}
 function view(r){return r?{simulation:true,session:r.session,amount:r.amount,status:r.status,created:r.created,settled:r.settled}:null;}
 const valid=(s,r)=>s&&s.case_status==='reviewed'&&s.amount===s.fee&&s.amount===r.amount&&s.document===r.document&&s.revision===r.statement_revision&&s.status==='issued';
 return {
  get(id,g,ref){return eligible(id,g,ref)?view(row(ref)):null;},
  begin(id,g,ref,revision,confirm){if(confirm!==true||!Number.isSafeInteger(revision))return null;return tx(()=>{if(!eligible(id,g,ref))return null;const s=statement(ref),r=row(ref);if(!s||s.case_status!=='reviewed'||s.status!=='issued'||s.revision!==revision||s.amount!==s.fee||!Number.isSafeInteger(s.amount)||s.amount<=0)return null;if(r)return valid(s,r)&&r.status==='pending'?view(r):null;const session='cs_test_'+randomBytes(24).toString('hex');db.prepare("INSERT INTO commercial_payment_lab(ref,session,document,amount,statement_revision,created,status) VALUES(?,?,?,?,?,?,'pending')").run(ref,session,s.document,s.amount,revision,clock());return view(row(ref));});},
  cancel(id,g,ref,confirm){if(confirm!==true)return false;return tx(()=>{if(!eligible(id,g,ref))return false;return db.prepare("UPDATE commercial_payment_lab SET status='canceled' WHERE ref=? AND status='pending'").run(ref).changes===1;});},
  receive(id,g,ref,raw,header,secret){return tx(()=>{if(!eligible(id,g,ref))return null;const r=row(ref);if(!r||r.status==='canceled')return null;let verified;try{verified=verifyTestPayment(raw,header,secret,{session:r.session,document:r.document,amount:r.amount},{clock});}catch{return null;}
   const s=statement(ref);if(!s||s.case_status!=='reviewed'||s.amount!==r.amount||s.fee!==r.amount||s.document!==r.document)return null;
   const seen=db.prepare('SELECT ref,payment_id FROM commercial_payment_lab_events WHERE event_id=?').get(verified.eventId);
   if(seen)return seen.ref===ref&&seen.payment_id===verified.paymentId&&r.status==='settled'&&r.payment_id===verified.paymentId&&s.status==='settled'&&s.external_ref==='SIM-'+r.session.slice('cs_test_'.length)?{simulation:true,status:'duplicate'}:null;
   if(r.status==='settled'){if(r.payment_id!==verified.paymentId||s.status!=='settled'||s.external_ref!=='SIM-'+r.session.slice('cs_test_'.length))return null;db.prepare('INSERT INTO commercial_payment_lab_events VALUES(?,?,?,?)').run(verified.eventId,ref,verified.paymentId,clock());return {simulation:true,status:'duplicate'};}
   if(!valid(s,r)||db.prepare('SELECT 1 FROM commercial_payment_lab WHERE payment_id=?').get(verified.paymentId)||db.prepare('SELECT 1 FROM commercial_statements WHERE external_ref=?').get('SIM-'+r.session.slice('cs_test_'.length)))return null;
   const now=clock();if(db.prepare("UPDATE commercial_statements SET status='settled',revision=revision+1,settled=?,external_ref=? WHERE ref=? AND revision=? AND status='issued'").run(now,'SIM-'+r.session.slice('cs_test_'.length),ref,r.statement_revision).changes!==1)throw Error('Conflicto de conciliación');
   db.prepare("UPDATE commercial_payment_lab SET status='settled',payment_id=?,settled=? WHERE ref=?").run(verified.paymentId,now,ref);
   db.prepare('INSERT INTO commercial_payment_lab_events VALUES(?,?,?,?)').run(verified.eventId,ref,verified.paymentId,now);return {simulation:true,status:'settled'};
  });},
  simulate(id,g,ref,confirm){if(confirm!==true||!eligible(id,g,ref))return null;const r=row(ref);if(!r||r.status!=='pending')return null;const secret='whsec_'+randomBytes(32).toString('hex'),eventId='evt_'+randomBytes(16).toString('hex'),paymentId='pi_'+randomBytes(16).toString('hex');
   const raw=Buffer.from(JSON.stringify({object:'event',id:eventId,livemode:false,type:'checkout.session.completed',data:{object:{object:'checkout.session',id:r.session,livemode:false,client_reference_id:r.document,mode:'payment',status:'complete',payment_status:'paid',currency:'mxn',amount_total:r.amount,payment_intent:paymentId}}}));const t=Math.floor(clock()/1000),signature='t='+t+',v1='+createHmac('sha256',secret).update(t+'.').update(raw).digest('hex');
   return this.receive(id,g,ref,raw,signature,secret);
  }
 };
}
