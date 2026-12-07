# Genia 1.0.0 — Plan y evidencia técnica
## Línea base observada (6 de diciembre de 2026, hora de México)
Revisión 397d82da9ad313740436ff7e56da2e5035c2e04b: operador reportó 302/302 pruebas, 640 solicitudes HTTP aisladas sin errores (P95 29 ms), despliegue controlado con respaldo cifrado y ensayo doble de migración, seis diagnósticos en Kali (smoke 306 ms, público/Telegram 2336 ms, recuperación 779 ms, carga 11210 ms, Groq 3308 ms, CV 135 ms). No es certificación de la revisión siguiente. La extracción local comprobó diez campos de un PDF ficticio y las pruebas unitarias cubren catorce campos. Sin medición de capacidad máxima ni SLA.
## Beta abierta de pruebas
El operador solicitó permitir nuevas cuentas Telegram. La actualización se ejecuta con registro cerrado y funciones experimentales desactivadas; después se puede abrir con OPEN_REGISTRATION=true, MFA administrativo obligatorio con claves privadas válidas para todos los IDs administrativos, autoaplicación y voz experimental apagadas, y escáner PDF obligatorio si CV está habilitado. La firma, el consentimiento, la separación de roles, revisión empresarial y límites de cuota siguen vigentes. No habilita lanzamiento comercial, cobros reales ni uso de datos reales. Actualizar el perfil del bot después de abrir para mostrar el alcance real. Las claves se generan localmente con scripts/admin-mfa-init.mjs solo si no existen; no imprimirlas ni compartirlas. No otorgar privilegios a cuentas de prueba.
## Evidencia reproducible
Ejecutar desde el checkout instalado, como usuario habitual:
```bash
umask 077
npm run --silent report:technical > "$HOME/genia-technical-report.json"
```
El informe incluye SHA exacto, resumen de toda la suite, diagnósticos reales seleccionados, flags booleanos, número de fuentes configuradas por proveedor y seis campos de marca. No guarda tokens, textos de IA, datos personales, nombres de empresas, rutas de backup ni logs crudos. Una fuente configurada no equivale a conectividad aprobada. Los tiempos del informe son duraciones de comprobación, no latencias por petición. El diagnóstico no inicia cobros ni postulaciones ni cambia el servicio; las pruebas usan temporales, y las consultas ficticias Groq consumen cuota.
## Matriz funcional
| Área | Prueba automatizada / integración aislada | Aceptación real pendiente |
| --- | --- | --- |
| Identidad y roles | Firma, consentimiento, registro abierto, permisos, generación, eliminación | Alta Telegram nueva sin ID previo; rechazo de firma inválida; tres cuentas separadas |
| Candidato | Perfil, preferencias, CV 14 campos, PDF, memoria, postulaciones y expediente | CV ficticio, /analizar, revisar y guardar borrador, revocar permiso |
| IA | Contexto, colas, cancelación, cuota, filtros, proveedor simulado | Conversación real y calidad semántica en los tres roles |
| Empresas | Revisión, vacantes, ATS, entrevistas, informes autorizados, historial | Empresa ficticia, aprobación admin, candidatura y seguimiento |
| Administración | MFA, aislamiento, protección de documentos, métricas | TOTP válido, rechazo sin MFA, bloquear sesión, aprobar empresa ficticia |
| Vacantes externas | Jooble/Greenhouse/Lever simulados, deduplicación, cuotas, CV adaptado | Búsqueda autorizada por fuente habilitada, sin enviar candidatura real |
| Infraestructura | HTTP, límites, SQLite, backup cifrado y ensayo de migración | Recuperación en copia aislada, revisión capacidad y permisos |
| Comercial | Simulación, conciliación, firma de webhook y sandbox simulado | Stripe TEST real con autorización; nunca dinero real |
| Voz y accesibilidad | Sesiones, STT/TTS simulados, cancelación, navegación | iOS/Android, motores locales en entorno privado separado |
| Privacidad | Consentimiento granular, borrado, revocación | Revisión legal, retención y revisión de seguridad |
## Estado
Cada fila requiere evidencia con fecha y revisión; no marcar aceptación manual por pruebas unitarias. Las funciones experimentales y el acceso comercial permanecen separados de esta beta pública de pruebas.
