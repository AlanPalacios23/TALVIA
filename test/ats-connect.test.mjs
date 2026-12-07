import {test} from 'node:test';
import assert from 'node:assert/strict';
import {atsSources,atsJobIdentity,normalizeAts,filterAts,openAtsSearch,atsQuestions,questionDrafts,commonApplicationQuestions} from '../ats-connect.mjs';
const env={EXTERNAL_JOBS_ENABLED:'true',GREENHOUSE_BOARDS:'example,../bad,example',LEVER_BOARDS:'fixture'};
const greenhouse={jobs:[{id:123,title:'SQL Developer',location:{name:'México'},content:'<p>Python SQL</p>',absolute_url:'https://untrusted.example/path'}]};
const lever=[{id:'12345678-1234-1234-1234-123456789abc',text:'SQL Developer',categories:{location:'Mexico'},descriptionPlain:'SQL Python',applyUrl:'https://untrusted.example'}];
test('ATS sources require server configuration and canonical official URLs',()=>{
 assert.deepEqual(atsSources(env),[{provider:'Greenhouse',board:'example'},{provider:'Lever',board:'fixture'}]);
 assert.deepEqual(atsSources({...env,EXTERNAL_JOBS_ENABLED:'false'}),[]);
 const g=normalizeAts('Greenhouse','example',greenhouse)[0],l=normalizeAts('Lever','fixture',lever)[0];
 assert.equal(g.url,'https://job-boards.greenhouse.io/example/jobs/123');assert.equal(g.id,'greenhouse:example:123');
 assert.equal(l.url,'https://jobs.lever.co/fixture/12345678-1234-1234-1234-123456789abc/apply');
 assert.equal(atsJobIdentity({...g,board:'../bad'}),null);
 assert.equal(filterAts([g,l],{keywords:'SQL',location:'México'}).length,2);
 assert.equal(filterAts([g,l],{keywords:'SQL',location:'Guadalajara'}).length,0);
});
test('ATS search caches public boards, filters locally and never forwards candidate query data',async()=>{
 let calls=[];const search=openAtsSearch({env,fetcher:async(url,o)=>{calls.push(url);assert.equal(o.method,'GET');assert.equal(o.redirect,'error');assert.equal(o.body,undefined);return new Response(JSON.stringify(url.includes('greenhouse')?greenhouse:lever));}});
 const q={keywords:'SQL',location:'Mexico',profile:'secret'};
 assert.equal((await search(q,'Greenhouse','example')).items.length,1);
 assert.equal((await search({...q,keywords:'Python'},'Greenhouse','example')).items.length,1);
 assert.equal((await search(q,'Lever','fixture')).items.length,1);
 await assert.rejects(search(q,'Greenhouse','unconfigured'),/no configurada/);
 assert.deepEqual(calls,['https://boards-api.greenhouse.io/v1/boards/example/jobs?content=true','https://api.lever.co/v0/postings/fixture?mode=json&limit=100']);
});
test('Greenhouse questions use official read endpoint and only draft recognized professional fields locally',async()=>{
 const job=normalizeAts('Greenhouse','example',greenhouse)[0];let calls=0;
 const q=await atsQuestions(job,{env,fetcher:async(url,o)=>{calls++;assert.equal(url,'https://boards-api.greenhouse.io/v1/boards/example/jobs/123?questions=true');assert.equal(o.method,'GET');return new Response(JSON.stringify({questions:[
 {label:'Describe your experience',required:true,fields:[{type:'textarea'}]},
 {label:'Why are you interested?',fields:[{type:'input_text'}]},
 {label:'What is your salary expectation?',fields:[{type:'input_text'}]},
 {label:'Describe your disability experience',fields:[{type:'textarea'}]},
 {label:'Skills',fields:[{type:'input_file'}]},
 {label:'Full name',fields:[{type:'input_text'}]}],demographic_questions:[{label:'Gender'}]}));}});
 assert.equal(q.length,2);assert.equal(calls,1);
 const drafts=questionDrafts(q,{experience:'Proyecto SQL',contact:'private@example.com'},job);
 assert.equal(drafts[0].answer,'Proyecto SQL');assert.match(drafts[1].answer,/Añade tu motivación/);assert.doesNotMatch(JSON.stringify(drafts),/private@example.com/);
 assert.equal(questionDrafts(commonApplicationQuestions(),{},job)[1].answer,'');
 assert.deepEqual(await atsQuestions({...job,board:'not-configured'},{env,fetcher:()=>{throw Error('must not fetch');}}),[]);
});

