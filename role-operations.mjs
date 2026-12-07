import {mfaRequired} from './admin-mfa.mjs';
import {isPilot,PRIVACY_VERSION} from './core.mjs';
import {roleFor} from './roles.mjs';
// Explicit read-only queries; never pass these aggregates to a model.
export function operationIntent(text){
 if(typeof text!=='string'||text.length>180)return null;
 const q=text.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim().replace(/^[¿¡]+|[?!.]+$/g,'').trim();
 if(/^(?:resumen de operaciones|resumen de reclutamiento|mi resumen de reclutamiento|resumen de mi empresa|resumen administrativo|\/operaciones)$/.test(q))return 'summary';
 if(/^(?:cuantas|cuantos)\s+(?:(?:vacantes(?: abiertas| activas)?)|(?:candidaturas(?: activas)?)|(?:postulaciones(?: activas)?)|(?:entrevistas(?: confirmadas| pendientes)?))\s+(?:tengo|tenemos|hay)(?:\s+en\s+(?:mi empresa|genia|talvia))?$/.test(q))return 'summary';
 return null;
}
export function operationAnswer(id,record,text,operations){
 if(!operationIntent(text))return null;
 const role=roleFor(id,record);
 if(!['admin','company'].includes(role))return null;
 if(!isPilot(id)||record?.consent!==PRIVACY_VERSION||!record.generation)return 'Acepta el aviso del piloto para consultar tu espacio.';
 if(role==='admin'&&mfaRequired())return 'Consulta el centro administrativo de la Mini App con tu segundo factor.';
 const c=role==='admin'?operations.admin():operations.companySummary(id,record.generation);
 if(!c)return 'Tu empresa debe estar aprobada para consultar su resumen de reclutamiento.';
 const lines=[role==='admin'?'Resumen global de Genia (piloto)':'Resumen de tu empresa (piloto)','Vacantes abiertas: '+c.jobs,'Candidaturas vigentes de vacantes abiertas: '+c.submissions,'Entrevistas futuras confirmadas: '+c.upcoming];
 if(role==='admin')lines.push('Empresas pendientes de revisión: '+c.companies.pending,'Empresas aprobadas: '+c.companies.approved);
 return lines.join('\n')+'\nDatos del backend; no generados por IA. Consulta la Mini App para ver detalles.';
}
