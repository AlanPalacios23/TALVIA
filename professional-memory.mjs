import {cleanProfile,isPilot,PRIVACY_VERSION} from './core.mjs';
import {roleFor} from './roles.mjs';
export const memoryFields=Object.freeze({
 headline:{label:'Puesto profesional',question:'¿Qué puesto o especialidad buscas?',limit:160},
 experience:{label:'Experiencia',question:'¿Qué experiencia laboral o proyectos puedes describir?',limit:4000},
 skills:{label:'Habilidades técnicas',question:'¿Qué herramientas y habilidades técnicas dominas?',limit:2000},
 education:{label:'Estudios y certificaciones',question:'¿Qué estudios o certificaciones tienes?',limit:3000},
 softSkills:{label:'Habilidades blandas',question:'¿Qué habilidades blandas tienes? Puedes aportar un ejemplo.',limit:1500},
 languages:{label:'Idiomas',question:'¿Qué idiomas manejas y cuál es tu nivel declarado?',limit:500},
 availability:{label:'Disponibilidad',question:'¿Cuándo podrías comenzar a trabajar?',limit:500}
});
export function missingFields(p={}){return Object.keys(memoryFields).filter(k=>!String(p[k]||'').trim());}
export function cleanAnswer(field,text){if(!Object.hasOwn(memoryFields,field)||typeof text!=='string'||!text.trim()||text.length>memoryFields[field].limit)throw Error('Respuesta inválida');return text.trim();}
export function applyMemory(store,id,generation,revision,field,value){const u=store.get(id);if(!u||!isPilot(id)||u.generation!==generation||u.consent!==PRIVACY_VERSION||roleFor(id,u)!=='candidate'||u.revisions.profile!==revision)return false;const next=cleanProfile({...u.profile,[field]:cleanAnswer(field,value)});return store.profile(id,next,{generation,revision});}
