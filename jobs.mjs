import {randomUUID} from 'node:crypto';
import {PRIVACY_VERSION,isPilot} from './core.mjs';
import {roleFor} from './roles.mjs';
const fields={title:120,city:120,description:2500,salary:120,modality:40};
export function cleanJob(p){const out={};for(const [k,n] of Object.entries(fields)){if(typeof p?.[k]!=='string'||p[k].length>n)throw Error('Campo inválido');out[k]=p[k].trim();}if(!out.title||!out.city||!out.description||!['Presencial','Remoto','Híbrido'].includes(out.modality))throw Error('Completa los campos requeridos');return out;}
export function openJobs(db){
 db.exec(`CREATE TABLE IF NOT EXISTS vacancies(id TEXT PRIMARY KEY, owner TEXT NOT NULL, generation TEXT NOT NULL, company_revision INTEGER NOT NULL, data TEXT NOT NULL, status TEXT NOT NULL CHECK(status IN ('open','closed')), created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
 CREATE INDEX IF NOT EXISTS vacancies_owner ON vacancies(owner,generation);
 CREATE TABLE IF NOT EXISTS applications(job TEXT NOT NULL, candidate TEXT NOT NULL, generation TEXT NOT NULL, created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY(job,candidate));
 CREATE TRIGGER IF NOT EXISTS talvia_delete_jobs AFTER DELETE ON users BEGIN DELETE FROM applications WHERE candidate=OLD.id OR job IN (SELECT id FROM vacancies WHERE owner=OLD.id); DELETE FROM vacancies WHERE owner=OLD.id; END;`);
 function tx(fn){db.exec('BEGIN IMMEDIATE');try{const r=fn();db.exec('COMMIT');return r;}catch(e){db.exec('ROLLBACK');throw e;}}
 function user(id,generation,role){const u=db.prepare('SELECT id,generation,role,consent,company,company_revision FROM users WHERE id=?').get(String(id));return u&&u.generation===generation&&u.consent===PRIVACY_VERSION&&roleFor(id,u)===role&&isPilot(id)?u:null;}
 function company(id,generation){const u=user(id,generation,'company');return u&&u.company&&JSON.parse(u.company).status==='approved'?u:null;}
 function visible(j){return j?.status==='open'&&company(j.owner,j.generation)?.company_revision===j.company_revision;}
 function job(id){return db.prepare('SELECT * FROM vacancies WHERE id=?').get(id);}
 function dto(j){const owner=db.prepare('SELECT company FROM users WHERE id=?').get(j.owner);return {id:j.id,...JSON.parse(j.data),company:owner?.company?JSON.parse(owner.company).name:'Empresa',status:visible(j)?'open':'closed',created:j.created};}
 return {
 publish(id,generation,p){const data=cleanJob(p);return tx(()=>{const u=company(id,generation);if(!u)return null;const count=db.prepare('SELECT count(*) AS n FROM vacancies WHERE owner=? AND generation=?').get(String(id),generation).n;if(count>=100)return null;const key=randomUUID();db.prepare("INSERT INTO vacancies(id,owner,generation,company_revision,data,status) VALUES (?,?,?,?,?,'open')").run(key,String(id),generation,u.company_revision,JSON.stringify(data));return key;});},
 mine(id,generation){if(!user(id,generation,'company'))return [];return db.prepare('SELECT * FROM vacancies WHERE owner=? AND generation=? ORDER BY created DESC,id DESC LIMIT 100').all(String(id),generation).map(j=>({...dto(j),applications:db.prepare("SELECT count(*) AS n FROM applications a JOIN users u ON u.id=a.candidate AND u.generation=a.generation WHERE a.job=? AND u.consent=? AND u.role='candidate'").get(j.id,PRIVACY_VERSION).n}));},
 list(id,generation,after=''){if(!user(id,generation,'candidate'))return {items:[],next:null};const rows=db.prepare("SELECT * FROM vacancies WHERE status='open' AND id>? ORDER BY id LIMIT 50").all(after);return {items:rows.filter(visible).map(j=>({...dto(j),applied:!!db.prepare('SELECT 1 FROM applications WHERE job=? AND candidate=? AND generation=?').get(j.id,String(id),generation)})),next:rows.length===50?rows.at(-1).id:null};},
 close(id,generation,key){return tx(()=>{if(!user(id,generation,'company'))return false;return Number(db.prepare("UPDATE vacancies SET status='closed' WHERE id=? AND owner=? AND generation=?").run(key,String(id),generation).changes)===1;});},
 apply(id,generation,key){return tx(()=>{if(!user(id,generation,'candidate')||!visible(job(key)))return false;db.prepare('INSERT OR IGNORE INTO applications(job,candidate,generation) VALUES (?,?,?)').run(key,String(id),generation);return true;});},
 withdraw(id,generation,key){return tx(()=>{if(!user(id,generation,'candidate'))return false;db.prepare('DELETE FROM applications WHERE job=? AND candidate=? AND generation=?').run(key,String(id),generation);return true;});},
 applications(id,generation){if(!user(id,generation,'candidate'))return [];return db.prepare('SELECT v.* FROM vacancies v JOIN applications a ON a.job=v.id WHERE a.candidate=? AND a.generation=? ORDER BY a.created DESC LIMIT 100').all(String(id),generation).map(dto);}
 };
}
