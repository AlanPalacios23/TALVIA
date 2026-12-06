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
 assert.match(show,/resetSecondaryPanels\('company'\);await pipelinePage\(\)/);
 assert.match(show,/resetSecondaryPanels\('admin'\)/);
 assert.doesNotMatch(show,/await historicalPage\(\)|await commercialList\(|await reviewPage\(\)|await documentReviews\(\)/);
 assert.match(js,/company-reviews-refresh'\)\.onclick=action\(\(\)=>reviewPage\(\)\)/);
 assert.match(js,/refresh-admin'\)\.onclick=action\(adminDiagnostics\)/);
});
