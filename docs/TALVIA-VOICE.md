# TALVIA Voice: candidata de sesión privada por turnos

La Mini App de candidato permite iniciar una sesión de práctica voluntaria, escuchar preguntas oficiales, grabar hasta 30 s desde el micrófono, revisar/corregir la transcripción (hasta 400 caracteres), autorizar el envío a Ollama local y escuchar el consejo sintético. El usuario controla el avance, repetición y cierre. No es una llamada telefónica, streaming de audio ni entrevista de selección. No hay calificación de voz, acento, personalidad ni aptitud.

## Habilitación
Por defecto VOICE_LIVE_ENABLED=false. Requiere AI_ENABLED, VOICE_PRACTICE_ENABLED, VOICE_COACH_ENABLED, VOICE_TTS_ENABLED y VOICE_COACH_TTS_ENABLED, además de rutas absolutas válidas de motores. No activar hasta certificar Whisper, Piper y Ollama con datos ficticios. El servidor solo permite micrófono al mismo origen cuando la función está habilitada.

## Operación
Sesiones en RAM, 10 minutos de inactividad, máximo 20 sesiones y un trabajo de voz simultáneo en el proceso HTTP. El bot PM2 es otro proceso: no hay exclusión global compartida; para validar capacidad evitar ejecutar inferencias simultáneas en ambos. La carga binaria tiene límite de 2 MiB y acepta WebM, MP4 u OGG con firma básica y decodificación ffmpeg acotada. No es un escáner de malware. Los procesos temporales se limpian mediante los adaptadores existentes. Los trabajos se consultan por estado, no mantienen una petición larga abierta. Cerrar cancela el trabajo; si una petición de cierre se pierde la sesión caduca. Reconectar al mismo estado durante la sesión si se interrumpe la consulta; no persiste tras recargar o reiniciar servidor. No se envía audio al modelo Ollama ni a empresas. No integra informes automáticos ni retiene audios de entrevistas.

## Validación real pendiente
Pruebas de micro en Telegram iOS y Android, permisos en WebView, codecs de entrada y reproducción OGG/Opus (fallback escrito), latencia CPU, memoria, cierre/reconexión, múltiples cuentas, borrado y recuperación. La suite automatizada usa motores simulados. La práctica por turnos no ofrece VAD, streaming, full duplex ni interrupción natural de voz. Estos requisitos quedan para una fase posterior. No realizar despliegue en Kali automáticamente.
