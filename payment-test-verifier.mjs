// Isolated Stripe-compatible test fixture adapter. Not exposed as an HTTP route.
// No account calls, checkout creation, persistence, or settlement.
import {createHmac,timingSafeEqual} from 'node:crypto';
const maxPayload=128*1024;
const fail=()=>{throw Error('Evento de prueba no válido');};
export function verifyTestPayment(raw,header,secret,expected,{clock=Date.now}={}){
 if(!Buffer.isBuffer(raw)||!raw.length||raw.length>maxPayload||typeof header!=='string'||header.length>4096||typeof secret!=='string'||!/^whsec_[A-Za-z0-9_-]{16,200}$/.test(secret))fail();
 const fields=header.split(',').map(x=>x.trim().split('='));
 const timestamps=fields.filter(x=>x[0]==='t');
 const signatures=fields.filter(x=>x[0]==='v1'&&x.length===2&&/^[a-f0-9]{64}$/.test(x[1]));
 if(timestamps.length!==1||timestamps[0].length!==2||!/^\d{1,12}$/.test(timestamps[0][1])||!signatures.length)fail();
 const t=timestamps[0][1],seconds=Number(t),now=Math.floor(clock()/1000);
 if(!Number.isSafeInteger(seconds)||!Number.isSafeInteger(now)||Math.abs(now-seconds)>300)fail();
 const mac=createHmac('sha256',secret).update(t+'.').update(raw).digest();
 let verified=false;for(const [,sig] of signatures)verified=timingSafeEqual(mac,Buffer.from(sig,'hex'))||verified;
 if(!verified)fail();
 let event;try{event=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw));}catch{fail();}
 const p=event?.data?.object;
 if(event?.object!=='event'||event.livemode!==false||event.account||!/^evt_[A-Za-z0-9_]{1,150}$/.test(event.id||'')||!['checkout.session.completed','checkout.session.async_payment_succeeded'].includes(event.type))fail();
 if(!expected||typeof expected.session!=='string'||!/^cs_test_[A-Za-z0-9]{1,150}$/.test(expected.session)||typeof expected.document!=='string'||!/^SIM-[a-f0-9-]{36}$/.test(expected.document)||!Number.isSafeInteger(expected.amount)||expected.amount<=0)fail();
 if(!p||p.object!=='checkout.session'||p.livemode!==false||p.id!==expected.session||p.client_reference_id!==expected.document||p.mode!=='payment'||p.status!=='complete'||p.payment_status!=='paid'||p.currency!=='mxn'||p.amount_total!==expected.amount||typeof p.payment_intent!=='string'||!/^pi_[A-Za-z0-9_]{1,150}$/.test(p.payment_intent))fail();
 return Object.freeze({simulation:true,eventId:event.id,sessionId:p.id,paymentId:p.payment_intent,document:expected.document,amount:expected.amount,currency:'MXN'});
}
