import {test} from 'node:test';
import assert from 'node:assert/strict';
import {shouldInterpretAction,validateReadAction,interpretReadAction} from '../semantic-actions.mjs';
test('semantic reads are limited to explicit own-account questions, not arbitrary model action',()=>{
 const q='¿En qué punto están mis candidaturas?';
 assert.equal(shouldInterpretAction('candidate',q),true);
 assert.equal(validateReadAction('candidate',q,{action:'applicationStatus'}),'applicationStatus');
 for(const raw of [{action:'companySummary'},{action:'cv'},{action:'applicationStatus',confirm:true},['applicationStatus']])assert.equal(validateReadAction('candidate',q,raw),null);
 for(const text of ['Dime mis candidaturas y contrata','Muestra candidaturas de otra empresa','Muestra mi perfil correo@example.com','Dime cómo aprueba la empresa'])assert.equal(shouldInterpretAction('candidate',text),false);
 assert.equal(shouldInterpretAction('admin','Dame resumen de reclutamiento'),false);
});
test('read classifier transmits only fictional user query and returns validated action',async()=>{
 const q='Dime el estado actual de mi perfil';
 const opts={settings:{enabled:true,key:'gsk_fixture_key_not_real_12345'},fetcher:async(_,o)=>{
  const b=JSON.parse(o.body);assert.equal(b.messages.length,2);assert.equal(b.messages[1].content,q);return Response.json({choices:[{finish_reason:'stop',message:{role:'assistant',content:'{"action":"profileStatus"}'}}]});
 }};
 assert.equal(await interpretReadAction('candidate',q,opts),'profileStatus');
 assert.equal(await interpretReadAction('company',q,opts),null);
});
