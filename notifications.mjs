import {randomUUID} from 'node:crypto';
import {isPilot,PRIVACY_VERSION} from './core.mjs';
import {roleFor} from './roles.mjs';
const messages={auto_submission:'TALVIA: tu agente envió una candidatura autorizada. Escribe «mis postulaciones» para consultar o retirar el envío.',new_submission:'TALVIA: recibiste una nueva candidatura autorizada. Consulta tus vacantes.',interest:'TALVIA: se registró un nuevo interés en una de tus vacantes. Consulta tu espacio empresarial.',closed:'TALVIA: una vacante en la que registraste interés se cerró. Consulta tu espacio profesional.'};
export function openNotifications(db){
 db.exec(`CREATE TABLE IF NOT EXISTS notification_preferences (id TEXT PRIMARY KEY,generation TEXT NOT NULL,enabled INTEGER NOT NULL CHECK(enabled IN(0,1)));
 CREATE TABLE IF NOT EXISTS notification_queue (id TEXT PRIMARY KEY,recipient TEXT NOT NULL,generation TEXT NOT NULL,kind TEXT NOT NULL,attempts INTEGER NOT NULL DEFAULT 0,available INTEGER NOT NULL,created INTEGER NOT NULL);
 CREATE INDEX IF NOT EXISTS talvia_notification_due ON notification_queue(available,created);
 CREATE TRIGGER IF NOT EXISTS talvia_delete_notifications AFTER DELETE ON users BEGIN DELETE FROM notification_preferences WHERE id=OLD.id; DELETE FROM notification_queue WHERE recipient=OLD.id; END;`);
 const eligible=(id,generation)=>{const row=db.prepare('SELECT role,consent,generation FROM users WHERE id=?').get(String(id));return row&&row.generation===generation&&row.consent===PRIVACY_VERSION&&isPilot(id)&&['company','candidate'].includes(roleFor(id,row));};
 const enabled=(id,generation)=>!!(eligible(id,generation)&&db.prepare('SELECT 1 FROM notification_preferences WHERE id=? AND generation=? AND enabled=1').get(String(id),generation));
 return {enabled,set(id,generation,value){if(typeof value!=='boolean'||!eligible(id,generation))return false;db.exec('BEGIN IMMEDIATE');try{if(!eligible(id,generation)){db.exec('ROLLBACK');return false;}db.prepare('INSERT INTO notification_preferences(id,generation,enabled) VALUES (?,?,?) ON CONFLICT(id) DO UPDATE SET generation=excluded.generation,enabled=excluded.enabled').run(String(id),generation,Number(value));if(!value){db.prepare('DELETE FROM notification_queue WHERE recipient=?').run(String(id));if(db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='auto_authorizations'").get())db.prepare("UPDATE auto_authorizations SET active=0,reason='notifications' WHERE id=? AND generation=?").run(String(id),generation);}db.exec('COMMIT');return true;}catch(e){db.exec('ROLLBACK');throw e;}},
 enqueue(id,generation,kind,now=Date.now()){if(!Object.hasOwn(messages,kind)||!enabled(id,generation))return false;db.prepare('DELETE FROM notification_queue WHERE created<?').run(now-86400000);if(db.prepare('SELECT count(*) AS n FROM notification_queue').get().n>=1000)return false;db.prepare('INSERT INTO notification_queue(id,recipient,generation,kind,available,created) VALUES (?,?,?,?,?,?)').run(randomUUID(),String(id),generation,kind,now,now);return true;},
 due(now=Date.now()){db.prepare('DELETE FROM notification_queue WHERE created<?').run(now-86400000);return db.prepare('SELECT * FROM notification_queue WHERE available<=? ORDER BY created,id LIMIT 3').all(now);},
 deliverable(row){return enabled(row.recipient,row.generation)&&Object.hasOwn(messages,row.kind);},
 text(row){return messages[row.kind];},done(id){db.prepare('DELETE FROM notification_queue WHERE id=?').run(id);},
 retry(row,seconds=30,now=Date.now()){if(row.attempts>=2){this.done(row.id);return;}db.prepare('UPDATE notification_queue SET attempts=attempts+1,available=? WHERE id=?').run(now+Math.max(30,Math.min(3600,Number(seconds)||30))*1000,row.id);}
 };
}
