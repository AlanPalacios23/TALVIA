# TALVIA IA — 1.0.0 (compilación candidata, sin certificación operativa)
Conectamos talento. Transformamos futuros. Bot y Mini App para Telegram; Node.js, SQLite y PM2. GroqCloud opcional con autorización explícita, y fuentes de empleo externas configurables. Solo datos ficticios en el piloto. No se declara lista para producción comercial.

**Estado vigente:** [criterios de certificación 1.0](docs/RELEASE-100.md). Los apartados de versiones anteriores se conservan como historial y no sustituyen esta guía.

## Inicio en Kali
1. Usar Node.js >=22.13 (SQLite integrado experimental en Node 22). Crear bot con @BotFather, /newbot. Guardar token únicamente en `.env`.
2. `cp .env.example .env && chmod 600 .env`. Configurar BOT_TOKEN, APP_URL HTTPS real, DATA_DIR y ADMIN_IDS (IDs numéricos de Telegram autorizados, separados por comas).
3. `npm test`; `npm start` y en otra terminal `npm run bot`, o `pm2 start ecosystem.config.cjs`. No ejecutar dos instancias del bot. Si existe webhook previo, retirarlo antes de usar polling. No registrar token en GitHub.
4. Configurar Cloudflare Tunnel para el hostname elegido hacia `http://127.0.0.1:18220` (o PORT elegido). El bot configura su botón automáticamente; también se puede configurar en BotFather con /setmenubutton. Abrir el bot y pulsar /start.

## Incluido
- Bot de Telegram con comandos /start, /perfil, /privacidad, /ayuda.
- Mini App responsive, validación criptográfica de initData y caducidad de una hora.
- Consentimiento piloto, edición persistente de perfil y eliminación del registro.
- Registro de referencia de CV PDF hasta 10 MB desde chat, sin descarga ni extracción aún.
- Solicitud de registro empresarial pendiente; no tiene acceso a datos de terceros.
- Panel administrativo de conteos con allowlist de IDs; no habilitado por elección de rol.
- Asistente opcional Ollama de temas fijos, sin datos de perfil ni decisiones de contratación.

## Pendiente antes de producción
Migrar a PostgreSQL, backups cifrados, controles de acceso reforzados y MFA de staff, sesiones y rate limits, protección de documentos y escaneo, aviso de privacidad definitivo y responsable de datos, política de retención/borrado (incluidos backups), auditoría, pruebas con Telegram real, análisis PDF local y confirmación humana, vacantes, entrevistas, verificación empresarial, agentes, colas y pruebas de carga. El borrado del perfil no borra mensajes/archivos alojados por Telegram. El archivo SQLite tiene permisos restrictivos pero no cifrado a nivel de aplicación. No exponer Ollama a Internet. Revisar capacidad del equipo antes de desplegar junto a otras apps.

## Referencias
https://core.telegram.org/bots/webapps
https://core.telegram.org/bots/api

## Despliegue controlado v0.1.3
Consulta [docs/DEPLOY-KALI.md](docs/DEPLOY-KALI.md). El piloto queda cerrado por defecto: `PILOT_IDS` contiene los IDs permitidos; `/id` devuelve al usuario su propio ID para solicitar acceso. `ADMIN_IDS` no sustituye el acceso al piloto. `npm run preflight` comprueba requisitos locales y la identidad del bot sin imprimir el token. `npm run smoke` valida la respuesta local y el rechazo de solicitudes sin autenticar. No usar CV reales.

## Estabilidad v0.1.3
Configuración local autoritativa, URL oficial obligatoria, reintentos del bot, errores de red visibles, smoke ampliado e integración HTTP con datos ficticios. Para actualizar una instalación previa, usar [docs/UPDATE-013.md](docs/UPDATE-013.md); cambia el entrypoint PM2 y requiere recrear únicamente los dos procesos de TALVIA. No usar preflight con el puerto ocupado. IA sigue desactivada.

## Estabilidad v0.1.4
Consentimiento verificado en escrituras SQLite, límites por usuario autenticado, validación de JSON y tamaños, readiness SQLite, snapshot consistente e íntegro con `npm run backup`, pruebas de concurrencia y respaldo. El respaldo local es privado pero NO cifrado; solo datos ficticios. No es un respaldo fuera del servidor ni cumple por sí solo el borrado de datos históricos. Ver [actualización acumulada](docs/UPDATE-014.md). La protección perimetral, recuperación integral y cifrado siguen pendientes antes de producción.

