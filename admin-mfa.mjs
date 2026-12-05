import {createHmac,createHash,randomBytes,timingSafeEqual} from 'node:crypto';
import {openSync,closeSync,fstatSync,readFileSync,constants,lstatSync} from 'node:fs';
import {join} from 'node:path';
import {homedir} from 'node:os';
export const mfaRequired=(env=process.env)=>env.ADMIN_MFA_REQUIRED==='true';
export const mfaDir=()=>join(homedir(),'.config','talvia','mfa');
export const validAdminId=id=>/^[1-9]\d{0,15}$/.test(String(id))&&Number.isSafeInteger(Number(id));
export function privateMfaDir(dir=mfaDir()){const s=lstatSync(dir);if(!s.isDirectory()||(s.mode&0o077)!==0||(process.getuid&&s.uid!==process.getuid()))throw Error('Directorio MFA no privado');return dir;}
export function readAdminKey(id,dir=mfaDir()){
 if(!validAdminId(id))throw Error('Administrador inválido');
 const fd=openSync(join(privateMfaDir(dir),String(id)+'.key'),constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
 try{const s=fstatSync(fd);if(!s.isFile()||s.size!==20||(s.mode&0o077)!==0||(process.getuid&&s.uid!==process.getuid()))throw Error('Clave MFA inválida');return readFileSync(fd);}finally{closeSync(fd);}
}
export function base32(bytes){const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';let bits=0,n=0,out='';for(const b of bytes){n=(n<<8)|b;bits+=8;while(bits>=5){bits-=5;out+=alphabet[(n>>bits)&31];}}if(bits)out+=alphabet[(n<<(5-bits))&31];return out;}
export function totp(key,step,digits=6){const counter=Buffer.alloc(8);counter.writeBigUInt64BE(BigInt(step));const mac=createHmac('sha1',key).update(counter).digest(),offset=mac.at(-1)&15;return String((mac.readUInt32BE(offset)&0x7fffffff)%10**digits).padStart(digits,'0');}
const hash=x=>createHash('sha256').update(x).digest('hex');
const equalHash=(a,b)=>timingSafeEqual(Buffer.from(a,'hex'),Buffer.from(b,'hex'));
export function openAdminMfa(db,{clock=Date.now,keyFor=readAdminKey,eligible=()=>false,ttl=300000}={}){
 db.exec("CREATE TABLE IF NOT EXISTS admin_mfa_state(id TEXT PRIMARY KEY,last_step INTEGER NOT NULL DEFAULT -1,attempts INTEGER NOT NULL DEFAULT 0,window_until INTEGER NOT NULL DEFAULT 0); CREATE TABLE IF NOT EXISTS admin_mfa_document_grants(id TEXT PRIMARY KEY,generation TEXT NOT NULL,ref TEXT NOT NULL,revision INTEGER NOT NULL,expires INTEGER NOT NULL,key_hash TEXT NOT NULL); CREATE TRIGGER IF NOT EXISTS admin_mfa_grant_delete AFTER DELETE ON users BEGIN DELETE FROM admin_mfa_document_grants WHERE id=OLD.id; END;");
 const sessions=new Map();
 function tx(fn){db.exec('BEGIN IMMEDIATE');try{const r=fn();db.exec('COMMIT');return r;}catch(e){db.exec('ROLLBACK');throw e;}}
 function key(id,g){try{if(!eligible(id,g))return null;const k=keyFor(id);return Buffer.isBuffer(k)&&k.length===20?k:null;}catch{return null;}}
 function prune(){for(const [id,s] of sessions)if(s.expires<=clock())sessions.delete(id);}
 function check(id,g,token,init){prune();const s=sessions.get(String(id));if(!s||s.generation!==g||typeof token!=='string'||!/^[a-f0-9]{64}$/.test(token)||typeof init!=='string'||!equalHash(s.tokenHash,hash(token))||!equalHash(s.initHash,hash(init)))return false;const k=key(id,g);if(!k||!equalHash(s.keyHash,hash(k))){sessions.delete(String(id));return false;}return true;}
 return {
  check,
  unlock(id,g,code,init){const k=key(id,g);if(!k||typeof code!=='string'||!/^\d{6}$/.test(code)||typeof init!=='string'||!init)return null;const now=clock(),step=Math.floor(now/30000);if(!Number.isSafeInteger(step)||step<1)return null;
   const ok=tx(()=>{const uid=String(id);db.prepare('INSERT OR IGNORE INTO admin_mfa_state(id) VALUES(?)').run(uid);const r=db.prepare('SELECT * FROM admin_mfa_state WHERE id=?').get(uid),attempts=r.window_until>now?r.attempts:0,until=r.window_until>now?r.window_until:now+300000;if(attempts>=5)return false;
    let matched=-1;for(const t of [step-1,step,step+1])if(timingSafeEqual(Buffer.from(totp(k,t)),Buffer.from(code)))matched=Math.max(matched,t);
    if(matched<0||matched<=r.last_step){db.prepare('UPDATE admin_mfa_state SET attempts=?,window_until=? WHERE id=?').run(attempts+1,until,uid);return false;}
    db.prepare('UPDATE admin_mfa_state SET last_step=?,attempts=0,window_until=0 WHERE id=?').run(matched,uid);db.prepare('DELETE FROM admin_mfa_document_grants WHERE id=?').run(uid);return true;});
   if(!ok)return null;prune();if(sessions.size>=100&&!sessions.has(String(id)))sessions.delete(sessions.keys().next().value);const token=randomBytes(32).toString('hex'),expires=now+ttl;sessions.set(String(id),{generation:g,tokenHash:hash(token),initHash:hash(init),keyHash:hash(k),expires});return {token,expires};
  },
  lock(id,g){const s=sessions.get(String(id));if(s?.generation===g)sessions.delete(String(id));db.prepare('DELETE FROM admin_mfa_document_grants WHERE id=? AND generation=?').run(String(id),g);},
  grantDocument(id,g,token,init,ref,revision){if(!check(id,g,token,init)||typeof ref!=='string'||!/^[a-f0-9-]{36}$/.test(ref)||!Number.isSafeInteger(revision))return false;const s=sessions.get(String(id));db.prepare('INSERT INTO admin_mfa_document_grants VALUES(?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET generation=excluded.generation,ref=excluded.ref,revision=excluded.revision,expires=excluded.expires,key_hash=excluded.key_hash').run(String(id),g,ref,revision,Math.min(s.expires,clock()+60000),s.keyHash);return true;},
  consumeDocument(id,g,ref,revision){const k=key(id,g);if(!k)return false;return db.prepare('DELETE FROM admin_mfa_document_grants WHERE id=? AND generation=? AND ref=? AND revision=? AND expires>? AND key_hash=?').run(String(id),g,ref,revision,clock(),hash(k)).changes===1;}
 };
}
