import {mkdtemp,writeFile,readFile,rm,stat,access} from 'node:fs/promises';
import {constants} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,isAbsolute} from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {practiceQuestions,MAX_VOICE} from './voice-practice.mjs';
import {spokenAdviceEnabled,validatedAdvice} from './voice-coach.mjs';
const exec=promisify(execFile);
export function speechSettings(env=process.env){return {enabled:env.VOICE_TTS_ENABLED==='true',bin:env.VOICE_PIPER_BIN||'',model:env.VOICE_PIPER_MODEL||'',config:env.VOICE_PIPER_CONFIG||''};}
export async function checkSpeechEngine(s=speechSettings()){
 if(!s.enabled)throw Error('Síntesis desactivada');
 for(const p of [s.bin,s.model,s.config])if(!isAbsolute(p)||!(await stat(p)).isFile())throw Error('Motor de síntesis no configurado');
 if(!s.model.endsWith('.onnx')||!s.config.endsWith('.json'))throw Error('Archivos de voz inválidos');
 await access(s.bin,constants.X_OK);await access(s.model,constants.R_OK);await access(s.config,constants.R_OK);await access('/usr/bin/ffmpeg',constants.X_OK);
 return true;
}
export function validSpokenAudio(bytes){return Buffer.isBuffer(bytes)&&bytes.length>32&&bytes.length<=MAX_VOICE&&bytes.subarray(0,4).toString()==='OggS'&&bytes.subarray(0,128).includes(Buffer.from('OpusHead'));}
export async function synthesizeQuestion(question,options={}){
 if(!(options.settings??speechSettings()).enabled||!practiceQuestions.includes(question))throw Error('Pregunta no autorizada');
 return synthesizeText(question,options);
}
export async function synthesizeAdvice(advice,{env=process.env,...options}={}){
 if(!spokenAdviceEnabled(env))throw Error('Consejo hablado desactivado');
 return synthesizeText(validatedAdvice(advice),options);
}
async function synthesizeText(question,{settings=speechSettings(),signal,runner=exec,checkEngine=checkSpeechEngine}={}){
 if(!settings.enabled)throw Error('Síntesis desactivada');
 await checkEngine(settings);signal?.throwIfAborted();
 const dir=await mkdtemp(join(tmpdir(),'talvia-tts-'));
 try{
  const input=join(dir,'question.txt'),wav=join(dir,'question.wav'),ogg=join(dir,'question.ogg');
  await writeFile(input,question+'\n',{mode:0o600,flag:'wx'});
  const opts={cwd:dir,signal,encoding:'utf8',maxBuffer:128*1024,env:{PATH:'/usr/bin:/bin',HOME:dir,LANG:'C.UTF-8',OMP_NUM_THREADS:'1',OPENBLAS_NUM_THREADS:'1'},killSignal:'SIGKILL'};
  await runner(settings.bin,['--model',settings.model,'--config',settings.config,'--input-file',input,'--output-file',wav],{...opts,timeout:60000});
  const size=(await stat(wav)).size;if(size<44||size>8*1024*1024)throw Error('WAV inválido');
  await runner('/usr/bin/ffmpeg',['-nostdin','-v','error','-protocol_whitelist','file,pipe','-f','wav','-i',wav,'-map','0:a:0','-t','45','-ac','1','-c:a','libopus','-b:a','24k','-fs',String(MAX_VOICE),'-f','ogg',ogg],{...opts,timeout:15000});
  signal?.throwIfAborted();if((await stat(ogg)).size>MAX_VOICE)throw Error('Audio excede límite');
  const bytes=await readFile(ogg);if(!validSpokenAudio(bytes))throw Error('Audio de salida inválido');return bytes;
 }finally{await rm(dir,{recursive:true,force:true});}
}
export async function sendSpokenQuestion(token,id,bytes,options={}){
 return sendVoice(token,id,bytes,'Pregunta de práctica generada con voz sintética local.',options);
}
export async function sendSpokenAdvice(token,id,bytes,{env=process.env,...options}={}){
 if(!spokenAdviceEnabled(env))throw Error('Consejo hablado desactivado');
 return sendVoice(token,id,bytes,'Consejo de práctica generado por IA y voz sintética local. No es una evaluación.',options);
}
async function sendVoice(token,id,bytes,caption,{signal,fetcher=fetch}={}){
 if(!Number.isSafeInteger(id)||id<=0||!validSpokenAudio(bytes))throw Error('Audio no autorizado');
 signal?.throwIfAborted();
 const form=new FormData();form.set('chat_id',String(id));form.set('voice',new Blob([bytes],{type:'audio/ogg'}),'TALVIA-pregunta.ogg');form.set('protect_content','true');form.set('caption',caption);
 const r=await fetcher('https://api.telegram.org/bot'+token+'/sendVoice',{method:'POST',body:form,redirect:'error',signal:signal?AbortSignal.any([signal,AbortSignal.timeout(25000)]):AbortSignal.timeout(25000)});
 if(!r.ok||!(await r.json()).ok)throw Error('Audio no entregado');return true;
}
