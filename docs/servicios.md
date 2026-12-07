# Servicios

El módulo de Servicios (Corrida A1 de la v12) sigue lo que pasa con cada cliente **después** de la venta: el
servicio que compró, su camino (fases y pasos), su semáforo, sus accesos al portal y todo lo que el equipo hace
con él. Es un módulo que se **prende por negocio** (`workspaces.services_enabled`, nace apagado) y vive en sus
propios esquemas: `app_servicio` (lo que lee SSA, expuesto en la API con RLS de solo lectura) y
`app_servicio_portal` (lo del portal, cerrado: sin USAGE para `anon` ni `authenticated`).

Plano: `claude/v12/requerimientos-v12-servicios.md`. Avance: `docs/PROGRESS-servicios.md`. Decisiones y pendientes:
`docs/PENDIENTE-servicios.md`. El portal desde SSA: [portal-admin.md](portal-admin.md). Afiliados:
[afiliados.md](afiliados.md).

## Cómo prenderlo

Solo el servidor: `select app_servicio.set_module_enabled('<workspace>', true)` con `service_role`. No hay
pantalla. Con el módulo apagado nada cambia: los triggers del módulo salen al principio, el menú no muestra
Clientes ni Portal, y Productos, Ventas, las fichas y Automatizaciones se ven como siempre.

## La pantalla no decide

Todas las reglas viven en la base (funciones `app_servicio.*`, `SECURITY DEFINER`, `search_path = ''`) y cada
una tiene su gemela pura en TypeScript con un `*.cases.json` que corre contra las dos (vitest para TS, los
`verify-*` para SQL). La pantalla solo compone. Lo que se escribe pasa por una función del módulo que vuelve a
pedir la clave con la sesión; las tablas no tienen políticas de escritura.

## Cómo nace un servicio

- **Al cobrarse**: el trigger de `payments` (00334) llama a `svc_evaluate_auto_creation` según la configuración
  de la variante (Productos › variante › Servicio): crear, extender el que ya tiene o renovar. Un producto sin
  configurar vende igual (`verify-services --bloque sv1` lo compara con una venta de siempre).
- **A mano**: «+ Servicio» (en Clientes, la ficha del contacto o la de la venta), con la regla de la venta en rojo
  si se sale de ella (motivo obligatorio). Si el contacto no existe, «Crear contacto» lo da de alta ahí mismo
  (`createContactForService`, pide `services.create`): el mismo alta rápida que el asistente de venta
  (`lib/contacts/quick-create.ts`, regla única; si ya existía, usa ese y avisa).
- **Importar**: `/dashboard/clientes/importar` (CSV).
- La única entrada es `app_servicio.svc_create_service`. Dos pagos a la vez crean uno solo.
- **La plantilla del servicio (00548, 4/12/2026)**: la pestaña Servicio de la variante tiene dos partes. «Plantilla
  del servicio» (fecha de inicio, responsable, respaldo, semáforo, mora y qué servicios cierra) es con lo que se crea
  cada servicio, solo o a mano; los campos siguen al tipo de producto (`lib/services/template-fields.ts`: un Evento
  con fecha la deja fija, un Producto empieza el día que se crea y ninguno de los dos ofrece «extender el anterior»).
  «Al cobrarse esta variante»: crearlo solo, extender el que ya tiene o «No crearlo solo (se crea a mano)». En este
  último la plantilla es opcional («Configurar plantilla»): con plantilla, crear el servicio desde su venta no es
  «fuera de la regla» (`svc_rule_check` da `manual_only`) y la lista de variantes dice «Se crea a mano». El modal
  «Crear servicio» (Ventas y ficha de la venta) muestra la plantilla, propone la fecha según su regla con los datos
  de la venta (`template-summary.ts`) y el responsable automático, con «Editar plantilla».
