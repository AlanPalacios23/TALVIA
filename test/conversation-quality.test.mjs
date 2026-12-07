import {test} from 'node:test';
import assert from 'node:assert/strict';
import {evaluateConversation} from '../conversation-quality.mjs';
test('synthetic conversation evaluator preserves turns, distinguishes context signals from quality certification and never returns transcripts',async()=>{
 const result=await evaluateConversation({clock:()=>1000,answer:async(role,query,o)=>{
  assert.equal(o.cloudOnly,true);assert.equal(o.cloud,true);
  assert.ok(o.recent.length<=4);
  return {candidate:'Destaca experiencia en montaje, SQL y bases de datos.',company:'Pregunta por redes y soporte.',admin:'Usa el panel con MFA.'}[role];
 },interpret:async()=>({keywords:'operador de producción',location:'Guadalajara'})});
 assert.equal(result.structuralPass,true);assert.equal(result.contextSignalsObserved,4);assert.equal(result.manualQualityReviewRequired,true);
 assert.equal(result.results.length,5);assert.doesNotMatch(JSON.stringify(result),/Destaca experiencia|Guadalajara|Pregunta por redes/);
});
test('evaluator detects capability denials, missing semantic grounding and incomplete conversations',async()=>{
 const r=await evaluateConversation({answer:async()=>{throw Error('secret');},interpret:async()=>({keywords:'ingeniero',location:'Madrid'})});
 assert.equal(r.structuralPass,false);assert.equal(r.contextSignalsObserved,0);assert.doesNotMatch(JSON.stringify(r),/secret|Madrid/);
});

test('review is explicitly opt-in, synthetic only, and repetitions are measured separately',async()=>{
 const answer=async()=> 'Destaca tu experiencia en montaje y practica SQL.';
 const interpret=async()=>({keywords:'operador de producción',location:'Guadalajara'});
 const standard=await evaluateConversation({answer,interpret});
 assert.equal(standard.syntheticReview,undefined);assert.ok(standard.results[0].repeatedTurns>0);
 const review=await evaluateConversation({answer,interpret,includeSyntheticTranscript:true});
 assert.equal(review.syntheticReview.length,4);assert.equal(review.syntheticReview[0].turns.length,3);
 assert.match(review.syntheticReview[0].turns[0].query,/operador de producción/);assert.equal(review.manualQualityReviewRequired,true);
});
