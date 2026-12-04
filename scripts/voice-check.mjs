import {roundtripQuality} from '../voice-quality.mjs';
import {voiceSettings,checkVoiceEngine,practiceQuestions,transcribeVoice} from '../voice-practice.mjs';
import {speechSettings,checkSpeechEngine,synthesizeQuestion} from '../voice-output.mjs';
import {coachVoice} from '../voice-coach.mjs';
import {aiSettings} from '../ai.mjs';
let stage='configuración';
async function check(name,fn){stage=name;const t=performance.now();const out=await fn();console.log('PASS: '+name+' ('+((performance.now()-t)/1000).toFixed(1)+' s)');return out;}
try{
 if(process.argv.includes('--coach')){const answer=await check('orientación IA de respuesta ficticia',()=>coachVoice(practiceQuestions[0],'En un proyecto ficticio desarrollé una API y documenté las pruebas.',{settings:{...aiSettings(),enabled:true}}));console.log('Consejo ficticio: '+answer);}
 const stt={...voiceSettings(),enabled:true},tts={...speechSettings(),enabled:true};
 const synth=process.argv.includes('--synthesize'),roundtrip=process.argv.includes('--roundtrip');
 if(!synth||roundtrip)await check('Whisper y ffmpeg disponibles',()=>checkVoiceEngine(stt));
 await check('Piper y ffmpeg disponibles',()=>checkSpeechEngine(tts));
 if(synth||roundtrip){const audio=await check('síntesis OGG/Opus de pregunta ficticia',()=>synthesizeQuestion(practiceQuestions[0],{settings:tts}));console.log('Bytes: '+audio.length);if(roundtrip){const transcript=await check('transcripción local de audio sintético',()=>transcribeVoice(audio,{settings:stt}));console.log('Texto ficticio: '+transcript);await check('fidelidad de transcripción sintética (umbral 75%)',()=>{const q=roundtripQuality(practiceQuestions[0],transcript);console.log('Similitud: '+Math.round(q.score*100)+'%');if(!q.pass)throw Error('Fidelidad insuficiente');return q;});console.log('Revisar manualmente fidelidad respecto a: '+practiceQuestions[0]);}}
 console.log('No se enviaron mensajes Telegram ni se cambiaron flags.');
}catch{console.error('FAIL: '+stage+'; comprueba rutas, permisos, compatibilidad de CLI y recursos. Sin credenciales en salida.');process.exitCode=1;}
