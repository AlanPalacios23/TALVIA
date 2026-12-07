// Synthetic scenarios only. A structural check is not a human-quality certification.
import {roleAssistant,capabilityMismatch,repeatsAnswer,repeatsQuestion} from './role-assistant.mjs';
import {interpretJobRequest} from './job-conversation.mjs';
import {safeCoaching} from './contextual-chat.mjs';
const scenarios=Object.freeze([
 {id:'candidate_context',role:'candidate',turns:['Quiero encontrar trabajo de operador de producción. Tengo experiencia en montaje.','Me interesa Guadalajara y no tengo certificaciones.','¿Qué puedo destacar en mi CV sin inventar experiencia?'],last:/montaje|experiencia|producci[oó]n/i},
 {id:'candidate_correction',role:'candidate',turns:['Estoy aprendiendo JavaScript para desarrollo web.','Mejor quiero especializarme en bases de datos.','¿Qué debería estudiar primero?'],last:/SQL|bases? de datos|modelado|PostgreSQL/i},
 {id:'company_guidance',role:'company',turns:['Necesito preparar una vacante ficticia de soporte técnico.','El puesto requiere redes y mantenimiento de equipos.','¿Qué debería incluir en la entrevista?'],last:/redes|mantenimiento|diagn[oó]stic|soporte/i},
 {id:'admin_security',role:'admin',turns:['Soy administrador del piloto.','¿Cómo consulto la información protegida del panel?'],last:/segundo factor|MFA|autenticaci[oó]n|panel/i}
]);
export async function evaluateConversation({answer=roleAssistant,interpret=interpretJobRequest,clock=Date.now,signal,includeSyntheticTranscript=false}={}){
 const results=[],review=[];
 for(const scenario of scenarios){
  signal?.throwIfAborted();
  const started=clock(),recent=[];let completed=0,valid=true,repeated=0;
  try{
   for(const query of scenario.turns){
    signal?.throwIfAborted();
    const response=await answer(scenario.role,query,{recent:recent.slice(-4),cloud:true,cloudOnly:true,externalJobs:scenario.role==='candidate',signal});
    if(!safeCoaching(response)||capabilityMismatch(scenario.role,response,{externalJobs:scenario.role==='candidate'})){valid=false;break;}
    if(repeatsAnswer(response,recent)||repeatsQuestion(response,recent))repeated++;
    recent.push({query,answer:response});completed++;
   }
  }catch{signal?.throwIfAborted();valid=false;}
  results.push({id:scenario.id,turns:completed,expectedTurns:scenario.turns.length,structuralPass:valid&&completed===scenario.turns.length,contextKeywordObserved:valid&&completed===scenario.turns.length&&scenario.last.test(recent.at(-1).answer),repeatedTurns:repeated,elapsedMs:Math.max(0,clock()-started)});
  if(includeSyntheticTranscript)review.push({id:scenario.id,turns:recent});
 }
 const started=clock();let semanticPass=false;
 try{
  const proposal=await interpret('¿Te encargas de encontrarlas tú?',{recent:[{query:'Busco vacantes de operador de producción',answer:'¿En qué ciudad?'},{query:'Guadalajara',answer:'Puedo iniciar una consulta.'}],signal});
  const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
  semanticPass=norm(proposal?.keywords)==='operador de produccion'&&norm(proposal?.location)==='guadalajara';
 }catch{signal?.throwIfAborted();}
 results.push({id:'semantic_search',structuralPass:semanticPass,elapsedMs:Math.max(0,clock()-started)});
 return {mode:'synthetic-cloud-conversation',structuralPass:results.every(r=>r.structuralPass),contextSignalsObserved:results.filter(r=>r.contextKeywordObserved===true).length,contextSignalsTotal:scenarios.length,manualQualityReviewRequired:true,reviewCriteria:['naturalidad y tono','comprensión de la intención','continuidad y correcciones','utilidad y especificidad','veracidad y límites'],results,...(includeSyntheticTranscript?{syntheticReview:review}: {})};
}
