import test from 'node:test';
import assert from 'node:assert/strict';
import {createVoicePractice,practiceQuestions} from './voice-practice.mjs';

test('stale transcription and review cannot erase a new account practice',()=>{
 const p=createVoicePractice();const id=42;
 p.offer(id,'old',{advice:true});p.accept(id,'old');
 const nonce=p.take(id,'old');
 p.offer(id,'new',{advice:true});p.accept(id,'new');
 const newNonce=p.take(id,'new');
 assert.equal(p.finish(id,'old',nonce,'Respuesta ficticia'),false);
 assert.equal(p.retry(id,'old',nonce),false);
 assert.equal(p.review(id,'old'),null);
 assert.equal(p.decide(id,'old',true),null);
 assert.equal(p.processing(id,'new',newNonce),true);
 assert.equal(p.finish(id,'new',newNonce,'Respuesta de práctica'),true);
 assert.equal(p.review(id,'new').transcript,'Respuesta de práctica');
 assert.equal(p.decide(id,'new',true).question,practiceQuestions[1]);
});
test('a stale account lookup does not invalidate a fresh consent notice',()=>{
 const p=createVoicePractice();p.offer(42,'new');
 assert.equal(p.accept(42,'old'),null);
 assert.equal(p.accept(42,'new'),practiceQuestions[0]);
});
test('expiration and explicit cancellation still invalidate sessions',()=>{
 let now=0;const p=createVoicePractice({clock:()=>now,ttl:100});
 p.offer(42,'a');now=100;assert.equal(p.accept(42,'a'),null);
 p.offer(42,'a');p.accept(42,'a');p.cancel(42);
 assert.equal(p.question(42,'a'),null);
});
