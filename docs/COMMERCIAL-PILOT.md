# TALVIA IA — Modelo comercial del piloto

**Encuentra talento. Contrata mejor. Paga solo por resultados.**

La identidad comercial se actualiza a TALVIA IA; los identificadores técnicos, repositorio, procesos PM2 y dominios no cambian.

## Alcance de esta implementación
La colocación es gratuita para candidatos. Sin mensualidades ni anticipos. Los importes de Basic ($3,999), Core ($6,999) y Premium ($9,999) MXN antes de impuestos son propuestas ilustrativas, no tarifas definitivas aprobadas. No se ofrecen todavía prestaciones premium contractuales ni garantías. No se crean obligaciones, se emiten facturas, se capturan tarjetas ni se mueven fondos.

Flujo piloto: empresa aprobada registra una propuesta simulada asociada a una candidatura autorizada y activa antes de contratar. Se fija importe en centavos y versión de política desde el servidor; no puede sobrescribirse. El ATS registra oferta, aceptación del candidato y contratación declarada por la empresa. El candidato declara si realmente inició el empleo, incluso después del cierre de la vacante. El administrador puede validar un caso confirmado o anular casos no revisados; un caso disputado no se valida como éxito. Todas las acciones requieren confirmación y revisiones en cambios de estado. Las declaraciones son autodeclaradas, no prueban una relación laboral.

Los listados de casos son paginados y restringidos por empresa o administrador. Los candidatos no ven la tarifa ni se les cobra. El módulo no añade copias de CV, nombres, salarios, documentos ni datos de contacto. Los casos del piloto desaparecen al retirar la candidatura; no es un libro contable durable. Los casos quedan inaccesibles si se revoca el consentimiento o cambia la aprobación de la empresa. No usar para obligaciones reales.

## Pendientes antes de monetizar
Confirmar precios, servicios por plan, contratos, hecho generador del cobro, disputa, garantías y reemplazo; revisión jurídica y fiscal aplicable en México, autorizaciones correspondientes, aviso de privacidad y retención legal de datos contables; identidad empresarial, evidencias de incorporación, conciliación, facturación, cobros autorizados y pruebas en sandbox antes de producción. No habilitar cobros hasta que estén resueltos. Este cambio no modifica el servidor Kali activo.


## Extensión: acuerdos, reemplazo y conciliación
La empresa debe aceptar condiciones de simulación versionadas antes de registrar una propuesta nueva. Se comprueba la versión del texto y la revisión de aprobación de la empresa. La aceptación no es un contrato ni una firma electrónica; si cambia la revisión empresarial, se requiere aceptación nueva.
 
Una contratación revisada permite una solicitud ficticia de reemplazo, sin plazo, derecho contractual ni compromiso de encontrar otra persona. Administración puede aprobar o declinar una solicitud; solo una solicitud aprobada puede marcarse atendida. No se genera una nueva candidatura ni se cambia una decisión de contratación automáticamente.

Administración puede emitir un único comprobante no fiscal por caso revisado. Su importe se toma de la propuesta original en centavos. La conciliación de prueba exige coincidencia exacta de importe, revisión vigente y referencia ficticia SIM- única. No se usan pasarelas, transferencias ni webhooks; una referencia SIM no prueba un pago real. Un comprobante emitido puede anularse antes de conciliarlo; no se simulan reembolsos ni notas de crédito. Los comprobantes no son CFDI ni forman un libro contable real. Las garantías y comprobantes desaparecen junto con su caso piloto; las aceptaciones desaparecen al eliminar la cuenta empresarial. Antes de producción se debe diseñar retención contable y legal separada de los expedientes de candidatos.

## Próxima puerta de salida
Definir formalmente los planes y precios, condiciones de servicio y garantías, identificación empresarial, obligaciones fiscales y revisión jurídica. Integrar después un proveedor de facturación y una pasarela exclusivamente en sandbox, con pruebas de idempotencia, firma de webhooks, importes, moneda, cancelaciones y conciliación verificable. No activar cobros reales ni presentar documentos de simulación como facturas.


