# TALVIA IA — 1.0.0-rc.1
Candidata técnica del piloto. La etiqueta de versión no habilita pagos, datos reales ni registro abierto. No es el lanzamiento comercial 1.0.0.

## Alcance consolidado
- Candidato: perfil de 14 campos, CV PDF local con revisión y exportación, Expediente 360, autorizaciones por candidatura, entrevista y seguimiento.
- Empresa: alta y revisión interna, vacantes, bandeja ATS, entrevistas, informes autorizados y métricas históricas.
- Administración: revisión humana, MFA configurable, diagnóstico y operaciones.
- TALVIA Connect / Apply: Jooble, Greenhouse, Lever, recomendaciones textuales, preparación de candidatura y registro declarado del envío; nunca envío automático a portales externos.
- GroqCloud: orientación contextual con consentimiento revocable; no se envía automáticamente el CV ni los datos guardados. Voz opcional experimental y deshabilitada por defecto.
- Infraestructura: un backend Node.js y SQLite WAL, dos procesos PM2 dedicados, Cloudflare Tunnel, respaldo cifrado, ensayo de migración y comprobación de la revisión activa.

## Puertas de certificación (sin presuponer aprobación)
| Puerta | Evidencia requerida |
| --- | --- |
| CI de cada revisión | npm test y comprobaciones de sintaxis aprobadas sobre el SHA exacto |
| Actualización | --check, respaldo cifrado verificado, ensayo de migración, comprobación de recursos locales/públicos |
| Telegram | prueba real de candidato, empresa y admin con cuentas ficticias autorizadas |
| IA | npm run ai:check -- --groq --role-context, revisión humana de respuestas y cancelación |
| CV y expediente | PDF ficticio con escáner activo, revisión de los campos, permisos y revocación |
| UI móvil | iOS y Android, temas claro/oscuro, teclado y pantalla pequeña |
| Carga local | npm run load:check -- --waves=40 --concurrency=16 --interval-ms=250; registrar resultados y revisar RAM/CPU |
| Recuperación | restauración ensayada en copia privada, incidentes de proveedor y reinicio controlado |
| Producción comercial | privacidad y retención aprobadas, capacidad, seguridad, términos, facturación y pagos reales certificados por separado |

El diagnóstico de carga solo usa loopback, GET y rutas de salud/lectura sin firma; se detiene en la primera ronda con error. Ejecutarlo en entorno de prueba autorizado o durante ventana de mantenimiento, no contra servicios ajenos. No acredita usuarios concurrentes reales ni carga sostenida de toda la aplicación.

## Actualización
Seguir docs/UPGRADE-KALI-073.md con SHA explícito. Guardar privadamente la configuración previa. Deshabilitar temporalmente las banderas requeridas, incluida TALVIA_GROQ_ENABLED, antes de actualizar. No modificar .env automáticamente. Reactivar y certificar por etapas; no activar pagos reales ni abrir el registro por esta actualización. No ejecutar --apply sin aprobación del operador.

## Criterio de salida
No publicar 1.0.0 estable hasta reunir evidencia de todas las puertas pertinentes. Registrar revisión, fecha, entorno, resultado y bloqueos; los resultados de CI no sustituyen las pruebas reales.
