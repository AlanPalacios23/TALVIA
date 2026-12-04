import {isPilot,PRIVACY_VERSION} from './core.mjs';
import {roleFor} from './roles.mjs';
export const commercialPlans=Object.freeze([
 Object.freeze({id:'basic',name:'Basic',fee:399900}),
 Object.freeze({id:'core',name:'Core',fee:699900}),
 Object.freeze({id:'premium',name:'Premium',fee:999900})
]);
export const commercialVersion='pilot-2026-12-04';
export function openCommercial(db,{clock=Date.now}={}){
 db.exec(`CREATE TABLE IF NOT EXISTS commercial_cases(ref TEXT PRIMARY KEY,plan TEXT NOT NULL,fee INTEGER NOT NULL,policy TEXT NOT NULL,revision INTEGER NOT NULL,quoted INTEGER NOT NULL,confirmed INTEGER,reviewed INTEGER,status TEXT NOT NULL CHECK(status IN('quoted','confirmed','disputed','reviewed','void')));
 CREATE TRIGGER IF NOT EXISTS talvia_delete_commercial AFTER DELETE ON agent_submissions BEGIN DELETE FROM commercial_cases WHERE ref=OLD.ref; END;`);
 function account(id,g,role){const u=db.prepare('SELECT * FROM users WHERE id=?').get(String(id));return u&&u.generation===g&&u.consent===PRIVACY_VERSION&&isPilot(id)&&roleFor(id,u)===role?u:null;}
 function context(ref){const r=db.prepare("SELECT s.ref,s.candidate,s.generation,v.owner,v.generation AS owner_generation,v.status AS job_status,v.revision AS job_revision,s.job_revision AS submitted_revision,v.company_revision,COALESCE(f.stage,'sent') AS stage FROM agent_submissions s JOIN vacancies v ON v.id=s.job LEFT JOIN followup_state f ON f.ref=s.ref WHERE s.ref=?").get(ref);if(!r)return null;const c=account(r.candidate,r.generation,'candidate'),o=account(r.owner,r.owner_generation,'company');return c&&o&&JSON.parse(o.company||'null')?.status==='approved'&&o.company_revision===r.company_revision?r:null;}
 function allowed(id,g,r,role){return !!r&&(role==='candidate'?r.candidate===String(id)&&r.generation===g:role==='company'?r.owner===String(id)&&r.owner_generation===g:role==='admin'&&!!account(id,g,'admin'));}
 function read(ref){return db.prepare('SELECT * FROM commercial_cases WHERE ref=?').get(ref);}
 function tx(fn){db.exec('BEGIN IMMEDIATE');try{const out=fn();db.exec('COMMIT');return out;}catch(e){db.exec('ROLLBACK');throw e;}}
 function dto(r,caseRow,role){const c=caseRow;return {ref:r.ref,stage:r.stage,simulation:true,canQuote:role==='company'&&!c&&r.job_status==='open'&&r.job_revision===r.submitted_revision&&['sent','reviewing','info_requested','exercise_requested','interview_requested','offer','offer_accepted'].includes(r.stage),canConfirm:role==='candidate'&&r.stage==='hired'&&c?.status==='quoted',case:c?{status:c.status,revision:c.revision,...(role==='candidate'?{}:{plan:c.plan,fee:c.fee,policy:c.policy,currency:'MXN'}),quoted:c.quoted,confirmed:c.confirmed,reviewed:c.reviewed}:null};}
 return {
  get(id,g,ref,role){const r=context(ref);return allowed(id,g,r,role)?dto(r,read(ref),role):null;},
  quote(id,g,ref,plan,confirm){if(confirm!==true)return false;const p=commercialPlans.find(x=>x.id===plan);if(!p)return false;return tx(()=>{const r=context(ref);if(!allowed(id,g,r,'company')||!dto(r,read(ref),'company').canQuote)return false;db.prepare("INSERT INTO commercial_cases(ref,plan,fee,policy,revision,quoted,status) VALUES(?,?,?,?,1,?,'quoted')").run(ref,p.id,p.fee,commercialVersion,clock());return true;});},
  confirm(id,g,ref,revision,decision,confirm){if(confirm!==true||!Number.isSafeInteger(revision)||!['joined','not_joined'].includes(decision))return false;return tx(()=>{const r=context(ref),c=read(ref);if(!allowed(id,g,r,'candidate')||r.stage!=='hired'||!c||c.status!=='quoted'||c.revision!==revision)return false;return db.prepare("UPDATE commercial_cases SET status=?,revision=revision+1,confirmed=? WHERE ref=? AND revision=?").run(decision==='joined'?'confirmed':'disputed',clock(),ref,revision).changes===1;});},
  review(id,g,ref,revision,decision,confirm){if(confirm!==true||!Number.isSafeInteger(revision)||!['review','void'].includes(decision))return false;return tx(()=>{const r=context(ref),c=read(ref);if(!allowed(id,g,r,'admin')||!c||c.revision!==revision||!['quoted','confirmed','disputed'].includes(c.status)||decision==='review'&&(c.status!=='confirmed'||r.stage!=='hired'))return false;return db.prepare('UPDATE commercial_cases SET status=?,revision=revision+1,reviewed=? WHERE ref=? AND revision=?').run(decision==='review'?'reviewed':'void',clock(),ref,revision).changes===1;});},
  list(id,g,role,after=''){if(!account(id,g,role)||!['company','admin'].includes(role)||typeof after!=='string'||after&&!/^[a-f0-9-]{36}$/.test(after))return null;const rows=role==='company'?db.prepare('SELECT c.ref FROM commercial_cases c JOIN agent_submissions s ON s.ref=c.ref JOIN vacancies v ON v.id=s.job WHERE v.owner=? AND v.generation=? AND c.ref>? ORDER BY c.ref LIMIT 51').all(String(id),g,after):db.prepare('SELECT ref FROM commercial_cases WHERE ref>? ORDER BY ref LIMIT 51').all(after);return {simulation:true,items:rows.slice(0,50).map(({ref})=>this.get(id,g,ref,role)).filter(Boolean),next:rows.length>50?rows[49].ref:null};}
 };
}