## Centro financiero y auditoría del piloto
El panel distingue valor de casos validados, comprobantes pendientes, conciliados y anulados, y solicitudes de reemplazo. Los importes se calculan en centavos sobre casos conservados y actualmente autorizados; no son ingresos, saldos ni cuentas por cobrar reales. El historial registra transiciones exitosas mediante triggers en la misma transacción desde la instalación de esta extensión; no reconstruye eventos anteriores ni es un registro contable inmutable. El diagnóstico administrativo detecta diferencias de importe, estado y referencia y devuelve hasta 100 inconsistencias. No corrige datos ni confirma pagos externos. El borrado de un caso también borra su historial piloto. Pendiente optimización y pruebas de carga.

## Preparación de pasarela de prueba
payment-test-verifier.mjs es un adaptador aislado para fixtures de eventos snapshot de Stripe Checkout de prueba. Verifica HMAC v1 sobre bytes originales, tolerancia de cinco minutos, coincidencia de sesión y comprobante SIM, livemode=false, pago completo en MXN por importe exacto y estado paid. Solo devuelve identificadores mínimos. Referencias: https://docs.stripe.com/webhooks y https://docs.stripe.com/api/checkout/sessions/object.

No existe endpoint público, llamada a Stripe, sesión de Checkout ni cuenta conectada. El adaptador no persiste eventos ni concilia automáticamente. Stripe es una opción técnica propuesta, no proveedor definitivo. Antes de habilitar sandbox, confirmar proveedor, registrar sesiones esperadas de forma durable, integrar el verificador oficial o contrastar este adaptador con él, implementar inbox transaccional y deduplicación por evento y pago, revisar cancelaciones y privacidad, y ejecutar pruebas reales en sandbox con datos ficticios. Mantener bloqueado todo modo live.


## Laboratorio local de pagos persistentes
Se incorpora payment-lab.mjs: una sesión sintética por comprobante emitido y revisado, con importe, moneda MXN implícita, identificador y revisión del comprobante registrados en SQLite. Solo administración puede crearla, cancelarla o ejecutar la simulación desde la Mini App. El laboratorio genera localmente un evento sintético firmado con una clave efímera; no admite secretos, cuerpos de webhook ni identificadores de pago externos a través de la API. El verificador valida el evento contra la sesión esperada. En una sola transacción se registra el evento, se concilia el comprobante y se marca la sesión como conciliada. Se deduplican los identificadores de eventos y de pagos, incluyendo eventos distintos del mismo pago, y se bloquean los conflictos de revisión o importe. Una sesión pendiente impide conciliación manual y anulación del comprobante; cancelar la sesión permite volver a las operaciones manuales. Una sesión cancelada no se reactiva. El borrado de comprobantes elimina sesiones y eventos asociados, conforme al alcance exclusivamente ficticio del piloto. Los identificadores y referencias de prueba no prueban pagos externos.

No es una integración real con Stripe: no se crea Checkout externo, no se expone webhook público ni se efectúan cargos. No se guardan claves ni cuerpos de eventos. Se debe separar la retención legal de registros financieros antes de producción. Pendientes confirmación de proveedor, integración oficial de sandbox, creación de sesiones externas con idempotencia, recepción y validación oficial de webhooks, gestión de cancelaciones y reembolsos, y pruebas reales de conciliación.

## RC3: Checkout de prueba aislado
El comando `npm run stripe:sandbox` prepara una sesión externa de prueba, comprueba sus datos y permite expirar una sesión abierta. No usa la base de reclutamiento ni los casos comerciales, no crea cuentas ni persiste datos de clientes. Se exige clave privada sk_test_ o rk_test_ guardada en ~/.config/talvia/stripe-test.key con permisos 600. No pegar claves en chats, comandos ni repositorio. Los importes se fijan en el catálogo ficticio; se verifica moneda, modo test, referencia, marcador, plan y estado antes de devolver datos mínimos. No hay webhook público ni actualización de los comprobantes existentes. La operación real de sandbox queda pendiente de ejecutar con una clave de prueba autorizada; los fixtures automatizados no la sustituyen.
