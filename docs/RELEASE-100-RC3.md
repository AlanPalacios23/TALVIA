# TALVIA IA — 1.0.0-rc.3
Candidata técnica; conserva todas las puertas de [RC1](RELEASE-100-RC1.md) y [RC2](RELEASE-100-RC2.md).
## Cambios
- Adaptador Checkout de Stripe exclusivamente de prueba, aislado del backend y de SQLite: creación con importe del catálogo, idempotencia, consulta autenticada y expiración segura.
- Verifica la referencia ficticia, plan, moneda, importe, marcador, estado y livemode=false antes de devolver un resultado. Rechaza claves live y sesiones ajenas.
- Búsquedas Telegram: tras error transitorio conserva la confirmación original hasta su vencimiento y permite reintentar manualmente; una búsqueda cancelada no publica resultados tardíos.
- Plantilla de configuración actualizada para fuentes externas.
## Certificación Stripe real pendiente
Usar una cuenta sandbox autorizada. Guardar únicamente una clave de prueba en ~/.config/talvia/stripe-test.key (0600). No usar datos de candidatos ni tarjetas reales. Ejemplo de referencia ficticia: SIM-12345678-1234-1234-1234-123456789abc. Generar una referencia nueva para cada ensayo independiente.
```bash
npm run stripe:sandbox -- create core SIM-12345678-1234-1234-1234-123456789abc
npm run stripe:sandbox -- check core SIM-12345678-1234-1234-1234-123456789abc CS_TEST_DEVUELTA
npm run stripe:sandbox -- expire core SIM-12345678-1234-1234-1234-123456789abc CS_TEST_DEVUELTA
```
Reemplazar CS_TEST_DEVUELTA por el id real cs_test_ devuelto por el primer comando. Abrir el Checkout de prueba solo en el navegador del operador. Para pago de prueba consultar después; expire solo aplica a una sesión impaga y abierta. Repetir create con la misma referencia permite comprobar idempotencia dentro del periodo garantizado por Stripe; no reutilizar referencias antiguas. No hay integración de webhook externo ni registro automático de pago comercial: el laboratorio local permanece independiente. No es facturación fiscal, no hay cobros reales ni despliegue autorizado.

## Verificación de evento firmado
Para certificar el adaptador con un evento snapshot de prueba auténtico, guardar los bytes originales de la solicitud y su encabezado Stripe-Signature en archivos privados 0600. Guardar el secreto de firma correspondiente al entorno de prueba en ~/.config/talvia/stripe-test-webhook.key (0600). Usar dentro de la ventana de cinco minutos de la firma, sin editar el cuerpo.
```bash
npm run stripe:sandbox -- verify-event core SIM-12345678-1234-1234-1234-123456789abc CS_TEST_DEVUELTA evento.json firma.txt
```
La comprobación exige HMAC válido, pago completo en MXN e identidad del PaymentIntent coincidente con una consulta autenticada a Stripe. No persiste el evento ni concilia comprobantes comerciales; no constituye receptor público de webhooks. El secreto no debe ser de producción. La captura de eventos y pruebas reales deben efectuarse en un entorno de prueba autorizado.
