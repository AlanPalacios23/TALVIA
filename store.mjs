import {DatabaseSync} from 'node:sqlite';
import {mkdirSync,chmodSync} from 'node:fs';
import {join} from 'node:path';
import {PRIVACY_VERSION} from './core.mjs';
export function openStore(dir=process.env.DATA_DIR||'./data'){
 mkdirSync(dir,{recursive:true,mode:0o700});chmodSync(dir,0o700);
 const path=join(dir,'recruitment.db');const db=new DatabaseSync(path);chmodSync(path,0o600);
 db.exec("PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY, consent TEXT, profile TEXT NOT NULL DEFAULT '{}', company TEXT, cv TEXT, updated TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);");
 const writes=Object.fromEntries(['profile','company','cv'].map(k=>[k,db.prepare('UPDATE users SET '+k+'=?,updated=CURRENT_TIMESTAMP WHERE id=? AND consent=?')]));
 const write=(k,id,p)=>Number(writes[k].run(JSON.stringify(p),String(id),PRIVACY_VERSION).changes)===1;
 return {db,get(id){const r=db.prepare('SELECT * FROM users WHERE id=?').get(String(id));return r?{id:r.id,consent:r.consent,profile:JSON.parse(r.profile),company:r.company?JSON.parse(r.company):null,cv:r.cv?JSON.parse(r.cv):null}:null;},
 consent(id,v){db.prepare('INSERT INTO users(id,consent) VALUES (?,?) ON CONFLICT(id) DO UPDATE SET consent=excluded.consent,updated=CURRENT_TIMESTAMP').run(String(id),v);},
 profile(id,p){return write('profile',id,p);},company(id,p){return write('company',id,p);},cv(id,p){return write('cv',id,p);},
 remove(id){return Number(db.prepare('DELETE FROM users WHERE id=?').run(String(id)).changes)===1;},
 counts(){return db.prepare('SELECT count(*) AS users, count(company) AS companies, count(cv) AS cvs FROM users WHERE consent=?').get(PRIVACY_VERSION);},
 ready(){return db.prepare('SELECT 1 AS ok FROM users LIMIT 1').get()!==undefined||db.prepare('SELECT 1 AS ok').get().ok===1;}
 };
}
