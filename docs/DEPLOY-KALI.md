# Despliegue piloto TALVIA v0.1.3
Objetivo: probar @TalviaMXBot y su Mini App sin afectar otros proyectos. Solo datos ficticios. Sin Docker, sin IA habilitada, sin migrar bases de datos ni modificar servicios ajenos.
## 1. Preparación
```bash
cd ~
if [ ! -d TALVIA ]; then git clone https://github.com/AlanPalacios23/TALVIA.git; fi
cd TALVIA
git pull --ff-only
node --version
pm2 status
free -h
df -h .
npm test
umask 077
if [ ! -e .env ]; then cp .env.example .env; fi
chmod 600 .env
nano .env
```
Configura BOT_TOKEN directamente en Kali (no en GitHub ni chat), APP_URL=https://talvia.alan-palacios-dev.com, PORT=18220, DATA_DIR=./data, EXPECTED_BOT_USERNAME=TalviaMXBot, AI_ENABLED=false y deja ADMIN_IDS y PILOT_IDS vacíos inicialmente. No reemplazar un .env existente sin revisar.
## 2. Comprobación y arranque
```bash
npm run preflight
pm2 start ecosystem.config.cjs
npm run smoke
pm2 status
```
Ejecuta cada comando solo si el anterior tuvo éxito. Si ya existen procesos TALVIA, no inicies una segunda instancia: comprueba su estado. El preflight está diseñado para un arranque inicial con puerto libre. No elimina webhooks ni modifica configuración de Telegram. Asegúrate de que no exista otro consumidor de polling. 
## 3. Cloudflare
En el túnel existente agrega exclusivamente el hostname talvia.alan-palacios-dev.com con servicio HTTP http://127.0.0.1:18220. Si el túnel está gestionado por archivo, añade la regla antes de la regla final de fallback, valida la configuración antes de recargar y conserva las rutas existentes. No abras el puerto en el router.
```bash
curl -fsS --max-time 15 https://talvia.alan-palacios-dev.com/health
```
Esperado: {"ok":true,"version":"0.1.3"}. Confirma que el dominio corresponda a tu túnel.
## 4. Acceso piloto
En https://t.me/TalviaMXBot envía /id y copia tu identificador a PILOT_IDS en .env (separados por coma si hay varios). Añade a ADMIN_IDS únicamente tu ID si necesitas el panel. Reinicia solo nuestros procesos:
```bash
pm2 restart talvia-miniapp talvia-bot --update-env
npm run smoke
```
Envía /start, abre la Mini App, acepta aviso piloto, guarda un perfil ficticio, vuelve a abrirlo y comprueba la persistencia. Envía un PDF ficticio y comprueba que aparece su referencia. Comprueba la eliminación del perfil. Otra cuenta sin autorización debe quedar bloqueada. No envíes capturas que incluyan tokens o datos reales.
Solo después de validar todo y revisar la lista de procesos PM2, puedes ejecutar pm2 save para persistir el estado de todos los procesos del usuario; no cambies la configuración global de inicio de PM2 sin comprobar la existente.
## 5. Detención
```bash
pm2 stop talvia-bot talvia-miniapp
```
No usar pm2 stop all, pm2 delete all ni modificar bases de otros proyectos. La parada conserva la base de datos. No borrar datos ni revertir código automáticamente.
