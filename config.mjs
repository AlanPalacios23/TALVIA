import {parseEnv} from 'node:util';
import {readFileSync,statSync} from 'node:fs';
export const APP_HOST='talvia.alan-palacios-dev.com';
export function appUrl(value){
 let u;try{u=new URL(value);}catch{throw Error('APP_URL inválida');}
 if(u.origin!=='https://'+APP_HOST||u.username||u.password||u.pathname!=='/'||u.search||u.hash)throw Error('APP_URL debe ser https://'+APP_HOST);
 return u.origin;
}
export function loadLocalEnv(file='.env',target=process.env){
 if((statSync(file).mode&0o077)!==0)throw Error('Archivo .env no privado');
 const parsed=parseEnv(readFileSync(file,'utf8'));
 for(const k of ['BOT_TOKEN','APP_URL','PORT','DATA_DIR','ADMIN_IDS','ADMIN_MFA_REQUIRED','PILOT_IDS','EXPECTED_BOT_USERNAME','OLLAMA_URL','OLLAMA_MODEL','GROQ_API_KEY','TALVIA_GROQ_ENABLED','JOOBLE_API_KEY','EXTERNAL_JOBS_ENABLED','EXTERNAL_ALERTS_ENABLED','GREENHOUSE_BOARDS','LEVER_BOARDS','AI_ENABLED','CV_ANALYSIS_ENABLED','PDF_SCAN_ENABLED','AUTO_APPLY_ENABLED','OPEN_REGISTRATION','VOICE_PRACTICE_ENABLED','VOICE_WHISPER_BIN','VOICE_WHISPER_MODEL','VOICE_TTS_ENABLED','VOICE_COACH_ENABLED','VOICE_COACH_TTS_ENABLED','VOICE_LIVE_ENABLED','VOICE_PIPER_BIN','VOICE_PIPER_MODEL','VOICE_PIPER_CONFIG']){
  if(Object.hasOwn(parsed,k))target[k]=parsed[k];else delete target[k];
 }
 if(!['','true','false'].includes(target.OPEN_REGISTRATION||''))throw Error('OPEN_REGISTRATION inválido');
 if(!['','true','false'].includes(target.ADMIN_MFA_REQUIRED||''))throw Error('ADMIN_MFA_REQUIRED inválido');
 if(!['','true','false'].includes(target.PDF_SCAN_ENABLED||''))throw Error('PDF_SCAN_ENABLED inválido');
 if(!['','true','false'].includes(target.TALVIA_GROQ_ENABLED||''))throw Error('TALVIA_GROQ_ENABLED inválido');
 if(!['','true','false'].includes(target.EXTERNAL_JOBS_ENABLED||''))throw Error('EXTERNAL_JOBS_ENABLED inválido');
 if(!['','true','false'].includes(target.EXTERNAL_ALERTS_ENABLED||''))throw Error('EXTERNAL_ALERTS_ENABLED inválido');
 return target;
}
// Upgrades always require closed registration. Opening is a separate operator action after validation.
export function requirePrivateRelease(env=process.env){if(env.OPEN_REGISTRATION==='true')throw Error('La compilación 1.0 requiere piloto privado hasta certificación comercial');}

export function requireReleaseAccess(env=process.env,{readKey}={}){
 if(!['','true','false'].includes(env.OPEN_REGISTRATION||''))throw Error('OPEN_REGISTRATION inválido');
 if(env.OPEN_REGISTRATION!=='true')return;
 if(env.ADMIN_MFA_REQUIRED!=='true')throw Error('Beta abierta requiere MFA administrativo');
 const ids=(env.ADMIN_IDS||'').split(',').map(s=>s.trim()).filter(Boolean);
 if(!ids.length||ids.some(id=>!/^[1-9]\d{0,15}$/.test(id)||!Number.isSafeInteger(Number(id))))throw Error('Beta abierta requiere administradores válidos');
 if(typeof readKey!=='function')throw Error('Beta abierta requiere verificar claves MFA');
 for(const id of new Set(ids)){const key=readKey(id);if(!Buffer.isBuffer(key)||key.length!==20)throw Error('Clave MFA inválida');}
 if(env.CV_ANALYSIS_ENABLED==='true'&&env.PDF_SCAN_ENABLED!=='true')throw Error('Beta abierta requiere escaneo PDF para CV');
 for(const k of ['AUTO_APPLY_ENABLED','VOICE_PRACTICE_ENABLED','VOICE_TTS_ENABLED','VOICE_COACH_ENABLED','VOICE_COACH_TTS_ENABLED','VOICE_LIVE_ENABLED'])if(env[k]!==undefined&&env[k]!==''&&env[k]!=='false')throw Error('Beta abierta requiere desactivar '+k);
}
