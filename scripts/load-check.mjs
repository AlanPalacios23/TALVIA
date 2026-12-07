import {loadOptions,loadCheck} from '../load-check.mjs';
import {version,revision} from '../release.mjs';
try{
 const options=loadOptions(process.argv.slice(3)),result=await loadCheck({...options,port:Number(process.env.PORT||18220),expectedRelease:{version,revision},maxP95Ms:1000});
 console.log(JSON.stringify(result));
 if(!result.ok){console.error('FAIL: carga local no aprobada: respuestas, revisión o latencia fuera de límite');process.exitCode=1;}
 else console.log('PASS: carga HTTP local acotada; no acredita capacidad de producción');
}catch{console.error('FAIL: argumentos o configuración de carga inválidos');process.exitCode=1;}
