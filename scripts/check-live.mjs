import {revision,matchesRelease} from '../release.mjs';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {appUrl} from '../config.mjs';
import {botHealth} from '../observability.mjs';
let stage='configuración';
try{
 const url=appUrl(process.env.APP_URL);
 const token=process.env.BOT_TOKEN;
 stage='HTTPS público';const r=await fetch(url+'/health',{signal:AbortSignal.timeout(15000)});assert.equal(r.status,200);const h=await r.json();assert.ok(matchesRelease(h));assert.equal(h.ok,true);console.log('PASS: HTTPS público');
 stage='recursos públicos de Mini App';for(const [path,name] of [['/','index.html'],['/app.js','app.js'],['/style.css','style.css']]){const asset=await fetch(url+path,{signal:AbortSignal.timeout(15000),redirect:'error',cache:'no-store'});assert.equal(asset.status,200);assert.ok(Buffer.from(await asset.arrayBuffer()).equals(await readFile(new URL('../public/'+name,import.meta.url))));}console.log('PASS: recursos públicos coinciden con la revisión local');
 stage='menú de Telegram';const j=await (await fetch('https://api.telegram.org/bot'+token+'/getChatMenuButton',{signal:AbortSignal.timeout(12000)})).json();assert.equal(j.ok,true);assert.equal(appUrl(j.result?.web_app?.url),url);console.log('PASS: menú de Telegram coincide con APP_URL');
 stage='latido reciente del bot';assert.equal(botHealth(process.env.DATA_DIR||'./data',Date.now(),revision).online,true);console.log('PASS: latido reciente del bot');
}catch{console.error('FAIL: '+stage+'; no se muestran credenciales');process.exitCode=1;}
