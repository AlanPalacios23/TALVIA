import test from 'node:test';
import assert from 'node:assert/strict';
import {coachVoice,readCoachingStream} from '../voice-coach.mjs';
import {practiceQuestions} from '../voice-practice.mjs';
const frame=(content,done=false,reason)=>JSON.stringify({message:{role:'assistant',content},done,...(reason?{done_reason:reason}:{})})+'\n';
function response(text,size=7){const bytes=new TextEncoder().encode(text);return new Response(new ReadableStream({start(c){for(let i=0;i<bytes.length;i+=size)c.enqueue(bytes.slice(i,i+size));c.close();}}),{headers:{'content-type':'application/x-ndjson'}});}
test('Ollama streaming consumes fragmented UTF-8 and only publishes validated final advice',async()=>{
 const progress=[];
 const out=await readCoachingStream(response(frame('Describe la acción. ')+frame('Explica el resultado.',true,'stop'),3),{onProgress:p=>progress.push(p)});
 assert.equal(out,'Describe la acción. Explica el resultado.');
 assert.deepEqual(progress.map(p=>Object.keys(p)),[['characters'],['characters']]);
 assert.ok(progress[1].characters>progress[0].characters);
});
test('Ollama streaming fails closed on incomplete, invalid or excessive output',async()=>{
 for(const text of [frame('Describe el resultado.'),frame('Describe el resultado.',true,'length'),frame('Contrátalo.',true,'stop'),frame('A'.repeat(501),true,'stop'),frame('Describe el resultado.',true,'stop')+frame('Otro'),JSON.stringify({error:'failed',done:false})+'\n','{bad}\n']){
  await assert.rejects(()=>readCoachingStream(response(text)));
 }
});
test('Ollama streaming cancels a stalled response and never returns partial content',async()=>{
 const controller=new AbortController();let canceled=false;
 const r=new Response(new ReadableStream({start(c){c.enqueue(new TextEncoder().encode(frame('Describe el resultado.')));},cancel(){canceled=true;}}));
 const work=readCoachingStream(r,{signal:controller.signal});
 await new Promise(r=>setImmediate(r));controller.abort();
 await assert.rejects(work,{name:'AbortError'});assert.equal(canceled,true);
});
test('coachVoice enables NDJSON only on request and retains transcript authorization',async()=>{
 const settings={enabled:true,url:'http://127.0.0.1:11434',model:'test'};
 let count=0;
 const fetcher=async(url,options)=>{count++;assert.equal(url,'http://127.0.0.1:11434/api/chat');const body=JSON.parse(options.body);assert.equal(body.stream,true);assert.equal(body.think,false);return response(frame('Describe el resultado.',true,'stop'));};
 assert.equal(await coachVoice(practiceQuestions[0],'Proyecto ficticio de prueba.',{settings,fetcher,stream:true}),'Describe el resultado.');
 await assert.rejects(()=>coachVoice(practiceQuestions[0],'user@example.com',{settings,fetcher,stream:true}));assert.equal(count,1);
});
