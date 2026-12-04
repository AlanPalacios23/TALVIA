import {initKey} from '../encrypted-backup.mjs';
import {join} from 'node:path';
import {homedir} from 'node:os';
try{process.umask(0o077);initKey(join(homedir(),'.config/talvia/backup.key'));console.log('PASS: clave local creada. Custodia una copia segura fuera del servidor. No subir a GitHub.');}catch{console.error('FAIL: clave existente o no se pudo crear; nunca se sobrescribe');process.exitCode=1;}
