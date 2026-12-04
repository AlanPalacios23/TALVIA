import {encryptedSnapshot} from '../encrypted-backup.mjs';
import {join} from 'node:path';import {homedir} from 'node:os';
try{process.umask(0o077);const p=encryptedSnapshot(process.env.DATA_DIR||'./data','./backups',join(homedir(),'.config/talvia/backup.key'));console.log('PASS: respaldo SQLite AES-256-GCM verificado');console.log(p);}catch{console.error('FAIL: respaldo cifrado no realizado; verifica clave y permisos');process.exitCode=1;}
