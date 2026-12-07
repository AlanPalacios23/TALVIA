import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {joobleAvailable,cleanExternalQuery,normalizeJooble,openExternalSearch} from '../external-jobs.mjs';
const env={EXTERNAL_JOBS_ENABLED:'true',JOOBLE_API_KEY:'test-key-123456789'};
test('Jooble search is opt-in and sends only explicit search fields',async()=>{
 const db=new DatabaseSync(':memory:');let calls=0;
 try{
 assert.equal(joobleAvailable({}),false);
 assert.throws(()=>cleanExternalQuery({keywords:'correo@example.com',location:'Jalisco'}));
 assert.throws(()=>cleanExternalQuery({keywords:'Python',location:'https://example.com'}));
 const search=openExternalSearch(db,{env,fetcher:async(url,opts)=>{
  calls++;assert.equal(url,'https://mx.jooble.org/api/'+env.JOOBLE_API_KEY);
  assert.equal(opts.method,'POST');assert.equal(opts.redirect,'error');
  assert.deepEqual(JSON.parse(opts.body),{keywords:'Python',location:'Jalisco',page:1,ResultOnPage:15,companysearch:false});
  return new Response(JSON.stringify({totalCount:1,jobs:[{title:'Python',link:'https://mx.jooble.org/jdp/123',company:'Empresa ficticia'}]}),{status:200});
 }});
 const q={keywords:'Python',location:'Jalisco',cv:'private',id:'private',profile:'private'};
 const a=await search(q);assert.equal(a.items.length,1);assert.equal(a.items[0].provider,'Jooble');assert.deepEqual(await search(q),a);assert.equal(calls,1);
 }finally{db.close();}
});
test('external results reject foreign and malformed links and deduplicate posts',()=>{
 const x=normalizeJooble({totalCount:4,jobs:[
 {title:'<b>Python</b>',link:'https://mx.jooble.org/jdp/123'},
 {title:'Duplicate',link:'https://mx.jooble.org/jdp/123/?tracking=x'},
 {title:'Wrong domain',link:'https://mx.jooble.org.evil.example/jdp/123'},
 {title:'Wrong path',link:'https://mx.jooble.org/redirect'}]});
 assert.equal(x.items.length,1);assert.equal(x.items[0].title,'Python');assert.equal(x.total,4);
});
test('daily quota is durable and exhausted requests never reach provider',async()=>{
 const db=new DatabaseSync(':memory:');let now=Date.parse('2026-12-05T12:00:00Z'),calls=0;
 try{const fetcher=async()=>{calls++;return new Response('{"jobs":[],"totalCount":0}');};
 const a=openExternalSearch(db,{env,clock:()=>now,fetcher});
 db.prepare('INSERT INTO external_search_budget VALUES(?,89)').run('2026-12-05');
 await a({keywords:'Python',location:'Jalisco'});
 const b=openExternalSearch(db,{env,clock:()=>now,fetcher});
 await assert.rejects(b({keywords:'SQL',location:'Jalisco'}),/límite diario/);assert.equal(calls,1);
 now+=86400000;await b({keywords:'SQL',location:'Jalisco'});assert.equal(calls,2);
 }finally{db.close();}
});
test('identical in-flight Jooble searches share one request; malformed payloads are not cached as empty results',async()=>{
 const db=new DatabaseSync(':memory:');let calls=0,release;
 try{
  const gate=new Promise(resolve=>{release=resolve;});
  const search=openExternalSearch(db,{env,fetcher:async()=>{calls++;if(calls===1){await gate;return new Response('{"jobs":[]}');}if(calls===2)return new Response('{"error":"fixture"}');return new Response('{"jobs":[]}');}});
  const q={keywords:'Python',location:'Jalisco'},a=search(q),b=search(q);assert.equal(calls,1);release();assert.deepEqual(await a,await b);
  const other={keywords:'SQL',location:'Jalisco'};await assert.rejects(search(other),/Jooble no disponible/);await search(other);assert.equal(calls,3);
  assert.equal(db.prepare('SELECT used FROM external_search_budget').get().used,3);
 }finally{db.close();}
});
test('equivalent spacing shares the same provider quota and cached result',async()=>{
 const db=new DatabaseSync(':memory:');let calls=0;
 try{
  const search=openExternalSearch(db,{env,fetcher:async(_,o)=>{calls++;assert.equal(JSON.parse(o.body).keywords,'Python SQL');return new Response('{"jobs":[]}');}});
  await Promise.all([search({keywords:'Python   SQL',location:'Jalisco'}),search({keywords:'Python SQL',location:'Jalisco'})]);
  await search({keywords:'Python SQL',location:' Jalisco '});
  assert.equal(calls,1);assert.equal(db.prepare('SELECT used FROM external_search_budget').get().used,1);
 }finally{db.close();}
});
test('concurrent callers cannot mutate shared vacancy results or cache entries',async()=>{
 const db=new DatabaseSync(':memory:');let calls=0;
 try{const search=openExternalSearch(db,{env,fetcher:async()=>{calls++;return new Response(JSON.stringify({jobs:[{title:'SQL',link:'https://mx.jooble.org/jdp/123'}]}));}});
 const q={keywords:'SQL',location:'Jalisco'};const [a,b]=await Promise.all([search(q),search(q)]);
 a.items[0].title='Alterada';a.items.push({title:'Inyectada'});
 assert.equal(b.items[0].title,'SQL');assert.equal(b.items.length,1);
 const c=await search(q);assert.equal(c.items[0].title,'SQL');assert.equal(c.items.length,1);assert.equal(calls,1);
 }finally{db.close();}
});
test('provider 429 opens bounded cooldown without consuming further daily quota; cached searches still work',async()=>{
 const db=new DatabaseSync(':memory:');let now=Date.parse('2026-12-06T12:00:00Z'),calls=0;
 try{const search=openExternalSearch(db,{env,clock:()=>now,fetcher:async()=>{calls++;if(calls===2)return new Response('',{status:429,headers:{'retry-after':'120'}});return new Response('{"jobs":[]}');}});
 const q=k=>({keywords:k,location:'Jalisco'});await search(q('SQL'));
 await assert.rejects(search(q('Python')),/Cuota de Jooble/);
 await assert.rejects(search(q('Java')),/Cuota de Jooble/);await search(q('SQL'));
 assert.equal(calls,2);assert.equal(db.prepare('SELECT used FROM external_search_budget').get().used,2);
 now+=120000;await search(q('Java'));assert.equal(calls,3);
 }finally{db.close();}
});
test('Jooble cooldown survives adapter recreation and preserves quota',async()=>{
 const db=new DatabaseSync(':memory:');let now=Date.parse('2026-12-06T12:00:00Z'),calls=0;
 try{const opts={env,clock:()=>now,fetcher:async()=>{calls++;return calls===1?new Response('',{status:429,headers:{'retry-after':'120'}}):new Response('{"jobs":[]}');}};
 const q={keywords:'SQL',location:'Tala'};await assert.rejects(openExternalSearch(db,opts)(q),/Cuota de Jooble/);
 const second=openExternalSearch(db,opts);await assert.rejects(second(q),/Cuota de Jooble/);assert.equal(calls,1);assert.equal(db.prepare('SELECT used FROM external_search_budget').get().used,1);
 now+=120000;await second(q);assert.equal(calls,2);
 }finally{db.close();}
});
test('vacancy cache lifetime begins after provider response',async()=>{
 const db=new DatabaseSync(':memory:');let now=Date.parse('2026-12-06T12:00:00Z'),calls=0;
 try{const search=openExternalSearch(db,{env,clock:()=>now,fetcher:async()=>{calls++;now+=7000;return new Response('{"jobs":[]}');}});
 const q={keywords:'SQL',location:'Tala'};await search(q);now+=299000;await search(q);assert.equal(calls,1);now+=1000;await search(q);assert.equal(calls,2);
 }finally{db.close();}
});
