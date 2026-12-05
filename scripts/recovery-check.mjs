import {execFileSync} from 'node:child_process';
import {realpathSync,existsSync} from 'node:fs';
import {homedir} from 'node:os';
import {join,resolve} from 'node:path';
import {loadLocalEnv} from '../config.mjs';
import {botHealth} from '../observability.mjs';
import {recoveryPlan} from '../recovery-plan.mjs';
try{
 const root=realpathSync(process.cwd());loadLocalEnv(join(root,'.env'));if(resolve(root,process.env.DATA_DIR||'./data')!==join(root,'data')||Number(process.env.PORT||18220)!==18220)throw Error('Infraestructura no reconocida');
 const home=join(homedir(),'.pm2-talvia');if(!existsSync(join(home,'rpc.sock')))throw Error('Daemon dedicado no disponible');
 const env={...process.env,PM2_HOME:home};const list=JSON.parse(execFileSync('pm2',['jlist'],{env,encoding:'utf8',timeout:10000,maxBuffer:8*1024*1024}));
 const probe=async(path,key)=>{try{const r=await fetch('http://127.0.0.1:18220/'+path,{redirect:'error',signal:AbortSignal.timeout(3000)});return r.ok&&(await r.json())[key]===true;}catch{return false;}};
 const httpHealthy=await probe('health','ok'),dbReady=httpHealthy&&await probe('ready','ready');
 const plan=recoveryPlan(list,root,{httpHealthy,dbReady,botAgeSeconds:botHealth(join(root,'data')).ageSeconds});
 console.log(JSON.stringify({mode:'diagnostic-only',...plan}));if(plan.action)console.log('Revisa los logs privados y el procedimiento de recuperación antes de ejecutar un reinicio explícito.');
}catch{console.error('Diagnóstico no disponible. Revisa PM2 dedicado y configuración privada; no se modificaron servicios.');process.exitCode=1;}
