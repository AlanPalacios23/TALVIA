import {createInterface} from 'node:readline/promises';
import {loadLocalEnv} from '../config.mjs';
import {base32,validAdminId} from '../admin-mfa.mjs';
import {prepareRotation} from '../admin-mfa-rotation.mjs';
let rotation,rl;
try{
 if(!process.stdin.isTTY||!process.stdout.isTTY)throw Error();
 loadLocalEnv();const id=process.argv[2];if(!validAdminId(id)||!(process.env.ADMIN_IDS||'').split(',').map(x=>x.trim()).includes(id))throw Error();
 rl=createInterface({input:process.stdin,output:process.stdout});if(await rl.question('Confirma que TALVIA está detenido y la terminal es privada (escribe ROTAR): ')!=='ROTAR')throw Error();
 rotation=prepareRotation(id);const secret=rotation.secret();console.log('Configura un nuevo autenticador TOTP SHA1, seis dígitos, 30 segundos.');console.log('Nueva clave Base32 (no compartir): '+base32(secret));secret.fill(0);
 let committed=false;for(let i=0;i<5;i++){const code=await rl.question('Código del nuevo autenticador (o CANCELAR): ');if(code==='CANCELAR')break;if(rotation.commit(code)){committed=true;break;}console.log('Código no válido o vencido.');}
 if(!committed)throw Error();console.log('Rotación aplicada. Guarda la nueva clave de recuperación fuera del servidor. Espera al siguiente código TOTP antes de iniciar sesión.');
}catch{console.error('Rotación no completada o estado final no confirmado. Comprueba localmente la clave antes de reiniciar TALVIA; no compartas secretos.');process.exitCode=1;}finally{rl?.close();rotation?.cancel();}
