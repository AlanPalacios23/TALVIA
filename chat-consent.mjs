import {isPilot,PRIVACY_VERSION} from './core.mjs';
import {roleFor} from './roles.mjs';
export function openChatConsent(db){
 db.exec("CREATE TABLE IF NOT EXISTS chat_ai_consent(id TEXT PRIMARY KEY,generation TEXT NOT NULL,enabled INTEGER NOT NULL CHECK(enabled IN(0,1))); CREATE TRIGGER IF NOT EXISTS talvia_delete_chat_ai AFTER DELETE ON users BEGIN DELETE FROM chat_ai_consent WHERE id=OLD.id; END;");
 function eligible(id,g){const u=db.prepare('SELECT role,consent,generation FROM users WHERE id=?').get(String(id));return !!(u&&u.generation===g&&u.consent===PRIVACY_VERSION&&isPilot(id)&&roleFor(id,u)==='candidate');}
 return {enabled(id,g){return !!(eligible(id,g)&&db.prepare('SELECT 1 FROM chat_ai_consent WHERE id=? AND generation=? AND enabled=1').get(String(id),g));},set(id,g,enabled){if(typeof enabled!=='boolean')return false;db.exec('BEGIN IMMEDIATE');try{if(!eligible(id,g)){db.exec('ROLLBACK');return false;}db.prepare('INSERT INTO chat_ai_consent(id,generation,enabled) VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET generation=excluded.generation,enabled=excluded.enabled').run(String(id),g,Number(enabled));db.exec('COMMIT');return true;}catch(e){db.exec('ROLLBACK');throw e;}}};
}
export function canInterpret(text){return typeof text==='string'&&text.trim().length>0&&text.length<=400&&!text.trim().startsWith('/')&&!/^\s*(?:respuesta|confirmar|postular|retirar|aceptar|rechazar|cancelar|activar|desactivar|pausar|editar)\b/i.test(text)&&!/@|https?:\/\/|\b\d{7,}\b/.test(text);}
