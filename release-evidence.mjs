// Validates the structure and currency of operator-attested evidence; does not authenticate external reports.
const pilot=Object.freeze(['ci','upgrade','telegram_candidate','telegram_company','telegram_admin','groq','external_jobs','cv_scan','mobile_ios','mobile_android','kali_load','restore','stripe_sandbox','privacy_pilot']);
const commercial=Object.freeze([...pilot,'privacy_commercial','legal_terms','company_verification','retention','security_review','capacity','billing','payment_live_controls']);
const sha=/^[a-f0-9]{40}$/;
const day=86400000;
export function requiredGates(scope){if(scope==='pilot')return [...pilot];if(scope==='commercial')return [...commercial];throw Error('Alcance no válido');}
export function evidenceTemplate({version,revision,scope}){
 if(!sha.test(revision||'')||typeof version!=='string'||!version)throw Error('Revisión no válida');
 return {schema:1,version,revision,scope,gates:Object.fromEntries(requiredGates(scope).map(id=>[id,{status:'pending'}]))};
}
export function evaluateEvidence(manifest,{version,revision,scope,now=Date.now()}){
 const required=requiredGates(scope);
 if(!sha.test(revision||'')||typeof version!=='string'||!version||!Number.isFinite(now))throw Error('Revisión no válida');
 if(!manifest||manifest.schema!==1||manifest.version!==version||manifest.revision!==revision||manifest.scope!==scope||!manifest.gates||typeof manifest.gates!=='object'||Array.isArray(manifest.gates))throw Error('Manifiesto no coincide con alcance y revisión');
 if(Object.keys(manifest.gates).some(id=>!required.includes(id)))throw Error('Puerta de certificación desconocida');
 const checks=required.map(id=>{
  const row=Object.hasOwn(manifest.gates,id)?manifest.gates[id]:null;
  if(!row||row.status!=='pass')return {id,ok:false,reason:row?.status==='fail'?'failed':'pending'};
  if(row.revision!==revision)return {id,ok:false,reason:'stale_revision'};
  const at=typeof row.at==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(row.at)?Date.parse(row.at):NaN;
  if(!Number.isFinite(at)||at>now||now-at>30*day)return {id,ok:false,reason:'stale_or_invalid_date'};
  // References are opaque evidence labels, not credentials, raw logs, candidate data or URLs.
  if(typeof row.evidence!=='string'||!/^[A-Za-z0-9][A-Za-z0-9._-]{2,119}$/.test(row.evidence))return {id,ok:false,reason:'missing_evidence_reference'};
  return {id,ok:true};
 });
 return {ok:checks.every(x=>x.ok),version,revision,scope,passed:checks.filter(x=>x.ok).length,total:checks.length,checks,attestationOnly:true};
}
