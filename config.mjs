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
// 1.0 code candidate: commercial public access remains deliberately unavailable in this build.
export function requirePrivateRelease(env=process.env){if(env.OPEN_REGISTRATION==='true')throw Error('La compilación 1.0 requiere piloto privado hasta certificación comercial');}
