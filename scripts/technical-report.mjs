// Opt-in diagnostic: no live candidate writes, payments, automated applications or deployment.
import {spawnSync} from 'node:child_process';
import {mkdtempSync,rmdirSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {version,revision} from '../release.mjs';
import {loadLocalEnv,requireReleaseAccess} from '../config.mjs';
import {readAdminKey} from '../admin-mfa.mjs';
import {externalSources} from '../external-connect.mjs';
import {certificationSteps} from '../certification-runner.mjs';
const checks=[];let blocked=false;
function run(id,args,timeout,validate,options={}){
 if(blocked){checks.push({id,status:'blocked'});return;}
 const start=performance.now();let details={};
 try{
  const r=spawnSync(process.execPath,args,{encoding:'utf8',timeout,maxBuffer:4*1024*1024,stdio:['ignore','pipe','pipe'],...options});
  if(r.error||r.status!==0)throw Error();
  details=validate?validate(r.stdout):{};
  checks.push({id,status:'pass',elapsedMs:Math.round(performance.now()-start),...details});
 }catch{blocked=true;checks.push({id,status:'fail',elapsedMs:Math.round(performance.now()-start)});}
}
try{
 if(process.argv.length!==2||!revision)throw Error();
 const git=spawnSync('git',['status','--porcelain'],{encoding:'utf8',timeout:5000});if(git.status!==0||git.stdout.trim())throw Error();
 loadLocalEnv();requireReleaseAccess(process.env,{readKey:readAdminKey});
 const startedAt=new Date().toISOString();
 const flags=Object.fromEntries(['OPEN_REGISTRATION','ADMIN_MFA_REQUIRED','TALVIA_GROQ_ENABLED','CV_ANALYSIS_ENABLED','PDF_SCAN_ENABLED','AI_ENABLED','AUTO_APPLY_ENABLED','EXTERNAL_JOBS_ENABLED','EXTERNAL_ALERTS_ENABLED','VOICE_LIVE_ENABLED'].map(k=>[k,process.env[k]==='true']));
 const sources=externalSources().reduce((a,s)=>(a[s.provider]=(a[s.provider]||0)+1,a),{});
 // The full suite uses temporary databases, synthetic Telegram signatures, provider stubs and isolated HTTP servers.
 const stage=mkdtempSync(join(tmpdir(),'genia-report-'));try{
  const added=spawnSync('git',['worktree','add','--detach',stage,revision],{stdio:'ignore',timeout:30000});if(added.status!==0)throw Error();
  const cleanEnv=Object.fromEntries(['PATH','HOME','LANG','LC_ALL','TZ','TMPDIR'].filter(k=>process.env[k]!==undefined).map(k=>[k,process.env[k]]));
  run('automated_suite',['--test','--test-reporter=tap'],180000,s=>{
  const get=k=>Number(s.match(new RegExp('^# '+k+' (\\d+)\\s*$','m'))?.[1]);
  const total=get('tests'),pass=get('pass'),fail=get('fail'),cancelled=get('cancelled'),skipped=get('skipped'),todo=get('todo');
  if(!Number.isSafeInteger(total)||total<1||pass!==total||fail!==0||cancelled!==0||skipped!==0||todo!==0)throw Error();
  return {total,pass,fail,cancelled,skipped,todo};
 },{cwd:stage,env:cleanEnv});
 }finally{const removed=spawnSync('git',['worktree','remove','--force',stage],{stdio:'ignore',timeout:30000});if(removed.status!==0){try{rmdirSync(stage);}catch{}throw Error('No se pudo limpiar el directorio temporal');}}
 for(const step of certificationSteps({load:true,groq:flags.TALVIA_GROQ_ENABLED,cv:flags.CV_ANALYSIS_ENABLED}))run(step.id,step.args,step.timeout);
 run('bot_brand',['scripts/bot-brand.mjs','--check'],120000,s=>{const j=JSON.parse(s);if(j.verified!==true||j.checks?.length!==6||!j.checks.every(x=>x.matches===true))throw Error();return {verifiedFields:6};});
 const manualRequired=['new_telegram_registration','telegram_candidate','telegram_company','telegram_admin','groq_quality','external_jobs_real','mobile_ios','mobile_android','restore_rehearsal','stripe_sandbox_real','voice_engines','privacy_and_legal','commercial_billing'];
 console.log(JSON.stringify({version,revision,startedAt,finishedAt:new Date().toISOString(),mode:'technical-diagnostic',scope:flags.OPEN_REGISTRATION?'open-test-beta':'private-test-beta',ok:!blocked,flags,configuredSources:sources,checks,manualRequired,attestationOnly:true},null,2));if(blocked)process.exitCode=1;
}catch{console.error('FAIL: revisión, configuración o diagnóstico técnico no disponible. No se cambiaron servicios.');process.exitCode=1;}
