import {loadLocalEnv} from '../config.mjs';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {groqChat,groqSettings,createCloudConsent,conversationProvider} from '../groq-chat.mjs';
import {roleAssistant} from '../role-assistant.mjs';
const settings={enabled:true,key:'gsk_fixture_key_not_real_12345'},local={enabled:true,url:'http://127.0.0.1:11434',model:'fixture'};
const messages=[{role:'user',content:'CV ficticio'}];
const reply={choices:[{finish_reason:'stop',message:{role:'assistant',content:'Destaca tus proyectos de SQL.',reasoning:'no publicar'}}]};
test('Groq only uses fixed HTTPS endpoint, no redirects, bounded output and no reasoning disclosure',async()=>{assert.equal(groqSettings({}).enabled,false);assert.throws(()=>groqSettings({TALVIA_GROQ_ENABLED:'true'}));const result=await groqChat(messages,{settings,fetcher:async(url,o)=>{assert.equal(url,'https://api.groq.com/openai/v1/chat/completions');assert.equal(o.redirect,'error');assert.equal(o.headers.authorization,'Bearer '+settings.key);const body=JSON.parse(o.body);assert.equal(body.model,'openai/gpt-oss-20b');assert.equal(body.reasoning_effort,'low');assert.equal(body.max_completion_tokens,512);assert.deepEqual(body.messages,messages);return new Response(JSON.stringify(reply));}});assert.equal(result,'Destaca tus proyectos de SQL.');});
test('Groq consent requires notice, is generation and role scoped, revocable and expires',()=>{let now=0;const c=createCloudConsent({clock:()=>now,ttl:100});assert.equal(c.accept(1,'g:candidate'),false);c.notice(1,'g:candidate');assert.equal(c.enabled(1,'g:candidate'),false);assert.equal(c.accept(1,'g:candidate'),true);assert.equal(c.enabled(1,'g:admin'),false);assert.equal(c.enabled(2,'g:candidate'),false);now=101;assert.equal(c.enabled(1,'g:candidate'),false);c.notice(1,'g:candidate');c.accept(1,'g:candidate');c.clear(1);assert.equal(c.enabled(1,'g:candidate'),false);});
test('role chat uses cloud only when explicit; quota and outage fall back locally; invalid credentials fail closed',async()=>{for(const mode of ['local','groq','quota','outage','invalid']){const calls=[];const p=roleAssistant('candidate','Quiero aprender SQL',{settings:local,cloud:mode!=='local',cloudSettings:settings,fetcher:async(url)=>{calls.push(url);if(url.includes('api.groq.com')){if(mode==='quota')return new Response('',{status:429});if(mode==='outage')return new Response('',{status:503});if(mode==='invalid')return new Response('',{status:401});return new Response(JSON.stringify(reply));}return new Response(JSON.stringify({message:{content:'Consejo local.'}}));}});if(mode==='invalid'){await assert.rejects(p,/Groq rechazó/);assert.equal(calls.length,1);}else{assert.equal(await p,mode==='groq'?'Destaca tus proyectos de SQL.':'Consejo local.');assert.equal(calls.length,['quota','outage'].includes(mode)?2:1);if(mode==='local')assert.match(calls[0],/127.0.0.1/);}}});
test('aborted and incomplete cloud replies never fall back or publish',async()=>{const c=new AbortController();c.abort();await assert.rejects(roleAssistant('candidate','Quiero aprender SQL',{settings:local,cloud:true,cloudSettings:settings,signal:c.signal,fetcher:async()=>{throw Error('aborted');}}));let calls=0;await assert.rejects(roleAssistant('candidate','Quiero aprender SQL',{settings:local,cloud:true,cloudSettings:settings,fetcher:async()=>{calls++;return new Response(JSON.stringify({choices:[{finish_reason:'length',message:{role:'assistant',content:'Incompleta'}}]}));}}),/incompleta/);assert.equal(calls,1);});

