import {createHash} from 'node:crypto';
import {openAdminMfa} from './admin-mfa.mjs';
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
const quote=name=>'"'+String(name).replaceAll('"','""')+'"';
export function fingerprints(db,schema=null){
 const result={};const tables=schema??Object.fromEntries(db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all().map(({name})=>[name,db.prepare('PRAGMA table_info('+quote(name)+')').all().map(x=>x.name)]));
 for(const [name,columns] of Object.entries(tables)){
  if(!columns.length)throw Error('Esquema no verificable');const projection=columns.map(quote).join(',');const order=columns.flatMap(k=>['typeof('+quote(k)+')',quote(k)+' COLLATE BINARY']).join(',');
  const stmt=db.prepare('SELECT '+projection+' FROM '+quote(name)+' ORDER BY '+order);stmt.setReadBigInts(true);const hash=createHash('sha256');let n=0;
  for(const row of stmt.iterate()){const values=columns.map(k=>{const v=row[k];return typeof v==='bigint'?['integer',String(v)]:v instanceof Uint8Array?['blob',Buffer.from(v).toString('base64')]:[typeof v,v];});hash.update(JSON.stringify(values)+'\n');n++;}
  Object.defineProperty(result,name,{value:{columns,n,digest:hash.digest('hex')},enumerable:true});
 }
 return result;
}
export function assertPreserved(db,before){const actual=fingerprints(db,Object.fromEntries(Object.entries(before).map(([k,v])=>[k,v.columns])));for(const [name,v] of Object.entries(before))if(actual[name].n!==v.n||actual[name].digest!==v.digest)throw Error('Contenido de tabla modificado: '+name);}
function integrity(db){if(db.prepare('PRAGMA integrity_check').get().integrity_check!=='ok')throw Error('Integridad inválida');}
export function rehearseUpgrade(archive,keyPath=join(homedir(),'.config/talvia/backup.key')){
 if(!statSync(archive).isFile()||statSync(archive).size>65*1024*1024)throw Error('Respaldo inválido');
 const dir=mkdtempSync(join(tmpdir(),'talvia-migration-'));let db,store;try{
  const path=join(dir,'recruitment.db');writeFileSync(path,decrypt(readFileSync(archive),readKey(keyPath)),{mode:0o600,flag:'wx'});
  db=new DatabaseSync(path,{readOnly:true});integrity(db);const before=counts(db),original=fingerprints(db);let migrated=null;if(!Object.hasOwn(before,'users'))throw Error('Esquema original inválido');db.close();db=null;
  for(let pass=0;pass<2;pass++){store=openStore(dir);const jobs=openJobs(store.db);openAgent(store.db,jobs);openAdminMfa(store.db);integrity(store.db);assertPreserved(store.db,original);if(migrated)assertPreserved(store.db,migrated);else migrated=fingerprints(store.db);const after=counts(store.db);
   for(const [table,n] of Object.entries(before))if(after[table]!==n)throw Error('Cambió el total de registros en '+table);
   for(const table of tables)if(!Object.hasOwn(after,table))throw Error('Falta tabla '+table);
   store.db.close();store=null;
  }
  return {ok:true,passes:2};
 }finally{db?.close();store?.db.close();rmSync(dir,{recursive:true,force:true});}
}
