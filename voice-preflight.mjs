import {checkVoiceEngine,voiceSettings} from './voice-practice.mjs';
import {checkSpeechEngine,speechSettings} from './voice-output.mjs';
const flags=['AI_ENABLED','VOICE_PRACTICE_ENABLED','VOICE_TTS_ENABLED','VOICE_COACH_ENABLED','VOICE_COACH_TTS_ENABLED','VOICE_LIVE_ENABLED'];
export function validateVoiceFlags(env=process.env){
 for(const k of flags)if(!['','true','false'].includes(env[k]??''))throw Error('Bandera inválida: '+k);
 const on=k=>env[k]==='true';
 for(const [key,deps] of [['VOICE_TTS_ENABLED',['VOICE_PRACTICE_ENABLED']],['VOICE_COACH_ENABLED',['VOICE_PRACTICE_ENABLED','AI_ENABLED']],['VOICE_COACH_TTS_ENABLED',['VOICE_COACH_ENABLED','VOICE_TTS_ENABLED']],['VOICE_LIVE_ENABLED',flags.filter(k=>k!=='VOICE_LIVE_ENABLED')]]){
  if(on(key)&&deps.some(k=>!on(k)))throw Error('Dependencias de voz no satisfechas: '+key);
 }
 return {stt:on('VOICE_PRACTICE_ENABLED'),tts:on('VOICE_TTS_ENABLED'),coach:on('VOICE_COACH_ENABLED'),live:on('VOICE_LIVE_ENABLED')};
}
export async function preflightVoice(env=process.env,{checkStt=checkVoiceEngine,checkTts=checkSpeechEngine}={}){
 const status=validateVoiceFlags(env);
 if(status.stt)await checkStt(voiceSettings(env));
 if(status.tts)await checkTts(speechSettings(env));
 return status;
}
