import {test} from 'node:test';import assert from 'node:assert/strict';import {createPlanSession} from '../plan-session.mjs';import {careerPlan} from '../career-plan.mjs';import {candidateStatus,assistantAction} from '../assistant-actions.mjs';
test('numbered steps keep their original identity after a plan changes, or fail closed',()=>{
 let now=0;const session=createPlanSession({clock:()=>now,ttl:100});
 const steps=[{id:'drafts',action:'mis postulaciones externas'},{id:'profile',action:'completar perfil'}];session.remember(1,'g',steps);
 assert.equal(session.select(1,'g',2,steps.slice(1)).id,'profile');assert.equal(session.select(1,'g',1,steps.slice(1)),null);
 assert.equal(session.select(2,'g',2,steps),null);assert.equal(session.select(1,'other',2,steps),null);
 now=101;assert.equal(session.select(1,'g',2,steps),null);
});
test('plan recovery derives from persistent records, while old numeric references require a displayed plan',()=>{
 const old={PILOT_IDS:process.env.PILOT_IDS,ADMIN_IDS:process.env.ADMIN_IDS,OPEN_REGISTRATION:process.env.OPEN_REGISTRATION};Object.assign(process.env,{PILOT_IDS:'1',ADMIN_IDS:'',OPEN_REGISTRATION:'false'});
 try{
 const record={role:'candidate',consent:'0.1',generation:'g',profile:{name:'Ficticio',headline:'Operador'}},session=createPlanSession();
 let rows=[{status:'prepared'}];const deps={agent:{preferences:()=>({terms:'Operador',city:'Tala'}),own:()=>[]},external:{applications:{list:()=>rows},sources:()=>[{provider:'Jooble'}]},planSession:session};
 assert.equal(assistantAction('Retomemos mi búsqueda','candidate'),'continuePlan');
 assert.equal(candidateStatus(1,record,'continuePlan',deps).next,'mis postulaciones externas');
 assert.match(candidateStatus(1,record,'planStep:1',deps),/caducó/);
 candidateStatus(1,record,'careerPlan',deps);rows=[];
 assert.match(candidateStatus(1,record,'planStep:1',deps),/cambió/);
 assert.equal(candidateStatus(1,record,'planStep:2',deps).next,'completar perfil');
 }finally{for(const [k,v] of Object.entries(old))if(v===undefined)delete process.env[k];else process.env[k]=v;}
});
