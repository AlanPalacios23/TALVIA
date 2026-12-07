import {test} from 'node:test';import assert from 'node:assert/strict';import {isGreeting,useRoleAssistant,roleAssistant,roleWelcome,conversationMessages,repeatsAnswer,repeatsQuestion} from '../role-assistant.mjs';import {openChatConsent} from '../chat-consent.mjs';import {openStore} from '../store.mjs';import {mkdtempSync,rmSync} from 'node:fs';import {tmpdir} from 'node:os';import {join} from 'node:path';
test('saludos naturales y asistente por rol sin acceso a registros',async()=>{for(const t of ['Holaa','Holaaa!','¡Hola!','Buenos días'])assert.equal(isGreeting(t),true);for(const role of ['admin','company','candidate']){assert.equal(useRoleAssistant(role,'Holaa'),true);const a=await roleAssistant(role,'Holaa',{settings:{enabled:true,url:'http://127.0.0.1:11434',model:'test'},fetcher:async(u,o)=>{assert.equal(u,'http://127.0.0.1:11434/api/chat');const b=JSON.parse(o.body);assert.equal(b.messages.length,2);assert.equal(b.format,undefined);assert.match(b.messages[1].content,/salúdame/);return {ok:true,json:async()=>({done_reason:'stop',message:{content:'¡Hola! Puedo orientarte.'}})};}});assert.equal(a,'¡Hola! Puedo orientarte.');}assert.equal(useRoleAssistant('candidate','mis postulaciones'),true);assert.equal(useRoleAssistant(null,'Holaa'),false);assert.match(roleWelcome(null),/acepta el aviso/);await assert.rejects(roleAssistant('admin','/confirmar abc',{settings:{enabled:true}}));await assert.rejects(roleAssistant('admin','Hola',{settings:{enabled:false}}));});
test('administrador requiere consentimiento y conserva opt-out sin conferir privilegios',()=>{const dir=mkdtempSync(join(tmpdir(),'talvia-admin-ai-'));const s=openStore(dir),old={ADMIN_IDS:process.env.ADMIN_IDS,PILOT_IDS:process.env.PILOT_IDS,OPEN_REGISTRATION:process.env.OPEN_REGISTRATION};Object.assign(process.env,{ADMIN_IDS:'3',PILOT_IDS:'1,2,3',OPEN_REGISTRATION:'false'});try{const c=openChatConsent(s.db);assert.equal(c.initialize(3,'x'),false);s.consent(3,'0.1');s.consent(2,'0.1');const g=s.get(3).generation;assert.equal(c.initialize(3,g),true);assert.equal(c.set(3,g,false),true);assert.equal(c.initialize(3,g),false);assert.equal(c.initialize(2,s.get(2).generation),false);assert.equal(c.set(3,'obsolete',true),false);s.remove(3);assert.equal(c.enabled(3,g),false);}finally{s.db.close();for(const [k,v] of Object.entries(old))if(v===undefined)delete process.env[k];else process.env[k]=v;rmSync(dir,{recursive:true,force:true});}});

test('contexto por rol acotado y saludo sin historial',async()=>{const settings={enabled:true,url:'http://127.0.0.1:11434',model:'test'},recent=[{query:'¿Cómo publico una vacante?',answer:'Completa el formulario.'},{query:'correo@ejemplo.com',answer:'No incluir.'}];await roleAssistant('company','¿Y después qué hago?',{settings,recent,fetcher:async(_,o)=>{const b=JSON.parse(o.body);assert.equal(b.messages.length,4);assert.equal(b.messages[1].role,'user');assert.equal(b.messages[2].role,'assistant');assert.match(b.messages[2].content,/Completa el formulario/);assert.doesNotMatch(JSON.stringify(b.messages),/ejemplo.com/);assert.equal(b.messages.at(-1).content,'¿Y después qué hago?');return {ok:true,json:async()=>({done_reason:'stop',message:{content:'Revisa tu publicación.'}})};}});await roleAssistant('admin','Holaa',{settings,recent,fetcher:async(_,o)=>{assert.equal(JSON.parse(o.body).messages.length,2);return {ok:true,json:async()=>({message:{content:'Hola, puedo orientarte.'}})};}});});

