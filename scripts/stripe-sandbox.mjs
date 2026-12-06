import {lstatSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {homedir} from 'node:os';
import {openStripeSandbox} from '../stripe-sandbox.mjs';
try{
 const [action,plan,document,session,extra]=process.argv.slice(2);
 if(extra||!['create','check','expire'].includes(action)||action==='create'&&session||action!=='create'&&!session)throw Error('Uso inválido');
 const file=join(homedir(),'.config/talvia/stripe-test.key'),s=lstatSync(file);
 if(!s.isFile()||(s.mode&0o077)!==0||s.size>256)throw Error('Clave de prueba privada requerida');
 const adapter=openStripeSandbox({key:readFileSync(file,'utf8').trim()});
 const result=action==='create'?await adapter.create(plan,document):await adapter[action](session,plan,document);
 console.log(JSON.stringify(result,null,2));
}catch(e){console.error('FAIL: operación sandbox no completada; revisa argumentos, clave de prueba y conectividad. No se modificó la base TALVIA.');process.exitCode=1;}
