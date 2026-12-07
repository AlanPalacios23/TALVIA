import {mfaRequired,readAdminKey} from '../admin-mfa.mjs';
import {loadLocalEnv,appUrl,requirePrivateRelease} from '../config.mjs';
import {readKey} from '../encrypted-backup.mjs';
import {statSync,realpathSync,statfsSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {homedir} from 'node:os';
import {execFileSync} from 'node:child_process';
export function checkProcesses(list,root,expected='online'){if(!Array.isArray(list)||list.length!==2||JSON.stringify(list.map(p=>p.name).sort())!==JSON.stringify(['talvia-bot','talvia-miniapp']))throw Error('PM2 no contiene exclusivamente los dos procesos de Genia');for(const p of list){if(p.pm2_env?.status!==expected||realpathSync(p.pm2_env.pm_cwd)!==realpathSync(root))throw Error('Estado o directorio PM2 incorrecto');}}
export function checkFlags(env){for(const k of ['AI_ENABLED','TALVIA_GROQ_ENABLED','CV_ANALYSIS_ENABLED','EXTERNAL_ALERTS_ENABLED','AUTO_APPLY_ENABLED','VOICE_PRACTICE_ENABLED','VOICE_TTS_ENABLED','VOICE_COACH_ENABLED','VOICE_COACH_TTS_ENABLED','VOICE_LIVE_ENABLED'])if(env[k]!==undefined&&env[k]!==''&&env[k]!=='false')throw Error('Deshabilita '+k+' antes de actualizar');}
export async function checkUpgrade(root,oldVersion,oldRevision){
 loadLocalEnv(join(root,'.env'));requirePrivateRelease(process.env);checkFlags(process.env);
 const url=appUrl(process.env.APP_URL);if(Number(process.env.PORT||18220)!==18220||resolve(root,process.env.DATA_DIR||'./data')!==join(root,'data'))throw Error('Puerto o DATA_DIR no corresponden al piloto esperado; revisión manual');
 const database=statSync(join(root,'data','recruitment.db'));if(!database.isFile()||database.size>64*1024*1024)throw Error('Base fuera del límite de respaldo del piloto');const fs=statfsSync(root);if(fs.bavail*fs.bsize<Math.max(256*1024*1024,8*database.size))throw Error('Espacio insuficiente para actualización y respaldo');
 if(mfaRequired()){const ids=(process.env.ADMIN_IDS||'').split(',').map(x=>x.trim()).filter(Boolean);if(!ids.length)throw Error('Sin administradores MFA');for(const id of ids)readAdminKey(id);console.log('PASS: claves MFA locales disponibles');}
 readKey(join(homedir(),'.config/talvia/backup.key'));
 if(!/^\d+:[A-Za-z0-9_-]+$/.test(process.env.BOT_TOKEN||''))throw Error('Token inválido');
 if(!(process.env.ADMIN_IDS||'').split(',').some(x=>/^[1-9]\d*$/.test(x.trim())))throw Error('Falta administrador autorizado');if(process.env.OPEN_REGISTRATION!=='true'&&!(process.env.PILOT_IDS||'').split(',').some(x=>/^[1-9]\d*$/.test(x.trim())))throw Error('Prueba privada sin usuarios permitidos');
 checkProcesses(JSON.parse(execFileSync('pm2',['jlist'],{encoding:'utf8',timeout:10000,maxBuffer:8*1024*1024})),root);
 for(const base of ['http://127.0.0.1:18220',url]){const r=await fetch(base+'/health',{redirect:'error',signal:AbortSignal.timeout(15000)});if(!r.ok)throw Error('Health activo no disponible');const j=await r.json();if(j.ok!==true||j.version!==oldVersion||(j.revision!=null&&j.revision!==oldRevision))throw Error('Versión activa no coincide con HEAD anterior');}
 async function tg(method){const r=await fetch('https://api.telegram.org/bot'+process.env.BOT_TOKEN+'/'+method,{redirect:'error',signal:AbortSignal.timeout(12000)});const j=await r.json();if(!r.ok||!j.ok)throw Error('Telegram no confirmó '+method);return j.result;}
 const me=await tg('getMe');if(!me.is_bot||me.username?.toLowerCase()!=='talviamxbot')throw Error('Identidad de bot incorrecta');
 if((await tg('getWebhookInfo')).url)throw Error('Webhook activo; no iniciar polling');
 console.log('PASS: versión activa, PM2 aislado, configuración, clave, bot y dominio confirmados');
}
