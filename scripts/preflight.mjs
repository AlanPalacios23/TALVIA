import {requirePdfScan,pdfScanEnabled} from '../pdf-scan.mjs';
import {mfaRequired,readAdminKey} from '../admin-mfa.mjs';
import {statSync,accessSync,constants} from 'node:fs';
import net from 'node:net';
import {appUrl} from '../config.mjs';
import {preflightVoice} from '../voice-preflight.mjs';
import {aiSettings,listModels} from '../ai.mjs';
import {groqSettings} from '../groq-chat.mjs';
import {DatabaseSync} from 'node:sqlite';
import {spawnSync} from 'node:child_process';
function assert(v,msg){if(!v)throw new Error(msg);console.log('PASS:',msg);}
async function telegram(method,token){try{const r=await fetch('https://api.telegram.org/bot'+token+'/'+method,{signal:AbortSignal.timeout(12000)});const j=await r.json();if(!r.ok||!j.ok)throw Error();return j.result;}catch{throw Error('Telegram no confirmó '+method+'; comprueba token y conectividad');}}
try{
 const [major,minor,patch]=process.versions.node.split('.').map(Number);
 assert(major>22||(major===22&&(minor>13||minor===13&&patch>=0)),'Node >= 22.13');
 assert((statSync('.env').mode&0o077)===0,'.env privado (chmod 600)');
 const token=process.env.BOT_TOKEN||'';
 assert(/^\d+:[A-Za-z0-9_-]+$/.test(token),'Formato de token válido');
 appUrl(process.env.APP_URL);console.log('PASS: APP_URL oficial de TALVIA');
 const port=Number(process.env.PORT||18220);
 assert(Number.isInteger(port)&&port>1023&&port<65536,'Puerto válido');
 for(const key of ['PILOT_IDS','ADMIN_IDS'])assert((process.env[key]||'').split(',').every(x=>!x.trim()||/^[1-9]\d*$/.test(x.trim())),key+' contiene solo IDs numéricos');
 assert(['true','false',''].includes(process.env.AI_ENABLED||''),'Bandera IA válida');if(process.env.AI_ENABLED==='true'){const settings=aiSettings();assert((await listModels(settings)).includes(settings.model),'Modelo Ollama local disponible');}else console.log('PASS: motor Ollama deshabilitado');
 const cloud=groqSettings();console.log('PASS: configuración GroqCloud '+(cloud.enabled?'habilitada; conectividad requiere ai:check -- --groq':'deshabilitada'));
 if(mfaRequired()){const ids=(process.env.ADMIN_IDS||'').split(',').map(x=>x.trim()).filter(Boolean);if(!ids.length)throw Error('Sin administradores MFA');for(const id of ids)readAdminKey(id);console.log('PASS: claves MFA locales disponibles');}
 if(process.env.CV_ANALYSIS_ENABLED==='true'&&!pdfScanEnabled())throw Error('El análisis de CV requiere escáner PDF');
 if(pdfScanEnabled()){await requirePdfScan(Buffer.from('%PDF-1.4\n%%EOF\n'));console.log('PASS: escáner PDF local responde');}
 const voice=await preflightVoice();console.log('PASS: configuración de voz coherente; STT '+(voice.stt?'habilitado':'deshabilitado')+', TTS '+(voice.tts?'habilitado':'deshabilitado')+', Live '+(voice.live?'habilitado':'deshabilitado'));
 const db=new DatabaseSync(':memory:');db.close();console.log('PASS: SQLite disponible');
 const pm2=spawnSync('pm2',['--version'],{stdio:'ignore',timeout:10000});assert(pm2.status===0,'PM2 disponible');
 await new Promise((resolve,reject)=>{const s=net.createServer();s.once('error',()=>reject(Error('Puerto ocupado; no detengas servicios ajenos')));s.listen(port,'127.0.0.1',()=>s.close(resolve));});console.log('PASS: Puerto local disponible');
 const me=await telegram('getMe',token);
 assert(me.is_bot&&me.username?.toLowerCase()===(process.env.EXPECTED_BOT_USERNAME||'TalviaMXBot').toLowerCase(),'Identidad del bot confirmada');
 const hook=await telegram('getWebhookInfo',token);assert(!hook.url,'Sin webhook previo (modo polling)');
 console.log('Preflight aprobado. No se han iniciado servicios.');
}catch(e){console.error('FAIL:', e instanceof TypeError?'Configuración inválida':e.message);process.exitCode=1;}
