import {test} from 'node:test';
import assert from 'node:assert/strict';
import {shouldInterpretJob,validateJobProposal,interpretJobRequest} from '../job-conversation.mjs';
import {openExternalChat} from '../external-chat.mjs';
const recent=[{query:'Busco trabajo de operador de producción',answer:'¿En qué ciudad?'},{query:'En Guadalajara',answer:'Puedo buscar.'}];
const text='¿Te encargas de encontrarlas tú?';
test('semantic routing extracts only user-declared job and city, never permission or personal data',()=>{
 assert.equal(shouldInterpretJob(text,recent),true);
 assert.equal(shouldInterpretJob('Hola',[]),false);
 assert.deepEqual(validateJobProposal({intent:'search',keywords:'operador de producción',location:'Guadalajara'},text,recent),{keywords:'operador de producción',location:'Guadalajara'});
 for(const bad of [{intent:'search',keywords:'ingeniero',location:'Guadalajara'},{intent:'search',keywords:'operador',location:'Tala'},{intent:'confirm',keywords:'operador',location:'Guadalajara'},{intent:'search',keywords:'operador',location:'Guadalajara',confirm:true},{intent:'search',keywords:'operador',location:123}])assert.equal(validateJobProposal(bad,text,recent),null);
 assert.equal(validateJobProposal({intent:'search',keywords:'operador',location:'correo@example.com'},'Busco operador en correo@example.com'),null);
 assert.equal(validateJobProposal({intent:'search',keywords:'SQL',location:''},'Busco NoSQL'),null);
});
test('semantic classifier uses bounded authorized cloud transport and never sends assistant replies',async()=>{
 const settings={enabled:true,key:'gsk_fixture_key_not_real_12345'};
 const result=await interpretJobRequest(text,{recent,settings,fetcher:async(url,o)=>{
  assert.match(url,/api.groq.com/);const b=JSON.parse(o.body);assert.equal(b.messages.length,2);assert.doesNotMatch(JSON.stringify(b.messages),/Puedo buscar\./);
  return Response.json({choices:[{finish_reason:'stop',message:{role:'assistant',content:JSON.stringify({intent:'search',keywords:'operador de producción',location:'Guadalajara'})}}]});
 }});
 assert.equal(result.location,'Guadalajara');
 const invalid=await interpretJobRequest(text,{recent,settings,fetcher:async()=>Response.json({choices:[{finish_reason:'stop',message:{role:'assistant',content:'{"intent":"search","keywords":"operador","location":"Madrid"}'}}]})});
 assert.equal(invalid,null);
 const c=new AbortController();c.abort();await assert.rejects(interpretJobRequest(text,{recent,settings,signal:c.signal,fetcher:async()=>assert.fail('cancelled request')}),{name:'AbortError'});
});
test('semantic proposals only preview, require explicit confirmation and cannot bypass pending workflows',async()=>{
 let calls=0;const messages=[];
 const chat=openExternalChat({account:()=>true,sources:()=>[{provider:'Jooble',board:''}],search:async(_,g,p)=>{calls++;assert.equal(g,'g');assert.equal(p.location,'Guadalajara');return {items:[]};}},{preferences:()=>({})});
 const send=async(_,m)=>messages.push(m),proposal={keywords:'operador',location:'Guadalajara'};
 await chat.propose(1,'g',proposal,send,{blocked:true});assert.match(messages.at(-1),/acción pendiente/);
 await chat.propose(1,'g',proposal,send);assert.match(messages.at(-1),/Solo compartiré/);assert.equal(calls,0);
 await chat.handle(1,'g','Claro que sí puedes',send);assert.equal(calls,0);
 await chat.handle(1,'g','Sí, busca',send);assert.equal(calls,1);
});
test('local multi-turn collection accepts job and city independently and corrections require new consent',async()=>{
 let calls=0;const messages=[];
 const chat=openExternalChat({account:()=>true,sources:()=>[{provider:'Jooble',board:''}],search:async(_,g,p)=>{calls++;assert.equal(p.location,'Tala');assert.equal(p.keywords,'operador de producción');return {items:[]};}},{preferences:()=>({})});
 const send=async(_,m)=>messages.push(m);
 await chat.handle(1,'g','Ayúdame a buscar empleo',send);
 await chat.handle(1,'g','En Guadalajara',send);assert.match(messages.at(-1),/Qué puesto/);
 await chat.handle(1,'g','operador de producción',send);assert.match(messages.at(-1),/Guadalajara/);
 await chat.handle(1,'g','Mejor en Tala',send);assert.match(messages.at(-1),/Tala/);assert.equal(calls,0);
 await chat.handle(1,'g','Sí, busca',send);assert.equal(calls,1);
});

