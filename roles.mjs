import {isAdmin} from './core.mjs';
export const selectableRoles=Object.freeze(['candidate','company']);
export function roleFor(id,record,admins=process.env.ADMIN_IDS||''){
 if(isAdmin(id,admins))return 'admin';
 return selectableRoles.includes(record?.role)?record.role:null;
}
export function viewsFor(role){return role==='candidate'?['candidate','jobs','agent','help']:role==='company'?['company','jobs','help']:role==='admin'?['admin','help']:[];}
export function helpTopicsFor(role){return role==='candidate'?['perfil','cv','privacidad','ayuda']:role==='company'?['empresa','privacidad','ayuda']:['privacidad','ayuda'];}
