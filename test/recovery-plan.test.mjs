import test from 'node:test';
import assert from 'node:assert/strict';
import {recoveryPlan} from '../recovery-plan.mjs';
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
