# Candidata v0.3.2
- API /me devuelve versión de cuenta y revisiones. PUT perfil/empresa y DELETE CV exigen cabeceras x-talvia-account y x-talvia-revision; DELETE cuenta exige versión. No son credenciales, el initData firmado sigue siendo obligatorio. Escrituras con versión obsoleta se rechazan.
- Cliente no almacena borradores en localStorage; avisa antes de cerrar/recargar y conserva edición en memoria cuando una solicitud falla. No hay recuperación de borrador después de cerrar Telegram.
- Retirar referencia de CV no elimina el archivo/mensaje de Telegram ni copias antiguas.
- Antes de desplegar: revisar CI, conservar v0.1.2, crear clave de respaldo fuera del repo, verificar .env, usar script de despliegue con SHA activo y candidato. El script valida copia cifrada antes de detener procesos. Reversión de código no restaura datos; las migraciones son aditivas. La versión anterior no aplica roles ni revisiones, por lo que solo se usa como recuperación del piloto.
- Pruebas manuales pendientes: tres roles, edición desde dos dispositivos, retirada CV, diagnóstico, reinicio PM2 y Ollama real. Sin datos reales hasta cumplir requisitos de privacidad y seguridad.
