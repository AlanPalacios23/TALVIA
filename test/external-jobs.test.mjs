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
 {title:'Duplicate',link:'https://mx.jooble.org/jdp/123?tracking=x'},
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