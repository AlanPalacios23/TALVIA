import {realpathSync} from 'node:fs';
export function deploymentJournal(raw){
 if(raw===null)return null;
 if(typeof raw!=='string'||raw.length>4096)throw Error('Diario de actualización inválido');
 const fields=new Map();for(const line of raw.trimEnd().split('\n')){const i=line.indexOf('=');if(i<1||fields.has(line.slice(0,i)))throw Error('Diario de actualización inválido');fields.set(line.slice(0,i),line.slice(i+1));}
 const state=fields.get('state'),phase=fields.get('phase');if(!['running','failed','interrupted','completed'].includes(state)||!['preflight','stopping','backup','rehearsal','switching','starting','validation','complete'].includes(phase)||!['old','target'].every(k=>/^[a-f0-9]{40}$/.test(fields.get(k)||''))||state==='completed'&&phase!=='complete')throw Error('Diario de actualización inválido');
 return {state,phase,target:fields.get('target')};
}
export function completedDeployment(journal,revision){
 return /^[a-f0-9]{40}$/.test(revision||'')&&journal?.state==='completed'&&journal.phase==='complete'&&journal.target===revision;
}
export function recoveryPlan(list,root,{httpHealthy,dbReady,botAgeSeconds,journal=null}){
 if(!Array.isArray(list)||list.length!==2||list.map(p=>p.name).sort().join(',')!=='talvia-bot,talvia-miniapp')throw Error('PM2 no es exclusivamente de Genia');
 for(const p of list){if(realpathSync(p.pm2_env.pm_cwd)!==realpathSync(root))throw Error('Directorio PM2 incorrecto');if(!['online','errored','stopped'].includes(p.pm2_env.status))throw Error('Estado transitorio; revisión manual');}
 if(journal&&journal.state!=='completed')return {action:null,reason:'Actualización no cerrada; revisar diario, revisión activa y respaldo antes de recuperar'};
 const bot=list.find(p=>p.name==='talvia-bot'),web=list.find(p=>p.name==='talvia-miniapp');
 if(list.some(p=>p.pm2_env.status==='stopped'))return {action:null,reason:'Mantenimiento o detención manual; no reiniciar'};
 if(web.pm2_env.status==='errored'&&!httpHealthy)return {action:'talvia-miniapp',reason:'Mini App en estado errored y health no disponible'};
 if(!httpHealthy)return {action:null,reason:'HTTP no responde; revisar puerto, proceso y logs antes de reiniciar'};
 if(!dbReady)return {action:null,reason:'SQLite no está listo; no reiniciar automáticamente'};
 if(bot.pm2_env.status==='errored')return {action:'talvia-bot',reason:'Bot en estado errored; backend listo'};
 if(Number.isFinite(botAgeSeconds)&&botAgeSeconds>180)return {action:null,reason:'Latido del bot antiguo; revisar Telegram, inferencia y logs'};
 return {action:null,reason:botAgeSeconds==null?'Sin latido verificable; revisión manual':'Sin recuperación automática indicada'};
}
