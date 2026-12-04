# TALVIA 360 y ATS — candidata piloto avanzada

## Flujo humano de oferta
La empresa titular comunica una oferta tras una etapa permitida. El candidato titular puede aceptarla o declinarla desde Mi perfil / expediente o desde Telegram: `mis postulaciones`, `aceptar oferta N` o `declinar oferta N`, y confirmación de código. La empresa registra contratación únicamente después de la aceptación. No es firma ni contrato legal, no hay selección automatizada. La revisión optimista rechaza acciones desactualizadas. Ofertas y cierre cancelan entrevistas futuras pendientes o confirmadas.

## Expediente y privacidad
El candidato puede consultar su historial aunque la vacante se cierre. La empresa no accede al expediente de una vacante cerrada. Al declinar o no continuar se ocultan datos adicionales autorizados; el snapshot básico de la candidatura abierta sigue sujeto a las reglas existentes. Revocar datos adicionales utiliza una revisión independiente del perfil y conserva un registro vacío para impedir escrituras obsoletas. La revocación no retira el perfil básico, video ni copias anteriores; se gestionan mediante los flujos existentes. No incluye archivos originales ni verificación oficial.

## ATS
Filtros combinables por etapa, vacante propia y estado de entrevista. Conteo exacto del conjunto filtrado; paginación por referencia, indicadores globales de empresa aprobada. Las cifras de contratación se limitan a candidaturas visibles en vacantes activas; no son estadísticas históricas. No se puntúa ni clasifica candidatos.

## Validación
Ejecutar npm test, revisar el flujo de oferta en Telegram y Mini App con dos empresas ficticias y cuentas distintas. Comprobar revocación tras cierre, acceso cruzado rechazado, aceptación con revisión obsoleta rechazada y cierre humano. No usar datos reales. Sin despliegue automático. Quedan por validar navegador/Telegram real, controles de retención y seguridad comercial, antimalware, verificación con emisores, informes autorizados de entrevista y métricas históricas de contratación.

## Informes autorizados de entrevista
Desde Mi perfil > expediente, el candidato puede escribir un resumen factual de hasta 900 caracteres tras terminar el horario de una entrevista confirmada. El horario vencido no demuestra asistencia. Guardar crea un borrador privado y revoca versiones anteriores; compartir requiere una segunda confirmación sobre el texto exacto. La empresa titular recibe únicamente el resumen autorizado, no audio ni transcripción. Se puede revocar o eliminar incluso si se cierra la vacante; retirar la candidatura elimina el registro. El acceso se comprueba contra la generación de cuenta, revisión de entrevista, revisión de vacante y estado de empresa. No se evalúa ni puntúa a nadie; los filtros de texto no garantizan anonimización. Datos ficticios exclusivamente.

## Histórico de contratación
Panel empresarial con 3, 6, 12 o 24 meses calendario UTC, incluido el mes actual parcial. Cuenta candidaturas conservadas y el primer evento por candidatura y etapa (oferta, aceptación, declinación, contratación), por fecha del evento. Incluye vacantes cerradas, sin depender del estado actual. Días medios desde candidatura hasta contratación registrada, solo duraciones válidas. No es tasa de conversión por cohorte ni nómina verificada. Los retiros y borrados eliminan eventos y pueden disminuir cifras anteriores; no existe un almacén analítico permanente. La empresa aprobada ve únicamente sus propios totales y meses de su generación de cuenta. Sin nombres ni expedientes en la respuesta de métricas. No se recuperan eventos previamente eliminados.

Validar UI y Telegram/Kali reales antes de producción. Informes automáticos de llamadas o audio no forman parte de esta entrega. Quedan pendientes políticas comerciales de retención, verificación externa y seguridad.
