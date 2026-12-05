import {randomUUID} from 'node:crypto';
import {isPilot,PRIVACY_VERSION} from './core.mjs';
import {roleFor} from './roles.mjs';
export const CLOUD_NOTICE_VERSION='groq-chat-v1';
export const cloudPrivacyText='Al activar TALVIA IA autorizas que tus consultas ficticias y hasta cuatro intercambios recientes se envíen a GroqCloud, un proveedor externo. No se envían automáticamente tu CV, documentos ni perfil guardado. No incluyas datos personales. Puedes revocar el permiso cuando quieras; se conserva al reiniciar y solo se solicita nuevamente si cambia el aviso o revocas el acceso.';
export function openCloudConsent(db,{clock=Date.now}={}){
 db.exec("CREATE TABLE IF NOT EXISTS cloud_ai_consent(id TEXT PRIMARY KEY,generation TEXT NOT NULL,role TEXT NOT NULL,version TEXT NOT NULL,enabled INTEGER NOT NULL CHECK(enabled IN(0,1)),revision TEXT NOT NULL,changed_at INTEGER NOT NULL); CREATE TRIGGER IF NOT EXISTS talvia_delete_cloud_ai AFTER DELETE ON users BEGIN DELETE FROM cloud_ai_consent WHERE id=OLD.id; END;");
 const pending=new Map();
 function scope(id,g){const u=db.prepare('SELECT generation,role,consent FROM users WHERE id=?').get(String(id));const role=roleFor(id,u);return u&&u.consent===PRIVACY_VERSION&&isPilot(id)&&['candidate','company','admin'].includes(role)&&g===u.generation+':'+role?{generation:u.generation,role}:null;}
 function row(id,g){const s=scope(id,g);if(!s)return null;return db.prepare('SELECT enabled,revision,version FROM cloud_ai_consent WHERE id=? AND generation=? AND role=?').get(String(id),s.generation,s.role)||null;}
 function set(id,g,enabled,version=CLOUD_NOTICE_VERSION,expected=undefined){
  if(typeof enabled!=='boolean'||version!==CLOUD_NOTICE_VERSION)return false;
  db.exec('BEGIN IMMEDIATE');try{const s=scope(id,g);if(!s||(expected!==undefined&&(row(id,g)?.revision??null)!==expected)){db.exec('ROLLBACK');return false;}
   db.prepare('INSERT INTO cloud_ai_consent VALUES(?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET generation=excluded.generation,role=excluded.role,version=excluded.version,enabled=excluded.enabled,revision=excluded.revision,changed_at=excluded.changed_at').run(String(id),s.generation,s.role,version,Number(enabled),randomUUID(),clock());
   db.exec('COMMIT');pending.delete(String(id));return true;
  }catch(e){db.exec('ROLLBACK');throw e;}
 }
 return {set,preference(id,g){const r=row(id,g);return r?.version===CLOUD_NOTICE_VERSION?!!r.enabled:null;},grant(id,g){const r=row(id,g);return r?.version===CLOUD_NOTICE_VERSION&&r.enabled===1?r.revision:null;},enabled(id,g){return !!this.grant(id,g);},notice(id,g){if(!scope(id,g))return false;for(const [k,v] of pending)if(v.until<=clock())pending.delete(k);pending.delete(String(id));while(pending.size>=100)pending.delete(pending.keys().next().value);pending.set(String(id),{g,revision:row(id,g)?.revision??null,until:clock()+600000});return true;},accept(id,g){const p=pending.get(String(id));if(!p||p.g!==g||p.until<=clock())return false;return set(id,g,true,CLOUD_NOTICE_VERSION,p.revision);},clear(id,g){return set(id,g,false);}};
}
