import {loadOptions,loadCheck} from '../load-check.mjs';
try{
 const options=loadOptions(process.argv.slice(3)),result=await loadCheck({...options,port:Number(process.env.PORT||18220)});
 console.log(JSON.stringify(result));
 if(!result.ok){console.error('FAIL: carga local interrumpida por respuestas inesperadas');process.exitCode=1;}
 else console.log('PASS: carga HTTP local acotada; no acredita capacidad de producción');
}catch{console.error('FAIL: argumentos o configuración de carga inválidos');process.exitCode=1;}
