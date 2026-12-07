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

## Evidencia de la beta abierta (6 de diciembre de 2026, hora de México)
Operador reportó revisión 6ab92cc984c748ba4d19041b82b9d93ac01b2b5b: 304/304 pruebas y 8/8 diagnósticos, seis fuentes configuradas (Jooble 1, Greenhouse 2, Lever 3). Consultas reales previas devolvieron 42 resultados normalizados en conjunto, sin afirmar unicidad. Suites específicas: Apply 29/29, 360/ATS 26/26, comercial 27/27; son subconjuntos de la suite general. Stripe TEST: HTTP 200 en lectura, creación original HTTP 400 en payment_method_types; sustitución temporal por allowed_payment_method_types[0]=card permitió Checkout Basic de 399900 centavos MXN, y verificación remota reportó sandbox=true, complete, paid, realMoneyMoved=false. No se modificó la base de reclutamiento. Pendiente webhook real firmado, aceptación Telegram, revisión legal y lanzamiento comercial. La corrección permanente cambia el parámetro y la etiqueta visible a Genia; mantiene metadata e idempotencia técnicas para compatibilidad. Usar una referencia SIM nueva para una nueva creación tras cambiar el cuerpo; recuperar la sesión ya pagada con check, nunca recrearla. La evidencia del operador corresponde a la revisión instalada y al ajuste temporal, no a un despliegue posterior.

## Stripe TEST: aceptación de laboratorio (6 de diciembre de 2026, 22:13 CST)
Operador reportó una segunda sesión Basic creada con la revisión 621ce5b28c3bf3e6e877951168a9b8c959fafd02 en worktree temporal, utilizando Stripe CLI 1.55.2 y receptor local 127.0.0.1:18377. Resultado: sandbox=true, signatureVerified=true, remotePaymentVerified=true, amountMXN=3999, currency=MXN, realMoneyMoved=false. PASS: GENIA STRIPE WEBHOOK VERIFIED. CI #765 de esa revisión concluyó success. Se supera la comprobación de webhook real en laboratorio indicada como pendiente en el apartado anterior. No se certifica un endpoint público de webhooks, conciliación comercial real ni despliegue del nuevo SHA; la base de reclutamiento no fue utilizada por este laboratorio. No almacenar secretos, URL de Checkout, identificadores de pago ni payloads crudos en el repositorio. Mantener cobros reales deshabilitados. El siguiente paso es aceptación manual de los tres roles, incluyendo una nueva cuenta de candidato, con datos ficticios; además recuperación aislada, calidad conversacional, dispositivos móviles y revisión legal.
