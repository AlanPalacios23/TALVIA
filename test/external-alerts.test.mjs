import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openStore} from '../store.mjs';
import {openJobs} from '../jobs.mjs';
import {openAgent} from '../agent.mjs';
import {openNotifications} from '../notifications.mjs';
import {openExternalConnect} from '../external-connect.mjs';
import {openExternalAlerts} from '../external-alerts.mjs';
import {PRIVACY_VERSION} from '../core.mjs';
test('external alerts require separate opt-in, establish baseline, deduplicate, survive restart and stop on preferences or notification revocation',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'talvia-alerts-')),settings={PILOT_IDS:'1',ADMIN_IDS:'',OPEN_REGISTRATION:'false',EXTERNAL_ALERTS_ENABLED:'true',EXTERNAL_JOBS_ENABLED:'true',JOOBLE_API_KEY:'fixture-key-123456'},previous=Object.fromEntries(Object.keys(settings).map(k=>[k,process.env[k]]));Object.assign(process.env,settings);
 let s,agent,notices,connect,alerts,now=Date.parse('2026-12-05T12:00:00Z'),calls=0,ids=['123'];const day=86400000;
 const setup=()=>{s=openStore(dir);agent=openAgent(s.db,openJobs(s.db));notices=openNotifications(s.db);connect=openExternalConnect(s,agent,{env:settings,clock:()=>now,fetcher:async(url,o)=>{calls++;assert.deepEqual(JSON.parse(o.body),{keywords:'Python',location:'Jalisco',page:1,ResultOnPage:15,companysearch:false});return new Response(JSON.stringify({jobs:ids.map(id=>({title:'Python',location:'Jalisco',link:'https://mx.jooble.org/jdp/'+id}))}));}});alerts=openExternalAlerts(s,agent,connect,notices,{env:settings,clock:()=>now});};
 try{
  setup();s.consent(1,PRIVACY_VERSION);s.selectRole(1,'candidate');const g=s.get(1).generation;
  const prefs={terms:'Python',city:'Jalisco',modality:'Remoto',minSalary:0};assert.ok(agent.save(1,g,prefs));assert.ok(notices.set(1,g,true));
  const messages=[],send=async(id,t)=>messages.push(t);
  await alerts.handle(1,g,'/alertas_empleo confirmar',send);assert.equal(await alerts.tick(),false);assert.equal(calls,0);
  await alerts.handle(1,g,'/alertas_empleo activar',send);assert.equal(calls,0);
  alerts.clear(1);await alerts.handle(1,g,'/alertas_empleo confirmar',send);assert.equal(await alerts.tick(),false);
  await alerts.handle(1,g,'/alertas_empleo activar',send);await alerts.handle(1,g,'/alertas_empleo confirmar',send);
  assert.equal(await alerts.tick(),true);assert.equal(calls,1);assert.equal(notices.due(now).length,0);assert.equal(await alerts.tick(),false);
  const first=s.db.prepare('SELECT next_at,seen FROM external_alerts').get();await alerts.handle(1,g,'/alertas_empleo activar',send);await alerts.handle(1,g,'/alertas_empleo confirmar',send);assert.deepEqual(s.db.prepare('SELECT next_at,seen FROM external_alerts').get(),first);
  await alerts.handle(1,g,'/alertas_empleo desactivar',send);await alerts.handle(1,g,'/alertas_empleo activar',send);await alerts.handle(1,g,'/alertas_empleo confirmar',send);assert.deepEqual(s.db.prepare('SELECT next_at,seen FROM external_alerts').get(),first);assert.equal(await alerts.tick(),false);
  s.db.close();s=null;setup();now+=day;ids=['123','456'];assert.equal(await alerts.tick(),true);assert.equal(calls,2);const row=notices.due(now)[0];assert.equal(row.kind,'external_vacancies');assert.equal(notices.enqueue(1,g,'external_vacancies',now),true);assert.equal(notices.due(now).length,1);assert.ok(notices.deliverable(row));notices.done(row.id);
  now+=day;assert.equal(await alerts.tick(),true);assert.equal(notices.due(now).length,0);assert.equal(calls,3);
  assert.ok(agent.save(1,g,{...prefs,city:'Tala'}));assert.equal(s.db.prepare('SELECT active FROM external_alerts').get().active,0);now+=day;assert.equal(await alerts.tick(),false);
  assert.ok(agent.save(1,g,prefs));await alerts.handle(1,g,'/alertas_empleo activar',send);await alerts.handle(1,g,'/alertas_empleo confirmar',send);assert.ok(notices.set(1,g,false));assert.ok(notices.set(1,g,true));assert.equal(await alerts.tick(),false);
  assert.ok(s.remove(1,g));assert.equal(s.db.prepare('SELECT count(*) n FROM external_alerts').get().n,0);
 }finally{s?.db.close();for(const [k,v] of Object.entries(previous)){if(v===undefined)delete process.env[k];else process.env[k]=v;}rmSync(dir,{recursive:true,force:true});}
});
