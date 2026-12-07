import test from 'node:test';
import assert from 'node:assert/strict';
import {evidenceTemplate,evaluateEvidence,requiredGates} from '../release-evidence.mjs';
const expected={version:'1.0.0-rc.4',revision:'a'.repeat(40),scope:'pilot',now:Date.parse('2026-12-06T20:00:00Z')};
const pass=()=>({status:'pass',revision:expected.revision,at:'2026-12-06T19:00:00Z',evidence:'fixture-report-001'});
test('release evidence defaults to pending and requires every explicit gate',()=>{
 const m=evidenceTemplate(expected);const initial=evaluateEvidence(m,expected);assert.equal(initial.ok,false);assert.equal(initial.passed,0);
 for(const id of requiredGates('pilot'))m.gates[id]=pass();
 const out=evaluateEvidence(m,expected);assert.equal(out.ok,true);assert.equal(out.attestationOnly,true);assert.equal(out.passed,out.total);
 delete m.gates.telegram_admin;assert.equal(evaluateEvidence(m,expected).ok,false);
});
test('release evidence rejects revision drift, stale and future attestations, missing references and wrong scope',()=>{
 const m=evidenceTemplate(expected);for(const id of requiredGates('pilot'))m.gates[id]=pass();
 assert.throws(()=>evaluateEvidence(m,{...expected,revision:'b'.repeat(40)}));
 assert.throws(()=>evaluateEvidence(m,{...expected,scope:'commercial'}));
 for(const bad of [{revision:'b'.repeat(40)},{at:'2026-10-01T00:00:00Z'},{at:'2026-12-07T00:00:00Z'},{evidence:''},{status:'skip'}]){
  m.gates.ci={...pass(),...bad};assert.equal(evaluateEvidence(m,expected).ok,false);
 }
 m.gates.unknown=pass();assert.throws(()=>evaluateEvidence(m,expected));
});
test('commercial certification requires additional legal, financial and security gates',()=>{
 const commercial={...expected,scope:'commercial'},m=evidenceTemplate(commercial);
 for(const id of requiredGates('pilot'))m.gates[id]=pass();
 assert.equal(evaluateEvidence(m,commercial).ok,false);
 for(const id of requiredGates('commercial'))m.gates[id]=pass();
 assert.equal(evaluateEvidence(m,commercial).ok,true);
});
