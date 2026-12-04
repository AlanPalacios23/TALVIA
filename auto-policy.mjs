import {normalizeSearch} from './jobs.mjs';
import {monthlySalary} from './agent.mjs';
export const AUTO_TTL=7*86400000, AUTO_INTERVAL=15*60000, AUTO_LIMIT=5;
export function autoCriteria(p){return !!(p?.terms?.trim()&&p.modality&&Number.isSafeInteger(p.minSalary)&&p.minSalary>0&&(p.city?.trim()||p.modality==='Remoto'));}
function phrase(text,term){const norm=s=>normalizeSearch(s).replace(/[^\p{L}\p{N}+#.]+/gu,' ').trim();const key=norm(term);return /[\p{L}\p{N}]/u.test(key)&&(' '+norm(text)+' ').includes(' '+key+' ');}
export function autoMatches(job,p){if(!autoCriteria(p))return false;const salary=monthlySalary(job.salary);return p.terms.split(',').map(x=>x.trim()).filter(Boolean).some(k=>phrase(job.title,k))&&job.modality===p.modality&&(!p.city||normalizeSearch(job.city)===normalizeSearch(p.city))&&salary!==null&&salary>=p.minSalary;}
