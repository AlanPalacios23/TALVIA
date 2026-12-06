import {randomUUID,createHash} from 'node:crypto';
import {cleanExternalQuery,joobleAvailable} from './external-jobs.mjs';
const DAY=86400000;
const keyOf=job=>createHash('sha256').update(job.provider+':'+job.id.replace(/\/$/,'')).digest('hex');
export function openExternalAlerts(store,agent,connect,notifications,{env=process.env,clock=Date.now}={}){
 const db=store.db,pending=new Map();
 db.exec("CREATE TABLE IF NOT EXISTS external_alerts(id TEXT PRIMARY KEY,generation TEXT NOT NULL,revision TEXT NOT NULL,prefs TEXT NOT NULL,query TEXT NOT NULL,active INTEGER NOT NULL CHECK(active IN(0,1)),next_at INTEGER NOT NULL,seen TEXT NOT NULL); CREATE TABLE IF NOT EXISTS external_alert_budget(day TEXT PRIMARY KEY,used INTEGER NOT NULL); CREATE TRIGGER IF NOT EXISTS talvia_delete_external_alerts AFTER DELETE ON users BEGIN DELETE FROM external_alerts WHERE id=OLD.id; END;");
 const enabled=()=>env.EXTERNAL_ALERTS_ENABLED==='true'&&joobleAvailable(env);
 const get=(id,g)=>db.prepare('SELECT * FROM external_alerts WHERE id=? AND generation=?').get(String(id),g);
 function criteria(id,g){
  if(!connect.account(id,g)||!notifications.enabled(id,g))return null;
  const p=agent.preferences(id,g);if(!p)return null;
  let query;try{query=cleanExternalQuery({keywords:p.terms.split(',')[0].trim(),location:p.city});}catch{return null;}
  return {prefs:JSON.stringify(p),query:JSON.stringify(query)};
 }
 function pause(id,g){
  db.exec('BEGIN IMMEDIATE');try{
   db.prepare('UPDATE external_alerts SET active=0,revision=? WHERE id=? AND generation=?').run(randomUUID(),String(id),g);
   db.prepare("DELETE FROM notification_queue WHERE recipient=? AND generation=? AND kind='external_vacancies'").run(String(id),g);
   db.exec('COMMIT');
  }catch(e){db.exec('ROLLBACK');throw e;}
  pending.delete(String(id));
 }
 function valid(row){const c=criteria(row.id,row.generation);return enabled()&&row.active===1&&c?.prefs===row.prefs&&c?.query===row.query;}
 async function handle(id,g,text,send,{blocked=false}={}){
  const cmd=String(text||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();
  const commands={'/alertas_empleo':'status','mis alertas de empleo':'status','/alertas_empleo activar':'preview','activar alertas de empleo':'preview','/alertas_empleo confirmar':'confirm','/alertas_empleo desactivar':'stop','desactivar alertas de empleo':'stop'};
  if(!Object.hasOwn(commands,cmd)||!connect.account(id,g))return false;
  const action=commands[cmd];
  if(action==='stop'){pause(id,g);await send(id,'Alertas externas desactivadas. No se realizarán nuevas búsquedas programadas.');return true;}
  if(action==='status'){const row=get(id,g);await send(id,row&&valid(row)?'Alertas de Jooble activas. Buscamos como máximo una vez al día y avisamos si aparecen ofertas nuevas. No enviamos candidaturas. /alertas_empleo desactivar para detenerlas.':'Alertas externas inactivas. Usa /alertas_empleo activar para revisar la autorización.');return true;}
  if(blocked){await send(id,'Termina o cancela la acción pendiente antes de activar alertas.');return true;}
  if(!enabled()){await send(id,'Alertas externas aún no habilitadas.');return true;}
  const c=criteria(id,g);
  if(!c){pending.delete(String(id));await send(id,'Guarda un puesto y ciudad en tus preferencias y activa los avisos de Telegram con «activar avisos».');return true;}
  if(action==='preview'){
   const existing=get(id,g);if(existing&&valid(existing)){pending.delete(String(id));await send(id,'Tus alertas ya están activas. Conservamos el calendario y el historial de ofertas.');return true;}
   const now=clock();for(const [k,v] of pending)if(v.until<=now)pending.delete(k);pending.delete(String(id));while(pending.size>=100)pending.delete(pending.keys().next().value);
   pending.set(String(id),{g,...c,until:now+15*60000});
   const q=JSON.parse(c.query);await send(id,'Autorizar alertas: consultar Jooble con '+q.keywords+' — '+q.location+' como máximo una vez al día, sujeto a cuota. Solo se comparten estos dos términos. El primer resultado será la referencia inicial; los nuevos generan un aviso. No se envía CV ni candidatura. Cambiar preferencias o desactivar avisos detiene las alertas. Confirma con /alertas_empleo confirmar.');return true;
  }
  const p=pending.get(String(id));pending.delete(String(id));
  if(!p||p.g!==g||p.until<=clock()||p.prefs!==c.prefs||p.query!==c.query){await send(id,'Autorización vencida o preferencias modificadas. Usa /alertas_empleo activar.');return true;}
  db.exec('BEGIN IMMEDIATE');try{
   const existing=get(id,g);
   if(existing&&valid(existing)){db.exec('COMMIT');await send(id,'Tus alertas ya están activas.');return true;}
   if(!existing?.active&&db.prepare('SELECT count(*) n FROM external_alerts WHERE active=1').get().n>=10){db.exec('ROLLBACK');await send(id,'El piloto alcanzó el límite de diez suscripciones.');return true;}
   const nextAt=Math.max(clock(),existing?.next_at||0),seen=existing?.query===c.query?existing.seen:'[]';
   db.prepare("INSERT INTO external_alerts VALUES(?,?,?,?,?,1,?,?) ON CONFLICT(id) DO UPDATE SET generation=excluded.generation,revision=excluded.revision,prefs=excluded.prefs,query=excluded.query,active=1,next_at=excluded.next_at,seen=excluded.seen").run(String(id),g,randomUUID(),c.prefs,c.query,nextAt,seen);
   db.prepare("DELETE FROM notification_queue WHERE recipient=? AND generation=? AND kind='external_vacancies'").run(String(id),g);db.exec('COMMIT');
  }catch(e){db.exec('ROLLBACK');throw e;}
  await send(id,'Alertas activadas. Conservamos el límite de una consulta diaria. Si no hay una referencia inicial, la primera consulta la establecerá.');return true;
 }
 let running=false;
 async function tick(){
  if(!enabled()||running)return false;running=true;
  try{
   const now=clock();
   for(const row of db.prepare('SELECT * FROM external_alerts WHERE active=1 LIMIT 10').all())if(!valid(row))pause(row.id,row.generation);
   const row=db.prepare('SELECT * FROM external_alerts WHERE active=1 AND next_at<=? ORDER BY next_at,id LIMIT 1').get(now);
   if(!row||!valid(row))return false;
   const day=new Date(now).toISOString().slice(0,10);
   db.prepare('DELETE FROM external_alert_budget WHERE day<?').run(day);
   if(!db.prepare('INSERT INTO external_alert_budget(day,used) VALUES(?,1) ON CONFLICT(day) DO UPDATE SET used=used+1 WHERE used<10').run(day).changes)return false;
   // Reserve the next daily attempt before external I/O, including on provider failure.
   if(!db.prepare('UPDATE external_alerts SET next_at=? WHERE id=? AND generation=? AND revision=? AND active=1 AND next_at<=?').run(now+DAY,row.id,row.generation,row.revision,now).changes)return false;
   let found;try{found=await connect.search(row.id,row.generation,{...JSON.parse(row.query),provider:'Jooble',board:'',confirm:true});}catch{return false;}
   const fresh=get(row.id,row.generation);if(!fresh||fresh.revision!==row.revision||!valid(fresh))return false;
   const old=JSON.parse(fresh.seen),known=new Set(old.filter(x=>x!=='baseline'));
   const ids=[...new Set(found.items.map(keyOf))];const isNew=old.includes('baseline')&&ids.some(id=>!known.has(id));
   const seen=['baseline',...new Set([...ids,...known])].slice(0,101);
   db.exec('BEGIN IMMEDIATE');try{
    const current=get(row.id,row.generation);if(!current||current.revision!==row.revision||!valid(current)){db.exec('ROLLBACK');return false;}
    if(isNew&&!notifications.enqueue(row.id,row.generation,'external_vacancies',now)){db.exec('ROLLBACK');return false;}
    db.prepare('UPDATE external_alerts SET seen=? WHERE id=? AND generation=? AND revision=?').run(JSON.stringify(seen),row.id,row.generation,row.revision);db.exec('COMMIT');
   }catch(e){db.exec('ROLLBACK');throw e;}
   return true;
  }finally{running=false;}
 }
 return {handle,tick,clear:id=>pending.delete(String(id))};
}
