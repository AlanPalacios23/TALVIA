import {mfaRequired} from './admin-mfa.mjs';
import {isPilot,PRIVACY_VERSION} from './core.mjs';
import {roleFor} from './roles.mjs';
// Explicit read-only queries; never pass these aggregates to a model.
export function operationIntent(text){
 if(typeof text!=='string'||text.length>180)return null;
 const q=text.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim().replace(/^[¿¡]+|[?!.]+$/g,'').trim();
 if(/^(?:como va (?:mi|nuestro) reclutamiento|como va (?:mi|nuestro) proceso de seleccion|dame (?:un )?resumen (?:de mi empresa|del reclutamiento|de operaciones)|que tengo pendiente en (?:mi empresa|reclutamiento)|que debemos revisar en reclutamiento)$/.test(q))return 'next';
 if(/^(?:cuantas contrataciones (?:hemos hecho|tengo|tenemos)|cuanto tardamos en contratar|(?:muestra(?:me)?|dame|consulta) (?:las )?metricas historicas(?: de contratacion)?|(?:como van|como han ido) (?:nuestras|mis) contrataciones)(?: en los ultimos (3|6|12|24) meses)?$/.test(q))return 'historical';
 if(/^(?:resumen de operaciones|resumen de reclutamiento|mi resumen de reclutamiento|resumen de mi empresa|resumen administrativo|\/operaciones)$/.test(q))return 'summary';
 if(/^(?:cuantas|cuantos)\s+(?:(?:vacantes(?: abiertas| activas)?)|(?:candidaturas(?: activas)?)|(?:postulaciones(?: activas)?)|(?:entrevistas(?: confirmadas| pendientes)?))\s+(?:tengo|tenemos|hay)(?:\s+en\s+(?:mi empresa|genia|talvia))?$/.test(q))return 'summary';
 return null;
}
export function operationAnswer(id,record,text,operations){
 const intent=operationIntent(text);if(!intent)return null;
 const role=roleFor(id,record);
 if(!['admin','company'].includes(role))return null;
 if(!isPilot(id)||record?.consent!==PRIVACY_VERSION||!record.generation)return 'Acepta el aviso del piloto para consultar tu espacio.';
 if(role==='admin'&&mfaRequired())return 'Consulta el centro administrativo de la Mini App con tu segundo factor.';
 if(intent==='historical'){
  if(role!=='company')return 'Las métricas históricas pertenecen a cada empresa. Consulta el panel administrativo para las funciones autorizadas.';
  const months=Number(text.match(/\b(3|6|12|24)\s+meses\b/i)?.[1]||12);
  const h=operations.historical(id,record.generation,months);
  if(!h)return 'Tu empresa debe estar aprobada para consultar su historial.';
  const t=h.totals;
  return ['Historial de tu empresa · '+months+' meses (UTC)','Candidaturas registradas: '+t.applications,'Ofertas comunicadas: '+t.offers,'Ofertas aceptadas: '+t.accepted,'Contrataciones registradas: '+t.hired,'Tiempo medio desde candidatura hasta contratación: '+(t.averageDaysToHire===null?'sin datos suficientes':t.averageDaysToHire+' días'),'Incluye procesos autorizados conservados, incluso vacantes cerradas.'].join('\n');
 }
 const c=role==='admin'?operations.admin():operations.companySummary(id,record.generation);
 if(!c)return 'Tu empresa debe estar aprobada para consultar su resumen de reclutamiento.';
 const lines=[role==='admin'?'Resumen global de Genia (piloto)':'Resumen de tu empresa (piloto)','Vacantes abiertas: '+c.jobs,'Candidaturas vigentes de vacantes abiertas: '+c.submissions,'Entrevistas futuras confirmadas: '+c.upcoming];
 if(role==='admin')lines.push('Empresas pendientes de revisión: '+c.companies.pending,'Empresas aprobadas: '+c.companies.approved);
 if(intent==='next'){
  if(role==='admin'&&c.companies.pending)lines.push('Siguiente paso sugerido: revisar las empresas pendientes en Admin.');
  else if(c.upcoming)lines.push('Siguiente paso sugerido: revisar la agenda de entrevistas confirmadas.');
  else if((c.stages?.sent||0)+(c.stages?.reviewing||0))lines.push('Siguiente paso sugerido: revisar candidaturas recibidas y en revisión, sin decisiones automáticas.');
  else if(c.jobs===0)lines.push('No hay vacantes abiertas en este resumen. Puedes preparar una desde el espacio autorizado.');
  else lines.push('No se detectan entrevistas confirmadas futuras ni candidaturas en las etapas iniciales del resumen.');
 }
 return lines.join('\n')+'\nDatos del backend; no generados por IA. Consulta la Mini App para ver detalles.';
}
