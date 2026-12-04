# Actualización v0.1.3
Solo piloto, no datos reales. No modifica Cloudflare ni TALA EATS. Confirmar CI exitosa antes de instalar. En la sesión de Kali:
```bash
cd ~/TALVIA
export PATH="$HOME/.local/bin:$PATH"
export PM2_HOME="$HOME/.pm2-talvia"
git status --short
git pull --ff-only
npm test
```
Si hay cambios locales o falla una prueba, detenerse. Verifica que APP_URL en .env sea https://talvia.alan-palacios-dev.com y no imprimas el token. Conservar .env y data. El entrypoint cambia, por lo que se recrean exclusivamente los dos procesos:
```bash
pm2 stop talvia-bot talvia-miniapp
pm2 delete talvia-bot talvia-miniapp
pm2 start ecosystem.config.cjs
npm run smoke
npm run check
pm2 status
```
Esperar a que el bot configure el menú; si check falla repetir tras revisar los logs sin publicar datos sensibles. Probar /start y la Mini App desde Telegram con datos ficticios. Guardar pm2 save solo al aprobar. Si falla el arranque, detener únicamente TALVIA, conservar .env/data, volver al commit anterior (sin reset destructivo) con git switch --detach 94b36df5521b17ac2ba3a88c81f8bd42d1139403 y arrancar con el ecosystem previo. No hay migración de esquema. El preflight original exige puerto libre; no usarlo sobre una instancia activa. Configurar arranque automático por separado, después de validar.
