import {randomBytes} from 'node:crypto';
import {mkdirSync,writeFileSync,lstatSync} from 'node:fs';
import {join} from 'node:path';
import {loadLocalEnv} from '../config.mjs';
import {base32,mfaDir,validAdminId} from '../admin-mfa.mjs';
try{
 if(!process.stdin.isTTY||!process.stdout.isTTY)throw Error();
 loadLocalEnv();const id=process.argv[2];if(!validAdminId(id)||!(process.env.ADMIN_IDS||'').split(',').map(x=>x.trim()).includes(id))throw Error();
 const dir=mfaDir();mkdirSync(dir,{recursive:true,mode:0o700});const s=lstatSync(dir);if(!s.isDirectory()||(s.mode&0o077)!==0||(process.getuid&&s.uid!==process.getuid()))throw Error();
 const key=randomBytes(20);writeFileSync(join(dir,id+'.key'),key,{mode:0o600,flag:'wx'});
 console.log('Configura Genia Admin en tu autenticador: TOTP, SHA1, 6 dígitos, 30 segundos.');
 console.log('Clave Base32 (solo esta vez, no compartir): '+base32(key));
}catch{console.error('No se creó una clave MFA: comprueba terminal local privada, permisos, ADMIN_IDS y si ya existe una clave.');process.exitCode=1;}
