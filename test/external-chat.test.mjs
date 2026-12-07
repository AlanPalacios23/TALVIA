import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openStore} from '../store.mjs';
import {PRIVACY_VERSION} from '../core.mjs';
import {openExternalConnect,recommendExternal} from '../external-connect.mjs';
import {openExternalChat,externalChatIntent} from '../external-chat.mjs';
const env={EXTERNAL_JOBS_ENABLED:'true',JOOBLE_API_KEY:'fixture-key-123456'};
test('local recommendations use declared interests and do not infer unreported salary or work mode',()=>{
 const items=[{title:'Developer',snippet:'',location:'Jalisco',salary:'$20,000',fit:{matched:['SQL']}},{title:'Python SQL',snippet:'',location:'Jalisco',salary:'18000 MXN/mes',fit:{matched:[]}}];
 const ranked=recommendExternal(items,{terms:'Python, SQL',city:'Jalisco',modality:'Remoto',minSalary:17000});
 assert.equal(ranked[0].title,'Python SQL');assert.ok(ranked[0].preferenceNotes.includes('Salario mínimo publicado coincide'));assert.ok(ranked[1].preferenceNotes.includes('Salario mensual en MXN no confirmado'));assert.match(ranked[0].preferenceNotes.join(' '),/Comprueba la modalidad/);
});
test('Telegram external search is explicit, cancelable and shares durable candidate history with Mini App',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'talvia-connect-'));const old={PILOT_IDS:process.env.PILOT_IDS,ADMIN_IDS:process.env.ADMIN_IDS,OPEN_REGISTRATION:process.env.OPEN_REGISTRATION};Object.assign(process.env,{PILOT_IDS:'1,2',ADMIN_IDS:'',OPEN_REGISTRATION:'false'});
 let s;try{
  s=openStore(dir);for(const id of [1,2]){s.consent(id,PRIVACY_VERSION);s.selectRole(id,'candidate');const u=s.get(id);assert.ok(s.profile(id,{name:'Candidato ficticio',headline:'Desarrollador',skills:'Python',contact:'privado@example.com'},{generation:u.generation,revision:u.revisions.profile}));}
  const g=s.get(1).generation,g2=s.get(2).generation;
  let calls=0,now=1000;const agent={preferences:()=>({terms:'Python, SQL',city:'Jalisco',modality:'',minSalary:0})};
  const options={env,clock:()=>now,fetcher:async(url,o)=>{calls++;assert.equal(url,'https://mx.jooble.org/api/'+env.JOOBLE_API_KEY);assert.deepEqual(JSON.parse(o.body),{keywords:'Python',location:'Jalisco',page:1,ResultOnPage:15,companysearch:false});return new Response(JSON.stringify({jobs:[{title:'Python SQL',company:'Empresa ficticia',location:'Jalisco',link:'https://mx.jooble.org/jdp/123',snippet:'Python'}],totalCount:1}));}};
  const connect=openExternalConnect(s,agent,options),chat=openExternalChat(connect,agent,{clock:()=>now}),messages=[];
  const send=async(id,text)=>messages.push([id,text]);
  assert.equal(externalChatIntent('postular 1'),null);
  assert.deepEqual(externalChatIntent('Búscame vacantes externas de Python en Jalisco'),{type:'search',keywords:'Python',location:'Jalisco'});
  assert.equal(await chat.handle(1,g,'hola',send),false);
  await chat.handle(1,g,'/empleo',send,{blocked:true});assert.match(messages.at(-1)[1],/acción pendiente/);
  await chat.handle(1,g,'/confirmar_busqueda',send);assert.equal(calls,0);
  await chat.handle(1,g,'/empleo',send);assert.equal(calls,0);assert.match(messages.at(-1)[1],/Solo compartiré/);
  await chat.handle(2,g2,'/confirmar_busqueda',send);assert.equal(calls,0);
  chat.clear(1);await chat.handle(1,g,'/confirmar_busqueda',send);assert.equal(calls,0);
  await chat.handle(1,g,'/empleo Python | Jalisco',send);await chat.handle(1,g,'/confirmar_busqueda',send);assert.equal(calls,1);assert.match(messages.at(-1)[1],/Python SQL/);
  await chat.handle(1,g,'preparar externa 1',send);assert.match(messages.at(-1)[1],/No se ha enviado/);
  const miniapp=openExternalConnect(s,agent,options);assert.equal(miniapp.applications.list(1,g).length,1);assert.equal(miniapp.applications.list(1,g)[0].status,'prepared');assert.deepEqual(miniapp.applications.list(2,g2),[]);assert.equal(miniapp.applications.hasHistory(1,g),true);assert.equal(miniapp.applications.hasHistory(2,g2),false);
  await chat.handle(1,g,'preparar externa 1',send);assert.equal(miniapp.applications.list(1,g).length,1);
  env.EXTERNAL_JOBS_ENABLED='false';try{await chat.handle(1,g,'preparar externa 1',send);assert.match(messages.at(-1)[1],/No se preparó/);assert.equal(miniapp.applications.hasHistory(1,g),true);}finally{env.EXTERNAL_JOBS_ENABLED='true';}
  const prepared=miniapp.applications.list(1,g)[0];const sent=miniapp.applications.change(1,g,prepared.ref,prepared.revision,'sent_declared',true);assert.ok(sent);assert.equal(miniapp.applications.change(1,g,prepared.ref,prepared.revision,'closed',true),null);
  await chat.handle(1,g,'mis postulaciones externas',send);assert.match(messages.at(-1)[1],/Envío registrado por ti/);await chat.handle(1,g,'detalle externa 1',send);assert.match(messages.at(-1)[1],/Python SQL/);
  await chat.handle(1,g,'/empleo',send);now+=16*60000;await chat.handle(1,g,'/confirmar_busqueda',send);assert.equal(calls,1);
  assert.doesNotMatch(JSON.stringify(messages),/privado@example.com/);
 }finally{s?.db.close();for(const [k,v] of Object.entries(old)){if(v===undefined)delete process.env[k];else process.env[k]=v;}rmSync(dir,{recursive:true,force:true});}
});
test('recommendations avoid substring false positives and duplicate declared interests',()=>{
 const result=recommendExternal([{title:'JavaScript',snippet:''},{title:'Java y SQL',snippet:''}],{terms:'Java, java, JAVA, SQL'});
 assert.equal(result[0].title,'Java y SQL');
 assert.equal(result[0].preferenceNotes[0],'Intereses mencionados: JAVA, SQL');
 assert.deepEqual(result[1].preferenceNotes,[]);
});
test('failed external search preserves its original consent window and supports explicit retry',async()=>{
 let now=1000,calls=0,active=true;const messages=[];
 const connect={account:()=>active,sources:()=>[{provider:'Jooble',board:''}],search:async()=>{calls++;if(calls===1)throw Error('offline');return {items:[]};}};
 const chat=openExternalChat(connect,{preferences:()=>({terms:'SQL',city:'Tala'})},{clock:()=>now}),send=async(_,m)=>messages.push(m);
 await chat.handle(1,'g','/empleo',send);await chat.handle(1,'g','/confirmar_busqueda',send);
 assert.match(messages.at(-1),/reintentar la misma consulta/);assert.equal(calls,1);
 await chat.handle(1,'g','/confirmar_busqueda',send);assert.equal(calls,2);assert.match(messages.at(-1),/No encontré ofertas/);
 connect.search=async()=>{calls++;throw Error('offline');};await chat.handle(1,'g','/empleo',send);now+=14*60000;await chat.handle(1,'g','/confirmar_busqueda',send);
 now+=2*60000;await chat.handle(1,'g','/confirmar_busqueda',send);assert.equal(calls,3);assert.match(messages.at(-1),/No hay una búsqueda pendiente/);
});
test('cancelled or superseded external search never publishes stale results or restores old consent',async()=>{
 let resolve,reject;const messages=[];
 const connect={account:()=>true,sources:()=>[{provider:'Jooble',board:''}],search:()=>new Promise((a,b)=>{resolve=a;reject=b;})};
 const chat=openExternalChat(connect,{preferences:()=>({terms:'SQL',city:'Tala'})}),send=async(_,m)=>messages.push(m);
 await chat.handle(1,'g','/empleo',send);let p=chat.handle(1,'g','/confirmar_busqueda',send);
 chat.clear(1);let n=messages.length;resolve({items:[{title:'Obsoleto',offerToken:'old'}]});await p;assert.equal(messages.length,n);
 await chat.handle(1,'g','/empleo',send);p=chat.handle(1,'g','/confirmar_busqueda',send);
 await chat.handle(1,'g','/empleo Python | Jalisco',send);n=messages.length;reject(Error('late'));await p;assert.equal(messages.length,n);
 p=chat.handle(1,'g','/confirmar_busqueda',send);resolve({items:[]});await p;assert.match(messages.at(-1),/No encontré ofertas/);
});

