import {loadLocalEnv,requireReleaseAccess} from './config.mjs';
import {readAdminKey} from './admin-mfa.mjs';
const targets={server:'./server.mjs',bot:'./bot.mjs',preflight:'./scripts/preflight.mjs',smoke:'./scripts/smoke.mjs',check:'./scripts/check-live.mjs','load-check':'./scripts/load-check.mjs',backup:'./scripts/backup.mjs','ai-check':'./scripts/ai-check.mjs','voice-check':'./scripts/voice-check.mjs'};
try{const t=targets[process.argv[2]];if(!t)throw Error('Comando no permitido');loadLocalEnv();if(['server','bot'].includes(process.argv[2]))requireReleaseAccess(process.env,{readKey:readAdminKey});await import(t);}catch(e){console.error('TALVIA: inicio/configuración fallida ('+(e.code||'revisa .env y logs')+')');process.exitCode=1;}
