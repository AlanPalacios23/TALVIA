// Explicitly isolated Checkout certification. No recruitment database, production keys or webhooks.
import {commercialPlans} from './commercial.mjs';
import {readModelJson} from './model-response.mjs';
import {verifyTestPayment} from './payment-test-verifier.mjs';
const root='https://api.stripe.com/v1/checkout/sessions';
const sessionPattern=/^cs_test_[A-Za-z0-9]{1,150}$/;
const documentPattern=/^SIM-[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const marker='talvia-rc3-fixture';
const invalid=()=>{throw Error('Sesión sandbox no verificable');};
export function sandboxFixture(plan,document){
 const p=commercialPlans.find(x=>x.id===plan);
 if(!p||typeof document!=='string'||!documentPattern.test(document))throw Error('Plan o referencia ficticia inválida');
 return {plan:p.id,document,amount:p.fee};
}
function project(raw,expected,session){
 if(raw?.object!=='checkout.session'||raw.livemode!==false||typeof raw.id!=='string'||!sessionPattern.test(raw.id)||session&&raw.id!==session||raw.mode!=='payment'||raw.currency!=='mxn'||raw.amount_total!==expected.amount||raw.client_reference_id!==expected.document||raw.metadata?.talvia_fixture!==marker||raw.metadata?.talvia_plan!==expected.plan)invalid();
 if(!['open','complete','expired'].includes(raw.status)||!['paid','unpaid'].includes(raw.payment_status))invalid();
 if(raw.payment_status==='paid'&&raw.status!=='complete')invalid();
 if(raw.payment_status==='paid'&&(typeof raw.payment_intent!=='string'||!/^pi_[A-Za-z0-9]{1,150}$/.test(raw.payment_intent)))invalid();
 let url=null;if(raw.status==='open'){try{const u=new URL(raw.url);if(u.origin!=='https://checkout.stripe.com'||u.username||u.password||!u.pathname.endsWith('/'+raw.id))invalid();url=u.href;}catch{invalid();}}
 return Object.freeze({sandbox:true,session:raw.id,document:expected.document,plan:expected.plan,amount:expected.amount,currency:'MXN',status:raw.status,paymentStatus:raw.payment_status,paymentId:raw.payment_status==='paid'?raw.payment_intent:null,url});
}
export function openStripeSandbox({key,fetcher=fetch}={}){
 if(typeof key!=='string'||! /^(?:sk|rk)_test_[A-Za-z0-9]{16,200}$/.test(key))throw Error('Se requiere exclusivamente una clave Stripe de prueba');
 async function request(path,method='GET',form,idempotency){
  const signal=AbortSignal.timeout(15000);let response;
  try{response=await fetcher(root+path,{method,redirect:'error',signal,headers:{authorization:'Bearer '+key,'Stripe-Version':'2026-11-18.endive',accept:'application/json',...(form?{'content-type':'application/x-www-form-urlencoded'}:{}),...(idempotency?{'Idempotency-Key':idempotency}:{})},...(form?{body:form.toString()}:{})});}
  catch{throw Error('Conexión sandbox no disponible');}
  if(!response.ok){void response.body?.cancel().catch(()=>{});throw Error('Stripe sandbox rechazó la operación (HTTP '+response.status+')');}
  try{return await readModelJson(response,{maxBytes:256*1024,signal});}catch{throw Error('Respuesta sandbox inválida');}
 }
 async function retrieve(session,expected){if(typeof session!=='string'||!sessionPattern.test(session))invalid();return project(await request('/'+session),expected,session);}
 return {
  async create(plan,document){
   const expected=sandboxFixture(plan,document);
   const form=new URLSearchParams({mode:'payment',client_reference_id:document,success_url:'https://example.com/?talvia_sandbox=success',cancel_url:'https://example.com/?talvia_sandbox=cancel','allowed_payment_method_types[0]':'card','line_items[0][quantity]':'1','line_items[0][price_data][currency]':'mxn','line_items[0][price_data][unit_amount]':String(expected.amount),'line_items[0][price_data][product_data][name]':'Genia prueba '+plan,'metadata[talvia_fixture]':marker,'metadata[talvia_plan]':plan,'automatic_tax[enabled]':'false','allow_promotion_codes':'false'});
   const result=project(await request('','POST',form,'talvia-rc3-create-'+document),expected);
   return result;
  },
  check(session,plan,document){return retrieve(session,sandboxFixture(plan,document));},
  async verifyEvent(session,plan,document,raw,header,secret,{clock=Date.now}={}){
   const expected=sandboxFixture(plan,document);
   const event=verifyTestPayment(raw,header,secret,{session,document,amount:expected.amount},{clock});
   const remote=await retrieve(session,expected);
   if(remote.status!=='complete'||remote.paymentStatus!=='paid'||remote.paymentId!==event.paymentId)invalid();
   return Object.freeze({sandbox:true,verified:true,eventId:event.eventId,session:remote.session,paymentId:remote.paymentId,document,amount:remote.amount,currency:'MXN'});
  },
  async expire(session,plan,document){
   const expected=sandboxFixture(plan,document),before=await retrieve(session,expected);
   if(before.status==='expired')return before;
   if(before.status!=='open'||before.paymentStatus!=='unpaid')throw Error('Solo se expira Checkout de prueba abierto e impago');
   const result=project(await request('/'+session+'/expire','POST',new URLSearchParams(),'talvia-rc3-expire-'+session),expected,session);
   if(result.status!=='expired'||result.paymentStatus!=='unpaid')invalid();
   return result;
  }
 };
}
