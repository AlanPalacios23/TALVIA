import {createHash,randomUUID} from 'node:crypto';
import {MAX_VOICE,validBrowserAudio} from './voice-practice.mjs';
export const MAX_CHUNK=128*1024,MAX_CHUNKS=64;
export function createAudioIngress({clock=Date.now,ttl=90000,capacity=20,lookup,submit,preview=null,acquire=()=>null,previewTimeout=12000}){
 const rows=new Map();
 function lookupSafe(...args){try{return lookup(...args);}catch{return null;}}
 function valid(r){const s=lookupSafe(r.owner,r.generation,r.session);return !!(s&&s.state==='ready'&&s.revision===r.revision&&r.expires>clock());}
 function drop(r){r.previewController?.abort();rows.delete(r.id);}
 function prune(){for(const r of rows.values())if(!valid(r))drop(r);}
 function get(owner,g,session,id){prune();const r=rows.get(id);return r&&r.owner===String(owner)&&r.generation===g&&r.session===session?r:null;}
 function view(r){return {id:r.id,next:r.parts.length,bytes:r.size,expires:r.expires,previewState:r.previewState||'idle',previewText:r.previewText||''};}
 return {
  prune,
  begin(owner,g,session,revision,format,key){prune();const s=lookupSafe(owner,g,session);if(!s||s.state!=='ready'||s.revision!==revision||!['ogg','webm','mp4'].includes(format)||typeof key!=='string'||!/^[a-f0-9-]{36}$/.test(key))return null;
   for(const r of rows.values())if(r.owner===String(owner)&&r.generation===g&&r.session===session){if(r.revision===revision&&r.format===format&&r.key===key)return view(r);return null;}
   if(rows.size>=capacity)return null;const r={id:randomUUID(),owner:String(owner),generation:g,session,revision,format,key,parts:[],hashes:[],size:0,expires:clock()+ttl};rows.set(r.id,r);return view(r);},
  status(owner,g,session,id){const r=get(owner,g,session,id);return r?view(r):null;},
  append(owner,g,session,id,seq,bytes){const r=get(owner,g,session,id);if(!r||!Number.isSafeInteger(seq)||seq<0||seq>=MAX_CHUNKS||!Buffer.isBuffer(bytes)||!bytes.length||bytes.length>MAX_CHUNK)return null;
   const hash=createHash('sha256').update(bytes).digest('hex');if(seq<r.parts.length)return hash===r.hashes[seq]?view(r):null;
   if(seq!==r.parts.length||r.size+bytes.length>MAX_VOICE)return null;
   r.parts.push(Buffer.from(bytes));r.hashes.push(hash);r.size+=bytes.length;r.expires=clock()+ttl;return view(r);},
  preview(owner,g,session,id){const r=get(owner,g,session,id);if(!r||!preview||r.previewState||r.parts.length<4||!['webm','ogg'].includes(r.format))return false;const bytes=Buffer.concat(r.parts,r.size);if(!validBrowserAudio(bytes,r.format))return false;let release;try{release=acquire();}catch{return false;}if(!release)return false;const controller=new AbortController();r.previewController=controller;r.previewState='processing';const timer=setTimeout(()=>controller.abort(),previewTimeout);timer.unref?.();void(async()=>{try{const text=await preview(bytes,{format:r.format,signal:controller.signal});if(rows.get(r.id)===r&&valid(r)&&!controller.signal.aborted){r.previewText=String(text).slice(0,1600);r.previewState='ready';}}catch{}finally{clearTimeout(timer);if(r.previewState==='processing')r.previewState='unavailable';r.previewController=null;try{release();}catch{}}})();return true;},
  cancelPreview(owner,g,session,id){const r=get(owner,g,session,id);if(!r)return false;r.previewController?.abort();return true;},
  commit(owner,g,session,id,count){const r=get(owner,g,session,id);if(!r||!Number.isSafeInteger(count)||count<1||count!==r.parts.length)return false;
   if(r.previewController){r.previewController.abort();return false;}
   const bytes=Buffer.concat(r.parts,r.size);if(!validBrowserAudio(bytes,r.format))return false;
   if(!submit(owner,g,session,r.revision,bytes,r.format))return false;drop(r);return true;},
  discard(owner,g,session,id){const r=get(owner,g,session,id);if(!r)return false;drop(r);return true;},
  discardSession(owner,g,session){for(const [id,r] of rows)if(r.owner===String(owner)&&r.generation===g&&r.session===session)drop(r);}
 };
}