- **Fecha de inicio de un Evento (00547, 4/12/2026)**: una variante de un producto tipo Evento con `event_date`
  cargada arranca su servicio SIEMPRE ese día, se cree como se cree (al cobrarse, a mano, por respaldo, renovación
  o al confirmar uno pendiente), aunque llegue otra fecha y aunque el evento ya haya pasado. Lo decide la base
  (`svc_create_service` y `svc_confirm_service`); la pestaña Servicio y el modal «Nuevo servicio» la muestran fija
  (`lib/services/service-start.ts`). Un Evento sin fecha y los demás tipos no cambian. Los servicios creados antes
  con otra fecha se corrigen con `node scripts/fix-event-service-starts.mjs --dry-run` (lista) y `--aplicar` (por
  el camino de «Editar fechas», con el OK de quien administra el negocio). `verify-services --bloque evt`.
- **Duplicar una variante** (`duplicateVariant`) copia también su servicio, su camino y su portal con
  `svc_copy_variant_setup` (la misma función de «Copiar de otra variante»; qué partes, `lib/services/variant-copy.ts`).
  Sin `services.configure` (o `portal.sections` + `portal.access_rules` si tiene portal) no se crea la copia; si la
  copia de la configuración falla, la variante queda y la pantalla avisa que se complete con «Copiar de otra variante».

## El camino

La plantilla vive en `product_variants.journey_template` (fases y pasos con su clave `ph_xxxxxx` / `it_xxxxxx`) y
se **copia** al servicio al crearlo (`service_phases`, `service_items`): cambiar la plantilla no toca los
servicios que ya existen. Un paso se completa a mano (tildar, con su permiso), solo (un formulario firmado, una
reunión, una tarea del equipo, una evaluación aprobada, una clase o un módulo vistos, un certificado emitido) o
por una automatización. El avance (`progress_pct`) y el paso de fase (`auto`, `auto_all`, `manual`) los calcula la
base. Lo automático **nunca tumba lo que lo origina**: cada trigger va en `EXCEPTION WHEN OTHERS` y deja
`svc.hook_failed` en el historial.

El panel de cada paso explica sus campos: el Tipo (qué es y cómo se completa cada uno: `ITEM_KIND_HELP`, junto a
`ITEM_KIND_LABELS` en `lib/services/availability.ts`; si cambia cómo se completa un tipo, se cambia ese texto en el
mismo cambio), el Plazo (la fecha límite, con su resumen en palabras: `dueRuleSummary`) y el botón del portal.

### Fases cerradas (00503)

- **Tildar a mano**: en la ficha del servicio, un paso pendiente se tilda aunque su fase esté cerrada (por ejemplo,
  un Onboarding cerrado con «Cambiar de fase a mano»). **Destildar** un paso de una fase cerrada sigue sin poderse
  (`svc_uncomplete_item`, SV020). La regla de pantalla es `itemToggleState` (`lib/services/screens/item-toggle.ts`).
- **Solo**: un formulario o un contrato que llega sin paso en el link también completa un paso pendiente de una fase
  cerrada (`svc_complete_by_form`): primero busca en las fases abiertas y, si no hay, en las cerradas. Completar un
  paso de una fase cerrada no reabre ni mueve la fase.
- **El link del botón del portal lleva el paso** (`i` del token firmado, `meta.service_item_id` al enviar): se
  completa ESE paso, esté donde esté.

## El botón de cada paso (Servicios A2, F125)

Cada paso del camino puede mostrar en el portal un botón (drawer del paso › «Mostrar el botón en el portal»). Vive
dentro de `ref` (sin columnas): `ref.button = { label?, url? }` y `ref.show_response` (ausente = sí). Lo arma el portal;
el panel solo lo configura, lo valida (gemelas `refProblems` / `app_servicio.journey_item_ref_problems`, 00363, con
`journey-template.cases.json`) y lo muestra. El botón se ve solo mientras el paso está pendiente.

