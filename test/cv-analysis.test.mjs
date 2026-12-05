import {test} from 'node:test';import assert from 'node:assert/strict';import {cleanSuggestion,extractPdf,suggestCv,fetchCv,suggestCvLocally,readCvLocally} from '../cv-analysis.mjs';
test('propuesta CV solo campos permitidos y límites',()=>{assert.deepEqual(cleanSuggestion({education:' Test ',skills:'X',name:'ignored',admin:true}),{education:'Test',experience:'',skills:'X'});assert.equal(cleanSuggestion({skills:'x'.repeat(2500)}).skills.length,2000);assert.throws(()=>cleanSuggestion({name:'X'}));});
test('PDF no válido rechazado antes de invocar parser',async()=>{await assert.rejects(extractPdf(Buffer.from('not PDF')));});
test('Ollama simulado genera propuesta sin aceptar privilegios',async()=>{const settings={enabled:true,url:'http://127.0.0.1:11434',model:'test'};const fetcher=async(url,o)=>{assert.equal(url,'http://127.0.0.1:11434/api/chat');assert.equal(o.redirect,'error');return {ok:true,json:async()=>({message:{content:JSON.stringify({education:'Ficticio',admin:true})}})};};assert.deepEqual(await suggestCv('CV ficticio',{settings,fetcher}),{education:'Ficticio',experience:'',skills:''});await assert.rejects(suggestCv('x',{settings:{...settings,enabled:false},fetcher}));});
test('descarga rechaza rutas Telegram no autorizadas',async()=>{let calls=0;await assert.rejects(fetchCv('fake','fake',async()=>{calls++;return {ok:true,json:async()=>({ok:true,result:{file_path:'../../etc/passwd'}})};}));assert.equal(calls,1);});

test('local CV extraction keeps recognized facts without model calls or contact sections',()=>{
 const text='Nombre ficticio\nContacto\ncorreo@example.com\nExperiencia profesional\nProyecto Python y SQL\nTeléfono: 3312345678\nEducación: Ingeniería de Software\nHabilidades técnicas\nPostgreSQL\nIdiomas\nEspañol\nReferencias\nPersona ficticia';
 assert.deepEqual(suggestCvLocally(text),{education:'Ingeniería de Software',experience:'Proyecto Python y SQL',skills:'PostgreSQL'});
 assert.throws(()=>suggestCvLocally('Nombre ficticio\nContacto\ncorreo@example.com'),/Sin datos extraíbles/);
});
test('local PDF reader requires scan before extraction and blocks unsafe or empty documents',async()=>{
 const bytes=Buffer.from('%PDF-1.4\n%%EOF\n');let events=[];
 await assert.rejects(readCvLocally(bytes,{extract:async()=>{assert.fail('must scan');}}),/Escáner requerido/);
 await assert.rejects(readCvLocally(bytes,{scan:async()=>{throw Error('blocked');},extract:async()=>{assert.fail('must not extract');}}),/blocked/);
 assert.deepEqual(await readCvLocally(bytes,{scan:async b=>{assert.equal(b,bytes);events.push('scan');},extract:async()=>{events.push('extract');return 'Skills: SQL';}}),{education:'',experience:'',skills:'SQL'});
 assert.deepEqual(events,['scan','extract']);
});