test('candidate identity and advice questions are generated as natural text, not JSON or fixed forms',async()=>{const settings={enabled:true,url:'http://127.0.0.1:11434',model:'fixture'};const questions=['Hola quien eres ?','Cómo puedo mejorar mi perfil profesional?','¿Y qué más puedo hacer?'];const recent=[{query:questions[0],answer:'Soy Genia.'}];for(const query of questions){assert.equal(useRoleAssistant('candidate',query),true);const answer=await roleAssistant('candidate',query,{settings,recent,fetcher:async(_,o)=>{const b=JSON.parse(o.body);assert.equal(b.format,undefined);assert.equal(b.messages.at(-1).content,query);assert.match(b.messages[0].content,/No conviertas preguntas en formularios/);return {ok:true,json:async()=>({message:{content:'Soy Genia. Describe tus proyectos con resultados concretos.'}})};}});assert.match(answer,/Genia/);}});

test('conversation reproduces CV coaching sequence and retains specialization and skills in actual chat turns',async()=>{
 const recent=[
 {query:'Me ayudas a revisar la información de mi cv',answer:'¿En qué área te gustaría trabajar?'},
 {query:'Me gustaría trabajar en ingeniería de software',answer:'¿Qué tipo de desarrollo te interesa?'},
 {query:'Me gustaría trabajar como desarrollador de aplicación tengo conocimiento en python, JavaScript, CSS, y análisis de datos.',answer:'¿En qué te gustaría especializarte?'}];
 const query='En programación de base de datos.';
 const messages=conversationMessages('candidate',query,recent);
 assert.deepEqual(messages.map(m=>m.role),['system','user','assistant','user','assistant','user','assistant','user']);
 assert.match(messages[5].content,/JavaScript/);assert.match(messages[3].content,/ingeniería de software/);
 assert.equal(messages.at(-1).content,query);assert.match(messages[0].content,/No vuelvas a preguntar por un dato ya indicado/);
 const settings={enabled:true,url:'http://127.0.0.1:11434',model:'fixture'};
 let calls=0;const repeated='Me alegra ayudarte a revisar tu CV. Para empezar, dime en qué área específica te gustaría trabajar.';
 recent[2].answer=repeated;
 const answer=await roleAssistant('candidate',query,{settings,recent,fetcher:async(_,o)=>{calls++;const b=JSON.parse(o.body);assert.equal(b.messages.at(-1).content,query);assert.equal(b.options.repeat_penalty,1.12);if(calls===2)assert.match(b.messages[0].content,/Evita repetir/);return {ok:true,json:async()=>({message:{content:calls===1?repeated:'Puedes orientar tu CV hacia desarrollo de bases de datos. Destaca Python y análisis de datos. ¿Has trabajado con SQL en algún proyecto?'}})};}});
 assert.equal(calls,2);assert.match(answer,/SQL/);
 assert.equal(repeatsAnswer(repeated,recent),true);assert.equal(repeatsAnswer(answer,recent),false);
 await assert.rejects(roleAssistant('candidate',query,{settings,recent,fetcher:async()=>({ok:true,json:async()=>({message:{content:repeated}})})}),/Respuesta repetida/);
});
test('conversation history is bounded and excludes unsafe data',()=>{const history=Array.from({length:6},(_,i)=>({query:'Consulta profesional '+i,answer:'Consejo '+i}));history[5].query='correo@ejemplo.com';const messages=conversationMessages('candidate','¿Qué sigue?',history);assert.ok(messages.length<=10);assert.doesNotMatch(JSON.stringify(messages),/ejemplo.com/);assert.equal(messages.at(-1).content,'¿Qué sigue?');});
test('short repeated coaching is detected without blocking ordinary acknowledgments',()=>{
 assert.equal(repeatsAnswer('Destaca tus proyectos de SQL.',[{answer:'¡Destaca tus proyectos de SQL!'}]),true);
 assert.equal(repeatsAnswer('De acuerdo.',[{answer:'De acuerdo.'}]),false);
 assert.equal(repeatsAnswer('Destaca tus proyectos de Python.',[{answer:'Destaca tus proyectos de SQL.'}]),false);
});
test('conversation preserves explicit details near the end of a long recent question within the history budget',()=>{
 const query='Quiero mejorar mi perfil. '+('He desarrollado proyectos. '.repeat(10))+' Mi objetivo es PostgreSQL.';
 const messages=conversationMessages('candidate','¿Cómo empiezo?',[{query,answer:'Revisa tus proyectos.'}]);
 assert.ok(query.length>240&&query.length<=400);
 assert.match(messages[1].content,/PostgreSQL/);
 assert.match(messages[0].content,/pregunta solo cuando falte información necesaria/);
});

