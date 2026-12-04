import {randomUUID} from 'node:crypto';
import {isPilot,PRIVACY_VERSION,cleanProfile} from './core.mjs';
import {roleFor} from './roles.mjs';
import {normalizeSearch} from './jobs.mjs';
import {openPresentation} from './presentation.mjs';
export function cleanPreferences(p){
 const {terms,city,modality,minSalary}=p||{};
 if(typeof terms!=='string'||terms.length>200||typeof city!=='string'||city.length>120||!['','Presencial','Remoto','Híbrido'].includes(modality)||!Number.isSafeInteger(minSalary)||minSalary<0||minSalary>10000000)throw Error('Preferencias inválidas');
 const keywords=[...new Set(terms.split(',').map(x=>x.trim()).filter(Boolean))];if(keywords.length>8||keywords.some(x=>x.length>60))throw Error('Máximo ocho palabras clave');
 return {terms:keywords.join(', '),city:city.trim(),modality,minSalary};
}
export function monthlySalary(text){
 // Aceptar exclusivamente importes explícitos en MXN por mes; nunca adivinar moneda o periodicidad.
 const t=String(text||'').trim();const m=t.match(/^\$?\s*(\d{1,9}|\d{1,3}(?:,\d{3})+)(?:\s*[-–]\s*\$?\s*(\d{1,9}|\d{1,3}(?:,\d{3})+))?\s*MXN\s*(?:\/\s*mes|mensuales)$/i);
 if(!m)return null;const low=Number(m[1].replaceAll(',','')),high=m[2]?Number(m[2].replaceAll(',','')):low;return low>0&&high>=low?low:null;
}
export function explainOpportunity(job,prefs,profile={}){
 const text=normalizeSearch(job.title+' '+job.description),professional=normalizeSearch([profile.headline,profile.skills,profile.experience,profile.education].filter(Boolean).join(' '));
 const keywords=prefs.terms.split(',').map(x=>x.trim()).filter(Boolean);
 const matches=keywords.filter(k=>text.includes(normalizeSearch(k)));
 const evidence=matches.filter(k=>professional.includes(normalizeSearch(k)));
 const reasons=[],questions=[];
 if(matches.length)reasons.push('Palabras de interés presentes: '+matches.join(', '));
 if(evidence.length)reasons.push('También aparecen en tu perfil: '+evidence.join(', '));
 if(matches.length>evidence.length)questions.push('¿Qué experiencia puedes confirmar con: '+matches.filter(k=>!evidence.includes(k)).join(', ')+'?');
 const cityOk=!prefs.city||normalizeSearch(job.city).includes(normalizeSearch(prefs.city));
 const modeOk=!prefs.modality||job.modality===prefs.modality;
 const salary=monthlySalary(job.salary),salaryOk=!prefs.minSalary||(salary!==null&&salary>=prefs.minSalary);
 if(prefs.city&&cityOk)reasons.push('Ubicación indicada coincide');
 if(prefs.modality&&modeOk)reasons.push('Modalidad coincide');
 if(prefs.minSalary&&salaryOk)reasons.push('Importe mensual mínimo publicado coincide');
 if(prefs.minSalary&&salary===null)questions.push('Confirma la remuneración mensual con la empresa.');
 return {matchesPreferences:(!keywords.length||matches.length>0)&&cityOk&&modeOk&&salaryOk,reasons,questions};
}
const blank={terms:'',city:'',modality:'',minSalary:0};
export function openAgent(db,jobs){
 db.exec(`CREATE TABLE IF NOT EXISTS agent_preferences (id TEXT PRIMARY KEY,generation TEXT NOT NULL,data TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS agent_submissions (ref TEXT PRIMARY KEY,job TEXT NOT NULL,candidate TEXT NOT NULL,generation TEXT NOT NULL,job_revision INTEGER NOT NULL,profile_revision INTEGER NOT NULL,profile TEXT NOT NULL,created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,UNIQUE(job,candidate,generation));
 CREATE INDEX IF NOT EXISTS agent_submissions_job ON agent_submissions(job);
 CREATE TRIGGER IF NOT EXISTS talvia_delete_agent AFTER DELETE ON users BEGIN DELETE FROM agent_preferences WHERE id=OLD.id; DELETE FROM agent_submissions WHERE candidate=OLD.id OR job IN(SELECT id FROM vacancies WHERE owner=OLD.id); END;
 CREATE TRIGGER IF NOT EXISTS talvia_delete_job_submissions AFTER DELETE ON vacancies BEGIN DELETE FROM agent_submissions WHERE job=OLD.id; END;`);
 const presentation=openPresentation(db);
 function tx(fn){db.exec('BEGIN IMMEDIATE');try{const r=fn();db.exec('COMMIT');return r;}catch(e){db.exec('ROLLBACK');throw e;}}
 function account(id,generation,role){const u=db.prepare('SELECT * FROM users WHERE id=?').get(String(id));return u&&u.generation===generation&&u.consent===PRIVACY_VERSION&&isPilot(id)&&roleFor(id,u)===role?u:null;}
 function vacancy(key){return db.prepare('SELECT * FROM vacancies WHERE id=?').get(key);}
 function approved(j){const owner=j&&account(j.owner,j.generation,'company');return !!(owner?.company&&JSON.parse(owner.company).status==='approved'&&owner.company_revision===j.company_revision);}
 function candidateProfile(u){const p=cleanProfile(JSON.parse(u.profile));return Object.fromEntries(['name','headline','city','education','experience','skills'].map(k=>[k,p[k]]));}
 return {
 preferences(id,generation){if(!account(id,generation,'candidate'))return null;const row=db.prepare('SELECT data FROM agent_preferences WHERE id=? AND generation=?').get(String(id),generation);return row?JSON.parse(row.data):{...blank};},
 save(id,generation,p){const data=cleanPreferences(p);return tx(()=>{if(!account(id,generation,'candidate'))return false;db.prepare('INSERT INTO agent_preferences(id,generation,data) VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET generation=excluded.generation,data=excluded.data').run(String(id),generation,JSON.stringify(data));return true;});},
 shortlist(id,generation,after=''){const u=account(id,generation,'candidate');if(!u)return {items:[],next:null,questions:[]};const p=this.preferences(id,generation),profile=JSON.parse(u.profile);const page=jobs.list(id,generation,after);const questions=[];for(const [k,label] of Object.entries({headline:'¿Qué puesto buscas?',experience:'¿Qué experiencia profesional o proyectos puedes describir?',skills:'¿Qué habilidades deseas registrar?',education:'¿Qué estudios o certificaciones tienes?'}))if(!String(profile[k]||'').trim())questions.push({field:k,text:label});return {items:page.items.map(job=>({...job,...explainOpportunity(job,p,profile),submitted:!!db.prepare('SELECT 1 FROM agent_submissions WHERE job=? AND candidate=? AND generation=?').get(job.id,String(id),generation)})).filter(j=>j.matchesPreferences),next:page.next,questions};},
 submit(id,generation,key,jobRevision,profileRevision,confirm,videoVersion=null){if(confirm!==true||!Number.isSafeInteger(jobRevision)||!Number.isSafeInteger(profileRevision))return null;return tx(()=>{const u=account(id,generation,'candidate'),j=vacancy(key);if(!u||!j||j.status!=='open'||!approved(j)||j.revision!==jobRevision||u.profile_revision!==profileRevision)return null;const p=candidateProfile(u);if(!p.name||!p.headline)return null;if(videoVersion!==null&&(typeof videoVersion!=='string'||presentation.get(id,generation)?.version!==videoVersion))return null;const existing=db.prepare('SELECT ref FROM agent_submissions WHERE job=? AND candidate=? AND generation=?').get(key,String(id),generation);if(existing){if(videoVersion!==null&&!presentation.grant(existing.ref,id,generation,videoVersion))throw Error('Video modificado');return existing.ref;}const ref=randomUUID();db.prepare('INSERT INTO agent_submissions(ref,job,candidate,generation,job_revision,profile_revision,profile) VALUES(?,?,?,?,?,?,?)').run(ref,key,String(id),generation,jobRevision,profileRevision,JSON.stringify(p));if(videoVersion!==null&&!presentation.grant(ref,id,generation,videoVersion))throw Error('Video modificado');return ref;});},
 own(id,generation){if(!account(id,generation,'candidate'))return [];return db.prepare('SELECT s.ref,s.job,s.profile,s.created,v.data,v.status,v.owner,v.generation AS owner_generation,v.company_revision FROM agent_submissions s JOIN vacancies v ON v.id=s.job WHERE s.candidate=? AND s.generation=? ORDER BY s.created DESC LIMIT 100').all(String(id),generation).map(r=>({ref:r.ref,job:r.job,title:JSON.parse(r.data).title,profile:JSON.parse(r.profile),created:r.created,status:r.status==='open'&&approved({...r,generation:r.owner_generation})?'sent':'closed'}));},
 withdraw(id,generation,ref){return tx(()=>{if(!account(id,generation,'candidate'))return false;db.prepare('DELETE FROM agent_submissions WHERE ref=? AND candidate=? AND generation=?').run(ref,String(id),generation);return true;});},
 companyInbox(id,generation,key){if(!account(id,generation,'company'))return null;const j=vacancy(key);if(!j||j.owner!==String(id)||j.generation!==generation||!approved(j))return null;return db.prepare('SELECT s.ref,s.profile,s.created,s.candidate,s.generation FROM agent_submissions s WHERE s.job=? AND s.job_revision=? ORDER BY s.created DESC LIMIT 100').all(key,j.revision).filter(r=>account(r.candidate,r.generation,'candidate')).map(r=>({ref:r.ref,profile:JSON.parse(r.profile),created:r.created,hasVideo:!!presentation.companyVideo(id,generation,r.ref)}));}
 };
}
