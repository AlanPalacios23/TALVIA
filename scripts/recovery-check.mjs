import {execFileSync} from 'node:child_process';
import {realpathSync,existsSync,lstatSync,readFileSync} from 'node:fs';
import {homedir} from 'node:os';
import {join,resolve} from 'node:path';
import {loadLocalEnv} from '../config.mjs';
import {botHealth} from '../observability.mjs';
import {revision,matchesRelease} from '../release.mjs';
import {recoveryPlan,deploymentJournal,completedDeployment} from '../recovery-plan.mjs';
try{
 const strict=process.argv.slice(2).includes('--strict');if(process.argv.slice(2).some(x=>x!=='--strict'))throw Error('Argumento inválido');
 const root=realpathSync(process.cwd());loadLocalEnv(join(root,'.env'));if(resolve(root,process.env.DATA_DIR||'./data')!==join(root,'data')||Number(process.env.PORT||18220)!==18220)throw Error('Infraestructura no reconocida');
 const home=join(homedir(),'.pm2-talvia');if(!existsSync(join(home,'rpc.sock')))throw Error('Daemon dedicado no disponible');
 const env={...process.env,PM2_HOME:home};const list=JSON.parse(execFileSync('pm2',['jlist'],{env,encoding:'utf8',timeout:10000,maxBuffer:8*1024*1024}));
 const probe=async(path,key)=>{try{const r=await fetch('http://127.0.0.1:18220/'+path,{redirect:'error',signal:AbortSignal.timeout(3000)});const data=await r.json();return r.ok&&data[key]===true&&(!strict||matchesRelease(data));}catch{return false;}};
 const httpHealthy=await probe('health','ok'),dbReady=httpHealthy&&await probe('ready','ready');
 const journalPath=join(home,'deploy-status');let journal=null;try{const stat=lstatSync(journalPath);if(!stat.isFile()||(stat.mode&0o077)!==0||stat.size>4096)throw Error('Diario no privado');journal=deploymentJournal(readFileSync(journalPath,'utf8'));}catch(e){if(e.code!=='ENOENT')throw e;}
 const bot=botHealth(join(root,'data'),Date.now(),strict?revision:null);
 const plan=recoveryPlan(list,root,{httpHealthy,dbReady,botAgeSeconds:bot.ageSeconds,journal});
 const healthy=httpHealthy&&dbReady&&bot.online&&list.every(p=>p.pm2_env.status==='online')&&(strict?completedDeployment(journal,revision):journal?.state==='completed');
 if(strict&&!healthy)process.exitCode=1;
 console.log(JSON.stringify({mode:'diagnostic-only',healthy,...plan}));if(plan.action)console.log('Revisa los logs privados y el procedimiento de recuperación antes de ejecutar un reinicio explícito.');
}catch{console.error('Diagnóstico no disponible. Revisa PM2 dedicado y configuración privada; no se modificaron servicios.');process.exitCode=1;}
