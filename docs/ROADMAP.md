# TALVIA — Hoja de ruta Chat First
Mantener Mi perfil y Ayuda para candidato; chat como interfaz de búsqueda y reclutamiento, empresas con sus herramientas, admin separado. Node.js, SQLite piloto, Ollama local, PM2, sin Docker. No usar datos reales hasta validación de privacidad, retención y seguridad.
| Fase | Alcance | Estado |
| --- | --- | --- |
| 0.6.5–0.6.7 | Memoria profesional, consulta IA, confirmación de cambios | Código piloto |
| 0.6.8 | Búsqueda periódica y postulaciones bajo autorización revocable, límites explícitos y registro | Código piloto |
| 0.6.9 | Seguimiento, notificaciones y estados | Código piloto |
| 0.7.0 | CV editable y exportación PDF | Código piloto |
| 0.7.1 | Certificaciones declaradas y revisión documental interna en 0.7.6; verificación externa pendiente | Parcial |
| 0.7.2 | Ejercicios escritos breves por candidatura, revisión humana | Código piloto |
| 0.7.3 | Propuesta de horario, confirmación y cancelación internas | Código piloto |
| 0.7.9 | Orientación generativa contextual y preguntas profesionales adaptativas | Código piloto |
| 0.8.0 | Voz local, consentimiento, transcripción, resumen y revisión | Pendiente |
| 0.8.1 | TALVIA 360 unificado (0.7.7): perfil, campos autorizados, constancias, historial y agenda; informe de voz y verificación externa pendientes | Núcleo piloto |
| 0.8.2 | ATS empresarial: bandeja consolidada, filtros y métricas en 0.7.5; contratación y seguimiento posterior pendientes | Parcial |
| 0.9.0 | Seguridad, migración PostgreSQL/Redis cuando proceda, pruebas reales, operación y recuperación | Pendiente |
| 1.0.0 | Lanzamiento comercial, términos y facturación | Pendiente |
No automatizar decisiones de contratación ni evaluar apariencia, voz o rasgos sensibles. Las empresas deciden con revisión humana. Agente actúa por candidato bajo autorización. Cada entrega debe pasar pruebas y validación real antes de despliegue.

Actualización 0.7.14: saludos IA y orientación por los tres roles; memoria contextual temporal y resumen operativo de empresa/admin sin inferencia. Pendientes pruebas reales 0.7.13–0.7.14, calidad semántica, voz y transcripción, verificación externa, concurrencia y privacidad comercial.

0.7.15: práctica de voz voluntaria, descarga acotada y adaptador whisper.cpp local, revisión por candidato, cancelación y TTL; motor real, síntesis de voz, informe autorizado y llamadas todavía pendientes. Flag apagado.