| Tipo de paso | A dónde lleva | Texto por defecto |
|---|---|---|
| `form` | El formulario, con su link firmado | «Completar el formulario» |
| `survey` | La encuesta, con su link firmado | «Responder la encuesta» |
| `contract` | El contrato, con su link firmado | «Firmar el contrato» |
| `activity` | La actividad, con su link firmado | «Entregar la actividad» |
| `quiz` | La evaluación, con su link firmado | «Hacer la evaluación» |
| `booking` (al agendar) | La agenda de ese tipo de reunión, con `svc_item` | «Agendar la llamada» |
| `booking` (cuando asistió) | Lo mismo mientras no agendó; con una reunión agendada, la reunión («Entrar a la llamada») | «Agendar la llamada» |
| `program_item` / `open_module` | La clase o el módulo en el portal | «Ver la clase» / «Ver el módulo» |
| `certificate` | El certificado | «Ver mi certificado» |
| `open_section` | La sección del portal | «Ir a la sección» |
| `team_task` / `student_task` / `checkbox` | El link pegado (pestaña nueva) | «Abrir» |

- **«Contar solo los videos» (00543)**: un paso `program_item` que apunta a un MÓDULO puede llevar
  `ref.lesson_types` (en la pantalla, la casilla escribe `["video"]`). Se completa cuando están completas todas las
  clases activas y obligatorias de esos tipos (las hijas directas del módulo), sin esperar las actividades ni las
  páginas; sin la clave, el paso espera el módulo entero, como siempre. Lo completa `program_progress_hook` al
  terminar una clase; un paso creado cuando la persona ya había visto todo no se recalcula (se tilda a mano).
  Gemelas `refProblems` / `journey_item_ref_problems`, casos en `journey-template.cases.json`.
