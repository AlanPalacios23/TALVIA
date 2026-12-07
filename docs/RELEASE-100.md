# TALVIA IA 1.0.0 — compilación candidata a lanzamiento
Código identificado como 1.0.0 en rama candidata. No es un release estable publicado, no autoriza despliegue ni cobros ni apertura del registro. Los criterios de salida de RC1–RC4 se mantienen. La versión y SHA exactos de esta compilación requieren certificación nueva; no se trasladan aprobaciones de otros commits.

## Certificación operativa
En el checkout candidato de Kali, primero ejecutar el modo --check del script controlado de despliegue (ver RC4). No ejecutar --apply sin autorización del operador. Tras instalación autorizada en entorno privado de prueba y durante ventana de mantenimiento:
```bash
umask 077
npm run --silent certify:kali > "$HOME/talvia-100-baseline.json"
npm run --silent certify:kali -- --load --groq --cv > "$HOME/talvia-100-checks.json"
```
El primer comando verifica salud/recursos locales y públicos, menú Telegram, latido del bot, PM2 y diario de actualización cerrado. El segundo añade carga local acotada, conversaciones Groq ficticias y escáner CV. Solo ejecutar opciones de proveedores cuando las credenciales de prueba estén configuradas y exista autorización. Si falla una fase, las siguientes se bloquean. El informe no contiene salida cruda, claves ni respuestas de IA. No emite aprobación automática ni altera la base activa. El diagnóstico estricto de recuperación requiere diario completed de una actualización controlada correspondiente al mismo SHA; una instalación inicial sin diario necesita revisión manual.
 
## Puertas finales
Generar el manifiesto privado de RC4 con el nuevo SHA. Conservar informes de CI y diagnósticos como evidencia y revisar pruebas manuales en Telegram, iOS, Android, proveedores, backup, Stripe Sandbox y privacidad. No marcar pass por la mera existencia de un informe. El entorno comercial necesita además términos, retención, seguridad, facturación, verificación empresarial y controles de pagos reales. No existe integración de cobros live. La compilación bloquea OPEN_REGISTRATION=true en el arranque y preflight de actualización; mantener false. La habilitación comercial requerirá una revisión de código separada tras aprobar sus requisitos.

No crear tag v1.0.0 ni publicar release estable hasta completar las puertas del alcance autorizado. Ningún comando de certificación publica un release.

## Ronda de perfeccionamiento 1
Se conserva la versión candidata 1.0.0. La pausa por límites de Jooble persiste en SQLite y se comparte entre procesos que usan la misma base; no contiene datos personales. La caché comienza al recibir resultados. El bot distingue ocupación, recuperación, consentimiento y límites de IA. El lector CV separa encabezados personales y resúmenes bilingües; la Mini App conserva los valores de selectores y casillas durante operaciones, y comunica tiempos de reintento HTTP 429 acotados. El SHA cambia: repetir todas las puertas pertinentes de certificación antes del lanzamiento.

## Ronda de perfeccionamiento 2
Conversación contextual: preserva hasta cuatro turnos seguros sin que una entrada inválida desplace los anteriores, reconoce correcciones recientes y evita repetir preguntas de orientación idénticas con distintas introducciones. Mini App: encabezados diferenciados, progreso dentro del perfil de candidato, navegación adaptable por rol y consultas empresariales/administrativas secundarias bajo demanda. Los paneles se limpian al actualizar o reingresar; el MFA y los permisos existentes se mantienen. La apariencia y la calidad de conversación requieren validación en Telegram real.

## Ronda de perfeccionamiento 3

El bot admite un mensaje de seguimiento mientras responde el anterior en la misma cuenta, rol y autorización. Lo procesa después de entregar la primera respuesta. Cancelar la conversación o retirar el permiso descarta el mensaje en espera.

En la Mini App, el acceso al siguiente campo del perfil tiene en cuenta los datos en borrador. El editor de vacantes avisa antes de sustituir cambios y administración permite abrir las solicitudes pendientes desde el resumen. El historial de candidaturas externas sigue disponible si el perfil queda incompleto. Al cambiar la opción de contacto del CV adaptado, hay que generar de nuevo el PDF.

## Ronda de perfeccionamiento 4
Se refuerza la coincidencia literal de tecnologías con límites Unicode y se devuelve únicamente la representación validada de la vacante externa. Greenhouse y Lever rechazan respuestas demasiado grandes o con UTF-8 inválido. El centro de talento distingue identidad, puesto y etapa de cada candidatura; si falla la consulta retira los datos anteriores y ofrece reintento sin conservar expedientes obsoletos. El asistente permite repetir voluntariamente una pregunta previa cuando el usuario lo solicita, manteniendo los filtros de contenido.

## Ronda de perfeccionamiento 5
El CV adaptado prioriza listas simples de habilidades sin separar ni alterar niveles, calificativos o frases. La comparación reutiliza expresiones Unicode compiladas. Una sesión revocada no puede poner nuevos mensajes de IA en espera. Expediente 360 muestra métricas de constancias y candidaturas y apartados de autorización independientes; las postulaciones externas tienen filtro local por estado y descartan el material anterior antes de solicitar un detalle. Ninguna modificación habilita envío externo automático ni cobros reales.

## Identidad Genia 1.0.0
Genia es la marca visible del mismo servicio: no cambiar los nombres de repositorio, checkout, PM2, dominio, usuario Telegram, variables, cabeceras, tablas, versiones de autorización ni claves existentes. El logotipo de la Mini App es una adaptación SVG del símbolo aprobado y la paleta es violeta. El nombre del bot y las dos descripciones se aplican por separado tras un despliegue técnico satisfactorio con `npm run bot:brand -- --apply`; confirmar con `npm run bot:brand -- --check`. Foto de perfil: actualizar desde BotFather con el archivo de marca aprobado. No se cambia el @username. Revisar la versión exacta con el procedimiento del script de despliegue antes de detener servicios. No abrir registro ni habilitar cobros reales.