test('concurrent ATS requests share the public board but filter each query independently',async()=>{
 let calls=0,release;const gate=new Promise(r=>{release=r;});
 const search=openAtsSearch({env,fetcher:async()=>{calls++;await gate;return new Response(JSON.stringify(greenhouse));}});
 const a=search({keywords:'SQL',location:'México'},'Greenhouse','example'),b=search({keywords:'Java',location:'México'},'Greenhouse','example');assert.equal(calls,1);release();assert.equal((await a).items.length,1);assert.equal((await b).items.length,0);
 const invalid=openAtsSearch({env,fetcher:async()=>new Response('{"error":"fixture"}')});await assert.rejects(invalid({keywords:'SQL',location:'México'},'Greenhouse','example'),/Respuesta inválida/);
});
test('ATS cached board results remain isolated between consumers',async()=>{
 let calls=0;const search=openAtsSearch({env,fetcher:async()=>{calls++;return new Response(JSON.stringify(greenhouse));}});
 const q={keywords:'SQL',location:'México'};const a=await search(q,'Greenhouse','example');a.items[0].title='Alterada';a.items.length=0;
 const b=await search(q,'Greenhouse','example');assert.equal(b.items[0].title,'SQL Developer');assert.equal(calls,1);
});
test('ATS searches distinguish Java and JavaScript, SQL and NoSQL, and literal C++',()=>{
 const items=[{title:'JavaScript y NoSQL',snippet:'',location:'México'},{title:'Java y SQL',snippet:'C++',location:'México'}];
 for(const keywords of ['Java','SQL','C++'])assert.deepEqual(filterAts(items,{keywords,location:'Mexico'}),[items[1]]);
});
test('failed public ATS board recovers after bounded cooldown without blocking another source',async()=>{
 let now=1000,calls=0;const search=openAtsSearch({env,clock:()=>now,fetcher:async(url)=>{calls++;if(calls===1)return new Response('',{status:503});return new Response(JSON.stringify(url.includes('greenhouse')?greenhouse:lever));}});
 const q={keywords:'SQL',location:'México'};
 await assert.rejects(search(q,'Greenhouse','example'),/no disponible/);
 await assert.rejects(search(q,'Greenhouse','example'),/no disponible/);assert.equal(calls,1);
 assert.equal((await search(q,'Lever','fixture')).items.length,1);assert.equal(calls,2);
 now+=30000;assert.equal((await search(q,'Greenhouse','example')).items.length,1);assert.equal(calls,3);
});
test('professional keywords cannot bypass sensitive questionnaire restrictions',async()=>{
 const job=normalizeAts('Greenhouse','example',greenhouse)[0];
 const labels=['Describe your pregnancy experience','Describe your ethnicity and experience','Describe your pronouns and skills','Describe your disabilities and skills','Describe your Python experience'];
 const questions=await atsQuestions(job,{env,fetcher:async()=>Response.json({questions:labels.map(label=>({label,fields:[{type:'textarea'}]}))})});
 assert.deepEqual(questions.map(q=>q.label),[labels.at(-1)]);
});
test('ATS rejects invalid UTF-8 and oversized declared payload before parsing',async()=>{
 const env={EXTERNAL_JOBS_ENABLED:'true',GREENHOUSE_BOARDS:'fixture'};
 for(const response of [()=>new Response(Uint8Array.of(255)),()=>new Response('{"jobs":[]}',{headers:{'content-length':'3000000'}})]){
  const search=openAtsSearch({env,fetcher:async()=>response()});
  await assert.rejects(search({keywords:'SQL',location:'Tala'},'Greenhouse','fixture'));
 }
});
