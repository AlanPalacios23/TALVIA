import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const html=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
const js=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
test('client-only sections preserve server role authorization and do not expose administrative routes',()=>{
 const source=js.split('\n').find(l=>l.startsWith('function availableViews('));
 assert.ok(source);
 const views=vm.runInNewContext(source+';availableViews');
 const call=a=>Array.from(views(a));
 assert.deepEqual(call({role:'candidate',consented:true,views:['candidate','help']}),['candidate','cv-page','dossier-page','help']);
 assert.deepEqual(call({role:'candidate',consented:true,views:['candidate','help'],externalJobsAvailable:false,externalHistoryAvailable:true}),['candidate','cv-page','external-page','dossier-page','help']);
 assert.deepEqual(call({role:'company',consented:true,views:['company','jobs','help']}),['company','recruitment-page','jobs','help']);
 assert.deepEqual(call({role:'admin',consented:true,views:['admin','help']}),['admin','help']);
 assert.deepEqual(call({role:'company',consented:true,views:['admin','help']}),[]);
 assert.deepEqual(call({role:null,consented:true,views:['admin','help']}),[]);
 assert.deepEqual(call({role:'candidate',consented:false,views:['candidate','help']}),[]);
 assert.deepEqual(call({role:'candidate',consented:true,views:['candidate','admin','help']}),['candidate','cv-page','dossier-page','help']);
});
test('mobile workspace separates profile, CV, dossier and settings without duplicating controls',()=>{
 const candidate=html.slice(html.indexOf('id="candidate"'),html.indexOf('id="cv-page"'));
 const cv=html.slice(html.indexOf('id="cv-page"'),html.indexOf('id="dossier-page"'));
 const dossier=html.slice(html.indexOf('id="dossier-page"'),html.indexOf('id="company"'));
 const settings=html.slice(html.indexOf('id="help"'),html.indexOf('id="admin"'));
 assert.match(candidate,/id="profile"/);assert.doesNotMatch(candidate,/id="cv-proposal"|id="dossier-docs"|id="delete"/);
 assert.match(cv,/id="cv-proposal"/);assert.match(cv,/id="remove-cv"/);
 assert.match(dossier,/id="dossier-docs"/);assert.match(dossier,/id="live-voice-panel"/);
 assert.match(settings,/id="cloud-settings"/);assert.match(settings,/id="delete"/);
 assert.match(js,/document\.createElement\('details'\)/);assert.match(js,/updateProfileGroups\(\)/);
 assert.match(js,/await showView\('candidate'\);status\('Campos seleccionados/);
 const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);assert.equal(new Set(ids).size,ids.length);
});
test('recruitment workspace places optional filters and commercial history behind separate disclosures',()=>{
 const recruitment=html.slice(html.indexOf('id="recruitment-page"'),html.indexOf('id="jobs"'));
 assert.match(recruitment,/<details class="simple-detail"><summary>Filtros de candidaturas<\/summary>/);
 assert.match(recruitment,/<details class="simple-detail" id="commercial-company">/);
 assert.match(recruitment,/<details class="simple-detail" id="historical-panel">/);
 assert.ok(recruitment.indexOf('id="pipeline-list"')<recruitment.indexOf('id="historical-panel"'));
});
test('three workspaces have a compact role header and secondary employer/admin panels load on demand',()=>{
 const candidate=html.slice(html.indexOf('id="candidate"'),html.indexOf('id="cv-page"'));
 assert.match(candidate,/id="candidate-progress"/);
 assert.match(js,/workspace'\)\.dataset\.role=me\.role/);
 const show=js.slice(js.indexOf('async function showView('),js.indexOf('async function optionalPreferences('));
 assert.match(show,/resetSecondaryPanels\('company'\);try\{await pipelinePage\(\)/);
 assert.match(show,/resetSecondaryPanels\('admin'\)/);
 assert.doesNotMatch(show,/await historicalPage\(\)|await commercialList\(|await reviewPage\(\)|await documentReviews\(\)/);
 assert.match(js,/company-reviews-refresh'\)\.onclick=action\(\(\)=>reviewPage\(\)\)/);
 assert.match(js,/refresh-admin'\)\.onclick=action\(adminDiagnostics\)/);
});

test('profile shortcut follows the visible draft and stops after the essential fields are complete',()=>{
 const elements=Object.fromEntries(['name','headline','experience','education','skills'].map(k=>[k,{value:''}]));
 const start=js.indexOf('function nextProfileField()'),end=js.indexOf('function updateProfileGroups()',start);
 const next=vm.runInNewContext(js.slice(start,end)+';nextProfileField',{$:()=>({elements})});
 for(const field of Object.keys(elements)){assert.equal(next(),field);elements[field].value='Dato de prueba';}
 assert.equal(next(),undefined);
});

test('job editor preserves a draft when replacement is declined and clears it after discard',()=>{
 const elements=Object.fromEntries(['title','city','modality','salary','description'].map(key=>[key,{value:'',focus(){}}]));
 const form={elements,addEventListener(_,listener){this.input=listener;},reset(){for(const el of Object.values(elements))el.value='';}};
 const nodes={'job-form':form,'job-cancel':{},'job-editor-title':{},'job-editor':{},'job-save':{}};
 const dirty=new Set();let discard=false;
 const start=js.indexOf('function resetJob()'),end=js.indexOf('async function notificationState()',start);
 const api=vm.runInNewContext('let editingJob=null;'+js.slice(start,end)+';({editJob,resetJob})',{
  $:id=>nodes[id],dirty,markDirty:k=>dirty.add(k),clearDirty:k=>dirty.delete(k),confirm:()=>discard
 });
 elements.title.value='Borrador';form.input();
 api.editJob({title:'Vacante anterior'});assert.equal(elements.title.value,'Borrador');
 discard=true;api.editJob({title:'Vacante anterior'});
 assert.equal(elements.title.value,'Vacante anterior');assert.ok(nodes['job-editor'].open);
 form.input();api.resetJob();assert.equal(elements.title.value,'');assert.ok(!dirty.size);assert.ok(!nodes['job-editor'].open);
});

test('pipeline failure clears stale candidates and exposes retry outside the hidden result panel',async()=>{
 assert.ok(html.indexOf('id="pipeline-retry"')<html.indexOf('id="pipeline"'));
 const start=js.indexOf('async function pipelinePage('),end=js.indexOf('\n',js.indexOf('section.hidden=false;}',start));
 const nodes=Object.fromEntries(['pipeline','pipeline-list','pipeline-detail','pipeline-more','pipeline-unavailable','pipeline-job','pipeline-interview','pipeline-metrics','pipeline-matching'].map(id=>[id,{value:'',hidden:false,replaceChildren(){this.cleared=true;}}]));
 const sandbox={$:id=>nodes[id],me:{company:{status:'approved'}},pipelineCursor:'old',pipelineStage:{value:''},URLSearchParams,clearAllMedia(){},api:async()=>{throw Error('Sin conexión');}};
 const page=vm.runInNewContext(js.slice(start,end)+';pipelinePage',sandbox);
 await assert.rejects(page(true),/Sin conexión/);assert.equal(nodes.pipeline.hidden,true);assert.equal(nodes['pipeline-unavailable'].hidden,false);assert.equal(nodes['pipeline-list'].cleared,true);assert.equal(sandbox.pipelineCursor,null);
 sandbox.api=async()=>{throw Error('La sesión cambió');};await assert.rejects(page(),/sesión cambió/);assert.equal(nodes['pipeline-unavailable'].hidden,true);
});
test('dossier overview counts only currently available grants and separates per-candidature consent',()=>{
 const begin=js.indexOf('function dossierSummary('),end=js.indexOf('async function dossierPage(',begin);
 const summary=vm.runInNewContext(js.slice(begin,end)+';dossierSummary');
 const data={documents:[{status:'pending'},{status:'reviewed'}],submissions:[{available:true,shared:{fields:{},documents:[]}},{available:true,shared:{fields:{languages:'English'},documents:[]}},{available:false,shared:{fields:{languages:'English'},documents:[{}]}}]};
 assert.deepEqual(Array.from(summary(data),x=>x[1]),[2,1,2,1]);
 assert.match(html,/id="dossier-summary"/);assert.match(js,/className='review-card dossier-submission'/);
});
test('external history filters locally by state and clears prior material before a failed detail request',async()=>{
 const start=js.indexOf('function filterExternalHistory('),end=js.indexOf('function renderExternalHistory(',start);
 const filter=vm.runInNewContext(js.slice(start,end)+';filterExternalHistory');
 const items=[{status:'prepared'},{status:'closed'}];assert.equal(filter(items,'closed').length,1);assert.equal(filter(items,'').length,2);
 const a=js.indexOf('async function externalDraft(ref)'),b=js.indexOf("$('external-refresh').onclick",a);
 const root={hidden:false,replaceChildren(){this.cleared=true;}};let cleared=false;
 const draft=vm.runInNewContext(js.slice(a,b)+';externalDraft',{$:()=>root,clearExternalPdf(){cleared=true;},api:async()=>{throw Error('Sin conexión');}});
 await assert.rejects(draft('fixture'),/Sin conexión/);assert.equal(root.hidden,true);assert.equal(root.cleared,true);assert.equal(cleared,true);
});
