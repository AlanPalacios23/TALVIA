#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
export PATH="$HOME/.local/bin:$PATH"
export PM2_HOME="$HOME/.pm2-talvia"
umask 077
old="${1:-}"; target="${2:-}"
[[ "$old" =~ ^[0-9a-f]{40}$ && "$target" =~ ^[0-9a-f]{40}$ && "$old" != "$target" ]] || { echo "Uso: bash scripts/deploy-kali.sh SHA_ACTIVO SHA_CANDIDATO";exit 1; }
[[ "$(git rev-parse HEAD)" == "$target" && -z "$(git status --porcelain)" ]] || { echo "HEAD no coincide o hay cambios locales";exit 1; }
git cat-file -e "$old^{commit}"
git merge-base --is-ancestor "$old" "$target"
node --input-type=module -e 'import {loadLocalEnv,appUrl} from "./config.mjs";loadLocalEnv();appUrl(process.env.APP_URL);if(process.env.AI_ENABLED==="true"||process.env.AUTO_APPLY_ENABLED==="true")throw Error("desactiva IA y automatización antes de actualizar");'
npm test
backup_output=$(npm run backup)
printf '%s\n' "$backup_output"
backup_path=$(printf '%s\n' "$backup_output" | tail -n 1)
[[ -f "$backup_path" ]]
npm run backup:verify -- "$backup_path"
pm2 jlist | node -e 'let s="";process.stdin.on("data",c=>s+=c);process.stdin.on("end",()=>{const p=JSON.parse(s);const names=p.map(x=>x.name).sort();if(JSON.stringify(names)!==JSON.stringify(["talvia-bot","talvia-miniapp"]))process.exit(1);});'
rollback(){ trap - ERR;echo "FAIL: rollback de código, se conservan datos";pm2 delete talvia-bot talvia-miniapp >/dev/null 2>&1 || true;if git switch --detach "$old" && pm2 start ecosystem.config.cjs;then pm2 save || true;else echo 'ERROR: recuperación manual necesaria';fi;exit 1; }
trap 'rollback' ERR
pm2 stop talvia-bot talvia-miniapp
pm2 delete talvia-bot talvia-miniapp
pm2 start ecosystem.config.cjs
ok=0;for i in {1..12};do if npm run smoke && npm run check;then ok=1;break;fi;sleep 5;done
[[ "$ok" == 1 ]]
pm2 save
trap - ERR
echo "PASS: despliegue técnico; faltan pruebas reales de Telegram"
