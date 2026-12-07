import {DatabaseSync} from 'node:sqlite';
import {mkdirSync,chmodSync} from 'node:fs';
import {join} from 'node:path';
// Dedicated SQLite file: never hold a transaction on the recruitment database.
// OS locks are released when the owning process exits; no stale lock file deletion.
export function openInferenceGate(dir=process.env.DATA_DIR||'./data'){
 mkdirSync(dir,{recursive:true,mode:0o700});const path=join(dir,'inference-gate.db');
 const db=new DatabaseSync(path);chmodSync(path,0o600);db.exec('PRAGMA busy_timeout=0');
 let owner=null;
 return {acquire(){if(owner)return null;try{db.exec('BEGIN IMMEDIATE');}catch(e){if(e.errcode===5||e.errcode===6||/locked|busy/i.test(e.message))return null;throw e;}const token={};owner=token;return ()=>{if(owner!==token)return;try{db.exec('ROLLBACK');}finally{owner=null;}};},close(){if(owner){db.exec('ROLLBACK');owner=null;}db.close();}};
}
// Cloud-only requests still reserve the bot's own slot, but do not lock the local CPU worker.
export function createInferenceSlot(gate){
 let release=null;
 return {get busy(){return release!==null;},begin({local=true}={}){
  if(release)return false;try{release=local?gate.acquire():()=>{};}catch{return false;}return !!release;
 },end(){const fn=release;release=null;fn?.();}};
}
