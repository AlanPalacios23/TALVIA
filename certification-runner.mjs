// Read-only operational checks; no deploy, restarts, payments or modification of evidence manifests.
export function certificationSteps({load=false,groq=false,cv=false}={}){
 return [
  {id:'smoke_local',args:['launch.mjs','smoke'],timeout:60000},
  {id:'public_telegram',args:['launch.mjs','check'],timeout:120000},
  {id:'recovery_status',args:['scripts/recovery-check.mjs','--strict'],timeout:30000},
  ...(load?[{id:'kali_load',args:['launch.mjs','load-check','--waves=40','--concurrency=16','--interval-ms=250'],timeout:90000}]:[]),
  ...(groq?[{id:'groq_fixture',args:['launch.mjs','ai-check','--groq','--role-context'],timeout:240000}]:[]),
  ...(cv?[{id:'cv_fixture',args:['scripts/cv-check.mjs'],timeout:60000}]:[])
 ];
}
export function certificationOptions(args){
 if(new Set(args).size!==args.length||args.some(a=>!['--load','--groq','--cv'].includes(a)))throw Error('Argumentos inválidos');
 return {load:args.includes('--load'),groq:args.includes('--groq'),cv:args.includes('--cv')};
}
export async function runCertification({version,revision,options={},run,clock=Date.now}){
 if(typeof version!=='string'||!version||!/^[a-f0-9]{40}$/.test(revision||'')||typeof run!=='function')throw Error('Revisión no verificable');
 const started=clock(),checks=[];let blocked=false;
 for(const step of certificationSteps(options)){
  if(blocked){checks.push({id:step.id,status:'blocked'});continue;}
  const begin=clock();let passed=false;
  try{passed=await run(step)===true;}catch{}
  checks.push({id:step.id,status:passed?'pass':'fail',elapsedMs:Math.max(0,clock()-begin)});
  // Never load or contact optional providers after a failed baseline.
  if(!passed)blocked=true;
 }
 return {version,revision,mode:'diagnostic-only',startedAt:new Date(started).toISOString(),ok:!blocked,checks,manualRequired:['telegram_candidate','telegram_company','telegram_admin','groq_quality','external_jobs','mobile_ios','mobile_android','restore','stripe_sandbox','privacy_and_legal','commercial_billing'],attestationOnly:true};
}
