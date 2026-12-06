import test from 'node:test';
import assert from 'node:assert/strict';
import {recoveryPlan,deploymentJournal,completedDeployment} from '../recovery-plan.mjs';
const root=process.cwd(),list=(web='online',bot='online')=>[{name:'talvia-miniapp',pm2_env:{status:web,pm_cwd:root}},{name:'talvia-bot',pm2_env:{status:bot,pm_cwd:root}}];
const healthy={httpHealthy:true,dbReady:true,botAgeSeconds:5};
test('recovery planner proposes only an errored TALVIA service; never restarts stopped or unready services',()=>{
 assert.equal(recoveryPlan(list(),root,healthy).action,null);
 assert.equal(recoveryPlan(list('errored'),root,{...healthy,httpHealthy:false}).action,'talvia-miniapp');
 assert.equal(recoveryPlan(list('online','errored'),root,healthy).action,'talvia-bot');
 assert.equal(recoveryPlan(list('online','errored'),root,{...healthy,dbReady:false}).action,null);
 assert.equal(recoveryPlan(list('errored','stopped'),root,{...healthy,httpHealthy:false}).action,null);
 assert.equal(recoveryPlan(list(),root,{...healthy,botAgeSeconds:200}).action,null);
 assert.throws(()=>recoveryPlan([...list(),{name:'other'}],root,healthy));
 assert.throws(()=>recoveryPlan(list('launching'),root,healthy));
});

test('recovery never recommends restart during unfinished deployment and rejects malformed journals',()=>{
 const raw=(state,phase)=>'state='+state+'\nphase='+phase+'\nold='+'a'.repeat(40)+'\ntarget='+'b'.repeat(40)+'\nbackup=/private/archive\n';
 for(const state of ['running','failed','interrupted'])assert.equal(recoveryPlan(list('errored'),root,{...healthy,httpHealthy:false,journal:deploymentJournal(raw(state,'switching'))}).action,null);
 assert.equal(recoveryPlan(list('errored'),root,{...healthy,httpHealthy:false,journal:deploymentJournal(raw('completed','complete'))}).action,'talvia-miniapp');
 for(const bad of ['state=running',raw('completed','starting'),raw('failed','backup')+'state=completed\n'])assert.throws(()=>deploymentJournal(bad));
 assert.equal(deploymentJournal(null),null);
});

test('strict recovery certification requires the completed deployment for the exact active commit',()=>{
 const target='b'.repeat(40),raw='state=completed\nphase=complete\nold='+'a'.repeat(40)+'\ntarget='+target+'\nbackup=/private/archive\n';
 const journal=deploymentJournal(raw);assert.equal(completedDeployment(journal,target),true);assert.equal(completedDeployment(journal,'a'.repeat(40)),false);assert.equal(completedDeployment(null,target),false);assert.equal(completedDeployment(journal,null),false);
});
