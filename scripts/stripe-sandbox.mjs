import {lstatSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {homedir} from 'node:os';
import {openStripeSandbox} from '../stripe-sandbox.mjs';
try{
 const [action,plan,document,session,eventFile,signatureFile,...extra]=process.argv.slice(2);
 const verify=action==='verify-event';
 if(extra.length||!['create','check','expire','verify-event'].includes(action)||action==='create'&&session||action!=='create'&&!session||verify&&(!eventFile||!signatureFile)||!verify&&(eventFile||signatureFile))throw Error('Uso inválido');
 function privateFile(path,max){const s=lstatSync(path);if(!s.isFile()||(s.mode&0o077)!==0||s.size>max)throw Error('Archivo privado requerido');return readFileSync(path);}
 const file=join(homedir(),'.config/talvia/stripe-test.key'),s=lstatSync(file);
 if(!s.isFile()||(s.mode&0o077)!==0||s.size>256)throw Error('Clave de prueba privada requerida');
 const adapter=openStripeSandbox({key:readFileSync(file,'utf8').trim()});
 const result=verify?await adapter.verifyEvent(session,plan,document,privateFile(eventFile,128*1024),privateFile(signatureFile,4096).toString('utf8').trim(),privateFile(join(homedir(),'.config/talvia/stripe-test-webhook.key'),256).toString('utf8').trim()):action==='create'?await adapter.create(plan,document):await adapter[action](session,plan,document);
 console.log(JSON.stringify(result,null,2));
}catch(e){console.error('FAIL: operación sandbox no completada; revisa argumentos, clave de prueba y conectividad. No se modificó la base de Genia.');process.exitCode=1;}