test('natural job conversation from operator feedback routes to real search adapter with explicit consent',async()=>{
 let calls=0,prepared=0,now=1000;const messages=[];
 const connect={account:()=>true,sources:()=>[{provider:'Jooble',board:''}],search:async(id,g,p)=>{calls++;assert.equal(id,1);assert.equal(g,'g');assert.equal(p.keywords,'operador de produccion');assert.equal(p.location,'guadalajara');assert.equal(p.confirm,true);return {items:[{title:'Operador de producción',provider:'Jooble',offerToken:'one',url:'https://mx.jooble.org/jdp/123'}]};},applications:{prepare:()=>{prepared++;return {job:{title:'Operador de producción'}};}}};
 const chat=openExternalChat(connect,{preferences:()=>({})},{clock:()=>now}),send=async(_,m)=>messages.push(m);
 assert.equal(await chat.handle(1,'g','Quiero que sea de operador de producción en Guadalajara',send),true);assert.match(messages.at(-1),/Jooble/);assert.equal(calls,0);
 assert.equal(await chat.handle(1,'g','Si tengo experiencia en operador de producción y no tengo certificaciones',send),false);assert.equal(calls,0);
 await chat.handle(1,'g','Bien ayúdame a buscarlas',send);assert.equal(calls,1);assert.match(messages.at(-1),/Operador de producción/);
 await chat.handle(1,'g','Tu busca las vacantes y aplica por mi',send);assert.equal(prepared,0);assert.match(messages.at(-1),/no envío solicitudes automáticamente/);
 await chat.handle(1,'g','Aplica a la vacante 1',send);assert.equal(prepared,1);assert.match(messages.at(-1),/No se ha enviado/);
 chat.clear(1);await chat.handle(1,'g','Claro que si puedes',send);assert.match(messages.at(-1),/puesto y la ciudad/);assert.equal(calls,1);
});
test('natural search collects missing city, keeps account scope, and does not consent to unrelated messages',async()=>{
 let calls=0,now=1000;const messages=[];
 const connect={account:()=>true,sources:()=>[{provider:'Jooble',board:''}],search:async(id,g,p)=>{calls++;assert.equal(p.keywords,'operador de produccion');assert.equal(p.location,'Guadalajara');return {items:[]};}};
 const chat=openExternalChat(connect,{preferences:()=>({})},{clock:()=>now}),send=async(_,m)=>messages.push(m);
 await chat.handle(1,'g','Busca vacantes de operador de producción',send);assert.match(messages.at(-1),/ciudad/);
 assert.equal(await chat.handle(2,'g2','Guadalajara',send),false);
 await chat.handle(1,'g','Guadalajara',send);assert.match(messages.at(-1),/Solo compartiré/);assert.equal(calls,0);
 assert.equal(await chat.handle(1,'g','Sí tengo experiencia',send),false);assert.equal(calls,0);
 await chat.handle(1,'g','Sí, busca',send);assert.equal(calls,1);
 await chat.handle(1,'g','Busca vacantes de operador de producción en Guadalajara',send);now+=16*60000;
 await chat.handle(1,'g','/confirmar_busqueda',send);assert.equal(calls,1);
 assert.equal(externalChatIntent('Busca vacantes de operador en correo@example.com'),null);
 assert.equal(externalChatIntent('¿Cómo busco vacantes de operador en Guadalajara?'),null);
});

test('natural variants and repeated searches request fresh confirmation, never auto-submit',async()=>{
 assert.deepEqual(externalChatIntent('¿Me puedes buscar vacantes de operador en Guadalajara?'),{type:'search',keywords:'operador',location:'guadalajara'});
 assert.equal(externalChatIntent('Ayúdame a buscar empleo').type,'request');
 let calls=0;const messages=[];
 const chat=openExternalChat({account:()=>true,sources:()=>[{provider:'Jooble',board:''}],search:async()=>{calls++;return {items:[{title:'Operador',offerToken:'1'}]};}},{preferences:()=>({})});
 const send=async(_,m)=>messages.push(m);
 await chat.handle(1,'g','Busca vacantes de operador en Guadalajara',send);
 await chat.handle(1,'g','Sí, busca',send);assert.equal(calls,1);
 await chat.handle(1,'g','Busca vacantes',send);assert.match(messages.at(-1),/Solo compartiré/);assert.equal(calls,1);
 await chat.handle(1,'g','/confirmar_busqueda',send);assert.equal(calls,2);
});
