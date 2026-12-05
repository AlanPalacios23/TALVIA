import {realpathSync} from 'node:fs';
export function recoveryPlan(list,root,{httpHealthy,dbReady,botAgeSeconds}){
 if(!Array.isArray(list)||list.length!==2||list.map(p=>p.name).sort().join(',')!=='talvia-bot,talvia-miniapp')throw Error('PM2 no es exclusivamente TALVIA');
 for(const p of list){if(realpathSync(p.pm2_env.pm_cwd)!==realpathSync(root))throw Error('Directorio PM2 incorrecto');if(!['online','errored','stopped'].includes(p.pm2_env.status))throw Error('Estado transitorio; revisión manual');}
 const bot=list.find(p=>p.name==='talvia-bot'),web=list.find(p=>p.name==='talvia-miniapp');
 if(list.some(p=>p.pm2_env.status==='stopped'))return {action:null,reason:'Mantenimiento o detención manual; no reiniciar'};
 if(web.pm2_env.status==='errored'&&!httpHealthy)return {action:'talvia-miniapp',reason:'Mini App en estado errored y health no disponible'};
 if(!httpHealthy)return {action:null,reason:'HTTP no responde; revisar puerto, proceso y logs antes de reiniciar'};
 if(!dbReady)return {action:null,reason:'SQLite no está listo; no reiniciar automáticamente'};
 if(bot.pm2_env.status==='errored')return {action:'talvia-bot',reason:'Bot en estado errored; backend listo'};
 if(Number.isFinite(botAgeSeconds)&&botAgeSeconds>180)return {action:null,reason:'Latido del bot antiguo; revisar Telegram, inferencia y logs'};
 return {action:null,reason:botAgeSeconds==null?'Sin latido verificable; revisión manual':'Sin recuperación automática indicada'};
}
