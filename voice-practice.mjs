import {randomUUID} from 'node:crypto';
import {mkdtemp,writeFile,readFile,rm,stat,access} from 'node:fs/promises';
import {constants} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,isAbsolute} from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
const exec=promisify(execFile);
export const MAX_VOICE=2*1024*1024;
export const practiceQuestions=Object.freeze([
 'Describe un proyecto ficticio: ¿cuál era tu responsabilidad?',
 '¿Qué dificultad técnica encontraste y cómo la resolviste?',
 '¿Cómo explicarías el resultado de ese proyecto en una entrevista?'
]);
export const voiceNotice='Práctica privada y voluntaria, solo con datos ficticios. Se descargarán tus notas de voz de Telegram y se transcribirán localmente. Revisa el texto antes de aceptar cada respuesta. No se guarda en el perfil ni se comparte con empresas; no se evalúan voz, acento, emociones ni aptitud. Telegram conserva sus propios mensajes. Envía /voz aceptar para comenzar o /voz cancelar para salir.';
export function voiceSettings(env=process.env){return {enabled:env.VOICE_PRACTICE_ENABLED==='true',bin:env.VOICE_WHISPER_BIN||'',model:env.VOICE_WHISPER_MODEL||''};}
export async function checkVoiceEngine(s=voiceSettings()){
 if(!s.enabled)throw Error('Voz desactivada');
 if(!isAbsolute(s.bin)||!isAbsolute(s.model)||!(await stat(s.bin)).isFile()||!(await stat(s.model)).isFile())throw Error('Motor de voz no configurado');
 await access(s.bin,constants.X_OK);await access(s.model,constants.R_OK);await access('/usr/bin/ffmpeg',constants.X_OK);
 return true;
}
export function validateVoice(v){
 if(!v||typeof v.file_id!=='string'||!v.file_id||v.file_id.length>512||v.mime_type!=='audio/ogg'||!Number.isSafeInteger(v.duration)||v.duration<1||v.duration>60||!Number.isSafeInteger(v.file_size)||v.file_size<1||v.file_size>MAX_VOICE)throw Error('Nota de voz inválida');
 return {fileId:v.file_id,size:v.file_size,duration:v.duration};
}
export async function downloadVoice(token,v,{fetcher=fetch,signal}={}){
 const root='https://api.telegram.org';const deadline=ms=>signal?AbortSignal.any([signal,AbortSignal.timeout(ms)]):AbortSignal.timeout(ms);
 const r=await fetcher(root+'/bot'+token+'/getFile',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({file_id:v.fileId}),redirect:'error',signal:deadline(10000)});
 if(!r.ok)throw Error('Nota no disponible');const j=await r.json(),path=j.result?.file_path;
 if(!j.ok||typeof path!=='string'||!/^voice\/[A-Za-z0-9_.-]+\.(?:oga|ogg)$/i.test(path)||path.includes('..'))throw Error('Ruta inválida');
 const d=await fetcher(root+'/file/bot'+token+'/'+path,{redirect:'error',signal:deadline(20000)});
 if(!d.ok||!d.body||Number(d.headers.get('content-length'))>MAX_VOICE)throw Error('Descarga inválida');
 const reader=d.body.getReader(),chunks=[];let n=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;n+=value.length;if(n>MAX_VOICE||n>v.size)throw Error('Límite excedido');chunks.push(Buffer.from(value));}}finally{await reader.cancel().catch(()=>{});}
 const bytes=Buffer.concat(chunks);if(n!==v.size||bytes.subarray(0,4).toString()!=='OggS')throw Error('Audio inválido');return bytes;
}
export function validBrowserAudio(bytes,format){return Buffer.isBuffer(bytes)&&bytes.length>=4&&bytes.length<=MAX_VOICE&&typeof format==='string'&&['ogg','webm','mp4'].includes(format)&&({ogg:()=>bytes.subarray(0,4).toString()==='OggS',webm:()=>bytes.subarray(0,4).equals(Buffer.from([0x1a,0x45,0xdf,0xa3])),mp4:()=>bytes.subarray(4,8).toString()==='ftyp'}[format]?.()===true);}
export async function transcribeVoice(bytes,{settings=voiceSettings(),signal,runner=exec,format='ogg'}={}){
 if(!validBrowserAudio(bytes,format))throw Error('Audio inválido');
 await checkVoiceEngine(settings);signal?.throwIfAborted();
 const dir=await mkdtemp(join(tmpdir(),'talvia-voice-'));
 try{
  const source=join(dir,'voice.'+format),wav=join(dir,'voice.wav'),out=join(dir,'result');
  await writeFile(source,bytes,{mode:0o600,flag:'wx'});
  const opts={cwd:dir,signal,encoding:'utf8',maxBuffer:128*1024,env:{PATH:'/usr/bin:/bin',HOME:dir,LANG:'C.UTF-8',OMP_NUM_THREADS:'1'},killSignal:'SIGKILL'};
  await runner('/usr/bin/ffmpeg',['-nostdin','-v','error','-protocol_whitelist','file,pipe','-f',format==='mp4'?'mov':format,'-i',source,'-map','0:a:0','-t','60','-ac','1','-ar','16000','-c:a','pcm_s16le',wav],{...opts,timeout:15000});
  if((await stat(wav)).size>2000000)throw Error('Audio convertido excede límite');
  await runner(settings.bin,['-m',settings.model,'-f',wav,'-l','es','-t','1','-ng','-nt','-otxt','-of',out],{...opts,timeout:180000});
  signal?.throwIfAborted();const p=out+'.txt';if((await stat(p)).size>16000)throw Error('Transcripción excede límite');
  const text=(await readFile(p,'utf8')).trim();if(!text||text.length>1600)throw Error('Transcripción vacía o extensa');return text;
 }finally{await rm(dir,{recursive:true,force:true});}
}
// Temporary session; optional transcript in RAM only until review ends, no SQLite writes.
export function createVoicePractice({clock=Date.now,ttl=900000,capacity=50}={}){
 const rows=new Map();
 function prune(){for(const [id,r] of rows)if(r.expires<=clock())rows.delete(id);}
 function get(id,g){prune();const key=String(id),r=rows.get(key);if(r&&r.generation!==g)return null; /* A stale operation must never erase a newer account session. */return r||null;}
 function renew(r){r.expires=clock()+ttl;}
 return {prune,
  offer(id,g,{advice=false,spoken=false}={}){prune();const key=String(id);rows.delete(key);while(rows.size>=capacity)rows.delete(rows.keys().next().value);rows.set(key,{generation:g,step:0,state:'notice',nonce:null,advice:advice===true,spoken:advice===true&&spoken===true,transcript:null,expires:clock()+ttl});},
  accept(id,g){const r=get(id,g);if(!r||r.state!=='notice')return null;r.state='waiting';renew(r);return practiceQuestions[0];},
  processing(id,g,nonce){const r=get(id,g);return !!(r?.state==='processing'&&(nonce===undefined||r.nonce===nonce));},
  question(id,g){const r=get(id,g);return r?.state==='waiting'?practiceQuestions[r.step]:null;},
  active(id,g){const r=get(id,g);return !!(r&&r.state!=='notice');},
  cancel(id){rows.delete(String(id));},
  take(id,g){const r=get(id,g);if(!r||r.state!=='waiting')return null;r.state='processing';r.nonce=randomUUID();renew(r);return r.nonce;},
  finish(id,g,nonce,text){const r=get(id,g);if(!r||r.state!=='processing'||r.nonce!==nonce||typeof text!=='string'||!text.trim()||text.length>1600)return false;r.state='review';r.transcript=r.advice&&text.length<=400?text:null;renew(r);return true;},
  review(id,g){const r=get(id,g);return r?.state==='review'&&r.advice&&r.transcript?{nonce:r.nonce,question:practiceQuestions[r.step],transcript:r.transcript}:null;},
  spokenAllowed(id,g){const r=get(id,g);return !!(r?.state==='review'&&r.advice&&r.spoken&&r.transcript);},
  reviewCurrent(id,g,nonce){const r=get(id,g);return !!(r?.state==='review'&&r.advice&&r.transcript&&r.nonce===nonce);},
  retry(id,g,nonce){const r=get(id,g);if(!r||r.state!=='processing'||r.nonce!==nonce)return false;r.state='waiting';r.nonce=null;renew(r);return true;},
  decide(id,g,accept){const r=get(id,g);if(!r||r.state!=='review')return null;r.state='waiting';r.nonce=null;r.transcript=null;renew(r);if(accept)r.step++;if(r.step===practiceQuestions.length){rows.delete(String(id));return {done:true};}return {done:false,question:practiceQuestions[r.step]};}
 };
}
