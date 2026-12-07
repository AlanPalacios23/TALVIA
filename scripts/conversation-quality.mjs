import {resolve} from 'node:path';
import {loadLocalEnv} from '../config.mjs';
import {groqSettings} from '../groq-chat.mjs';
import {evaluateConversation} from '../conversation-quality.mjs';
import {version,revision} from '../release.mjs';
try{
 const args=process.argv.slice(2);
 if(![3,4].includes(args.length)||args[0]!=='--run'||args[1]!=='--env'||(args.length===4&&args[3]!=='--review'))throw Error('Explicit opt-in required');
 const env=loadLocalEnv(resolve(args[2]),{});
 const settings=groqSettings(env);if(!settings.enabled)throw Error('Groq disabled');
 // Load only the cloud configuration into this isolated diagnostic process.
 process.env.TALVIA_GROQ_ENABLED='true';process.env.GROQ_API_KEY=settings.key;process.env.AI_ENABLED='false';
 const result=await evaluateConversation({signal:AbortSignal.timeout(180000),includeSyntheticTranscript:args[3]==='--review'});
 console.log(JSON.stringify({version,revision,...result},null,2));
 if(!result.structuralPass)process.exitCode=1;
}catch{console.error('FAIL: diagnóstico de conversación no disponible; no se modificaron servicios ni registros.');process.exitCode=1;}
