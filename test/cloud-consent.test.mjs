import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openStore} from '../store.mjs';
import {openCloudConsent,CLOUD_NOTICE_VERSION} from '../cloud-consent.mjs';
import {PRIVACY_VERSION} from '../core.mjs';
test('cloud consent persists across database reopen, expiration of context and explicit revocation',()=>{
 const dir=mkdtempSync(join(tmpdir(),'talvia-cloud-consent-'));
 const saved={PILOT_IDS:process.env.PILOT_IDS,ADMIN_IDS:process.env.ADMIN_IDS,OPEN_REGISTRATION:process.env.OPEN_REGISTRATION};
 Object.assign(process.env,{PILOT_IDS:'1,2',ADMIN_IDS:'',OPEN_REGISTRATION:'false'});
 let s,other;try{
  s=openStore(dir);
  for(const [id,role] of [[1,'candidate'],[2,'company']]){s.consent(id,PRIVACY_VERSION);s.selectRole(id,role);}
  const scope=s.get(1).generation+':candidate',otherScope=s.get(2).generation+':company';let now=100;
  const c=openCloudConsent(s.db,{clock:()=>now});
  assert.equal(c.grant(1,scope),null);assert.equal(c.accept(1,scope),false);
  assert.equal(c.notice(1,scope),true);assert.equal(c.accept(1,scope),true);
  const grant=c.grant(1,scope);assert.ok(grant);now+=3600000;
  assert.equal(c.grant(1,scope),grant);
  assert.equal(c.grant(2,otherScope),null);assert.equal(c.grant(1,s.get(1).generation+':company'),null);
  assert.equal(c.set(1,scope,true,'old'),false);
  s.db.close();s=null;other=openStore(dir);
  assert.equal(other.cloudConsent.grant(1,scope),grant);
  assert.equal(other.cloudConsent.notice(1,scope),true);
  s=openStore(dir);assert.equal(s.cloudConsent.clear(1,scope),true);
  assert.equal(other.cloudConsent.grant(1,scope),null);
  assert.equal(other.cloudConsent.preference(1,scope),false);
  assert.equal(other.cloudConsent.accept(1,scope),false);
  assert.equal(s.cloudConsent.set(1,scope,true,CLOUD_NOTICE_VERSION),true);
  assert.notEqual(s.cloudConsent.grant(1,scope),grant);
  s.remove(1);assert.equal(other.cloudConsent.grant(1,scope),null);
  assert.equal(s.db.prepare('SELECT count(*) AS n FROM cloud_ai_consent WHERE id=?').get('1').n,0);
  s.consent(1,PRIVACY_VERSION);s.selectRole(1,'candidate');
  assert.equal(s.cloudConsent.set(1,scope,true),false);
  assert.equal(s.cloudConsent.preference(1,s.get(1).generation+':candidate'),null);
 }finally{s?.db.close();other?.db.close();for(const [k,v] of Object.entries(saved)){if(v===undefined)delete process.env[k];else process.env[k]=v;}rmSync(dir,{recursive:true,force:true});}
});
