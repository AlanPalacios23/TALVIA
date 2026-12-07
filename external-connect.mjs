import {isPilot,PRIVACY_VERSION} from './core.mjs';
import {roleFor} from './roles.mjs';
import {joobleAvailable,openExternalSearch,cleanExternalQuery} from './external-jobs.mjs';
import {atsSources,openAtsSearch} from './ats-connect.mjs';
import {openExternalApplications} from './external-applications.mjs';
import {monthlySalary} from './agent.mjs';
export function externalSources(env=process.env){return [...(joobleAvailable(env)?[{provider:'Jooble',board:''}]:[]),...atsSources(env)];}
const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
function containsTerm(value,term){const hay=norm(value),needle=norm(term).trim();if(!needle)return false;let start=0;while(start<=hay.length){const at=hay.indexOf(needle,start);if(at<0)return false;const end=at+needle.length;if((at===0||!/[\p{L}\p{N}_]/u.test(hay[at-1]))&&(end===hay.length||!/[\p{L}\p{N}_]/u.test(hay[end])))return true;start=at+1;}return false;}
export function recommendExternal(items,prefs={}){
 const terms=[...new Map(String(prefs.terms||'').split(',').map(s=>s.trim()).filter(Boolean).map(s=>[norm(s),s])).values()];
 return items.map((j,i)=>{
  const matches=terms.filter(t=>containsTerm([j.title,j.snippet].filter(Boolean).join(' '),t));
  const notes=[];
  if(matches.length)notes.push('Intereses mencionados: '+matches.join(', '));
  if(prefs.city)notes.push(norm(j.location).includes(norm(prefs.city))?'Ubicación indicada coincide':'Ubicación por revisar');
  if(prefs.modality)notes.push('Comprueba la modalidad '+prefs.modality+' en el anuncio original.');
  if(prefs.minSalary){const amount=monthlySalary(j.salary);notes.push(amount===null?'Salario mensual en MXN no confirmado':amount>=prefs.minSalary?'Salario mínimo publicado coincide':'Salario publicado inferior a tu preferencia');}
  return {job:{...j,preferenceNotes:notes},i,matches:matches.length,skills:j.fit?.matched?.length||0};
 }).sort((a,b)=>b.matches-a.matches||b.skills-a.skills||a.i-b.i).map(x=>x.job);
}
export function openExternalConnect(store,agent,{env=process.env,fetcher=fetch,clock=Date.now}={}){
 const applications=openExternalApplications(store,{clock,sourceAllowed:sourceAvailable}),jooble=openExternalSearch(store.db,{env,fetcher,clock}),ats=openAtsSearch({env,fetcher,clock});
 const account=(id,g)=>{const u=store.get(id);return u&&u.generation===g&&u.consent===PRIVACY_VERSION&&isPilot(id)&&roleFor(id,u)==='candidate'?u:null;};
 function sourceAvailable(provider,board){return externalSources(env).some(s=>s.provider===provider&&s.board===board);}
 async function search(id,g,p){
  if(!account(id,g)||p?.confirm!==true)throw Error('Confirma la búsqueda desde tu cuenta de candidato.');
  const provider=p.provider??'Jooble',board=p.board??'';
  if(!sourceAvailable(provider,board))throw Error('Fuente no configurada');
  const q=cleanExternalQuery(p);
  const result=provider==='Jooble'?await jooble(q):await ats(q,provider,board);
  if(!account(id,g)||!sourceAvailable(provider,board))throw Error('Cuenta o fuente modificada');
  const items=applications.remember(id,g,result.items);
  return {...result,items:recommendExternal(items,agent.preferences(id,g)||{})};
 }
 return {applications,sources:()=>externalSources(env),search,account};
}
