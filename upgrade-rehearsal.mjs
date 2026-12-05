import {DatabaseSync} from 'node:sqlite';
import {mkdtempSync,readFileSync,statSync,writeFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir,homedir} from 'node:os';
import {decrypt,readKey} from './encrypted-backup.mjs';
import {openStore} from './store.mjs';
import {openJobs} from './jobs.mjs';
import {openAgent} from './agent.mjs';
const tables=['users','company_review_history','vacancies','applications','agent_submissions','followup_state','followup_events','commercial_cases','commercial_statements','commercial_payment_lab','commercial_payment_lab_events'];
function counts(db){return Object.fromEntries(tables.filter(t=>db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(t)).map(t=>[t,db.prepare('SELECT count(*) AS n FROM '+t).get().n]));}
function integrity(db){if(db.prepare('PRAGMA integrity_check').get().integrity_check!=='ok')throw Error('Integridad inválida');}
export function rehearseUpgrade(archive,keyPath=join(homedir(),'.config/talvia/backup.key')){
 if(!statSync(archive).isFile()||statSync(archive).size>65*1024*1024)throw Error('Respaldo inválido');
 const dir=mkdtempSync(join(tmpdir(),'talvia-migration-'));let db,store;try{
  const path=join(dir,'recruitment.db');writeFileSync(path,decrypt(readFileSync(archive),readKey(keyPath)),{mode:0o600,flag:'wx'});
  db=new DatabaseSync(path,{readOnly:true});integrity(db);const before=counts(db);if(!Object.hasOwn(before,'users'))throw Error('Esquema original inválido');db.close();db=null;
  for(let pass=0;pass<2;pass++){store=openStore(dir);const jobs=openJobs(store.db);openAgent(store.db,jobs);integrity(store.db);const after=counts(store.db);
   for(const [table,n] of Object.entries(before))if(after[table]!==n)throw Error('Cambió el total de registros en '+table);
   for(const table of tables)if(!Object.hasOwn(after,table))throw Error('Falta tabla '+table);
   store.db.close();store=null;
  }
  return {ok:true,passes:2};
 }finally{db?.close();store?.db.close();rmSync(dir,{recursive:true,force:true});}
}
