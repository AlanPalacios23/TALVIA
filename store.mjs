import {openCloudConsent} from './cloud-consent.mjs';
import {DatabaseSync} from 'node:sqlite';
import {mkdirSync,chmodSync} from 'node:fs';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {PRIVACY_VERSION,isPilot} from './core.mjs';
import {selectableRoles,roleFor} from './roles.mjs';
import {publicCompany,reviewTransition,reviewReason} from './company-review.mjs';
export function openStore(dir=process.env.DATA_DIR||'./data'){
 mkdirSync(dir,{recursive:true,mode:0o700});chmodSync(dir,0o700);
 const path=join(dir,'recruitment.db');const db=new DatabaseSync(path);chmodSync(path,0o600);
 db.exec("PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY, consent TEXT, profile TEXT NOT NULL DEFAULT '{}', company TEXT, cv TEXT, updated TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);");
 // Serializar la migración entre bot y servidor; el esquema anterior sigue siendo compatible.
 db.exec('BEGIN IMMEDIATE');try{
  if(!db.prepare('PRAGMA table_info(users)').all().some(c=>c.name==='role')){
   db.exec("ALTER TABLE users ADD COLUMN role TEXT CHECK(role IN ('candidate','company') OR role IS NULL)");
   db.exec("UPDATE users SET role='candidate' WHERE company IS NULL AND (profile <> '{}' OR cv IS NOT NULL); UPDATE users SET role='company' WHERE company IS NOT NULL AND profile='{}' AND cv IS NULL;");
  }
  const cols=new Set(db.prepare('PRAGMA table_info(users)').all().map(c=>c.name));
  if(!cols.has('generation'))db.exec('ALTER TABLE users ADD COLUMN generation TEXT');db.exec('UPDATE users SET generation=lower(hex(randomblob(16))) WHERE generation IS NULL');
  for(const k of ['profile','company','cv'])if(!cols.has(k+'_revision'))db.exec('ALTER TABLE users ADD COLUMN '+k+'_revision INTEGER NOT NULL DEFAULT 0');
  db.exec(`CREATE TABLE IF NOT EXISTS company_review_history(generation TEXT NOT NULL, revision INTEGER NOT NULL, status TEXT NOT NULL CHECK(status IN ('pending','approved','rejected','suspended')), at INTEGER NOT NULL, PRIMARY KEY(generation,revision));
  CREATE INDEX IF NOT EXISTS users_company_generation ON users(generation) WHERE role='company' AND company IS NOT NULL;
  CREATE TRIGGER IF NOT EXISTS company_history_revision AFTER UPDATE OF company_revision ON users WHEN NEW.role='company' AND NEW.company IS NOT NULL AND json_extract(NEW.company,'$.status') IN ('pending','approved','rejected','suspended') AND NEW.company_revision>OLD.company_revision BEGIN INSERT INTO company_review_history VALUES(NEW.generation,NEW.company_revision,json_extract(NEW.company,'$.status'),unixepoch()*1000); END;
  CREATE TRIGGER IF NOT EXISTS company_history_delete AFTER DELETE ON users BEGIN DELETE FROM company_review_history WHERE generation=OLD.generation; END;`);
  db.exec('COMMIT');
 }catch(e){db.exec('ROLLBACK');db.close();throw e;}
 db.function('talvia_company_allowed',{deterministic:false},id=>Number(isPilot(id)&&roleFor(id,{role:'company'})==='company'));
 const writes=Object.fromEntries(['profile','company','cv'].map(k=>[k,db.prepare('UPDATE users SET '+k+'=?, '+k+'_revision='+k+'_revision+1,updated=CURRENT_TIMESTAMP WHERE id=? AND consent=? AND role=? AND (? IS NULL OR generation=?) AND (? IS NULL OR '+k+'_revision=?)')]));
 const write=(k,id,p,expected={})=>Number(writes[k].run(p===null?null:JSON.stringify(p),String(id),PRIVACY_VERSION,k==='company'?'company':'candidate',expected.generation??null,expected.generation??null,expected.revision??null,expected.revision??null).changes)===1;
 const cloudConsent=openCloudConsent(db);
 return {db,cloudConsent,get(id){const r=db.prepare('SELECT * FROM users WHERE id=?').get(String(id));return r?{id:r.id,consent:r.consent,role:r.role,generation:r.generation,revisions:{profile:r.profile_revision,company:r.company_revision,cv:r.cv_revision},profile:JSON.parse(r.profile),company:r.company?JSON.parse(r.company):null,cv:r.cv?JSON.parse(r.cv):null}:null;},
 consent(id,v){db.prepare('INSERT INTO users(id,consent,generation) VALUES (?,?,?) ON CONFLICT(id) DO UPDATE SET consent=excluded.consent,updated=CURRENT_TIMESTAMP').run(String(id),v,randomUUID());},
 consentCurrent(id,v,expected){if(expected===null)return db.prepare('INSERT INTO users(id,consent,generation) VALUES (?,?,?) ON CONFLICT(id) DO NOTHING').run(String(id),v,randomUUID()).changes===1;return typeof expected==='string'&&db.prepare('UPDATE users SET consent=?,updated=CURRENT_TIMESTAMP WHERE id=? AND generation=?').run(v,String(id),expected).changes===1;},
 selectRole(id,role,generation=null){if(!selectableRoles.includes(role))return false;return Number(db.prepare('UPDATE users SET role=?,updated=CURRENT_TIMESTAMP WHERE id=? AND consent=? AND (role IS NULL OR role=?) AND (? IS NULL OR generation=?)').run(role,String(id),PRIVACY_VERSION,role,generation,generation).changes)===1;},
 profile(id,p,e){return write('profile',id,p,e);},company(id,p,e){return write('company',id,p,e);},cv(id,p,e){return write('cv',id,p,e);},removeCv(id,e){return write('cv',id,null,e);},
 remove(id,generation=null){return Number(db.prepare('DELETE FROM users WHERE id=? AND (? IS NULL OR generation=?)').run(String(id),generation,generation).changes)===1;},
 listCompanies(after='',limit=50,status=''){if(status&&!['pending','approved','rejected','suspended'].includes(status))throw Error('Estado inválido');if(!Number.isSafeInteger(limit)||limit<1||limit>51)throw Error('Límite inválido');return db.prepare("SELECT id,generation,company,company_revision FROM users WHERE consent=? AND role='company' AND company IS NOT NULL AND generation>? AND talvia_company_allowed(id)=1 AND (?='' OR json_extract(company,'$.status')=?) ORDER BY generation LIMIT ?").all(PRIVACY_VERSION,after,status,status,limit).map(r=>({id:r.id,ref:r.generation,revision:r.company_revision,company:publicCompany(JSON.parse(r.company))}));},
 companyHistory(ref){const row=this.companyByRef(ref);if(!row||!isPilot(row.id)||roleFor(row.id,{role:'company'})!=='company')return null;const events=db.prepare('SELECT revision,status,at FROM company_review_history WHERE generation=? ORDER BY revision DESC LIMIT 101').all(ref);return {currentRevision:row.revision,currentStatus:row.company.status,events:events.slice(0,100),truncated:events.length>100};},
 companyByRef(ref){const r=db.prepare("SELECT id,generation,company,company_revision FROM users WHERE consent=? AND role='company' AND company IS NOT NULL AND generation=?").get(PRIVACY_VERSION,ref);return r?{id:r.id,ref:r.generation,revision:r.company_revision,company:publicCompany(JSON.parse(r.company))}:null;},
 reviewCompany(ref,revision,status,reason){const row=this.companyByRef(ref);if(!row||row.revision!==revision||!reviewTransition(row.company.status,status))return false;const review=reviewReason(reason);return write('company',row.id,{...row.company,status,reviewReason:review,reviewedAt:new Date().toISOString()},{generation:ref,revision});},
 counts(){return db.prepare("SELECT count(*) AS users, count(CASE WHEN role='candidate' THEN 1 END) AS candidates, count(CASE WHEN role='company' THEN 1 END) AS companyAccounts, count(CASE WHEN role IS NULL THEN 1 END) AS unassigned, count(CASE WHEN role='company' AND company IS NOT NULL THEN 1 END) AS companies, count(CASE WHEN role='candidate' AND cv IS NOT NULL THEN 1 END) AS cvs FROM users WHERE consent=?").get(PRIVACY_VERSION);},
 ready(){return db.prepare('SELECT 1 AS ok FROM users LIMIT 1').get()!==undefined||db.prepare('SELECT 1 AS ok').get().ok===1;}
 };
}
