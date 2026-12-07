import {test} from 'node:test';
import assert from 'node:assert/strict';
import {assistantAction,capabilityAnswer,candidateStatus} from '../assistant-actions.mjs';
test('natural candidate actions are narrowly scoped; advice is not a mutation',()=>{
 for(const [q,a] of [['¿Qué puedes hacer por mí?','capabilities'],['¿Cómo está mi perfil?','profileStatus'],['¿Cómo van mis candidaturas?','applicationStatus'],['¿Puedes generarme mi CV en PDF?','cv'],['Muéstrame mi expediente','dossier'],['Muéstrame mis candidaturas externas','externalHistory']])assert.equal(assistantAction(q,'candidate'),a,q);
 for(const q of ['Cómo puedo mejorar mi perfil profesional?','Borra mi perfil','Postula a todas','Crea un CV y envíalo a todos','Mi correo electrónico','¿Puedes generarme mi CV en PDF?'])assert.equal(assistantAction(q,'company'),null);
 assert.equal(assistantAction('Cómo puedo mejorar mi perfil profesional?','candidate'),null);
 assert.match(capabilityAnswer('candidate',{sources:[{provider:'Jooble'},{provider:'Lever'},{provider:'Lever'}]}),/Jooble, Lever/);
 assert.doesNotMatch(capabilityAnswer('candidate'),/buscar ofertas reales en/);
 assert.doesNotMatch(capabilityAnswer('company'),/postulaciones externas automáticamente/);
});
test('candidate status is local, scoped, factual and does not mistake drafts for submissions',()=>{
 const old={ADMIN_IDS:process.env.ADMIN_IDS,PILOT_IDS:process.env.PILOT_IDS,OPEN_REGISTRATION:process.env.OPEN_REGISTRATION};Object.assign(process.env,{ADMIN_IDS:'3',PILOT_IDS:'1,2,3',OPEN_REGISTRATION:'false'});
 try{
  const r={role:'candidate',generation:'g',consent:'0.1',profile:{name:'Ficticio',headline:'Operador',contact:'secret@example.invalid'}};
  let calls=0;const deps={agent:{own(id,g){calls++;assert.equal(id,1);assert.equal(g,'g');return [{status:'sent',followup:{stage:'offer'}}];}},external:{applications:{list(id,g){calls++;assert.equal(id,1);assert.equal(g,'g');return [{status:'prepared'},{status:'sent_declared'},{status:'closed'}];}}},env:{CV_ANALYSIS_ENABLED:'true'}};
  const p=candidateStatus(1,r,'profileStatus',deps);assert.match(p,/Experiencia/);assert.doesNotMatch(p,/secret@/);assert.equal(calls,0);
  const a=candidateStatus(1,r,'applicationStatus',deps);assert.match(a,/Internas|internas: 1/);assert.match(a,/sin enviar: 1/);assert.match(a,/registrados por ti: 1/);assert.match(a,/1 procesos internos/);assert.equal(calls,2);
  assert.equal(candidateStatus(3,r,'applicationStatus',deps),null);assert.equal(candidateStatus(1,{...r,consent:null},'applicationStatus',deps),null);assert.equal(calls,2);
 }finally{for(const [k,v] of Object.entries(old))if(v===undefined)delete process.env[k];else process.env[k]=v;}
});
