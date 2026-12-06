# TALVIA IA — 1.0.0-rc.2
Candidata técnica, no lanzamiento comercial. Conserva las puertas de salida de [RC1](RELEASE-100-RC1.md).
## Cambios
- Consentimiento HTTP condicionado a la generación leída al inicio de la solicitud: no recrea una cuenta eliminada durante una carga tardía.
- Conciliación de simulaciones verifica importe original, documento, revisión, estado de sesión y evidencia de evento. Listados filtran autorización antes de paginar.
- Filtros de preguntas profesionales excluyen variantes de datos sensibles.
- El perfil sigue accesible ante fallo de la consulta opcional de preferencias; la sesión cambiada se rechaza.
## Certificación restante
CI no acredita privacidad comercial, pruebas físicas, Stripe real, facturación fiscal ni capacidad de producción. Conservar el entorno ficticio; pagos exclusivamente simulados hasta integrar y probar sandbox con proveedor y condiciones aprobados. No hay migración destructiva ni autorización para desplegar. Usar SHA exacto y procedimiento controlado de RC1.
