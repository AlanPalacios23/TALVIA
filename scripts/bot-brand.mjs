import {loadLocalEnv} from '../config.mjs';
export const brand=Object.freeze({
  "name": "Genia",
  "short_description": "Reclutamiento inteligente con IA. Descubre oportunidades, impulsa tu carrera y conecta con el talento adecuado.",
  "description": "¡Hola! Soy Genia, tu asistente de reclutamiento inteligente.\n\nTe ayudo a descubrir oportunidades laborales, mejorar tu CV, preparar entrevistas y gestionar tus postulaciones.\n\nSi representas a una empresa, puedes gestionar vacantes y procesos de selección desde Telegram.\n\nActualmente en piloto privado.\n\nGenia | Tu talento, nuevas oportunidades."
});
export function brandFor(open=false){return open?{...brand,description:brand.description.replace('Actualmente en piloto privado.','Beta abierta de pruebas. Usa únicamente datos y documentos ficticios. No hay cobros reales.')}:brand;}
export async function updateBrand({token,username,apply=false,fetcher=fetch,open=false}){
 const metadata=brandFor(open);
 if(!/^\d+:\w[\w-]{15,}$/.test(token||'')||!/^\w{5,32}$/.test(username||''))throw Error('Configuración del bot inválida');
 async function call(method,body={}){
  try{
   const response=await fetcher('https://api.telegram.org/bot'+token+'/'+method,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(12000)});
   const data=await response.json();if(!response.ok||data.ok!==true)throw Error();return data.result;
  }catch{throw Error('Telegram no confirmó '+method);}
 }
 const bot=await call('getMe');if(bot?.is_bot!==true||bot.username?.toLowerCase()!==username.toLowerCase())throw Error('Identidad del bot no coincide');
 const fields=[['Name','name'],['Description','description'],['ShortDescription','short_description']];
 if(apply)for(const language_code of ['', 'es'])for(const [method,key] of fields)if(await call('setMy'+method,{language_code,[key]:metadata[key]})!==true)throw Error('Cambio no confirmado: '+method);
 const checks=[];for(const language_code of ['', 'es'])for(const [method,key] of fields){const r=await call('getMy'+method,{language_code});checks.push({language:language_code||'default',field:key,matches:r?.[key]===metadata[key]});}
 return {username:bot.username,apply,checks,verified:checks.every(x=>x.matches)};
}
if(process.argv[1]&&import.meta.url===new URL('file://'+process.argv[1]).href){
 try{
  const args=process.argv.slice(2);if(args.length!==1||!['--check','--apply'].includes(args[0]))throw Error('Usa --check o --apply');
  loadLocalEnv();const result=await updateBrand({token:process.env.BOT_TOKEN,username:process.env.EXPECTED_BOT_USERNAME||'TalviaMXBot',apply:args[0]==='--apply',open:process.env.OPEN_REGISTRATION==='true'});console.log(JSON.stringify(result,null,2));if(!result.verified)process.exitCode=1;
 }catch(e){console.error('FAIL: cambio de marca no certificado; verifica identidad y vuelve a consultar el perfil.');process.exitCode=1;}
}
