import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8'),html=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
test('Mini App static references resolve uniquely in HTML',()=>{
 const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);assert.equal(new Set(ids).size,ids.length,'duplicate HTML IDs');
 const refs=[...app.matchAll(/\$\('([^']+)'\)/g)].map(m=>m[1]);const missing=[...new Set(refs.filter(id=>!ids.includes(id)))];assert.deepEqual(missing,[]);
});
function apiHarness(){let pending;const start=app.indexOf('async function api('),end=app.indexOf('const fields=',start);assert.ok(start>=0&&end>start);
 const sandbox={AbortController,setTimeout,clearTimeout,fetch:()=>new Promise(resolve=>pending=resolve)};
 runInNewContext("let pageEpoch=0,adminEpoch=0,me={accountVersion:'g',revisions:{}},adminSession={token:'fixture'},tg={initData:'fixture'};function clearAdminSession(){adminSession=null;adminEpoch++;}\n"+app.slice(start,end)+"\nthis.api=api;this.lock=clearAdminSession;this.navigate=()=>pageEpoch++;this.changeAccount=()=>me={accountVersion:'next'};this.unlock=()=>adminSession={token:'new'};",sandbox);
 return {sandbox,reply:(data,ok=true,extra={})=>pending({ok,json:async()=>data,...extra})};}
test('Mini App discards late administrative response after lock, without affecting ordinary reads',async()=>{
 const {sandbox:s,reply}=apiHarness();let p=s.api('admin/diagnostics');s.lock();reply({secret:'old'});await assert.rejects(p,/sesión cambió/);
 p=s.api('me');reply({ok:true});assert.equal((await p).ok,true);
});
test('Mini App discards stale account and page lifecycle responses including unlock',async()=>{
 const {sandbox:s,reply}=apiHarness();let p=s.api('admin/mfa','POST',{code:'000000'});s.navigate();reply({token:'old'});await assert.rejects(p,/sesión cambió/);
 p=s.api('agent/preferences');s.changeAccount();reply({terms:'old'});await assert.rejects(p,/sesión cambió/);
 s.unlock();p=s.api('admin');reply({count:1});assert.equal((await p).count,1);
});
test('Mini App busy action preserves controls already disabled or readonly',async()=>{
 const start=app.indexOf('let busy=false;const action='),end=app.indexOf("$('accept').onclick",start);assert.ok(start>=0&&end>start);const disabled={disabled:true},enabled={disabled:false},readOnly={readOnly:true},editable={readOnly:false};
 const sandbox={document:{querySelectorAll:s=>s==='button'?[disabled,enabled]:[readOnly,editable]},status:()=>{},$:()=>({hidden:false})};runInNewContext(app.slice(start,end)+'\nthis.action=action;',sandbox);
 await sandbox.action(async()=>{assert.equal(enabled.disabled,true);assert.equal(editable.readOnly,true);})();assert.equal(disabled.disabled,true);assert.equal(enabled.disabled,false);assert.equal(readOnly.readOnly,true);assert.equal(editable.readOnly,false);
});

