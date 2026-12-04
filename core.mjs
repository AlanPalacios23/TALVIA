import {createHmac,timingSafeEqual} from 'node:crypto';
export const PRIVACY_VERSION='0.1';
export function verifyInitData(raw, token, now=Math.floor(Date.now()/1000)) {
  if (!raw || !token || raw.length>12000) throw Error('Sesión inválida');
  const p=new URLSearchParams(raw); const hash=p.get('hash');
  if (!/^[a-f0-9]{64}$/i.test(hash||'') || new Set(p.keys()).size!==[...p.keys()].length) throw Error('Firma inválida');
  p.delete('hash'); const data=[...p].sort(([a],[b])=>a<b?-1:a>b?1:0).map(([k,v])=>`${k}=${v}`).join('\n');
  const secret=createHmac('sha256','WebAppData').update(token).digest();
  const expected=createHmac('sha256',secret).update(data).digest();
  if (!timingSafeEqual(expected,Buffer.from(hash,'hex'))) throw Error('Firma inválida');
  const date=Number(p.get('auth_date')); if (!Number.isInteger(date)||date>now+30||now-date>3600) throw Error('Sesión vencida; vuelve a abrir la app');
  const user=JSON.parse(p.get('user')||'null'); if (!Number.isSafeInteger(user?.id)||user.id<=0) throw Error('Usuario inválido'); return user;
}
export function isAdmin(id, list=process.env.ADMIN_IDS||'') {return list.split(',').map(x=>x.trim()).includes(String(id));}
export function cleanProfile(p) {
 const fields={name:120,city:120,headline:160,education:3000,experience:4000,skills:2000,salary:100,modality:100,contact:200,softSkills:1500,languages:500,availability:500,certifications:2000,references:1500}; const result={};
 for(const [key,limit] of Object.entries(fields)){const value=p?.[key]??''; if(typeof value!=='string'||value.length>limit) throw Error(`Campo inválido: ${key}`); result[key]=value.trim();} return result;
}
export function cleanCompany(p){const result={}; for(const [k,n] of Object.entries({name:160,contact:200,description:2000})){if(typeof p?.[k]!=='string'||p[k].length>n)throw Error('Campo inválido');result[k]=p[k].trim();} if(!result.name||!result.contact)throw Error('Nombre y contacto requeridos');return result;}

// Registration gate only: open beta admits verified Telegram identities, never grants admin.
export function registrationOpen(env=process.env){return env.OPEN_REGISTRATION==='true';}
export function isPilot(id,list=process.env.PILOT_IDS||'',open=registrationOpen()){return /^[1-9]\d*$/.test(String(id))&&Number.isSafeInteger(Number(id))&&(open===true||list.split(',').map(x=>x.trim()).includes(String(id)));}
