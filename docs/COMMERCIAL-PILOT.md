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
