import {randomUUID} from 'node:crypto';
import {practiceQuestions,validBrowserAudio,transcribeVoice} from './voice-practice.mjs';
import {synthesizeQuestion,synthesizeAdvice} from './voice-output.mjs';
import {allowedTranscript,coachVoice,spokenAdviceEnabled} from './voice-coach.mjs';
export const liveEnabled=(env=process.env)=>env.VOICE_LIVE_ENABLED==='true'&&spokenAdviceEnabled(env);
export const LIVE_NOTICE='Práctica ficticia privada por turnos. El micrófono se activa solo al grabar. Audio procesado por Whisper local; tras revisar y autorizar el texto, Ollama genera orientación y Piper voz sintética. No se evalúa aptitud ni se comparte con empresas. Audio temporal en disco durante procesamiento; resultados en RAM hasta cerrar o caducar. No incluyas datos personales.';
export function createLiveVoice({clock=Date.now,ttl=10*60000,enabled=liveEnabled,eligible=()=>false,acquire=()=>()=>{},transcribe=transcribeVoice,coach=coachVoice,speakQuestion=synthesizeQuestion,speakAdvice=synthesizeAdvice}={}){
 const sessions=new Map();let busy=null;
 function close(s){s.controller?.abort();sessions.delete(s.id);}
 function prune(){for(const s of sessions.values())if(s.expires<=clock()||!enabled()||!eligible(s.owner,s.generation))close(s);}
 function find(owner,g,id){prune();const s=sessions.get(id);return s&&s.owner===String(owner)&&s.generation===g?s:null;}
 function touch(s){s.expires=clock()+ttl;}
 function snapshot(s){return {id:s.id,state:s.state,step:s.step+1,total:practiceQuestions.length,question:practiceQuestions[s.step],transcript:s.transcript,answer:s.answer,hasAudio:!!s.audio,revision:s.revision,expires:s.expires};}
 function work(s,state,fn,next,failure){if(busy)return false;let release;try{release=acquire();}catch{return false;}if(!release)return false;const controller=new AbortController();busy=controller;s.controller=controller;s.state=state;s.revision++;touch(s);const current=()=>!controller.signal.aborted&&sessions.get(s.id)===s&&enabled()&&eligible(s.owner,s.generation)&&s.expires>clock();void (async()=>{try{const result=await fn(controller.signal);if(current()){next(result);s.revision++;touch(s);}}catch{if(current()){failure();s.revision++;touch(s);}}finally{try{release();}finally{if(busy===controller)busy=null;if(s.controller===controller)s.controller=null;}}})();return true;}
 return {
  prune,
  start(owner,g,consent){prune();if(consent!==true||!enabled()||!eligible(String(owner),g))return null;for(const s of sessions.values())if(s.owner===String(owner))close(s);if(sessions.size>=20)return null;const s={id:randomUUID(),owner:String(owner),generation:g,step:0,state:'ready',revision:0,transcript:'',answer:'',audio:null,expires:clock()+ttl};sessions.set(s.id,s);return snapshot(s);},
  get(owner,g,id){const s=find(owner,g,id);return s?snapshot(s):null;},
  audio(owner,g,id){const s=find(owner,g,id);return s?.audio||null;},
  stop(owner,g,id){const s=find(owner,g,id);if(!s)return false;close(s);return true;},
  stopOwner(owner,g){for(const s of sessions.values())if(s.owner===String(owner)&&s.generation===g)close(s);},
  question(owner,g,id,revision){const s=find(owner,g,id);if(!s||s.revision!==revision||s.state!=='ready')return false;return work(s,'speaking',signal=>speakQuestion(practiceQuestions[s.step],{signal}),audio=>{s.audio=audio;s.state='ready';},()=>{s.audio=null;s.state='ready';});},
  upload(owner,g,id,revision,bytes,format){const s=find(owner,g,id);if(!s||s.revision!==revision||s.state!=='ready'||!validBrowserAudio(bytes,format))return false;return work(s,'transcribing',signal=>transcribe(bytes,{signal,format}),text=>{s.audio=null;s.transcript=String(text).slice(0,1600);s.state='review';},()=>{s.state='ready';});},
  review(owner,g,id,revision,text,confirm){const s=find(owner,g,id);if(!s||s.revision!==revision||s.state!=='review'||confirm!==true||!allowedTranscript(text))return false;return work(s,'thinking',async signal=>{const answer=await coach(practiceQuestions[s.step],text,{signal});signal.throwIfAborted();if(sessions.get(s.id)!==s||!eligible(s.owner,s.generation)||!enabled()||s.expires<=clock())throw Error('Sesión no vigente');s.answer=answer;s.transcript='';s.state='synthesizing';s.revision++;touch(s);let audio=null;try{audio=await speakAdvice(answer,{signal});}catch{signal.throwIfAborted();}return {answer,audio};},result=>{s.transcript='';s.answer=result.answer;s.audio=result.audio;s.state='answered';},()=>{s.state='review';});},
  interrupt(owner,g,id,revision){const s=find(owner,g,id);if(!s||s.revision!==revision||!['speaking','transcribing','thinking','synthesizing'].includes(s.state))return null;const previous=s.state;s.controller?.abort();s.state=previous==='synthesizing'?'answered':previous==='thinking'?'review':'ready';s.audio=null;if(previous!=='synthesizing')s.answer='';s.revision++;touch(s);return snapshot(s);},
  advance(owner,g,id,revision,repeat=false){const s=find(owner,g,id);if(!s||s.revision!==revision||!['review','answered','ready'].includes(s.state)||typeof repeat!=='boolean')return null;if(!repeat&&s.state!=='answered')return null;s.audio=null;s.transcript='';s.answer='';if(!repeat)s.step++;if(s.step===practiceQuestions.length){close(s);return {state:'done'};}s.state='ready';s.revision++;touch(s);return snapshot(s);}
 };
}