## Candidata acumulada v0.3.0
Ver [notas de versión, actualización y validación](docs/RELEASE-030.md). AI_ENABLED=false por defecto; el modelo real se verifica en Kali. Los respaldos nuevos se cifran con AES-256-GCM y se verifican de forma aislada. Las notas v0.1.x anteriores son históricas. No ejecutar comandos de despliegue hasta autorizar actualización.

## v0.3.1: cuentas por rol
Candidato, empresa y administración son espacios exclusivos. Tras consentimiento, cuentas nuevas eligen candidato o empresa; la elección persistente no se cambia desde la app. Admin se deriva únicamente de ADMIN_IDS y PILOT_IDS, nunca de una elección del usuario. Los perfiles antiguos de un solo tipo se migran automáticamente; los mixtos eligen su espacio sin borrar datos históricos del otro, que quedan inaccesibles por la API. Eliminar el registro borra ambos tipos y permite una nueva elección no administrativa. La migración SQLite es aditiva; realizar respaldo antes de actualizar. La versión activa en Kali no cambia hasta autorización. Ver [roles](docs/ROLES-031.md).

## v0.3.2 — Integridad y experiencia de cuenta
Control optimista por revisión de perfil, empresa y CV; identificador de generación para rechazar escrituras de cuentas eliminadas y recreadas. Los cambios concurrentes se rechazan con HTTP 409. Mini App avisa de borradores sin guardar y pide confirmación al recargar. Retirar referencia del CV no elimina los mensajes de Telegram. Diagnóstico admin refrescable. Despliegue verifica el respaldo cifrado antes de parar PM2. Migraciones aditivas; usar solo datos ficticios. Ver docs/RELEASE-032.md.

## v0.3.3–v0.3.5
Asistente con reconocimiento local de temas; el modelo recibe exclusivamente texto fijo. Solicitudes empresariales con revisión humana, estados pendiente/aprobada/rechazada/suspendida y motivo. Solo admin puede revisar; una edición invalida la aprobación previa. La aprobación interna no verifica legalmente una empresa ni otorga acceso a candidatos. Solo datos ficticios. Ver docs/RELEASE-035.md.

## v0.4–v0.5 candidata
Análisis explícito de PDF ficticio con pdftotext y Ollama local, desactivado por defecto (AI_ENABLED y CV_ANALYSIS_ENABLED). Sugerencias editables antes de guardar, sin evaluación de candidatos. Vacantes ficticias de empresas aprobadas, catálogo y registro/retirada de interés; empresa ve solo conteo. Ver docs/RELEASE-050.md.

## v0.5.1–v0.5.3
Filtros por texto, ciudad y modalidad con normalización de acentos; edición de vacantes abiertas sin intereses vigentes con control de revisión. Avisos Telegram opt-in, cola SQLite con reintentos limitados y limpieza al borrar cuenta. No se comparten perfiles ni datos de candidatos. Ver docs/RELEASE-053.md.

## v0.6.2 — Agente personal (piloto)
Preferencias persistentes, comparación explicable de oportunidades, preguntas por campos faltantes y envío manual autorizado de candidatura ficticia. No hay ranking de candidatos, decisiones automáticas de selección ni envíos autónomos. Ver docs/RELEASE-062.md.

## v0.6.3 — Chat primero
Candidatos solo ven Mi perfil y Ayuda. Búsqueda, preferencias, preguntas de perfil y candidaturas se operan por chat privado del bot. Empresa mantiene Vacantes y bandeja. Ver docs/RELEASE-063.md.

## v0.6.4 — Presentación profesional opcional
El bot solicita video MP4 ficticio de 45–60 s y hasta 15 MiB mediante /video. Perfil permite reproducción privada y retirada. «Postular 1 con video» autoriza compartir la versión exacta en una candidatura. Ver docs/RELEASE-064.md.

## v0.6.7 — Memoria profesional y conversación
Preguntas guiadas, respuestas explícitas, confirmación y revisión de perfil. Campos privados de habilidades blandas, idiomas y disponibilidad. /consulta usa Ollama local opcionalmente para clasificar consultas de lectura. Ver docs/RELEASE-067.md y docs/ROADMAP.md.

