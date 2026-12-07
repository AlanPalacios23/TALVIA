// Only stable step identifiers, never profile data or transcripts, in temporary memory.
export function createPlanSession({clock=Date.now,ttl=15*60000,capacity=200}={}){
 const rows=new Map();
 function prune(){for(const [k,v] of rows)if(v.until<=clock())rows.delete(k);}
 return {
  remember(id,g,steps){prune();const key=String(id);rows.delete(key);while(rows.size>=capacity)rows.delete(rows.keys().next().value);rows.set(key,{g,ids:steps.map(s=>s.id),until:clock()+ttl});},
  select(id,g,index,steps){prune();const r=rows.get(String(id));if(!r||r.g!==g)return null;const key=r.ids[index-1];return key?steps.find(s=>s.id===key)||null:null;},
  clear(id){rows.delete(String(id));}
 };
}
