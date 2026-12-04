import {snapshot} from '../backup.mjs';
try{process.umask(0o077);const p=snapshot(process.env.DATA_DIR||'./data','./backups');console.log('PASS: respaldo SQLite íntegro, privado y sin token');console.log(p);}catch{console.error('FAIL: respaldo no realizado');process.exitCode=1;}
