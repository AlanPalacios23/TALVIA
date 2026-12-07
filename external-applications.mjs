import {randomUUID} from 'node:crypto';
import {isPilot,PRIVACY_VERSION} from './core.mjs';
import {roleFor} from './roles.mjs';
import {applicationFit,prioritizeSkills} from './application-fit.mjs';
import {atsJobIdentity} from './ats-connect.mjs';

const statuses=new Set(['prepared','sent_declared','interview_declared','closed']);
export function openExternalApplications(store,{clock=Date.now,sourceAllowed=()=>true}={}){
 const db=store.db,offers=new Map();
 db.exec("CREATE TABLE IF NOT EXISTS external_applications(ref TEXT PRIMARY KEY,owner TEXT NOT NULL,generation TEXT NOT NULL,job_id TEXT NOT NULL,job_json TEXT NOT NULL,status TEXT NOT NULL CHECK(status IN('prepared','sent_declared','interview_declared','closed')),revision TEXT NOT NULL,created_at INTEGER NOT NULL,updated_at INTEGER NOT NULL,UNIQUE(owner,generation,job_id)); CREATE TRIGGER IF NOT EXISTS talvia_delete_external_applications AFTER DELETE ON users BEGIN DELETE FROM external_applications WHERE owner=OLD.id; END;");
 function account(id,g){const u=store.get(id);return u&&u.generation===g&&u.consent===PRIVACY_VERSION&&isPilot(id)&&roleFor(id,u)==='candidate'?u:null;}
 function cleanJob(job){
  if(['Greenhouse','Lever'].includes(job?.provider)){
   const identity=atsJobIdentity(job);if(!identity||job.id!==identity.id||job.url!==identity.url||typeof job.title!=='string'||!job.title.trim()||job.title.length>180)return null;
   return {...identity,title:job.title,company:String(job.company||'').slice(0,140),location:String(job.location||'').slice(0,140),snippet:String(job.snippet||'').slice(0,600),salary:typeof job.salary==='string'?job.salary.slice(0,120):'',updated:typeof job.updated==='string'?job.updated.slice(0,40):''};
  }
  if(job?.provider!=='Jooble'||typeof job.id!=='string'||typeof job.title!=='string'||!job.title.trim()||job.title.length>180)return null;
  let url;try{url=new URL(job.url);}catch{return null;}
  if(url.href.length>1200||url.origin!=='https://mx.jooble.org'||url.username||url.password||!/^\/(?:jdp|rjdp)\/-?\d+\/?$/.test(url.pathname)||job.id!==url.pathname)return null;
  return {id:url.pathname.replace(/\/$/,''),provider:'Jooble',title:job.title,company:String(job.company||'').slice(0,140),location:String(job.location||'').slice(0,140),snippet:String(job.snippet||'').slice(0,600),salary:typeof job.salary==='string'?job.salary.slice(0,120):'',updated:typeof job.updated==='string'?job.updated.slice(0,40):'',url:url.href};
 }
 function publicRow(r){return {ref:r.ref,job:JSON.parse(r.job_json),status:r.status,revision:r.revision,createdAt:r.created_at,updatedAt:r.updated_at};}
 function get(id,g,ref){if(!account(id,g))return null;const r=db.prepare('SELECT * FROM external_applications WHERE owner=? AND generation=? AND ref=?').get(String(id),g,ref);return r?publicRow(r):null;}
 function remember(id,g,jobs){
  const u=account(id,g);if(!u)return [];
  const now=clock(),seen=new Set();for(const [k,v] of offers)if(v.until<=now)offers.delete(k);
  return jobs.slice(0,15).flatMap(j=>{const job=cleanJob(j);if(!job||seen.has(job.id))return [];seen.add(job.id);while(offers.size>=500)offers.delete(offers.keys().next().value);const token=randomUUID();offers.set(token,{id:String(id),g,job,until:now+15*60000});return [{...job,offerToken:token,fit:applicationFit(job,u.profile)}];});
 }
 function prepare(id,g,token,confirm){
  if(confirm!==true)return null;
  const o=offers.get(token);if(!o||o.id!==String(id)||o.g!==g||o.until<=clock()||!sourceAllowed(o.job.provider,o.job.board||''))return null;
  db.exec('BEGIN IMMEDIATE');try{
   const u=account(id,g);if(!u||!u.profile.name?.trim()||!u.profile.headline?.trim()){db.exec('ROLLBACK');return null;}
   const existing=db.prepare('SELECT * FROM external_applications WHERE owner=? AND generation=? AND job_id=?').get(String(id),g,o.job.id);
   if(existing){db.exec('COMMIT');return publicRow(existing);}
   if(db.prepare('SELECT count(*) n FROM external_applications WHERE owner=? AND generation=?').get(String(id),g).n>=100){db.exec('ROLLBACK');return null;}
   const ref=randomUUID(),now=clock();db.prepare('INSERT INTO external_applications VALUES(?,?,?,?,?,?,?,?,?)').run(ref,String(id),g,o.job.id,JSON.stringify(o.job),'prepared',randomUUID(),now,now);
   db.exec('COMMIT');return get(id,g,ref);
  }catch(e){db.exec('ROLLBACK');throw e;}
 }
 function list(id,g){if(!account(id,g))return [];return db.prepare('SELECT * FROM external_applications WHERE owner=? AND generation=? ORDER BY updated_at DESC,ref LIMIT 100').all(String(id),g).map(publicRow);}
 function hasHistory(id,g){return !!(account(id,g)&&db.prepare('SELECT 1 FROM external_applications WHERE owner=? AND generation=? LIMIT 1').get(String(id),g));}
 function detail(id,g,ref){
  const row=get(id,g,ref),u=account(id,g);if(!row||!u)return null;
  const p=u.profile;if(!p.name?.trim()||!p.headline?.trim())return {...row,message:null};
  const fit=applicationFit(row.job,p);
  const parts=['Hola. Me interesa la vacante de '+row.job.title+'.','Mi perfil profesional es '+p.headline+'.'];
  if(p.skills?.trim())parts.push('Habilidades declaradas: '+prioritizeSkills(p.skills,fit).trim().slice(0,650));
  if(p.experience?.trim())parts.push('Experiencia: '+p.experience.trim().slice(0,850));
  if(p.education?.trim())parts.push('Formación: '+p.education.trim().slice(0,450));
  parts.push('Quedo a disposición para compartir mi CV y conversar sobre la oportunidad. Gracias.','Atentamente, '+p.name);
  return {...row,fit,message:parts.join('\n\n'),profileRevision:u.revisions.profile,method:'local_template',delivery:'external_portal'};
 }
 function draft(id,g,ref){
  const application=detail(id,g,ref);
  return application?.message?application:null;
 }
 function change(id,g,ref,revision,status,confirm){
  if(confirm!==true||!statuses.has(status))return null;
  db.exec('BEGIN IMMEDIATE');try{
   const row=get(id,g,ref);const allowed={prepared:['sent_declared','closed'],sent_declared:['interview_declared','closed'],interview_declared:['closed'],closed:[]};
   if(!row||row.revision!==revision||!allowed[row.status].includes(status)){db.exec('ROLLBACK');return null;}
   db.prepare('UPDATE external_applications SET status=?,revision=?,updated_at=? WHERE ref=? AND owner=? AND generation=? AND revision=?').run(status,randomUUID(),clock(),ref,String(id),g,revision);
   db.exec('COMMIT');return get(id,g,ref);
  }catch(e){db.exec('ROLLBACK');throw e;}
 }
 function remove(id,g,ref,revision){if(!account(id,g))return false;return db.prepare('DELETE FROM external_applications WHERE owner=? AND generation=? AND ref=? AND revision=?').run(String(id),g,ref,revision).changes===1;}
 return {remember,prepare,list,hasHistory,detail,draft,change,remove};
}
