#!/usr/bin/env bash
set -Eeuo pipefail
# Run from active repository root, using this script from the pinned target commit.
root=$(git rev-parse --show-toplevel)
cd "$root"
export PATH="$HOME/.local/bin:$PATH"
export PM2_HOME="$HOME/.pm2-talvia"
umask 077
old="${1:-}"; target="${2:-}"; mode="${3:---check}"
[[ "$old" =~ ^[0-9a-f]{40}$ && "$target" =~ ^[0-9a-f]{40}$ && "$old" != "$target" && ( "$mode" == --check || "$mode" == --apply ) ]] || { echo "Uso: SHA_ACTIVO SHA_CANDIDATO --check|--apply"; exit 1; }
[[ "$(git rev-parse HEAD)" == "$old" && -z "$(git status --porcelain)" ]] || { echo "HEAD activo no coincide o hay cambios locales"; exit 1; }
git cat-file -e "$target^{commit}"
git merge-base --is-ancestor "$old" "$target"
[[ -d "$PM2_HOME" && -S "$PM2_HOME/rpc.sock" ]] || { echo "No se encuentra daemon dedicado de Genia"; exit 1; }
command -v flock >/dev/null
exec 9>"$PM2_HOME/deploy.lock"
flock -n 9 || { echo "Otra actualización en curso"; exit 1; }
stage=$(mktemp -d "${TMPDIR:-/tmp}/talvia-check.XXXXXXXX")
changed=0
phase=preflight
journal(){
 local state="$1" temp
 temp=$(mktemp "$PM2_HOME/deploy-status.XXXXXXXX") || return 1
 if ! printf 'state=%s\nphase=%s\nold=%s\ntarget=%s\nbackup=%s\n' "$state" "$phase" "$old" "$target" "${backup_path:-}" > "$temp" || ! mv -f -- "$temp" "$PM2_HOME/deploy-status"; then rm -f -- "$temp"; return 1; fi
}
cleanup(){ git worktree remove --force "$stage" >/dev/null 2>&1 || true; rmdir "$stage" 2>/dev/null || true; }
fail(){ local code=$?; trap - ERR INT TERM; if [[ "$changed" == 1 ]]; then
 journal failed || true
 echo "FAIL: deteniendo únicamente Genia. Base y respaldos conservados; NO restaurar ni arrancar versión antigua automáticamente."
 pm2 stop talvia-bot talvia-miniapp >/dev/null 2>&1 || true
 pm2 save --force >/dev/null 2>&1 || true
 echo "Consulta docs/UPGRADE-KALI-073.md y revisa logs privados."
 else echo "FAIL: comprobación previa; no se modificaron procesos activos."; fi
 exit "$code"; }
trap cleanup EXIT
trap fail ERR
trap 'if [[ "$changed" == 1 ]]; then journal interrupted || true; pm2 stop talvia-bot talvia-miniapp >/dev/null 2>&1 || true; pm2 save --force >/dev/null 2>&1 || true; fi; exit 130' INT
trap 'if [[ "$changed" == 1 ]]; then journal interrupted || true; pm2 stop talvia-bot talvia-miniapp >/dev/null 2>&1 || true; pm2 save --force >/dev/null 2>&1 || true; fi; exit 143' TERM
git worktree add --detach "$stage" "$target" >/dev/null
old_version=$(git show "$old:package.json" | node -e 'let s="";process.stdin.on("data",c=>s+=c);process.stdin.on("end",()=>process.stdout.write(JSON.parse(s).version));')
(
 cd "$stage"
 npm test
 bash -n scripts/deploy-kali.sh
 node --check public/app.js
 node --input-type=module -e 'import {checkUpgrade} from "./scripts/upgrade-check.mjs";try{await checkUpgrade(process.argv[1],process.argv[2],process.argv[3]);}catch{console.error("FAIL: preflight de actualización; revisa configuración, PM2, clave, versión activa y conectividad sin compartir secretos");process.exitCode=1;}' "$root" "$old_version" "$old"
)
if [[ "$mode" == --check ]]; then
 echo "PASS: candidato comprobado; no se detuvieron servicios ni se alteró HEAD activo."
 exit 0
fi
# Stop before switching code; final consistent snapshot before any new schema migration.
phase=stopping
journal running
changed=1
pm2 stop talvia-bot talvia-miniapp
pm2 jlist | node --input-type=module -e 'import {pathToFileURL} from "node:url";const {checkProcesses}=await import(pathToFileURL(process.argv[1]));let s="";for await(const c of process.stdin)s+=c;checkProcesses(JSON.parse(s),process.cwd(),"stopped");' "$stage/scripts/upgrade-check.mjs"
phase=backup
journal running
backup_path=$(cd "$stage" && node --input-type=module -e 'import {encryptedSnapshot} from "./encrypted-backup.mjs";import {join} from "node:path";import {homedir} from "node:os";const root=process.argv[1];console.log(encryptedSnapshot(join(root,"data"),join(root,"backups"),join(homedir(),".config/talvia/backup.key")));' "$root")
[[ -f "$backup_path" ]]
phase=rehearsal
journal running
(cd "$stage" && node scripts/verify-backup.mjs "$backup_path")
(cd "$stage" && node --input-type=module -e 'import {rehearseUpgrade} from "./upgrade-rehearsal.mjs";rehearseUpgrade(process.argv[1]);console.log("PASS: migración ensayada dos veces en copia temporal privada");' "$backup_path")
printf 'Respaldo verificado: %s\n' "$backup_path"
phase=switching
journal running
pm2 delete talvia-bot talvia-miniapp
git switch --detach "$target"
# A stale heartbeat from the previous release cannot satisfy verification.
rm -f -- "$root/data/bot-heartbeat.json"
phase=starting
journal running
pm2 start ecosystem.config.cjs
phase=validation
journal running
ok=0
for i in {1..12}; do if npm run smoke && npm run check; then ok=1; break; fi; sleep 5; done
[[ "$ok" == 1 ]]
pm2 jlist | node --input-type=module -e 'import {checkProcesses} from "./scripts/upgrade-check.mjs";let s="";for await(const c of process.stdin)s+=c;checkProcesses(JSON.parse(s),process.cwd());'
pm2 save
phase=complete
journal completed
changed=0
trap - ERR
echo "PASS: despliegue técnico; falta validación manual de los tres roles. IA, análisis CV, autoaplicación y voz siguen apagados."
