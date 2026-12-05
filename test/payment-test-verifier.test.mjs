import test from 'node:test';
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {verifyTestPayment} from '../payment-test-verifier.mjs';
const secret='whsec_synthetic_fixture_only_123456';
const clock=()=>1800000000000;
const expected={session:'cs_test_fixture123',document:'SIM-12345678-1234-1234-1234-123456789abc',amount:699900};
function payload(change={},eventChange={}){return Buffer.from(JSON.stringify({id:'evt_fixture',object:'event',livemode:false,type:'checkout.session.completed',data:{object:{id:expected.session,object:'checkout.session',livemode:false,client_reference_id:expected.document,amount_total:expected.amount,currency:'mxn',mode:'payment',status:'complete',payment_status:'paid',payment_intent:'pi_fixture',...change}},...eventChange}));}
const signature=(raw,t=clock()/1000)=>'t='+t+',v1='+createHmac('sha256',secret).update(t+'.').update(raw).digest('hex');
test('payment test adapter validates signature on raw bytes and returns minimum data',()=>{
 const raw=payload({customer_email:'fixture@example.invalid'}),out=verifyTestPayment(raw,signature(raw),secret,expected,{clock});
 assert.deepEqual(out,{simulation:true,eventId:'evt_fixture',sessionId:expected.session,paymentId:'pi_fixture',document:expected.document,amount:699900,currency:'MXN'});
 assert.equal(Object.isFrozen(out),true);
 assert.throws(()=>verifyTestPayment(Buffer.concat([raw,Buffer.from(' ')]),signature(raw),secret,expected,{clock}));
 assert.throws(()=>verifyTestPayment(raw,signature(raw,clock()/1000-301),secret,expected,{clock}));
 assert.throws(()=>verifyTestPayment(raw,signature(raw,clock()/1000+301),secret,expected,{clock}));
});
test('payment test adapter rejects live, unpaid, wrong amounts and mismatched binding',()=>{
 for(const raw of [payload({}, {livemode:true}),payload({livemode:true}),payload({id:'cs_live_fixture'}),payload({payment_status:'unpaid'}),payload({amount_total:699899}),payload({currency:'usd'}),payload({client_reference_id:'other'}),payload({status:'open'}),payload({}, {type:'checkout.session.expired'}),payload({}, {account:'acct_external'})]){
  assert.throws(()=>verifyTestPayment(raw,signature(raw),secret,expected,{clock}));
 }
});
test('payment test adapter accepts valid v1 among signatures and ignores unsigned metadata',()=>{
 const raw=payload(),header=signature(raw)+',v1='+'0'.repeat(64)+',v0=ignored,secret=debug';assert.equal(verifyTestPayment(raw,header,secret,expected,{clock}).amount,699900);
 assert.throws(()=>verifyTestPayment(raw,header+',t='+clock()/1000,secret,expected,{clock}));
 assert.throws(()=>verifyTestPayment(raw,header,'whsec_other_fixture_123456789',expected,{clock}));
});
