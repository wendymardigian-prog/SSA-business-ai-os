# Manual del sistema (lo que lee el asistente)

## Hecho

- `guias/manual/`: 22 capítulos (unas 62.000 palabras) más el índice, con las cinco secciones fijas. Cada regla se comprobó contra el código (`*.cases.json`, módulos puros, migraciones) y no solo contra `docs/`.
- `lib/manual/` (cargador, búsqueda por raíz de palabra y por subsección, sin embeddings) y las herramientas `consultar_manual` y `explicar_atribucion` del asistente (`lib/ai-tools/registry.ts`, `lib/attribution/explain.ts`).
- La alarma: `cubre` + `huella` por capítulo, `scripts/manual-huellas.mjs`, `lib/manual/manual-freshness.test.ts` (no corre en la plantilla de estudiantes), `lib/manual/manual-structure.test.ts` y `scripts/plantilla/manual-modulos.test.ts`. Probada a mano: cambiar `meta-match.cases.json` la hace fallar nombrando el capítulo.
- La regla escrita en `CLAUDE.md` («Manual del sistema»), en la definición de terminado del protocolo y en `/planificar`.
- Herramientas nuevas en asistentes existentes: `effectiveAssistantToolKeys` (sin migración).

## Lo que no se pudo probar

- El asistente de punta a punta en vivo (con un modelo de verdad): hace falta el asistente prendido y una clave de IA. La búsqueda se probó con 12 preguntas reales sobre los capítulos de verdad.
- `scripts/plantilla/modulos.test.ts` ya fallaba en `main` antes de este cambio (importaciones de `lib/http/read-capped`, `lib/services/db` y `lib/webhooks/*` desde archivos que se quedan); no es de esta rama.

## Diferencias entre `docs/`/`CLAUDE.md` y el código que encontraron los capítulos

En el manual ganó el código. Conviene corregir la documentación técnica:

- Formularios: CLAUDE.md dice que el formulario público ya no muestra el logo; `lib/forms/show-logo.ts` lo muestra salvo que se apague.
- Grabaciones: `docs/llamadas.md` (y la cabecera de `lib/calls/knowledge-run.ts`) dicen que solo cierre, seguimiento y triaje van a Conocimiento; el código excluye solo reuniones de equipo y no-show. El área por defecto de la conexión ya existe.
- Agenda: `docs/agendamiento.md` dice que reasignar nunca crea un evento nuevo; `lib/scheduling/booking/reassign.ts` tiene un modo que sí.
- Ventas: `docs/ventas.md` habla de un tope opcional de la comisión del procesador que no existe. El comentario de `lib/sales/payment-plan.ts` dice que la última cuota absorbe el redondeo; van a las primeras.
- Finanzas: `docs/finanzas.md` dice «nada se borra», pero existe la Papelera para gastos manuales y ajustes. La tarjeta de gastos automáticos dice «0 = el mismo día que termina» y el código cierra al día siguiente.
- Servicios: el tipo «Clase» nunca se une sola a un servicio (`call-link.cases.json`), contra lo que dice `docs/servicios.md`. «Ver como estudiante» dura 30 minutos, no 60 segundos.
- Afiliados: «pagar las dos / solo la mayor» existe en la base sin pantalla; el aviso al dar de baja a alguien del equipo no se encontró en el código.
- Broadcasts: `docs/broadcasts.md` dice que los topes cuentan solo broadcasts; el carril cuenta todo lo que sale por el número, con la reserva del 20 % y el calentamiento (ya existe).
- Atribución: CLAUDE.md dice que Instagram no crea contactos por comentar; es una opción (apagada por defecto). Vincular toques con Meta pide `settings.general`, no `settings.manage`. Unir contactos pide `contacts.merge`, no solo Owner/Admin. Contactos no tiene exportar CSV.
- Agentes IA: `docs/agente-ia.md` y `lib/agent/schemas.ts` dicen que el horario usa la zona de Costa Rica; `lib/agent/guardrails.ts` usa la del negocio. Son 8 tareas base más 3 de grabaciones, no siete.
- Tareas: el comentario de `lib/tasks/notifications.ts` dice «solo campana»; las preferencias permiten email y WhatsApp.
- Dashboards: son seis, no cuatro; el período se calcula en la zona de quien mira, aunque la pantalla de zona horaria diga que la del negocio corta los días.
- Contenido: `docs/publicacion.md` dice que una pieza programada no se edita; se edita en cualquier estado. Pilares en el engranaje de Contenido, productos en Ajustes › Productos, voz en el copywriter.
- Roles: Owner y Admin difieren en dos claves (quitar personas y transferir la propiedad), no en una.