test('private env loads Groq configuration, replaces stale PM2 values and removes absent credentials',()=>{
 const dir=mkdtempSync(join(tmpdir(),'talvia-groq-env-')),file=join(dir,'.env'),env={GROQ_API_KEY:'gsk_stale_not_real_123456',TALVIA_GROQ_ENABLED:'false'};
 try{writeFileSync(file,'TALVIA_GROQ_ENABLED=true\nGROQ_API_KEY='+settings.key+'\n',{mode:0o600});loadLocalEnv(file,env);assert.deepEqual(groqSettings(env),settings);
 writeFileSync(file,'AI_ENABLED=true\n',{mode:0o600});loadLocalEnv(file,env);assert.equal(env.GROQ_API_KEY,undefined);assert.equal(groqSettings(env).enabled,false);
 writeFileSync(file,'TALVIA_GROQ_ENABLED=yes\n',{mode:0o600});assert.throws(()=>loadLocalEnv(file,env),/TALVIA_GROQ_ENABLED inválido/);
 }finally{rmSync(dir,{recursive:true,force:true});}
});

test('Groq retries overlong or filtered answers safely, then accepts concise answer',async()=>{
 for(const bad of ['a'.repeat(651),'Solicita una contraseña.']){
  let calls=0;
  const answer=await roleAssistant('candidate','Quiero aprender SQL',{settings:local,cloud:true,cloudOnly:true,cloudSettings:settings,fetcher:async(url,o)=>{assert.match(url,/api.groq.com/);calls++;const b=JSON.parse(o.body);assert.match(b.messages[0].content,/450 caracteres/);if(calls===2)assert.match(b.messages[0].content,/menos de 300 caracteres/);return new Response(JSON.stringify({choices:[{finish_reason:'stop',message:{role:'assistant',content:calls===1?bad:'Practica consultas SQL con una base ficticia.'}}]}));}});
  assert.equal(calls,2);assert.equal(answer,'Practica consultas SQL con una base ficticia.');
 }
});
test('cloud-only diagnostics never silently use local fallback and invalid output remains blocked',async()=>{
 let calls=0;await assert.rejects(roleAssistant('candidate','Quiero aprender SQL',{settings:local,cloud:true,cloudOnly:true,cloudSettings:settings,fetcher:async()=>{calls++;return new Response('',{status:429});}}),/Groq temporalmente/);assert.equal(calls,1);
 calls=0;await assert.rejects(roleAssistant('candidate','Quiero aprender SQL',{settings:local,cloud:true,cloudOnly:true,cloudSettings:settings,fetcher:async()=>{calls++;return new Response(JSON.stringify({choices:[{finish_reason:'stop',message:{role:'assistant',content:'Solicita una contraseña.'}}]}));}}),/bloqueada por filtro/);assert.equal(calls,2);
});