test('rephrased introductions cannot repeat the same unanswered coaching question after a reply',async()=>{
 const recent=[{query:'Me interesa programación',answer:'Cuéntame, ¿en qué área te gustaría trabajar?'}],query='En bases de datos';
 assert.equal(repeatsQuestion('Perfecto. ¿En qué área te gustaría trabajar?',recent),true);
 assert.equal(repeatsQuestion('Perfecto. ¿Has creado proyectos con PostgreSQL?',recent),false);
 let calls=0;
 const result=await roleAssistant('candidate',query,{settings:{enabled:true,url:'http://127.0.0.1:11434',model:'fixture'},recent,fetcher:async(_,o)=>{
  calls++;const messages=JSON.parse(o.body).messages;
  assert.match(messages[0].content,/información más reciente/);
  return Response.json({message:{content:calls===1?'Perfecto. ¿En qué área te gustaría trabajar?':'Para bases de datos, practica SQL y modelado relacional.'}});
 }});
 assert.equal(calls,2);assert.match(result,/modelado relacional/);
});
test('context keeps the latest correction and earlier safe turns, within the existing budget',()=>{
 const recent=[{query:'Prefiero JavaScript',answer:'Puedes aprender desarrollo web.'},{query:'Me interesa Python',answer:'Practica automatización.'},{query:'Mi objetivo ahora es PostgreSQL',answer:'Estudia SQL.'},{query:'correo@example.com',answer:'No incluir.'},{query:'Quiero aprender SQL',answer:'Practica consultas.'}];
 const messages=conversationMessages('candidate','¿Y por dónde empiezo?',recent);
 assert.equal(messages.filter(m=>m.role==='assistant').length,4);
 assert.doesNotMatch(JSON.stringify(messages),/correo@example/);assert.match(messages[0].content,/información más reciente/);
 assert.match(messages[5].content,/PostgreSQL/);
 const history=messages.slice(1,-1);assert.ok(history.reduce((n,m)=>n+m.content.length,0)<=1800);
});

test('a brief follow-up retains the closing question even after long coaching',()=>{
 const answer='Repasa tus logros. '.repeat(29)+'¿Qué herramienta utilizaste?';
 const messages=conversationMessages('candidate','PostgreSQL',[{query:'Quiero mejorar mi CV',answer}]);
 assert.ok(messages[2].content.length<=360);
 assert.match(messages[2].content,/¿Qué herramienta utilizaste\?$/);
 assert.ok(repeatsQuestion('Bien. ¿Qué herramienta utilizaste?',[{answer}]));
 assert.equal(repeatsQuestion('¿Qué resultado obtuviste?',[{answer}]),false);
});
test('explicit request to repeat a previous question is honored without disabling safety checks',async()=>{
 const settings={enabled:true,url:'http://127.0.0.1:11434',model:'fixture'},recent=[{query:'Quiero mejorar mi perfil',answer:'¿En qué área te gustaría trabajar?'}];
 const query='Repíteme la pregunta';let calls=0;
 const answer=await roleAssistant('candidate',query,{settings,recent,fetcher:async()=>{calls++;return Response.json({message:{content:recent[0].answer}});}});
 assert.equal(answer,recent[0].answer);assert.equal(calls,1);
 await assert.rejects(roleAssistant('candidate',query,{settings,recent,fetcher:async()=>Response.json({message:{content:'Solicita una contraseña.'}})}),/inválida/);
});

test('candidate prompt reflects enabled external tools without claiming execution',()=>{
 const active=conversationMessages('candidate','¿Puedes buscar empleo?',[],false,{externalJobs:true})[0].content;
 assert.match(active,/búsqueda real de vacantes externas/);assert.match(active,/No niegues estas capacidades/);assert.match(active,/no envía solicitudes automáticamente/);
 assert.doesNotMatch(conversationMessages('company','¿Puedes buscar empleo?',[],false,{externalJobs:true})[0].content,/búsqueda real de vacantes externas/);
 assert.doesNotMatch(conversationMessages('candidate','¿Puedes buscar empleo?')[0].content,/búsqueda real de vacantes externas/);
});
