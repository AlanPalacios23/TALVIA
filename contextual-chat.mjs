import {canInterpret} from './chat-consent.mjs';
import {memoryFields} from './professional-memory.mjs';
export const contextualNotice='La conversación puede conservar hasta cuatro intercambios recientes de orientación en memoria temporal durante diez minutos, separados por cuenta y rol. Ollama recibe tu consulta y ese contexto; no recibe tu perfil completo, CV, documentos ni historial de candidaturas. Usa datos ficticios. /olvidar_chat limpia la sesión; /ia desactivar desactiva la conversación natural.';
export const questionBank=Object.freeze({
 headline:['¿Qué puesto profesional te interesa y en qué área quieres trabajar?','¿Qué tipo de responsabilidades te gustaría tener en tu próximo empleo?'],
 experience:['Cuéntame un proyecto o trabajo ficticio: ¿qué hiciste y qué resultado obtuviste?','¿Qué responsabilidad profesional has tenido y qué aprendiste de ella?'],
 skills:['¿Qué herramientas dominas y en qué tipo de tareas las has utilizado?','¿Qué habilidades técnicas puedes demostrar con un proyecto o ejercicio?'],
 education:['¿Qué formación o cursos profesionales has realizado?','¿Qué estudios o certificaciones declaradas son relevantes para el puesto que buscas?'],
 softSkills:['Describe una situación ficticia de trabajo en equipo o resolución de problemas. ¿Qué hiciste?','¿Qué habilidades de comunicación u organización has utilizado en un proyecto?'],
 languages:['¿Qué idiomas utilizas y cuál es tu nivel declarado en cada uno?','¿En qué idiomas puedes comunicarte en un contexto profesional?'],
 availability:['¿Cuándo podrías comenzar a trabajar?','¿Cuál es tu disponibilidad para iniciar un nuevo empleo?']
});
export function chooseQuestion(missing,field,variant){const allowed=Array.isArray(missing)?missing.filter(k=>Object.hasOwn(questionBank,k)):[];const selected=allowed.includes(field)?field:allowed[0];if(!selected)return null;return {field:selected,question:questionBank[selected][variant===1?1:0]};}
export function safeCoaching(value){if(typeof value!=='string')return '';const t=value.trim();if(!t||t.length>900||/@|https?:\/\/|\b\d{7,}\b|\/confirmar|\/postular|\b(?:CURP|RFC|INE|contrase[nñ]a|password|domicilio|estado civil|religi[oó]n|embarazo|orientaci[oó]n sexual)\b/i.test(t))return '';return t;}
export function createContextMemory({clock=Date.now,ttl=600000,capacity=100,maxTurns=2}={}){
 const rows=new Map();
 function prune(){const now=clock();for(const [id,r] of rows)if(r.expires<=now)rows.delete(id);}
 function row(id,g){prune();const r=rows.get(String(id));return r?.generation===g?r:null;}
 return {get(id,g){return row(id,g)?.turns.map(x=>({...x}))||[];},notified(id,g){return !!row(id,g);},notice(id,g){if(row(id,g))return;while(rows.size>=capacity)rows.delete(rows.keys().next().value);rows.set(String(id),{generation:g,expires:clock()+ttl,turns:[]});},remember(id,g,query,answer){const r=row(id,g);if(!r||!canInterpret(query))return false;const safe=safeCoaching(answer);if(!safe)return false;r.turns=[...r.turns,{query:query.trim(),answer:safe}].slice(-Math.max(1,Math.min(4,maxTurns)));r.expires=clock()+ttl;return true;},clear(id){rows.delete(String(id));},prune};
}
export function contextPayload(turns,missing,maxTurns=2){return {recent:(Array.isArray(turns)?turns:[]) .slice(-12).flatMap(t=>canInterpret(t?.query)&&safeCoaching(t?.answer)?[{query:t.query.trim(),answer:safeCoaching(t.answer)}]:[]).slice(-Math.max(1,Math.min(4,maxTurns))),missing:(Array.isArray(missing)?missing:[]).filter(k=>Object.hasOwn(memoryFields,k)).slice(0,7)};}
