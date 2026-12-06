import {isPilot,PRIVACY_VERSION} from './core.mjs';
import {roleFor} from './roles.mjs';
import {safeCoaching} from './contextual-chat.mjs';

// Candidate-authored factual summary, never an automated assessment.
export function cleanInterviewReport(value){
 if(typeof value!=='string'||value.length>900)throw Error('Informe inválido');
 const text=safeCoaching(value);
 if(!text||text.length<10)throw Error('Informe inválido o con información no permitida');
 return text;
}
export function openInterviewReports(db,{clock=Date.now}={}){
 db.exec("CREATE TABLE IF NOT EXISTS interview_reports(submission TEXT PRIMARY KEY, candidate TEXT NOT NULL,generation TEXT NOT NULL,slot_revision INTEGER NOT NULL,revision INTEGER NOT NULL,summary TEXT NOT NULL,shared INTEGER NOT NULL CHECK(shared IN (0,1)),updated INTEGER NOT NULL); CREATE TRIGGER IF NOT EXISTS talvia_delete_interview_report AFTER DELETE ON agent_submissions BEGIN DELETE FROM interview_reports WHERE submission=OLD.ref; END;");
 function account(id,g,role){const u=db.prepare('SELECT * FROM users WHERE id=?').get(String(id));return u&&u.generation===g&&u.consent===PRIVACY_VERSION&&isPilot(id)&&roleFor(id,u)===role?u:null;}
 function context(ref){return db.prepare("SELECT s.candidate,s.generation,s.job_revision,v.owner,v.generation AS owner_generation,v.revision AS job_now,v.status AS job_status,v.company_revision,i.revision AS slot_revision,i.status AS slot_status,i.end,f.stage FROM agent_submissions s JOIN vacancies v ON v.id=s.job LEFT JOIN interview_slots i ON i.submission=s.ref LEFT JOIN followup_state f ON f.ref=s.ref WHERE s.ref=?").get(ref);}
 function existing(ref){return db.prepare('SELECT * FROM interview_reports WHERE submission=?').get(ref);}
 function own(r,id,g){return r&&r.candidate===String(id)&&r.generation===g&&account(id,g,'candidate');}
 function eligible(r){if(!r||r.job_status!=='open'||r.job_now!==r.job_revision||['not_selected','offer_declined'].includes(r.stage)||r.slot_status!=='confirmed'||!Number.isSafeInteger(r.end)||r.end>clock()||!account(r.candidate,r.generation,'candidate'))return false;const o=account(r.owner,r.owner_generation,'company');return !!(o&&JSON.parse(o.company||'null')?.status==='approved'&&o.company_revision===r.company_revision);}
 function current(r,x){return !!(x&&r&&x.candidate===r.candidate&&x.generation===r.generation&&x.slot_revision===r.slot_revision);}
 function tx(fn){db.exec('BEGIN IMMEDIATE');try{const x=fn();db.exec('COMMIT');return x;}catch(e){db.exec('ROLLBACK');throw e;}}
 return {
  candidate(id,g,ref){const r=context(ref);if(!own(r,id,g))return null;const x=existing(ref),ok=current(r,x)&&eligible(r);return {revision:x?.revision||0,summary:x?.summary||'',shared:!!(ok&&x.shared),canShare:eligible(r),slotRevision:r.slot_revision??null};},
  company(id,g,ref){const r=context(ref);if(!eligible(r)||r.owner!==String(id)||r.owner_generation!==g)return null;const x=existing(ref);return current(r,x)&&x.shared?{summary:x.summary,updated:x.updated,source:'candidate',revision:x.revision}:null;},
  save(id,g,ref,{revision,slotRevision,summary,confirm}={}){if(confirm!==true||!Number.isSafeInteger(revision)||revision<0||!Number.isSafeInteger(slotRevision))return false;const text=cleanInterviewReport(summary);return tx(()=>{const r=context(ref),x=existing(ref);if(!own(r,id,g)||!eligible(r)||r.slot_revision!==slotRevision||(x?.revision||0)!==revision)return false;db.prepare("INSERT INTO interview_reports(submission,candidate,generation,slot_revision,revision,summary,shared,updated) VALUES(?,?,?,?,?,?,0,?) ON CONFLICT(submission) DO UPDATE SET slot_revision=excluded.slot_revision,revision=excluded.revision,summary=excluded.summary,shared=0,updated=excluded.updated").run(ref,String(id),g,slotRevision,revision+1,text,clock());return true;});},
  share(id,g,ref,{revision,confirm}={}){if(confirm!==true||!Number.isSafeInteger(revision))return false;return tx(()=>{const r=context(ref),x=existing(ref);if(!own(r,id,g)||!eligible(r)||!current(r,x)||!x.summary||x.revision!==revision)return false;return db.prepare('UPDATE interview_reports SET shared=1,revision=revision+1,updated=? WHERE submission=? AND revision=?').run(clock(),ref,revision).changes===1;});},
  revoke(id,g,ref,{revision,confirm,remove=false}={}){if(confirm!==true||!Number.isSafeInteger(revision)||typeof remove!=='boolean')return false;return tx(()=>{const r=context(ref),x=existing(ref);if(!own(r,id,g)||!x||x.revision!==revision)return false;return db.prepare("UPDATE interview_reports SET shared=0,summary=CASE WHEN ? THEN '' ELSE summary END,revision=revision+1,updated=? WHERE submission=? AND revision=?").run(Number(remove),clock(),ref,revision).changes===1;});}
 };
}
