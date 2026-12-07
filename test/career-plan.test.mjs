import {test} from 'node:test';
import assert from 'node:assert/strict';
import {careerPlan,planText} from '../career-plan.mjs';
import {memoryProposal,assistantAction} from '../assistant-actions.mjs';
test('planner prioritizes pending human decisions then drafts and never submits',()=>{
 const steps=careerPlan({profile:{name:'Test',headline:'Operador'},preferences:{terms:'Operador',city:'Tala'},internal:[{status:'sent',followup:{stage:'offer'}},{status:'closed',followup:{stage:'offer'}}],external:[{status:'prepared'},{status:'sent_declared'}],sources:[{provider:'Jooble'}]});
 assert.deepEqual(steps.slice(0,2).map(s=>s.id),['review','drafts']);assert.match(steps[0].text,/1 procesos/);
 assert.ok(steps.some(s=>s.id==='search'));assert.ok(steps.every(s=>!String(s.action).includes('confirmar')));
 assert.match(planText(steps),/continuar mi plan/);assert.equal(assistantAction('Continuar mi plan','company'),null);
});
test('plan recalculates from saved data and does not treat incomplete profile as completed',()=>{
 const p=careerPlan();assert.equal(p[0].id,'identity');assert.equal(p[0].action,null);
 assert.ok(p.some(s=>s.id==='preferences'));assert.ok(p.some(s=>s.id==='searchInternal'));assert.ok(!p.some(s=>s.id==='cv'));
});
test('only explicit, bounded professional memory proposals are recognized',()=>{
 assert.deepEqual(memoryProposal('Recuerda mi experiencia: montaje de componentes'),{field:'experience',value:'montaje de componentes'});
 assert.deepEqual(memoryProposal('Guarda habilidades técnicas: Node.js'),{field:'skills',value:'Node.js'});
 for(const q of ['Tengo experiencia en montaje','Recuerda mi contraseña: secreto','Guarda experiencia: correo@example.com','Recuerda: operador'])assert.equal(memoryProposal(q),null);
 assert.equal(assistantAction('Hazme un plan para encontrar trabajo','candidate'),'careerPlan');
});

test('plan steps can be selected explicitly without authorizing their execution',()=>{assert.equal(assistantAction('Paso 3 de mi plan','candidate'),'planStep:3');assert.equal(assistantAction('Paso 3 de mi plan','admin'),null);assert.equal(assistantAction('Paso 3 de mi plan y envía todo','candidate'),null);});