test('Groq-only routing requests independent consent without enabling Ollama',()=>{
 const env={AI_ENABLED:'false',TALVIA_GROQ_ENABLED:'true'};
 assert.equal(conversationProvider(env,false),'consent');
 assert.equal(conversationProvider(env,true),'groq');
 assert.equal(conversationProvider({AI_ENABLED:'true'},false),'ollama');
 assert.equal(conversationProvider({},true),'off');
});
test('cloud conversation works with Ollama disabled and never contacts local motor on quota failure',async()=>{
 const options={settings:{...local,enabled:false},cloud:true,cloudSettings:settings};
 let calls=0;
 assert.equal(await roleAssistant('candidate','Quiero aprender SQL',{...options,fetcher:async(url)=>{assert.match(url,/api.groq.com/);calls++;return new Response(JSON.stringify(reply));}}),'Destaca tus proyectos de SQL.');
 await assert.rejects(roleAssistant('candidate','Quiero aprender SQL',{...options,fetcher:async(url)=>{assert.match(url,/api.groq.com/);calls++;return new Response('',{status:429});}}),/Groq temporalmente/);
 assert.equal(calls,2);
 await assert.rejects(roleAssistant('candidate','Quiero aprender SQL',{settings:options.settings,fetcher:async()=>{assert.fail('local engine must not be called');}}),/Consulta no disponible/);
});
test('network interruption during a cloud response is unavailable, but malformed JSON is not retried as an outage',async()=>{
 const interrupted=()=>new Response(new ReadableStream({start(c){c.error(new TypeError('network interrupted'));}}));
 await assert.rejects(groqChat(messages,{settings,fetcher:async()=>interrupted()}),/Groq temporalmente/);
 await assert.rejects(groqChat(messages,{settings,fetcher:async()=>new Response('{invalid')}),SyntaxError);
 await assert.rejects(groqChat(messages,{settings,fetcher:async()=>new Response(Uint8Array.of(255))}),TypeError);
 const controller=new AbortController();controller.abort();
 await assert.rejects(groqChat(messages,{settings,signal:controller.signal,fetcher:async()=>interrupted()}),{name:'AbortError'});
});
test('cloud inference never dispatches a request already cancelled by its owner',async()=>{
 const c=new AbortController();c.abort();let calls=0;
 await assert.rejects(groqChat(messages,{settings,signal:c.signal,fetcher:async()=>{calls++;return new Response(JSON.stringify(reply));}}),{name:'AbortError'});
 assert.equal(calls,0);
});
test('explicit requests for examples allow a more detailed but bounded cloud response',async()=>{
 const answer=await roleAssistant('candidate','Explícame paso a paso con un ejemplo',{settings:local,cloud:true,cloudOnly:true,cloudSettings:settings,fetcher:async(_,o)=>{assert.match(JSON.parse(o.body).messages[0].content,/máximo 600 caracteres/);return new Response(JSON.stringify(reply));}});
 assert.equal(answer,'Destaca tus proyectos de SQL.');
});
test('cancelled provider response is discarded even when transport resolves with HTTP error',async()=>{
 const c=new AbortController();await assert.rejects(groqChat(messages,{settings,signal:c.signal,fetcher:async()=>{c.abort();return new Response('',{status:429});}}),{name:'AbortError'});
});

test('enabled Connect rejects the exact misleading refusal and gives a truthful fallback after retry',async()=>{
 const {capabilityMismatch}=await import('../role-assistant.mjs');
 assert.equal(capabilityMismatch('candidate','Lo siento, pero no puedo buscar ni aplicar vacantes por ti.',{externalJobs:true}),true);
 assert.equal(capabilityMismatch('candidate','No puedo realizar búsquedas ni enviar solicitudes de empleo por ti.',{externalJobs:true}),true);
 assert.equal(capabilityMismatch('candidate','Puedo buscar ofertas, pero no puedo enviar solicitudes automáticamente.',{externalJobs:true}),false);
 assert.equal(capabilityMismatch('candidate','No puedo buscar vacantes ahora.',{externalJobs:false}),false);
 assert.equal(capabilityMismatch('candidate','Ya envié tu CV a la empresa.',{externalJobs:true}),true);
 assert.equal(capabilityMismatch('candidate','Encontré 12 vacantes.',{externalJobs:true}),true);
 let calls=0;
 const answer=await roleAssistant('candidate','¿Me ayudas a encontrar empleo?',{settings:{...local,enabled:false},cloud:true,cloudOnly:true,cloudSettings:settings,externalJobs:true,fetcher:async()=>{calls++;return Response.json({choices:[{finish_reason:'stop',message:{role:'assistant',content:'Lo siento, pero no puedo buscar ni aplicar vacantes por ti.'}}]});}});
 assert.equal(calls,2);assert.match(answer,/Puedo buscar vacantes reales/);assert.doesNotMatch(answer,/no puedo buscar/);
});