- **El texto**: hasta 40 caracteres, en una línea; vacío = el de por defecto (`defaultButtonLabel`).
- **El link pegado** solo en las tareas y la casilla (https://, sin espacios, hasta 2000) y ahí es obligatorio. Los
  pasos con formulario o agenda no aceptan uno: el link automático es el que hace que el paso se complete solo.
- **Para mostrar el botón, el cliente tiene que ver el paso**: apagar «Lo ve el cliente» apaga el botón.
- **«El cliente puede ver su respuesta»** (formulario, encuesta, actividad, evaluación y contrato; en el contrato, el
  firmado y su PDF). Lo usa el portal.
- **Formulario, encuesta y contrato (00503)**: el botón del portal es un link de verdad a `/ir/paso/<id>` (en otra
  pestaña). El portal le pide a SSA `/api/portal/form-link` (firmado con `PORTAL_SHARED_SECRET`); la base
  (`app_servicio.portal_item_form_link`, solo `service_role`) comprueba que el paso sea de la persona de la sesión
  (nunca una vista previa: PO403), que tenga el botón prendido, que siga pendiente y sin candado (PO409) y que el
  formulario esté publicado y sea del tipo del paso (PO404); SSA firma el link con el paso adentro
  (`lib/portal-admin/form-link.ts`). Actividades y evaluaciones se siguen entregando dentro del portal.
- **`svc_item`**: la agenda pública (y el embed) lee `?svc_item=` y lo guarda en `bookings.utm.svc_item` solo si es un
  uuid (`pickUtm`); `booking_hook` completa ESE paso (si es del mismo contacto), no el primero del mismo tipo de
  reunión. `create_booking` no cambió.

## Bloqueo, evidencia, checklist y duplicar (Servicios A4, F146 a F149)

Todo vive dentro de `ref` del paso (se copia al servicio como el botón de A2):

- **«Se puede completar desde»** (`ref.lock`): unos días después de la creación, el inicio del servicio o el inicio
  de la fase, o cuando se complete un paso ANTERIOR. Gemelas `lockPlan` (`lib/services/lock.ts`) y
  `app_servicio.svc_lock_plan`, con `lock.cases.json`. Antes de eso, tildar a mano, completar su tarea o una
  automatización dan **SV033** con el texto listo («Este paso se puede completar desde el 13/11.»). Lo que hace el
  cliente (un formulario, una reunión, una clase) completa igual y queda `svc.item_completed_while_locked`.
- **«Pide evidencia»** (`ref.evidence`, pasos de tarea y checkbox): una captura o un PDF (bucket privado
  `service-evidence`, validado por los bytes, hasta 10 MB), un link `https://` o una nota. Sin la evidencia que
  pide, el paso no se completa (**SV034**). La guardan `svc_add_evidence` / `svc_remove_evidence` con la sesión
  (quien atiende el servicio o quien edita la tarea del paso); solo se quita lo propio y con el paso pendiente.
- **Checklist** (`ref.checklist`, hasta 20 puntos): viaja a la tarea del paso (`tasks.checklist`). No impide
  completar.
- **Duplicar** una fase o un paso: claves nuevas, la copia justo después; sus workflows se copian en pausa al guardar.
- **«Lo completan»**: debajo de cada paso, las automatizaciones con «Completar paso» de ese paso, y
  «+ Workflow que lo complete».

## Reuniones del servicio (Servicios A4, F135 a F139)

Una grabación se une sola a su servicio (`app_servicio.svc_call_link_apply`, gemela `callLinkPlan` con
`call-link.cases.json`): solo si es del área «Servicio» (o de uno de sus tipos) y tiene contacto, por la reunión de un
paso o por el contacto; una del tipo «Clase» nunca se une sola (`isServiceMeeting`). Con más de
un candidato queda «Por revisar» y avisa `call_service_review`; lo vinculado a mano (`service_link = manual`) no lo
rehace nada. La ficha del servicio tiene el bloque «Reuniones» (agenda + grabación, con su estado) y un paso Reunión
puede completarse «Cuando hay grabación». Una reunión que terminó hace 2 a 26 h sin grabación avisa una vez
(`call_missing_recording`, cron `call-missing-recording`). Para las reuniones viejas:
`node scripts/backfill-call-services.mjs --dry-run` (y `--aplicar`).

Las fichas del cliente y del servicio tienen **«Agendar llamada»** (con `bookings.manage`): el mismo modal de la Agenda
con el cliente fijo como invitado y el área «Servicio» por defecto, así la grabación después se une sola al servicio.
La reunión aparece en «Reuniones» al refrescar. Detalle en [agendamiento.md](agendamiento.md).

## Topes de cartera (Servicios A4, F151)

Ajustes › Productos › «Reparto de clientes» (`services.configure`): el tope de servicios a cargo de cada persona
(activos, pausados o por confirmar, de todos los productos). El reparto equitativo y las condiciones saltean a quien
llegó a su tope; si todos llegaron, va al respaldo de la variante y avisa `svc_capacity_full`. Sin topes, el reparto
elige igual que antes. Asignar a mano no se frena: dice «Supera su tope».

## Cerrar las tareas al terminar (Servicios A4, F156)

Cuando un servicio se cancela, termina o se renueva, sus tareas abiertas del camino se cierran con un comentario de
sistema («Cerrada: el servicio se canceló.») y su entrada en el historial. Los pasos no cambian. Pausar no cierra
nada.

## Pasos que se repiten (00522, 25/11/2026, traído de RER #70)

Cualquier paso del camino puede tener «Se repite» (editor de la variante). La regla vive en `recurrence` y es la de
SSA desde el Reto (00376), con lo que sumó la 00522:

- **Cada cuánto** (`every`): cada día, cada semana, cada N semanas (`n_weeks`, `n` de 1 a 52), cada mes (`month`) o
  cada N días. Con semana o N semanas se pueden elegir **los días** (`weekdays`, 1 = lunes … 7 = domingo); sin días,
  el mismo día en que empieza. Con mes, **el día del mes** (`day_of_month`); si el mes no lo tiene, el último.
- **Desde** (`from`) y **hasta** (`until`), como antes. «Una cantidad de vueltas» (`n_times`) cuenta las
  **cumplidas**: la serie sigue creando vueltas en sus fechas hasta que se completan N (en producción ningún paso usaba
  `n_times` cuando cambió).
- Cada vuelta es un paso hijo (`parent_item_id`, `occurrence_index`) con su día (`round_on`) y vence el día antes de
  la siguiente. Copia `ref`, así que **hereda el bloqueo, la evidencia y el checklist** del paso (B-PRD-15).
- La tarea de una vuelta se llama «… · vuelta N». En Tareas lleva el ícono ↻ y, en el detalle, el bloque «Se repite»
  con el link a la serie (`lib/tasks/repeat-load.ts`, con la sesión; si falla, no hay ícono).
- **La serie de un servicio** («Pasos que se repiten» en la ficha): cuántas vueltas hubo, cuántas se cumplieron, la
  última y la próxima. Con `services.items`: «Cambiar» (solo en ese servicio; `svc_set_item_series`) y «Terminar
  serie» (`svc_end_series`, con motivo opcional). Al terminar, cancelar o renovar el servicio, sus series terminan solas
  (`trg_app_servicio_end_series`, nunca frena el cambio de estado). Una pausa no se recupera: al reanudar, las fechas se
  corren con el inicio de la fase.

Gemelas SQL = TS: `nextOccurrence` / `occurrenceDates` ↔ `svc_occurrence_next` / `svc_occurrence_dates`
(`recurrence.cases.json`), `recurrenceProblems` ↔ `journey_recurrence_problems` (`journey-template.cases.json`) y
`seriesReached` ↔ `svc_series_reached` (`repetition.cases.json`). Los casos nuevos llevan `"since": "00522"`: el
verificador los saltea si la migración todavía no está aplicada.

## Reuniones que se repiten (00524, 25/11/2026, traído de RER #71)

Un paso de Reunión que se repite elige **cómo se agenda** (`ref.schedule`, editor → «Cómo se agenda»):

- **La agenda el equipo** (`team`, lo de siempre): cada vuelta crea la tarea «Agendar [tipo] con [cliente] · vuelta N»
  (`source_ref = svc_round:<vuelta>`: completarla NO cumple la vuelta). Se cierra sola cuando la reunión queda
  agendada y se abre otra vez si se cancela.
- **La fija quien atiende** (`series`): cuando la serie tendría que empezar, quien atiende (la persona del paso o el
  responsable del servicio) recibe «Fijar reuniones recurrentes con [cliente]». Elige el primer día y la hora y la app
  crea UN evento que se repite en su Google Calendar, con Meet e invitación al cliente (`lib/scheduling/series/run.ts`).
  Las fechas de los próximos 60 días pasan a la Agenda (barrido diario) como las traídas de Google
  (`metadata.google_import`, 00510): nunca se crea otro evento, mover una mueve esa fecha en Google y no dispara «Se
  agendó una reunión». Llevan `metadata.series_id`. Sin Google conectado, no se puede fijar. Nada se agenda solo.

Cada vuelta de Reunión tiene su estado (`round_state`): por agendar, agendada, asistió, no se presentó, perdida. Una
reunión nueva se une a la vuelta pendiente **más antigua** de su paso (`booking_round_candidate`; las de una serie, solo
a las de SU paso) y la vuelta se cumple **solo al asistir** (la reunión pasa a un resultado, o «Asistió» a mano). «No se
presentó» no cuenta; «Dar por perdida» la cierra sin contar para «N vueltas». Se marca desde el paso en la ficha
(`svc_round_mark`, `services.items`).

Una reunión de una serie activa **no se cancela** desde la plataforma (se mueve o se marca «No se presentó»); si la
borran en Google, se cancela acá, su vuelta vuelve a «por agendar» y se le avisa a quien atiende. Pausar, terminar el
servicio, cambiar el responsable (si el paso es del responsable), terminar la serie a mano o cumplir sus N vueltas
cortan la serie: el trabajo `meeting_series_end` corta el evento en Google (UNTIL) y cancela las reuniones futuras;
reintenta a 1, 5 y 15 minutos y, si sigue fallando, avisa. «Cambiar día y hora» corta la serie y fija una nueva.

## Velocidad de la lectura (00523, traído de RER #96)

Las políticas de lectura de `services`, `service_items` y `service_phases` preguntan
`service_id IN (SELECT app_servicio.rls_visible_service_ids())`: la misma regla que `can_see_service_row`, calculada
una vez por consulta (antes, una vez por fila: 134 ms contra 9 ms para 184 pasos). `can_see_service(_row)` no cambió;
**si cambia su regla, cambia también `rls_visible_service_ids` en la misma migración** (el bloque `rls` de
verify-services lo compara persona por persona). Una política nueva de Servicios no llama a una función con columnas de
la fila.

## Archivos en los comentarios de la ficha (00520, traído de RER #110)

Un comentario de la ficha del cliente o de un servicio (`contact_notes`) puede llevar hasta 5 archivos de 25 MB:
imágenes, PDF u Office, validados por sus bytes (`lib/attachments/record-files.ts`). Adjunta solo quien escribió el
comentario, con el mismo permiso con el que comenta (`services.view`). Bucket privado `record-attachments`
(`<ws>/notes/<nota>/…`), registro en `contact_note_attachments` (escribe solo el servidor; sin `contact_id`, así la
fusión no cambia) y descarga con un enlace de 5 minutos. Lo mismo para los comentarios de las tareas (00521, ver
docs/tareas.md).

## El semáforo

`svc_compute_light` (gemela `lib/services/light.ts`, ≥ 28 casos): verde, amarillo o rojo según los pasos
vencidos, la fase que se demora y la mora. Lo recalcula cada cambio y el barrido diario.

## Los accesos

Cada servicio da accesos a las secciones del portal según la variante (programa, calendario, Reto, certificado,
asistente IA, comunidad, afiliados). El motor y sus reglas están en [portal-admin.md](portal-admin.md).

## El barrido diario (F88)

`private.enqueue_svc_daily()` (cron `svc-daily`, `23 * * * *`, por SQL directo: no pasa por `call_app_cron`)
encola un job `svc_daily` por negocio con el módulo prendido, desde las 02:00 de su zona, una vez por día. El job
corre `app_servicio.svc_daily_run(negocio)`, cada paso en su bloque: repeticiones y Retos de fecha fija, pasos
vencidos (`service_item_overdue`), semáforo, accesos que se abren y mora, renovados que llegan a su fin (pasan a
`renewed`), accesos por vencer y vencidos, «faltó» a una clase en vivo, «reanudar sola», servicios que empiezan
(`service_started`), «está por terminar» (N días, los N de los disparadores activos; desde A4 lee `days_before`, que es
lo que guarda el editor), los disparadores relativos y periódicos (A4, F158: uno por disparador, servicio y día) y la
purga de la comunidad.
Si un paso falla, el job lanza al final. Dos veces el mismo día no duplica nada.
El mismo cron, cada hora y sin esperar a las 02:00, corre `app_servicio.svc_relative_hours_tick`: los relativos en
horas (00460), uno por automatización, servicio y ancla (`app_servicio.trigger_anchor_fires`).

## Certificados

Un certificado es una generación del **Diseñador IA** desde una plantilla de tipo Certificado, con el servicio
como sujeto (`subjectRef = {module: "service", type: "service", id}`). El módulo registra en el Diseñador el
grupo de variables «Servicio» (`service.product`, `service.variant`, `service.start_on`, `service.end_on`,
`service.completed_on`, `service.owner`) y se suscribe a `onDesignGenerated` (`lib/services/certificate-extension.ts`,
cargado por `lib/designer/module-extensions.ts`): al quedar lista una generación de certificado, completa el paso
Certificado pendiente y emite `certificate_issued`, venga de donde venga. Uno vigente por servicio. «Emitirlo solo»
lo encola la base al abrirse la fase (`svc_certificate_issue`).

## Automatizaciones

28 disparadores de contacto (`lib/flow-engine/registry/service-triggers.ts`; A4 suma «Días antes o después de…» y
«Cada N días en una fase», gemela `relativeDue` / `svc_relative_due`) y 6 acciones
(`lib/flow-engine/nodes/service-actions.ts`: completar un paso, cambiar de fase, empezar el Reto, extender,
pausar, emitir certificado). «Crear tarea» y «Avisar en la campana» pueden ir a «el responsable del servicio», con un
plan B obligatorio. Ver [flow-registry.md](flow-registry.md).

### Filtros de los disparadores (20/11/2026)

Todos los disparadores de Servicios eligen productos y variantes, uno, varios o todos (`product_ids`, `variant_ids`). Sin elegir nada valen para todos, también para los productos nuevos. «Cambió el estado» filtra a qué estado pasó y desde cuál; «Cambió el semáforo», a qué color. Todos tienen «Solo si…». Detalle en [flow-registry.md](flow-registry.md).

**La venta del servicio (3/12/2026).** Todos suman «Estado de pago de la venta» (`sale_statuses`) y «Financiamiento» (`financing_types`). Se mira la venta en el momento del evento; con uno de esos filtros elegido, un servicio sin venta (o con la venta borrada, o que no se pudo leer) no arranca la automatización. Los flujos de servicio reciben además `{{sale.*}}` (estado, financiamiento, monto, saldo, vendedor, setter, origen), que se pueden usar en «Solo si…», en «Condiciones» y en los mensajes; `sale.id` sigue llegando para firmar `{{form_link.*}}`.

- **Varios pasos o fases en un disparador** (6/12/2026): «Es cualquiera de» (claves de varias variantes, con «Sumar los
  que se llaman igual») o «Contiene» (parte del nombre, se mira al disparar). Detalle en docs/flow-registry.md («Varios
  pasos, fases y valores en un mismo disparador»). En el editor del camino, una automatización aparece en cada paso que
  cubre (`slotsOf`).

## Fusión de contactos

`public.merge_contacts` llama al final, en la misma transacción, a `app_servicio.merge_contacts_hook` si existe
(00353): mueve servicios, cuenta y accesos del portal, avance (queda la fecha más vieja), asistencia (una por
fecha), clics, comunidad y las conversaciones con el tutor. Dos cuentas del portal: queda la del principal y la
otra se suspende con sus sesiones revocadas. Dos servicios activos del mismo producto: quedan los dos y se avisa.

## Scripts de verificación

```
node scripts/verify-servicios-migracion.mjs --todas   # cada migración S01-S16: objetos, RLS, permisos, CHECK y triggers
node scripts/verify-services.mjs                      # sv1, sv2, prd, ac, a2, a4, pc, rp (00522), rls (00523), ms (00524) y evt (00547)
node scripts/verify-comments.mjs                      # comentarios del equipo con @menciones (A4)
node scripts/verify-program.mjs                       # pr, ev, ca, ce (vite-node, render simulado), co, ia, x
node scripts/verify-affiliates.mjs
node scripts/verify-portal-schema.mjs                 # el esquema del portal cerrado
node scripts/verify-auth-settings.mjs                 # el registro público (panel de Supabase)
```

Mismas reglas que los demás: crean y limpian sus datos (`zz-test-`), de a uno y con el candado
`/private/tmp/ssa-verify.lock`.

## Variables del servicio en los mensajes (5/12/2026)

`{{service.*}}` (automatizaciones, secuencias, broadcasts, correo de la copia del contrato) y `{{servicio.*}}` (texto del
contrato): inicio y fin legibles, duración, responsable, estado en palabras y días que faltan. Núcleo puro en
`lib/services/variables.ts` (servicio vigente, fin por duración —gemela de `svc_create_service`, casos en
`service-end.cases.json`—, textos), lector en `lib/services/variables-load.ts` (nunca lanza; filtra por workspace) y el
contrato en `lib/services/contract-values.ts`. Detalle en docs/flow-registry.md y docs/formularios.md.