## v0.6.8 — Postulaciones autónomas autorizadas
Agente interno con autorización de 7 días, máximo 1–5 por 24 horas, criterios estrictos, historial anti-duplicados y cola de avisos. Activación únicamente por chat, con confirmación explícita y AUTO_APPLY_ENABLED=true. Ver docs/RELEASE-068.md.

## v0.6.9 — Seguimiento inteligente
Etapas empresariales humanas, historial por candidatura, respuestas autorizadas por chat, avisos y recordatorio de inactividad de tres días. Ver docs/RELEASE-069.md.

## v0.7.3 — Bloque profesional
CV PDF determinista por Telegram, certificaciones y referencias declaradas privadas, ejercicios escritos y agenda de entrevista con confirmación. Ver docs/RELEASE-073.md. Aún no hay verificación externa, llamadas ni integración de calendarios.

### Actualización del piloto instalado
Usar docs/UPGRADE-KALI-073.md y el script del SHA candidato con --check antes de --apply; no hacer git pull sobre el servicio activo. Verificar respaldo cifrado y conservar flags de IA/autoaplicación apagados.

## v0.7.4 — Beta de registro abierto
OPEN_REGISTRATION=true permite registro autónomo con Telegram firmado sin PILOT_IDS. ADMIN_IDS sigue siendo obligatorio para administrar; las empresas deben ser aprobadas antes de publicar. El modo cerrado se conserva como interruptor de emergencia. Solo datos ficticios; no es apertura comercial. Ver docs/RELEASE-074.md.

## v0.7.5 — Centro de reclutamiento y operaciones
Bandeja empresarial consolidada por etapa, métricas agregadas de operación, expedientes autorizados y recordatorios de entrevistas. Ver docs/RELEASE-075.md.

## v0.7.6 — TALVIA 360
Constancias PDF ficticias, revisión interna por administrador y autorización granular de campos y títulos de constancias por candidatura. Ver docs/RELEASE-076.md.

## v0.7.7 — Expediente integrado y conversación natural
TALVIA 360 unifica el expediente visible por empresa/candidato y conversación natural opcional vía Ollama local, sin enviar documentos ni permitir al modelo ejecutar escrituras. Ver docs/RELEASE-077.md.

## v0.7.8 — Asistente listo desde el registro
Conversación natural por defecto tras el aviso de registro, sin comando de activación, opción de salida persistente. Procesamiento asíncrono acotado, cancelación de respuestas antiguas y recuperación sin IA. Ver docs/RELEASE-078.md.

## v0.7.9 — Conversación contextual y preguntas dinámicas
Orientación generativa de empleo, memoria temporal de hasta dos intercambios y preguntas profesionales adaptadas a campos pendientes, con confirmación explícita. Ver docs/RELEASE-079.md.

## v0.7.10 — Perfil de inferencia CPU
Contexto 2048, máximo 96 tokens de conversación, 64 de ayuda, retención 30 s y límite 150 s. `npm run ai:check -- --generate --model=llama3.2:1b` prueba un modelo instalado sin cambiar .env; usar el modelo definitivo solo si pasan las cinco verificaciones de generación. Comando exacto completar perfil usa preguntas dinámicas del backend sin inferencia. Beta ficticia, IA apagada hasta validación real. No altera Ollama compartido.

## v0.7.11 — Respuestas contextuales completas
Presupuesto de 128 tokens en consulta inicial y 160 con contexto previo; instrucciones de respuesta breve, rechazo de salida truncada intacto. Validar con modelo real desde worktree temporal antes de actualizar procesos. IA sigue apagada hasta PASS completo. Ver docs/RELEASE-0711.md.

## v0.7.12 — Orientación contextual directa
Seguimientos profesionales inequívocos con contexto reciente pasan a generación breve en texto, sin clasificación JSON; consultas de cuenta y ambigüedades conservan el clasificador. Validación real aislada antes de desplegar; IA permanece apagada hasta PASS.

## v0.7.13 — Chat natural por rol
Saludos como Holaa llegan a Ollama para cuentas registradas y consentidas; admin y empresa reciben orientación de texto con funciones públicas por rol, sin acceso a datos ni acciones. Sin consentimiento se ofrece bienvenida local y registro. Opt-out por cuenta, límites globales y permisos intactos. Prueba aislada `node scripts/ai-check.mjs --roles --model=llama3.2:1b`. Antes de actualizar una instalación con AI_ENABLED=true apagar flag y reiniciar TALVIA solamente; después reactivar tras despliegue verificado.

