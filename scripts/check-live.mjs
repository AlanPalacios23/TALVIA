import assert from 'node:assert/strict';
import {appUrl} from '../config.mjs';
try{
 const url=appUrl(process.env.APP_URL);
 const token=process.env.BOT_TOKEN;
 const r=await fetch(url+'/health',{signal:AbortSignal.timeout(15000)});assert.equal(r.status,200);const h=await r.json();assert.equal(h.version,'0.1.4');assert.equal(h.ok,true);console.log('PASS: HTTPS público');
 const j=await (await fetch('https://api.telegram.org/bot'+token+'/getChatMenuButton',{signal:AbortSignal.timeout(12000)})).json();assert.equal(j.ok,true);assert.equal(appUrl(j.result?.web_app?.url),url);console.log('PASS: menú de Telegram coincide con APP_URL');
}catch{console.error('FAIL: dominio público o menú Telegram no coincide; no se muestran credenciales');process.exitCode=1;}
