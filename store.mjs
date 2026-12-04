import {DatabaseSync} from 'node:sqlite';
import {mkdirSync,chmodSync} from 'node:fs';
import {join} from 'node:path';
export function openStore(dir=process.env.DATA_DIR||'./data'){
 mkdirSync(dir,{recursive:true,mode:0o700}); chmodSync(dir,0o700); const path=join(dir,'recruitment.db'); const db=new DatabaseSync(path); chmodSync(path,0o600);
 db.exec(`PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY, consent TEXT, profile TEXT NOT NULL DEFAULT '{}', company TEXT, cv TEXT, updated TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);`);
 return {db, ensure(id){db.prepare('INSERT OR IGNORE INTO users(id) VALUES (?)').run(String(id));}, get(id){const r=db.prepare('SELECT * FROM users WHERE id=?').get(String(id));return r?{id:r.id,consent:r.consent,profile:JSON.parse(r.profile),company:r.company?JSON.parse(r.company):null,cv:r.cv?JSON.parse(r.cv):null}:null;}, consent(id,v){this.ensure(id);db.prepare('UPDATE users SET consent=? WHERE id=?').run(v,String(id));}, profile(id,p){db.prepare('UPDATE users SET profile=?,updated=CURRENT_TIMESTAMP WHERE id=?').run(JSON.stringify(p),String(id));}, company(id,p){db.prepare('UPDATE users SET company=? WHERE id=?').run(JSON.stringify(p),String(id));}, cv(id,p){db.prepare('UPDATE users SET cv=? WHERE id=?').run(JSON.stringify(p),String(id));}, remove(id){db.prepare('DELETE FROM users WHERE id=?').run(String(id));}, counts(){return db.prepare('SELECT count(*) AS users, count(company) AS companies, count(cv) AS cvs FROM users WHERE consent IS NOT NULL').get();}};
}