test('Mini App cancels pending video reads and releases media on navigation',async()=>{
 const start=app.indexOf('const mediaUrls=new Map()'),end=app.indexOf('const followupLabels=',start);assert.ok(start>=0&&end>start);let resolveFetch,signal,created=0,revoked=0;
 const root={isConnected:true,querySelectorAll:()=>[],replaceChildren(){},append(){throw Error('late video rendered');}};
 const sandbox={root,AbortController,setTimeout,clearTimeout,URL:{createObjectURL(){created++;return 'blob:test';},revokeObjectURL(){revoked++;}},fetch:(_,opts)=>{signal=opts.signal;return new Promise(r=>resolveFetch=r);}};
 runInNewContext("let pageEpoch=0,me={accountVersion:'g'},tg={initData:'fixture'};\n"+app.slice(start,end)+"\nthis.play=playPresentation;this.clear=clearAllMedia;",sandbox);
 const running=sandbox.play('video',root);sandbox.clear();assert.equal(signal.aborted,true);resolveFetch({ok:true,headers:{get:()=> 'video/mp4'},blob:async()=>({size:100})});await running;assert.equal(created,0);assert.equal(revoked,0);
});
test('Mini App handles malformed API envelopes without rendering them or leaking technical errors',async()=>{
 const {sandbox:s,reply}=apiHarness();
 for(const data of [null,[],true,'unexpected']){const p=s.api('me');reply(data);await assert.rejects(p,/Respuesta no disponible/);}
 const p=s.api('me');reply(null,false);await assert.rejects(p,/Respuesta no disponible/);
});
test('CV review opens only the affected groups and caps the remembered import revisions',()=>{
 const start=app.indexOf('const seenCvDrafts=new Set()'),end=app.indexOf('function detectedCvFields()',start);
 assert.ok(start>=0&&end>start);
 const groups=['name','skills','city'].map(name=>({open:false,querySelectorAll:()=>[{name}]}));
 const sandbox={$:()=>({querySelectorAll:()=>groups})};
 runInNewContext(app.slice(start,end)+'\nthis.reveal=revealCvGroups;this.remember=rememberCvDraft;this.count=()=>seenCvDrafts.size;',sandbox);
 sandbox.reveal(['skills']);assert.deepEqual(groups.map(g=>g.open),[false,true,false]);
 for(let i=0;i<40;i++)assert.equal(sandbox.remember(String(i)),true);
 assert.equal(sandbox.count(),32);assert.equal(sandbox.remember('39'),false);
});
test('profile progress distinguishes saved fields from unsaved CV or manual edits',()=>{
 const start=app.indexOf('function progress()'),end=app.indexOf('const allViews=',start);
 assert.ok(start>=0&&end>start);const elements={name:{value:'Ficticio'},skills:{value:'SQL'}},nodes={profile:{elements},progress:{},'progress-label':{}};
 const sandbox={$:id=>nodes[id],fields:{name:'Nombre',skills:'Habilidades'},me:{role:'candidate',profile:{name:'Ficticio'}},dirty:new Set()};
 runInNewContext(app.slice(start,end)+'\nthis.progress=progress;',sandbox);
 sandbox.progress();assert.equal(nodes['progress-label'].textContent,'50%');
 sandbox.dirty.add('profile');sandbox.progress();assert.equal(nodes['progress-label'].textContent,'100% · borrador');
 sandbox.dirty.clear();sandbox.progress();assert.equal(nodes['progress-label'].textContent,'50%');
});
test('external search defaults are bounded and local; using preferences does not submit a search',()=>{
 const start=app.indexOf('function externalSearchDefaults('),end=app.indexOf('async function externalHistory()',start);
 assert.ok(start>=0&&end>start);const sandbox={};runInNewContext(app.slice(start,end)+'\nthis.defaults=externalSearchDefaults;',sandbox);
 assert.equal(JSON.stringify(sandbox.defaults({terms:' Python, SQL ',city:' Jalisco '})),JSON.stringify({keywords:'Python',location:'Jalisco'}));
 assert.equal(sandbox.defaults({terms:'SQL',city:''}),null);assert.equal(sandbox.defaults({terms:'x'.repeat(101),city:'Tala'}),null);
 const handler=app.slice(app.indexOf("$('external-use-preferences').onclick="),app.indexOf("$('external-form').onsubmit="));
 assert.doesNotMatch(handler,/await api\(|\.submit\(/);assert.match(handler,/Revisa los datos y pulsa Buscar vacantes/);
});
test('administrative unlock responses are invalidated even before an MFA token exists',async()=>{
 const {sandbox:s,reply}=apiHarness();s.lock();
 const pending=s.api('admin/mfa','POST',{code:'000000'});s.lock();reply({token:'stale'});
 await assert.rejects(pending,/sesión cambió/);
});
test('optional preferences failure leaves the profile accessible but never ignores a changed session',async()=>{
 const start=app.indexOf('async function optionalPreferences('),end=app.indexOf('async function load(){',start);
 const sandbox={};runInNewContext(app.slice(start,end)+'\nthis.get=optionalPreferences;',sandbox);
 assert.equal(await sandbox.get(async()=>{throw Error('Sin conexión');}),null);
 await assert.rejects(sandbox.get(async()=>{throw Error('La sesión cambió. Actualiza antes de continuar.');}),/sesión cambió/);
 assert.equal((await sandbox.get(async()=>({terms:'Python'}))).terms,'Python');
});
test('Mini App shows bounded provider retry times and rejects malformed error objects',async()=>{
 const {sandbox:s,reply}=apiHarness();let p=s.api('agent/preferences');reply({error:'Limitado'},false,{status:429,headers:{get:()=> '25'}});await assert.rejects(p,/25 segundos/);
 p=s.api('me');reply({error:{private:'x'}},false);await assert.rejects(p,/Solicitud no disponible/);
});
test('busy Mini App locks selectable inputs without disabling their form values and restores them after failure',async()=>{
 const start=app.indexOf('let busy=false;const action='),end=app.indexOf("$('accept').onclick",start);
 const original={inert:true,disabled:false},choice={inert:false,disabled:false};let error;
 const sandbox={document:{querySelectorAll:s=>s.startsWith('select')?[original,choice]:[]},status:m=>error=m,$:()=>({hidden:false})};
 runInNewContext(app.slice(start,end)+'\nthis.action=action;',sandbox);
 await sandbox.action(async()=>{assert.equal(choice.inert,true);assert.equal(choice.disabled,false);throw Error('Prueba');})();
 assert.equal(error,'Prueba');assert.equal(original.inert,true);assert.equal(choice.inert,false);
});
