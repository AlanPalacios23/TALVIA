import test from 'node:test';
import assert from 'node:assert/strict';
import {readModelJson,modelContent} from '../model-response.mjs';
import {assist,listModels} from '../ai.mjs';
import {classifyRequest} from '../conversation-ai.mjs';
import {roleAssistant} from '../role-assistant.mjs';
import {coachVoice} from '../voice-coach.mjs';
import {suggestCv} from '../cv-analysis.mjs';
import {practiceQuestions} from '../voice-practice.mjs';
const settings={enabled:true,url:'http://127.0.0.1:11434',model:'fixture'};
const frame=content=>({done:true,done_reason:'stop',message:{role:'assistant',content}});
function response(value){return new Response(JSON.stringify(value),{headers:{'content-type':'application/json'}});}
test('model JSON reader bounds actual streamed bytes and validates fragmented Unicode',async()=>{
 const value=frame('Orientación profesional');const bytes=new TextEncoder().encode(JSON.stringify(value));
 const r=new Response(new ReadableStream({start(c){for(const b of bytes)c.enqueue(Uint8Array.of(b));c.close();}}));
 assert.deepEqual(await readModelJson(r),value);
 await assert.rejects(readModelJson(response(value),{maxBytes:16}),/demasiado grande/);
 await assert.rejects(readModelJson(new Response('x',{headers:{'content-length':'1000000'}})),/demasiado grande/);
 await assert.rejects(readModelJson(new Response(Uint8Array.of(255))));
 for(const v of [null,[],{error:'failure'}])await assert.rejects(readModelJson(response(v)));
});
test('model JSON reader cancels a stalled stream on abort',async()=>{
 const controller=new AbortController();let canceled=false;
 const r=new Response(new ReadableStream({start(c){c.enqueue(new TextEncoder().encode('{'));},cancel(){canceled=true;}}));
 const work=readModelJson(r,{signal:controller.signal});await new Promise(r=>setImmediate(r));controller.abort();
 await assert.rejects(work,{name:'AbortError'});assert.equal(canceled,true);
});
test('all nonstream model paths reject incomplete output and preserve valid results',async()=>{
 const opts={settings,fetcher:async()=>response({...frame('Describe tu proyecto.'),done_reason:'length'})};
 for(const run of [()=>assist('cv',opts),()=>classifyRequest('Busca empleo de programación',opts),()=>roleAssistant('company','Hola',opts),()=>coachVoice(practiceQuestions[0],'Proyecto ficticio.',opts),()=>suggestCv('CV ficticio',opts)])await assert.rejects(run(),/incompleta/);
 for(const v of [{...frame('Texto'),done:false},{...frame('Texto'),message:{role:'user',content:'Texto'}},frame(' ')])assert.throws(()=>modelContent(v));
 assert.equal(await assist('cv',{settings,fetcher:async()=>response(frame('Registra un PDF ficticio.'))}),'Registra un PDF ficticio.');
 assert.deepEqual(await listModels(settings,async()=>response({models:[null,{name:'fixture'}]})),['fixture']);
 assert.deepEqual(await classifyRequest('Busca empleo de programación',{settings,fetcher:async()=>response(frame(JSON.stringify({intent:'search',query:'programación'})))}),{intent:'search',query:'programación'});
});
