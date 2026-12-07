import test from 'node:test';
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {openStripeSandbox} from '../stripe-sandbox.mjs';
const key='sk_test_fixture_notreal123456789'.replaceAll('_','').replace(/^sktest/,'sk_test_');
const document='SIM-12345678-1234-1234-1234-123456789abc',session='cs_test_fixture123';
const fixture=(change={})=>({object:'checkout.session',id:session,livemode:false,mode:'payment',currency:'mxn',amount_total:699900,client_reference_id:document,metadata:{talvia_fixture:'talvia-rc3-fixture',talvia_plan:'core'},status:'open',payment_status:'unpaid',url:'https://checkout.stripe.com/c/pay/'+session,customer_email:'private@example.invalid',...change});
test('sandbox checkout creates test-only server-priced session with deterministic idempotency and minimal response',async()=>{
 const calls=[];const api=openStripeSandbox({key,fetcher:async(url,o)=>{calls.push(o);assert.equal(url,'https://api.stripe.com/v1/checkout/sessions');assert.equal(o.method,'POST');assert.equal(o.redirect,'error');const p=new URLSearchParams(o.body);assert.equal(p.get('line_items[0][price_data][unit_amount]'),'699900');assert.equal(p.get('client_reference_id'),document);assert.equal(o.headers['Stripe-Version'],'2026-11-18.endive');assert.deepEqual(p.getAll('allowed_payment_method_types[0]'),['card']);assert.equal(p.has('payment_method_types[0]'),false);assert.equal(p.get('line_items[0][price_data][product_data][name]'),'Genia prueba core');assert.equal(p.get('metadata[talvia_fixture]'),'talvia-rc3-fixture');return Response.json(fixture());}});
 const result=await api.create('core',document);assert.equal(result.session,session);assert.equal(result.sandbox,true);assert.equal(result.amount,699900);assert.equal(result.customer_email,undefined);
 await api.create('core',document);assert.equal(calls[0].headers['Idempotency-Key'],calls[1].headers['Idempotency-Key']);
});
test('sandbox rejects live credentials, live sessions, foreign references and altered payment totals',async()=>{
 let calls=0;const fetcher=async()=>{calls++;return Response.json(fixture());};
 for(const bad of ['sk_live_fixture123456789','pk_test_fixture123456789',''])assert.throws(()=>openStripeSandbox({key:bad,fetcher}));
 const api=openStripeSandbox({key,fetcher});await assert.rejects(api.check('cs_live_fixture','core',document));await assert.rejects(api.create('core','personal-data'));assert.equal(calls,0);
 for(const change of [{livemode:true},{amount_total:1},{client_reference_id:'different'},{metadata:{}},{url:'https://example.org/c/pay/'+session},{status:'open',payment_status:'paid'}]){
  const x=openStripeSandbox({key,fetcher:async()=>Response.json(fixture(change))});await assert.rejects(x.check(session,'core',document),/no verificable/);
 }
});
test('sandbox verifies ownership before expiration and cannot expire a completed payment',async()=>{
 let calls=[];const api=openStripeSandbox({key,fetcher:async(url,o)=>{calls.push([url,o.method]);return Response.json(o.method==='POST'?fixture({status:'expired',url:null}):fixture());}});
 assert.equal((await api.expire(session,'core',document)).status,'expired');assert.deepEqual(calls,[['https://api.stripe.com/v1/checkout/sessions/'+session,'GET'],['https://api.stripe.com/v1/checkout/sessions/'+session+'/expire','POST']]);
 calls=[];const paid=openStripeSandbox({key,fetcher:async(url,o)=>{calls.push(o.method);return Response.json(fixture({status:'complete',payment_status:'paid',payment_intent:'pi_fixture',url:null}));}});
 assert.equal((await paid.check(session,'core',document)).paymentId,'pi_fixture');await assert.rejects(paid.expire(session,'core',document),/abierto e impago/);assert.deepEqual(calls,['GET','GET']);
});
test('sandbox never exposes provider error payload or follows redirects',async()=>{
 const api=openStripeSandbox({key,fetcher:async()=>Response.json({error:{message:key}},{status:401})});
 await assert.rejects(api.create('core',document),e=>e.message.includes('401')&&!e.message.includes(key));
});
test('sandbox verifies signed event against independently retrieved paid session',async()=>{
 const secret='whsec_fixture_only_notreal123456789',clock=()=>1800000000000;
 const event={id:'evt_fixture',object:'event',livemode:false,type:'checkout.session.completed',data:{object:{...fixture({status:'complete',payment_status:'paid',payment_intent:'pi_fixture',url:null})}}};
 const raw=Buffer.from(JSON.stringify(event)),t=clock()/1000,header='t='+t+',v1='+createHmac('sha256',secret).update(t+'.').update(raw).digest('hex');
 let calls=0;const api=openStripeSandbox({key,fetcher:async()=>{calls++;return Response.json(fixture({status:'complete',payment_status:'paid',payment_intent:'pi_fixture',url:null}));}});
 assert.equal((await api.verifyEvent(session,'core',document,raw,header,secret,{clock})).verified,true);
 await assert.rejects(api.verifyEvent(session,'core',document,raw,header+'x',secret,{clock}));assert.equal(calls,1);
 const mismatch=openStripeSandbox({key,fetcher:async()=>Response.json(fixture({status:'complete',payment_status:'paid',payment_intent:'pi_other',url:null}))});
 await assert.rejects(mismatch.verifyEvent(session,'core',document,raw,header,secret,{clock}),/no verificable/);
});
