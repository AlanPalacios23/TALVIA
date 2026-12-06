import {spawnSync} from 'node:child_process';
import {version,revision} from '../release.mjs';
import {certificationOptions,runCertification} from '../certification-runner.mjs';
try{
 const options=certificationOptions(process.argv.slice(2));
 const git=spawnSync('git',['status','--porcelain','--untracked-files=no'],{encoding:'utf8',timeout:5000});
 if(git.status!==0||git.stdout.trim())throw Error('Checkout modificado');
 const result=await runCertification({version,revision,options,run:step=>{
  // Capture and discard raw output: no credentials, model replies, file paths or personal data in report.
  const r=spawnSync(process.execPath,step.args,{cwd:process.cwd(),env:process.env,encoding:'utf8',timeout:step.timeout,maxBuffer:1024*1024,stdio:['ignore','pipe','pipe']});
  return !r.error&&r.status===0;
 }});
 console.log(JSON.stringify(result,null,2));if(!result.ok)process.exitCode=1;
}catch{console.error('FAIL: checkout, argumentos o certificación no disponibles. No se modificaron servicios.');process.exitCode=1;}
