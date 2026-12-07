import {groqChat,groqSettings} from './groq-chat.mjs';
import {resumePdf} from './resume.mjs';
const topics=Object.freeze([
 ['sql','SQL',['sql']],['python','Python',['python']],['javascript','JavaScript',['javascript','js']],['typescript','TypeScript',['typescript']],['node','Node.js',['node.js','nodejs']],['react','React',['react','reactjs']],['html','HTML',['html']],['css','CSS',['css']],['postgres','PostgreSQL',['postgresql','postgres']],['mysql','MySQL',['mysql']],['excel','Excel',['excel']],['powerbi','Power BI',['power bi','powerbi']],['odoo','Odoo',['odoo']],['erp','ERP',['erp']],['linux','Linux',['linux']],['windows','Windows',['windows']],['networks','Redes',['redes','networking','tcp/ip']],['support','Soporte técnico',['soporte tecnico','help desk','mesa de ayuda']],['git','Git',['git']],['docker','Docker',['docker']],['aws','AWS',['aws']],['azure','Azure',['azure']],['security','Ciberseguridad',['ciberseguridad','cybersecurity','seguridad informatica']],['java','Java',['java']],['csharp','C#',['c#']],['cpp','C++',['c++']],['english','Inglés',['ingles','english']],['maintenance','Mantenimiento',['mantenimiento','maintenance']],['accounting','Contabilidad',['contabilidad','accounting']]
]);
const byId=new Map(topics.map(t=>[t[0],t]));
function norm(v){return String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();}
const matchers=topics.map(([id,,aliases])=>[id,aliases.map(alias=>new RegExp('(?:^|[^\\p{L}\\p{N}_])'+alias.replace(/[.+]/g,'\\$&')+'(?:$|[^\\p{L}\\p{N}_])','u'))]);
const exactAliases=new Set(topics.flatMap(([, ,aliases])=>aliases));
function ids(text){const value=norm(text);return matchers.filter(([,patterns])=>patterns.some(p=>p.test(value))).map(([id])=>id);}
const labels=a=>a.map(id=>byId.get(id)[1]);
export function applicationFit(job,profile){
 const mentioned=ids([job?.title,job?.snippet].filter(Boolean).join('\n'));
 const declared=ids(profile?.skills);
 const matched=mentioned.filter(k=>declared.includes(k));
 return {matched:labels(matched),notFound:labels(mentioned.filter(k=>!declared.includes(k))),matchedIds:matched,notice:'Coincidencias textuales entre la oferta y las habilidades declaradas. No verifican dominio ni representan una probabilidad de contratación. La descripción puede estar incompleta.'};
}
export function prioritizeSkills(skills,fit){
 const original=String(skills||''),matched=new Set(fit.matchedIds);
 const isMatch=line=>ids(line).some(k=>matched.has(k));
 const ordered=parts=>[...parts.filter(isMatch),...parts.filter(line=>!isMatch(line))];
 // Reorder a plain comma-separated list only if every entry is a catalog alias.
 // Never split qualifications, prose, or compound descriptions.
 if(!original.includes('\n')&&original.includes(',')){
  const parts=original.split(',').map(x=>x.trim());
  if(parts.every(x=>exactAliases.has(norm(x))))return ordered(parts).join(', ');
 }
 return ordered(original.split('\n')).join('\n');
}
export function applicationPdf(job,profile,{contact=false}={}){
 const fit=applicationFit(job,profile);
 return resumePdf({...profile,skills:prioritizeSkills(profile.skills,fit)},{contact:contact===true});
}
const focusTexts={project:'Elige un proyecto real donde hayas utilizado las tecnologías pertinentes. Explica tu aportación sin exagerar.',impact:'Describe un resultado real que puedas explicar y comprobar. Usa cifras solo si las conoces.',practice:'Aclara tu nivel de dominio y distingue experiencia práctica de formación o interés.'};
export async function applicationAdvice(fit,{settings=groqSettings(),fetcher=fetch,signal}={}){
 const available=fit.matchedIds.filter(k=>byId.has(k)).slice(0,12);
 if(!available.length)throw Error('No hay coincidencias del catálogo para orientar con IA.');
 const raw=await groqChat([{role:'system',content:'Eres un orientador de empleo. Devuelve solo JSON con las claves order (hasta 3 IDs distintos de los recibidos) y focus (project, impact o practice). No evalúes a personas, no inventes habilidades, no generes afirmaciones personales.'},{role:'user',content:JSON.stringify({topics:available.map(id=>({id,label:byId.get(id)[1]}))})}],{settings,fetcher,signal});
 let value;try{value=JSON.parse(raw);}catch{throw Error('Orientación no válida');}
 if(!value||typeof value!=='object'||Object.keys(value).length!==2||!Array.isArray(value.order)||value.order.length<1||value.order.length>3||new Set(value.order).size!==value.order.length||!value.order.every(k=>available.includes(k))||typeof value.focus!=='string'||!Object.hasOwn(focusTexts,value.focus))throw Error('Orientación no válida');
 return {priorities:labels(value.order),guidance:focusTexts[value.focus],method:'groq_guided'};
}
export function openApplyAdviceBudget(db,{clock=Date.now}={}){
 db.exec('CREATE TABLE IF NOT EXISTS apply_advice_budget(day TEXT PRIMARY KEY, used INTEGER NOT NULL CHECK(used>=0))');
 return ()=>{const day=new Date(clock()).toISOString().slice(0,10);db.prepare('DELETE FROM apply_advice_budget WHERE day<?').run(day);return db.prepare('INSERT INTO apply_advice_budget VALUES(?,1) ON CONFLICT(day) DO UPDATE SET used=used+1 WHERE used<30').run(day).changes===1;};
}