test('candidate asks about actual search results without another provider call or invented salary',async()=>{
 let calls=0;const messages=[];
 const chat=openExternalChat({account:()=>true,sources:()=>[{provider:'Jooble',board:''}],search:async()=>{calls++;return {items:[{title:'Operador A',offerToken:'a',provider:'Jooble',snippet:'Turno diurno',url:'https://mx.jooble.org/jdp/1'},{title:'Operador B',offerToken:'b',provider:'Jooble',salary:'12000 MXN',fit:{matched:['Montaje']},url:'https://mx.jooble.org/jdp/2'}]};}},{preferences:()=>({})});
 const send=async(_,m)=>messages.push(m);
 await chat.handle(1,'g','Busca vacantes de operador en Guadalajara',send);
 await chat.handle(1,'g','Sí, busca',send);assert.equal(calls,1);
 await chat.handle(1,'g','¿Cuál me recomiendas?',send);assert.match(messages.at(-1),/oferta 2: Operador B/);assert.match(messages.at(-1),/Montaje/);
 await chat.handle(1,'g','¿Cuánto paga la primera?',send);assert.match(messages.at(-1),/Salario no publicado/);
 await chat.handle(1,'g','Dame los requisitos de la vacante 2',send);assert.match(messages.at(-1),/12000 MXN/);
 assert.equal(await chat.handle(2,'g2','¿Cuál me recomiendas?',send),false);
 assert.equal(calls,1);
});

test('conversation changes source using configured boards and a new consent without repeating the query',async()=>{
 const calls=[],messages=[];
 const sources=[{provider:'Jooble',board:''},{provider:'Greenhouse',board:'clara'},{provider:'Greenhouse',board:'techholding'},{provider:'Lever',board:'coupa'}];
 const chat=openExternalChat({account:()=>true,sources:()=>sources,search:async(_,g,p)=>{calls.push(p);return {items:[]};}},{preferences:()=>({})});
 const send=async(_,m)=>messages.push(m);
 await chat.handle(1,'g','Busca vacantes de operador en Guadalajara',send);
 await chat.handle(1,'g','Sí, busca',send);assert.equal(calls.length,1);
 await chat.handle(1,'g','Ahora en Greenhouse',send);assert.match(messages.at(-1),/clara, techholding/);
 await chat.handle(1,'g','clara',send);assert.match(messages.at(-1),/Greenhouse · clara/);assert.equal(calls.length,1);
 await chat.handle(1,'g','Sí, busca',send);assert.equal(calls.length,2);assert.equal(calls[1].provider,'Greenhouse');assert.equal(calls[1].board,'clara');assert.equal(calls[1].keywords,'operador');assert.equal(calls[1].location,'guadalajara');
 await chat.handle(1,'g','Mejor en Tala',send);assert.match(messages.at(-1),/Greenhouse · clara/);
 await chat.handle(1,'g','Sí, busca',send);assert.equal(calls[2].board,'clara');assert.equal(calls[2].location,'Tala');
 await chat.handle(1,'g','Busca en Lever',send);assert.match(messages.at(-1),/Lever · coupa/);assert.equal(calls.length,3);
});

test('explicit multisource search is confirmed, bounded, deduplicated and tolerates partial outages',async()=>{
 const sources=[{provider:'Jooble',board:''},{provider:'Greenhouse',board:'clara'},{provider:'Lever',board:'coupa'}],calls=[],messages=[];
 const chat=openExternalChat({account:()=>true,sources:()=>sources,search:async(_,g,p)=>{
  calls.push(p);if(p.provider==='Greenhouse')throw Error('offline');
  return {items:[{title:p.provider+' A',offerToken:p.provider+'1',url:'https://example.invalid/same'},{title:p.provider+' B',offerToken:p.provider+'2',url:'https://example.invalid/'+p.provider}]};
 }},{preferences:()=>({})});
 const send=async(_,m)=>messages.push(m);
 await chat.handle(1,'g','Busca vacantes de operador en Guadalajara',send);
 await chat.handle(1,'g','Busca en todas las fuentes',send);assert.equal(calls.length,0);assert.match(messages.at(-1),/Jooble, Greenhouse · clara, Lever · coupa/);
 await chat.handle(1,'g','Sí, busca',send);assert.equal(calls.length,3);assert.ok(calls.every(p=>p.confirm&&p.keywords==='operador'));
 assert.match(messages.at(-2),/Consulté 2 de 3 fuentes/);assert.match(messages.at(-2),/No disponibles: Greenhouse/);
 assert.match(messages.at(-1),/Lever B/);assert.equal(messages.at(-1).match(/https:\/\/example.invalid\/same/g).length,1);
});
test('cancelled batch stops additional source calls and does not publish results',async()=>{
 let resolve;const calls=[],messages=[];
 const chat=openExternalChat({account:()=>true,sources:()=>[{provider:'Jooble',board:''},{provider:'Lever',board:'coupa'}],search:async(_,g,p)=>{calls.push(p);return new Promise(r=>{resolve=r;});}},{preferences:()=>({})});
 const send=async(_,m)=>messages.push(m);
 await chat.handle(1,'g','Busca vacantes de operador en Guadalajara',send);await chat.handle(1,'g','Busca en todas las fuentes',send);
 const pending=chat.handle(1,'g','Sí, busca',send);chat.clear(1);const n=messages.length;resolve({items:[]});await pending;assert.equal(calls.length,1);assert.equal(messages.length,n);
});

