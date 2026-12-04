export const reviewStates=Object.freeze(['pending','approved','rejected','suspended']);
export function reviewTransition(from,to){return from==='pending'&&['approved','rejected'].includes(to)||from==='approved'&&to==='suspended';}
export function reviewReason(value){if(typeof value!=='string'||value.trim().length<3||value.length>500)throw Error('Motivo requerido (3–500 caracteres)');return value.trim();}
export function publicCompany(value){if(!value)return null;return {name:value.name,contact:value.contact,description:value.description,status:reviewStates.includes(value.status)?value.status:'pending',reviewReason:value.reviewReason||'',reviewedAt:value.reviewedAt||null};}
