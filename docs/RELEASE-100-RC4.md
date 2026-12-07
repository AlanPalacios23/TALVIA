# TALVIA IA — 1.0.0-rc.4
Candidata técnica de certificación integral. No es producción comercial ni autoriza despliegue. Conserva [RC1](RELEASE-100-RC1.md), [RC2](RELEASE-100-RC2.md) y [RC3](RELEASE-100-RC3.md).

## Novedades
- Prueba HTTP con 40 rondas de 16 solicitudes (640 en total), más las 12 rondas mixtas de 48 (576). Solo fixtures locales. Comprueba versión y SHA en health y ready y un umbral P95 de 1000 ms. Este umbral es criterio técnico provisional del piloto, no SLA ni prueba de carga productiva.
- Ensayo de recuperación de un respaldo cifrado poblado con contratación y pago ficticios. Se inicia la API en copia temporal, se comprueban aislamiento, conciliación y borrado; la base original y el respaldo se mantienen intactos durante la prueba de la copia.
- El diagnóstico de recuperación no recomienda reinicio si detecta una actualización pendiente, fallida o interrumpida. No ejecuta reinicios.
- Manifiesto de certificación ligado a SHA y alcance, con puertas separadas piloto y comercial. Todas comienzan pendientes. La validación comprueba estructura y vigencia (30 días), no autentica documentos o attestaciones ni sustituye revisión humana.

## Protocolo en Kali (solo entorno autorizado y ventana de mantenimiento)
1. Obtener el SHA exacto con CI aprobada. Seguir el procedimiento de actualización controlada de RC1, primero --check. No usar --apply hasta autorización.
2. Una vez desplegada la revisión en entorno de pruebas, comprobar `npm run smoke`, `npm run check`, `npm run recovery:check`, `npm run load:check -- --waves=40 --concurrency=16 --interval-ms=250`. Verificar RAM, CPU, disco y recursos del resto de aplicaciones. Si falla cualquier puerta, mantener acceso cerrado.
3. Probar tres cuentas ficticias autorizadas: candidato (perfil, CV, consentimiento IA, vacante, retirada), empresa (revisión, publicación, ATS, entrevista, oferta), admin (MFA, diagnóstico, conciliación, revisión y bloqueo). Verificar intentos de acceso cruzado y revocación. No registrar CV ni datos personales reales.
4. GroqCloud: `npm run ai:check -- --groq --role-context`, revisar coherencia de respuestas y cancelación. Verificar proveedores de vacantes configurados con búsquedas ficticias sin compartir perfil. Stripe Sandbox: seguir RC3, exclusivamente claves test y tarjetas de prueba; no existe receptor público ni conciliación live.
5. iOS y Android: verificar navegación, teclados, visibilidad de controles, borradores, accesibilidad de foco, modo claro/oscuro, pantalla pequeña, recuperación ante desconexión y bloqueo de admin. Registrar versión de dispositivo y resultado sin datos personales.
6. Verificar escáner local PDF con CV ficticio, respaldo cifrado, custodia de clave, ensayo de restauración en copia privada y reinicio controlado. No restaurar automáticamente sobre datos activos.

## Control de salida
Generar un manifiesto privado para cada alcance, desde el checkout exacto:
```bash
umask 077
npm run --silent release:check -- template pilot > "$HOME/talvia-rc4-pilot.json"
npm run release:check -- check pilot "$HOME/talvia-rc4-pilot.json"
```
Cada puerta se registra como pass únicamente tras evidencia comprobada por el operador; incluir revision (SHA completo), at (fecha UTC ISO 8601) y evidence (identificador opaco de informe, sin nombres, credenciales ni logs). fail y pending bloquean la salida. Un nuevo SHA requiere evidencia nueva. Para producción comercial repetir con commercial y revisar además privacidad, retención, términos, identidad empresarial, seguridad, capacidad, facturación y controles de pagos reales. Un manifiesto completo solo acredita attestaciones registradas, no aprobación externa ni lanzamiento automático.
