// On-demand plan reconstructed from authorized records; no transcript or extra database.
// The planner cannot execute actions, authorize disclosure or decide for the candidate.
import {missingFields} from './professional-memory.mjs';
export function careerPlan({profile={},preferences={},internal=[],external=[],sources=[]}={}){
 const pending=internal.filter(r=>r.status==='sent'&&['info_requested','exercise_requested','interview_requested','offer'].includes(r.followup?.stage));
 const drafts=external.filter(r=>r.status==='prepared');
 const gaps=missingFields(profile),hasIdentity=!!String(profile.name||'').trim(),hasGoal=!!String(preferences?.terms||'').trim()&&!!String(preferences?.city||'').trim();
 const steps=[];
 if(pending.length)steps.push({id:'review',text:'Revisar '+pending.length+' procesos internos con una respuesta, entrevista u oferta pendiente.',action:'mis postulaciones'});
 if(drafts.length)steps.push({id:'drafts',text:'Revisar '+drafts.length+' borradores externos sin enviar. Tú decides cuáles enviar.',action:'mis postulaciones externas'});
 if(!hasIdentity)steps.push({id:'identity',text:'Guardar el nombre ficticio en Mi perfil.',action:null});
 if(gaps.length)steps.push({id:'profile',text:'Completar o revisar '+gaps.length+' campos profesionales.',action:'completar perfil'});
 if(!hasGoal)steps.push({id:'preferences',text:'Definir puesto, ciudad y preferencias laborales.',action:'mis preferencias'});
 if(hasIdentity&&String(profile.headline||'').trim())steps.push({id:'cv',text:'Generar y revisar tu CV con los datos declarados.',action:'/cv'});
 if(sources.length)steps.push({id:'search',text:'Buscar vacantes reales con tus criterios; confirmar antes de consultar proveedores.',action:'/empleo'});
 else steps.push({id:'searchInternal',text:'Consultar vacantes internas ficticias de Genia.',action:'/vacantes'});
 steps.push({id:'apply',text:'Elegir una oferta y preparar una candidatura privada; revisar antes de enviarla.',action:null});
 return steps;
}
export function planText(steps){return ['Podemos avanzar por etapas. Tú decides qué solicitudes enviar.',...steps.map((s,i)=>(i+1)+'. '+s.text+(s.action?' («'+s.action+'»)':'')),'Te sugiero empezar por '+steps[0].text.charAt(0).toLowerCase()+steps[0].text.slice(1)+(steps[0].action?' Escribe «continuar mi plan» para abrir el primer paso o «paso 3 de mi plan» para elegir otro de la lista actual.':' Puedes elegir otro paso con «paso 3 de mi plan» si prefieres avanzar por otra vía.')].join('\n');}
