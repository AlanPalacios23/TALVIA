import {DatabaseSync} from 'node:sqlite';
import {mkdirSync,mkdtempSync,chmodSync,rmSync,statSync} from 'node:fs';
import {join,resolve} from 'node:path';
export function snapshot(dataDir,backupDir){
 const source=resolve(dataDir,'recruitment.db');
 if(!statSync(source).isFile())throw Error('Base no disponible');
 mkdirSync(backupDir,{recursive:true,mode:0o700});
 if((statSync(backupDir).mode&0o077)!==0)throw Error('Directorio de respaldo no privado');
 const folder=mkdtempSync(join(resolve(backupDir),'snapshot-'));
 chmodSync(folder,0o700);
 const target=join(folder,'recruitment.db');let db,check;
 try{
  db=new DatabaseSync(source,{readOnly:true});db.exec('PRAGMA busy_timeout=5000');
  db.prepare('VACUUM INTO ?').run(target);chmodSync(target,0o600);
  check=new DatabaseSync(target,{readOnly:true});
  if(check.prepare('PRAGMA integrity_check').get().integrity_check!=='ok')throw Error('Integridad incorrecta');
  check.prepare('SELECT count(*) FROM users').get();
  return target;
 }catch(e){rmSync(folder,{recursive:true,force:true});throw e;}
 finally{check?.close();db?.close();}
}
