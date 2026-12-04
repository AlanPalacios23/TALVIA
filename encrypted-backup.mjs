import {randomBytes,createCipheriv,createDecipheriv} from 'node:crypto';
import {readFileSync,writeFileSync,statSync,mkdirSync,rmSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {snapshot} from './backup.mjs';
const MAGIC=Buffer.from('TALVIA-BACKUP-1\n'),MAX=64*1024*1024;
export function initKey(path){mkdirSync(dirname(path),{recursive:true,mode:0o700});writeFileSync(path,randomBytes(32),{mode:0o600,flag:'wx'});}
export function readKey(path){const s=statSync(path);if(!s.isFile()||(s.mode&0o077)!==0||s.size!==32)throw Error('Clave inválida o sin permisos');return readFileSync(path);}
export function encrypt(data,key){if(data.length>MAX)throw Error('Respaldo demasiado grande');const iv=randomBytes(12),c=createCipheriv('aes-256-gcm',key,iv);c.setAAD(MAGIC);return Buffer.concat([MAGIC,iv,c.update(data),c.final(),c.getAuthTag()]);}
export function decrypt(data,key){const n=MAGIC.length;if(data.length<n+28||data.length>MAX+n+28||!data.subarray(0,n).equals(MAGIC))throw Error('Formato inválido');const d=createDecipheriv('aes-256-gcm',key,data.subarray(n,n+12));d.setAAD(MAGIC);d.setAuthTag(data.subarray(-16));return Buffer.concat([d.update(data.subarray(n+12,-16)),d.final()]);}
export function encryptedSnapshot(dataDir,backupDir,keyPath){
 const key=readKey(keyPath);const plain=snapshot(dataDir,backupDir);const folder=dirname(plain);const target=join(folder,'recruitment.talvia.enc');
 try{if(statSync(plain).size>MAX)throw Error('Respaldo supera 64 MiB');const contents=readFileSync(plain),enc=encrypt(contents,key);writeFileSync(target,enc,{mode:0o600,flag:'wx'});if(!decrypt(readFileSync(target),key).equals(contents))throw Error('Verificación fallida');rmSync(plain);return target;}catch(e){rmSync(folder,{recursive:true,force:true});throw e;}
}