test('deferred Telegram search releases the message handler and cancellation stops later results',async()=>{
 let resolve;const messages=[],calls=[];
 const chat=openExternalChat({account:()=>true,sources:()=>[{provider:'Jooble',board:''}],search:async(_,g,p)=>{calls.push(p);return new Promise(r=>{resolve=r;});}},{preferences:()=>({})});
 const send=async(_,m)=>messages.push(m);
 await chat.handle(1,'g','Busca vacantes de operador en Guadalajara',send);
 assert.equal(await chat.handle(1,'g','Sí, busca',send,{defer:true}),true);assert.equal(calls.length,1);
 await chat.handle(1,'g','Sí, busca',send,{defer:true});assert.match(messages.at(-1),/búsqueda en curso/);
 chat.clear(1);const n=messages.length;resolve({items:[{title:'No publicar',offerToken:'x'}]});
 await new Promise(r=>setImmediate(r));assert.equal(messages.length,n);
});

test('deferred provider work is bounded across users even after cancellation',async()=>{
 const pending=[],messages=[],calls=[];
 const chat=openExternalChat({account:()=>true,sources:()=>[{provider:'Jooble',board:''}],search:async(id)=>{calls.push(id);return new Promise(r=>pending.push(r));}},{preferences:()=>({})});
 const send=async(_,m)=>messages.push(m);
 for(let id=1;id<=4;id++){await chat.handle(id,'g','Busca vacantes de operador en Guadalajara',send);await chat.handle(id,'g','Sí, busca',send,{defer:true});}
 assert.deepEqual(calls,[1,2,3]);assert.match(messages.at(-1),/búsquedas en curso/);
 chat.clear(1);await chat.handle(4,'g','Sí, busca',send,{defer:true});assert.equal(calls.length,3);
 pending[0]({items:[]});await new Promise(r=>setImmediate(r));
 await chat.handle(4,'g','Sí, busca',send,{defer:true});assert.equal(calls.length,4);
 pending.slice(1).forEach(r=>r({items:[]}));await new Promise(r=>setImmediate(r));
});

test('saved employment goal resumes after a fresh chat without using old consent or transient criteria',async()=>{
 const calls=[],messages=[],prefs={terms:'Operador,Montaje',city:'Tala'};
 const connect={account:()=>true,sources:()=>[{provider:'Jooble',board:''}],search:async(_,g,p)=>{calls.push(p);return {items:[]};}};
 const send=async(_,m)=>messages.push(m),chat=openExternalChat(connect,{preferences:()=>prefs});
 await chat.handle(1,'g','Busca vacantes de ingeniero en Guadalajara',send);
 await chat.handle(1,'g','Busca con mis preferencias',send);assert.match(messages.at(-1),/preferencias guardadas/);assert.match(messages.at(-1),/Operador — Tala/);assert.equal(calls.length,0);
 const restarted=openExternalChat(connect,{preferences:()=>prefs});await restarted.handle(1,'g','Sí, busca',send);assert.equal(calls.length,0);
 await restarted.handle(1,'g','Busca con mis preferencias',send);assert.equal(calls.length,0);
 await restarted.handle(1,'g','Sí, busca',send);assert.equal(calls[0].location,'Tala');assert.equal(calls[0].keywords,'Operador');
});

test('ambiguous references ask for clarification, focused follow-ups use actual results and comparisons never invent salary or prepare drafts',async()=>{
 let prepared=0,calls=0;const messages=[];
 const chat=openExternalChat({account:()=>true,sources:()=>[{provider:'Jooble',board:''}],applications:{prepare(){prepared++;}},search:async()=>{calls++;return {items:[{title:'Operador A',offerToken:'a',salary:'12000 MXN',url:'https://example.invalid/a'},{title:'Operador B',offerToken:'b',url:'https://example.invalid/b'}]};}},{preferences:()=>({})});
 const send=async(_,m)=>messages.push(m);
 await chat.handle(1,'g','Busca vacantes de operador en Guadalajara',send);await chat.handle(1,'g','Sí, busca',send);
 await chat.handle(1,'g','Cuánto paga esa',send);assert.match(messages.at(-1),/A cuál oferta/);
 await chat.handle(1,'g','Me interesa la segunda',send);assert.match(messages.at(-1),/Operador B/);
 await chat.handle(1,'g','Cuánto paga',send);assert.match(messages.at(-1),/Salario no publicado/);
 await chat.handle(1,'g','Prepara esa candidatura',send);assert.match(messages.at(-1),/preparar externa 2/);assert.equal(prepared,0);
 await chat.handle(1,'g','Compara la primera con la segunda',send);assert.match(messages.at(-1),/12000 MXN/);assert.match(messages.at(-1),/no publicado/);assert.equal(calls,1);
 await chat.handle(1,'g','Busca vacantes de ingeniero en Tala',send);assert.equal(await chat.handle(1,'g','Cuánto paga esa',send),false);
});