## v0.7.14 — Contexto por rol y cifras verificables
Conversación de empresa y admin con hasta dos intercambios temporales, aislados por cuenta/generación/rol; comandos de borrado y opt-out intactos. «Resumen de operaciones» y preguntas acotadas sobre cantidades consultan agregados reales con control de titularidad sin enviar datos a Ollama. Validar candidato aislado con `node scripts/ai-check.mjs --generate --roles --role-context --model=llama3.2:1b`. Ver docs/RELEASE-0714.md.

## v0.7.15 — Práctica privada de entrevista por voz
Código piloto, apagado por defecto. /voz → /voz aceptar → nota OGG de hasta 60 s y 2 MiB → transcripción local revisable → /voz revisar aceptar o /voz repetir. Tres preguntas, sin evaluación, sin persistir texto ni audio, sin enviar a Ollama ni empresas. Requiere ffmpeg y whisper-cli/modelo multilingüe local verificados, rutas absolutas; un trabajo local simultáneo. No habilitar hasta validar seguridad y rendimiento reales. No es llamada en vivo.

## v0.7.16 — Consentimiento y entrega fiable de voz
Se requiere aviso reciente de la misma cuenta y generación antes de aceptar. Durante una transcripción no se interrumpe por mensajes ordinarios; cancelación explícita sigue disponible. Solo se habilita revisar cuando Telegram confirma entrega; si falla, permite repetir sin avanzar. Diagnóstico de health distingue HTTPS, menú y latido. Prompt de seguimiento pide ejemplo hipotético cuando faltan datos. Voz sigue deshabilitada por defecto; validación de motor real pendiente.

## v0.7.17 — Preguntas habladas locales
/voz escuchar reproduce la pregunta vigente de una práctica aceptada mediante Piper y OGG/Opus. No sintetiza transcripciones ni contenido de candidatos. Texto disponible si falla, mismo límite de un trabajo local. `VOICE_TTS_ENABLED=false` por defecto; requiere `VOICE_PIPER_BIN`, `VOICE_PIPER_MODEL` y `VOICE_PIPER_CONFIG` absolutos. `npm run voice:check -- --synthesize` prueba solo síntesis; `--roundtrip` comprueba también Whisper con audio ficticio. No instala modelos ni contacta Telegram. Validar calidad, licencias de voz y rendimiento antes de habilitar. No es entrevista en tiempo real.

## v0.7.18 — Tutor de práctica de voz opcional
`VOICE_COACH_ENABLED=false` por defecto; requiere IA y práctica de voz habilitadas. Tras aviso y revisión, `/voz consejo` autoriza usar una transcripción ficticia breve en Ollama local para una sugerencia privada de estructura, sin puntuaciones ni decisiones. RAM hasta avanzar, repetir, cancelar o caducar (15 min); no persistencia ni acceso empresarial. El filtro no garantiza anonimización ni exactitud. `npm run voice:check -- --coach --roundtrip` comprueba generación, síntesis y transcripción con datos ficticios; requiere motores configurados. No habilitar hasta validar en Kali. No sintetiza consejos ni realiza llamadas.

## Candidata siguiente — consejos hablados privados
Con `VOICE_COACH_TTS_ENABLED=true` además de IA, práctica, tutor y síntesis habilitados, `/voz consejo escuchar` permite solicitar explícitamente el consejo de IA escrito y una nota de voz sintética en el chat privado. La práctica debe haber mostrado el aviso de audio; la transcripción debe estar revisada y pertenecer a la sesión vigente. Se usa el mismo Piper local, sin conservar archivos temporales al completar el trabajo; Telegram conserva sus propios mensajes. Los filtros no garantizan anonimización. Solo datos ficticios; no es una llamada, no evalúa aptitud y no comparte resultados con empresas. Si falla la síntesis, permanece el consejo escrito. La opción está apagada por defecto. Validar primero `npm test` y `npm run voice:check -- --coach --roundtrip`, y después probar el comando en Telegram con una cuenta ficticia autorizada. El diagnóstico de fidelidad sintética exige similitud de palabras >=75%; no mide la calidad general del motor.
