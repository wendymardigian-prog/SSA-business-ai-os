# Agendamiento (Etapa 4)

Lo que hay, dónde está, y las decisiones que no se ven leyendo el código.

## De qué se trata

Un lead entra por un link, elige un horario que existe de verdad, y queda una
reunión en el Google Calendar de quien la va a tomar. Alrededor de eso: quién
puede recibir agendas, con qué horarios, qué pasa cuando cambian de fecha o
cancelan, y qué mensajes salen solos.

## Las piezas

| Qué | Dónde |
|---|---|
| Motor de horarios (puro) | `lib/scheduling/slots/` |
| Reglas puras del módulo | `lib/scheduling/*.ts`, cada una con su test |
| Lectura de la base | `lib/scheduling/data/` |
| Crear, cancelar, reagendar | `lib/scheduling/booking/` |
| Google Calendar | `lib/google-calendar/` |
| Páginas públicas | `app/calendario/` |
| API pública | `app/api/public/scheduling/` |
| Pantallas internas | `app/(dashboard)/dashboard/agenda/` |
| Automatizaciones | `lib/scheduling/automation/`, `lib/flow-engine/registry/booking-*.ts` |
| Habilidad del agente | `lib/agent/tools/scheduling/` |
| Embed | `lib/embed/`, `public/embed/embed.js` |

## Lo que hay que saber antes de tocar

**Los horarios salen de una sola función.** La página pública, el agendar a
mano y el agente llaman a `getPublicSlots`. Si alguno usara otra, podría
ofrecer un horario que los demás no muestran, y la reunión se caería al
confirmarla. El motor es puro: recibe el horario, el tiempo fuera, las agendas
del anfitrión, los conteos y el ocupado de Google, y devuelve huecos.

**El servidor nunca confía en el horario que manda el cliente.** Antes de
crear, `createBooking` vuelve a preguntar, con Google sin caché. Es la
diferencia entre "el botón decía que estaba libre" y "estaba libre".

**La doble reserva no la evita el código, la evita la base.** `bookings` tiene
una restricción de exclusión por anfitrión y rango. Dos pedidos simultáneos
terminan en una reunión y un 23P01, y eso está probado contra la base real con
diez llamadas a la vez (`scripts/verify-booking-concurrency.mjs`). Un `SELECT`
antes de un `INSERT` no alcanzaría.

**UTC en la base, hora local en las reglas.** Las agendas se guardan en UTC.
Las reglas de disponibilidad son hora de pared más zona IANA: "los martes de 9
a 17 en Costa Rica" sigue siendo de 9 a 17 cuando cambia el horario de verano,
y eso es lo que la persona quiso decir.

**Cancelar borra el evento de Google, pero se puede reabrir** (4/12/2026). Solo
una persona del equipo, desde el estado en el detalle de la reunión
(`reopenBooking`, `lib/scheduling/booking/reopen.ts`). Ver «Reabrir una reunión
cancelada».

**La categoría queda congelada.** Cada reunión guarda el nombre del área y del
tipo que tenía al agendarse (`category_snapshot`). Si después renombran o
archivan la categoría, los informes viejos no cambian de significado. La única
forma de tocarlo es a mano, desde el detalle, y queda en el historial.

**Un metric que no vino queda en null**, igual que en la Etapa 2. Acá el
equivalente es el link de Meet: hasta que Google contesta, no está, y la
página lo dice en vez de mostrar un hueco.

## Zonas horarias

Tres zonas conviven:

- La del **anfitrión** (su perfil de agenda): define su disponibilidad.
- La del **invitado**: define cómo ve los horarios y qué dice el email.
- La del **negocio** (`workspaces.timezone`): el último recurso.

El booker toma la del navegador. El agente la deduce del teléfono
(`lib/agent/tools/scheduling/timezone.ts`); si solo le queda la del negocio,
pregunta antes de proponer: una hora en la zona equivocada es una reunión
perdida.

**Quien mira la Agenda la ve en SU zona** (`resolveViewerTimezone`, la de Mi cuenta), como el
resto del sistema. `scheduling_profiles.timezone` no se usa para ver: es la zona del horario de
atención, y cambiar la de Mi cuenta (por ejemplo, de viaje) no mueve la disponibilidad.

**Al agendar a mano son dos zonas distintas.** El día y la hora se escriben en la de quien agenda;
la «Zona del invitado» es en la que le llegan los emails (`bookings.booker_timezone`,
`{{booking.start_invitee}}`). Arranca con la guardada en el contacto, si no la que se deduce de su
teléfono, si no la de quien agenda (`initialInviteeTimezone`, con el mismo orden que el agente), y
el modal muestra la hora que va a ver esa persona. Elegir otra a propósito la guarda en el contacto.
La zona de un contacto también se corrige en la ficha y en el panel de la bandeja.

**Límite:** corregir la zona de un contacto no cambia las reuniones que ya tiene: cada una guarda la suya.

## Google Calendar

- La conexión es **por persona**, no por negocio: cada quien conecta su cuenta.
  Por eso `oauth_connections` tiene dos únicos parciales (uno por workspace
  para los proveedores de negocio, otro por persona y cuenta para Calendar).
- El token se renueva **a demanda**, no con el cron semanal de la Etapa 2.
- Un `invalid_grant` marca la conexión revocada y avisa **a la persona**, no a
  los admins: es su cuenta la que hay que reconectar.
- La invitación la manda Google (`sendUpdates=all`), si quien atiende tiene un
  calendario conectado. Los emails de marca son flujos, apagados, que se prenden
  si se quieren. **Dónde se configuran:** Agenda → Configuración → Eventos →
  [evento] → Flujos, o «Reuniones sin evento» para las de título libre.
- El evento de Google se marca con la **zona del invitado** (`googleEventTimezone`):
  el instante no cambia y cada calendario lo muestra en la zona de su dueño. Como
  en qué zona cuenta Google la hora en su email depende de Google, si las zonas son
  distintas la hora del invitado también va escrita en la descripción.
- Un 403 por cuota es temporal y se reintenta; un 403 por permisos es
  permanente y no. Eso sale de la documentación, no del plano.

### La descripción del evento (1/12/2026, sin migración)

- **Es HTML** (`buildDescription`, `lib/jobs/handlers/booking-sync.ts`). Todo valor
  pasa por `escapeHtml` y las líneas van con `<br>`.
- **El teléfono abre WhatsApp** (`wa.me`, `getDmLink`). Un `@lid` va sin link.
- **Cada respuesta de la agenda lleva el texto de su pregunta** (`bookingFieldLabels`
  de `event_types.booking_fields`); antes salía la clave.
- **Si la reunión viene de un formulario** (`bookings.form_submission_id`), suma
  «Formulario «nombre»» con las respuestas visibles (`lib/forms/booking-answers.ts`).
  No van los campos ocultos ni los vacíos, ni lo que ya se mostró arriba (mismo
  dato o misma clave).
- **La descripción la ve también el invitado**: es su invitación.
- **`refresh_description`** reescribe solo la descripción con `sendUpdates=none`.
  Se saltea si la reunión vino desde Google o no tiene evento. Lo encola
  `linkBookingToSubmission` al unir la reunión con su respuesta, porque el create
  lo encoló `create_booking` antes de esa unión.
- Para las reuniones que ya estaban en Google:
  `node scripts/refresh-booking-descriptions.mjs --dry-run`, y después `--aplicar`.

### La columna WhatsApp de la tabla (1/12/2026)

- Muestra el chat de WhatsApp del contacto con sus no leídos y lleva a la Bandeja.
- Sin chat y con teléfono, lo inicia (`StartWhatsappButton`, el mismo del panel).
- Los chats se leen con la sesión y solo para la página visible
  (`loadBookingWhatsappChats`). El botón de iniciar aparece solo si quien mira
  responde en algún WhatsApp conectado.

## Google Calendar de ida y vuelta (00430, 19/11/2026)

Lo que quien atiende mueve o borra **en su Google Calendar** en una reunión del sistema, se refleja acá. Sin webhooks:
`private.enqueue_google_calendar_inbound()` (parte del cron de 5 minutos) encola un job `google_calendar_inbound` por
calendario y el handler (`lib/jobs/handlers/google-calendar-inbound.ts`) lee los cambios con `calendars.sync_token`.

- Decide `decideInbound` (`lib/google-calendar/inbound.ts`, pura): cancelada en Google → se cancela acá; movida → se
  reagenda (con `fromGoogle`, que no vuelve a escribir en Google); si la plataforma tiene un `booking_google_sync`
  pendiente, gana la plataforma; de todo el día o de más de 8 h, se ignora.
- **Solo toca reuniones que terminaron hace menos de 24 h** (`withinReconcileHorizon`, desde la 00510). El 19/11 una
  primera lectura canceló una reunión vieja cuyo evento se había borrado y disparó sus flujos.

## La pantalla de confirmación no cancela (4/12/2026, sin migración)

Tres leads cancelaron sin querer a los 25-30 s de agendar, desde la pantalla de confirmación. Ahora el booker, al
terminar de agendar o reagendar, abre `/calendario/agenda/<uid>?recien=1`. Con esa marca no se dibuja «Cancelar» y aparece
un aviso: el link de la invitación por correo (si Google la manda) y el WhatsApp de quien atiende (Mi cuenta,
`hostWhatsappFor` + `profileWhatsapp`), con el pedido ya escrito (`confirmationCancelHint`, `lib/scheduling/booking-page.ts`).
El mismo link sin `?recien=1` (el del correo, `{{booking.cancel_url}}`) sigue con «Cancelar». La marca no es una credencial:
solo cambia qué se ve. El número solo se lee en esa pantalla.

## Reabrir una reunión cancelada (4/12/2026, sin migración)

El 3/12 se borró en Google el evento de una reunión que seguía en pie (la persona la había rehecho en otro calendario),
la ida y vuelta la canceló y no había forma de volver atrás.

- **La regla**: `evaluateTransition(..., { allowReopen: true })`. Desde una cancelada, a un estado activo siempre; a
  no-show o un resultado solo si ya empezó; a otra cancelada, no. **Sin `allowReopen` sigue siendo final**: el nodo
  de flujos, el Kanban y el chip de la lista no reabren.
- **Quién**: el detalle de la reunión (`reopenBookingAsHost`, `bookings.manage`). El invitado no reabre.
- **Google**: la casilla «Volver a crear el evento en Google y mandarle la invitación» (prendida por defecto) encola
  `booking_google_sync` con `create`: Google le manda una invitación nueva con otro link de Meet. Apagada, la reunión
  queda solo en la plataforma (`google_sync_status = 'not_applicable'`). Siempre se limpia `google_event_id`: el evento
  viejo está borrado y una lectura completa de Google la volvería a cancelar. Una reunión importada de Google o que ya
  terminó no se recrea.
- **Automatizaciones**: no se repite «agenda creada»; sale `booking_status_changed` con `reopened: true`. Se vuelven a
  programar `booking_ended` y los avisos relativos (`syncRelativeJobs`).
- **No se reabre** una reunión de una serie de Servicios (su vuelta ya volvió a «por agendar»). La exclusión de la base
  frena reabrir en un horario que ya ocupa otra reunión del mismo anfitrión, con mensaje claro.
- Queda `booking.reopened` en el historial.

## Google Calendar en la Agenda (00510, 20/11/2026)

La Agenda se usa como Google Calendar: el calendario muestra los eventos de Google de quien mira, se mueven, se
editan, se crean y se borran desde acá, y un evento se puede **pasar al sistema** como reunión.

- **Una copia en la base**, no lectura en vivo: `google_calendar_events`, de los calendarios con «Mostrar en Agenda»
  (`calendars.show_in_agenda`, Ajustes de calendarios; nace prendido solo el principal), de 60 días atrás a 12 meses
  adelante. La escribe SOLO el mismo lector de la ida y vuelta (un lector por calendario: el `sync_token` es uno), con
  el candado `calendars.events_sync_lock_until`. La primera vez (`events_synced_at` null) lee desde 60 días atrás.
  Apagar «Mostrar en Agenda» o desconectar la cuenta borra la copia. Reglas puras en `lib/google-calendar/mirror.ts`.
- **Quién ve qué**: la copia la ve SOLO su dueña (RLS). Otra persona del equipo que ya ve agendas ajenas (Owner, Admin,
  `scheduling.manage_others` o `bookings.view` con alcance `all`) ve el **«Ocupado»** de quien elija en el filtro de
  anfitrión, sin título ni invitados, por `google_busy_blocks` (SECURITY DEFINER, decide la base).
- **La capa** (`?google=0` la apaga; prendida por defecto): `placeGoogleInCalendar` (`lib/google-calendar/agenda.ts`),
  franja «Todo el día». Lo que está solo en Google se ve **gris muy clarito** con un punto del color del calendario (el
  de Google), «Disponible» más tenue y el «Ocupado» de otros con rayas: así se distingue de lo que está en el sistema.
  En cada bloque (reuniones, Google y tareas) el título usa las líneas que entran (`lib/calendar/card-lines.ts`) y al
  pasar el mouse aparece al instante una tarjeta con el detalle (`calendar-hover-card.tsx`, contenido puro en
  `lib/calendar/hover-content.ts`). No
  se muestra lo de una reunión del sistema (se ve como reunión, nunca dos veces), lo rechazado ni la ubicación de
  trabajo. La carga es `loadAgendaGoogle` (`agenda-load.ts`); al abrir el calendario se relee si pasó más de un minuto
  (`refreshMyGoogleEvents`, tope de 5 s) y hay un botón «Actualizar».
- **Escribir** (`lib/actions/scheduling/google-events.ts`): solo la dueña del calendario, en uno donde puede escribir y
  en eventos que organiza (`canEditGoogleEvent`). Mover y estirar SIEMPRE con confirmación; «solo este» o «toda la
  serie» en lo que se repite (la serie se corre lo mismo que la instancia, `shiftSeries`; no hay «este y los
  siguientes»); con invitados, se pregunta si se les avisa. Todo va con **If-Match** (el etag que se vio): si cambió en
  Google, 412 y «actualizá», nunca se pisa. La descripción de Google es HTML: se muestra y se edita como TEXTO
  (`descriptionToText`), nunca se pinta. Arrastrar sobre un hueco ofrece «Reunión» o «Evento de Google».
- **Pasar al sistema** (`importGoogleEvent`): pide `bookings.manage` y `scheduling.use`. Contacto elegido o por email
  (sugiere el invitado externo, `suggestedContact`), área o un evento propio. Va por `createManualBooking` con
  `metadata.google_import` y deja la reunión vinculada al evento que ya existe. Un doble clic no crea dos
  (`google_calendar_events.importing_until`) y un evento es de UNA reunión viva (`uq_bookings_google_event_live`).
  - `booking_google_sync` con `google_import` **vincula, nunca crea** otro evento; al mover solo cambia el horario (no
    pisa la descripción); si el evento lo organiza otra persona, no escribe en Google.
  - **No dispara «Se agendó una reunión»** (`bookingEventMatches`): el invitado ya tiene la invitación de Google. Los
    recordatorios futuros y lo de después (terminó, no asistió) sí.
- **Interacción del calendario** (21/11/2026):
  - el panel (reunión o evento de Google) queda AL COSTADO en el escritorio, sin fondo que bloquee
    (`side-panel.ts`): se sigue pudiendo arrastrar y estirar, y el panel de Google se re-arma con `key` (id + etag);
  - el borde de abajo muestra una barrita para estirar y siempre confirma;
  - TODO lo que cambia un evento de Google pasa por un modal (`GoogleConfirmDialog`, con «qué cambia», de
    `edit-summary.ts`; crear muestra un resumen antes de «Sí, crear»);
  - el panel de un evento propio tiene los campos editables de entrada;
  - «¿Qué querés crear?» ofrece Reunión, Tarea (abre la tarea con día, hora y duración, y prende la capa en «Mías»)
    y Evento de Google (con el logo, `public/brand/google-calendar.svg`, en gris);
  - «Pasar al sistema» pide área y tipo;
  - botón «Hoy»;
  - hoy marcado (encabezado y columna con el color del sistema al 8 %) y una línea roja en la hora actual;
  - «Ver todo» al pasar el mouse o hacer clic en el encabezado de un día (`day-agenda-modal.tsx`, reglas en
    `lib/calendar/day-agenda.ts`), con «Mostrar tareas» y «Mostrar eventos de Google»; tocar un ítem abre su panel;
  - un solo desplegable «Qué mostrar» (`calendar-show-menu.tsx`): los estados de las reuniones son el MISMO filtro
    `?estado=` del menú Filtros (sin elegir, todo menos las canceladas; `lib/scheduling/calendar-show.ts`),
    `?reuniones=0` oculta las reuniones del calendario, y ahí mismo van Tareas (mías o todas) y Eventos de Google.
- La Papelera no borra de Google una reunión importada de un evento que organiza otra persona, y al borrar quita su
  copia de la Agenda.
- Sin reconectar nada: el permiso `calendar.events` que ya se pedía alcanza para leer y escribir.
- Pendiente: el aviso instantáneo de Google (push), responder invitaciones, reglas automáticas de importación.

### La vista de equipo en «Día» (21/11/2026, sin migración)

Los eventos de Google con detalle los ve SOLO su dueño. Quien ve las agendas de todos (Owner, Admin,
`scheduling.manage_others` o `bookings.view` con alcance `all`: `canSeeTeamAvailability`, `lib/scheduling/team-view.ts`,
la misma regla que `google_busy_blocks`) ve en «Día» una columna por persona:

- arriba, su nombre y su foto; las personas son las del filtro «Anfitrión» o, sin filtro, las que tienen agenda, con
  quien mira primero;
- sus reuniones del sistema (`host_user_id`), con las mismas tarjetas, arrastre y estirado;
- de fondo, su **ocupado real**: `loadTeamBusy` (`lib/scheduling/data/team-busy.ts`) pide `freeBusy` de los calendarios
  «Revisar conflictos» de cada persona (los mismos que cortan los horarios de la página de reservas), aunque no los
  muestre en su Agenda. Solo horarios, nunca títulos. Caché de 60 s y 5 s de tope por conexión;
- en la propia columna, los eventos de Google con detalle y las tareas (el ocupado propio solo con la capa de Google
  apagada);
- una persona sin calendarios de conflicto, con la conexión rota o cuyo Google no respondió a tiempo lleva el aviso en
  su encabezado (`TEAM_STATUS_TEXT`) y su columna no se muestra «libre» de mentira;
- arrastrar en la columna de otra persona abre «Agendar» con esa persona como anfitrión.

«Por persona / Todo junto» (solo en «Día» y con permiso) vive en `?equipo=0` y se recuerda en el navegador
(`ssa:agenda:equipo`, en `try/catch`). En la vista de equipo el «Ocupado» de `google_busy_blocks` no se pide. Semana y
Mes no cambian, y quien solo ve su agenda ve el «Día» de siempre.

## Clases en vivo en el calendario (27/11/2026, sin migración)

Con el módulo de Servicios prendido, la vista calendario de la Agenda suma la capa **Clases**: las clases en vivo del
Portal que da cada persona como anfitriona (`live_sessions.host_user_id`), con el color de la marca.

- **Quién ve qué**: quien mira ve las clases que da; en la vista de equipo del «Día», cada clase va en la columna de su
  anfitrión. Se lee con el cliente de servicio filtrando por el workspace de la sesión (`lib/program/agenda-classes.ts`,
  se poda con el módulo); nunca lanza.
- **Interruptor** en «Qué mostrar» → Portal (`?clases=0` la apaga; prendida por defecto). Sin el módulo, no hay
  interruptor ni consulta.
- **Solo lectura**: no se arrastra ni se estira (se mueve desde el Portal). Al pasar el mouse, el resumen (horario con la
  zona, programa, anfitrión); un clic abre el link de la reunión. Una fecha cancelada no aparece; una movida, en su
  horario nuevo. Lo puro está en `lib/scheduling/calendar-classes.ts`; el dibujo, en `class-layer.tsx`.

## Reuniones sin evento (00289, 4/11/2026)

Una reunión con título libre se cuelga del evento interno, que no se edita ni tiene pestaña Flujos.
Sus mensajes viven en **Agenda → Configuración → Reuniones sin evento**: cinco flujos (confirmación,
recordatorios de 24 h y 1 h, reagenda, cancelación), apagados hasta que alguien los prende.

- Son del negocio, no de una persona: `flows.event_type_id` es null, `template_key` empieza con
  `no_event_`, y los toca quien tiene `settings.general` (escribe el servidor después del chequeo).
  Se crean al abrir la sección (`ensureNoEventFlows`); el índice único de la 00289 impide duplicarlos.
- Su disparador lleva `no_event: true`, y la reunión se reconoce por `bookings.metadata.without_event`,
  que escribe `createManualBooking`. Un flujo de un evento y uno sin evento nunca corren para la misma reunión.
- No ofrecen reagendar: sin evento no hay página pública con horarios. Cambiarla es responder el email.
- El modal de agendar avisa qué le va a llegar al invitado (`lib/scheduling/booking/guest-notice.ts`), con
  los mismos filtros que deciden si el flujo corre.

## La confirmación espera el link de Meet

El email (cron de `automation_events`) y el evento de Google (cola de jobs) son dos procesos sin orden
entre ellos. Un `booking_created` con Meet pendiente queda sin procesar hasta que Google responde, con
un tope de 3 minutos: después sale igual, porque es peor que no salga (`shouldWaitForMeet`).

`{{booking.meeting_place}}` dice dónde es en una línea que nunca queda vacía («Google Meet: link», el texto
escrito o «A confirmar»). Las plantillas nuevas la usan; los flujos ya creados conservan su texto.

## Horarios libres al agendar (25/11/2026, traído de RER #128)

Con un evento elegido, el cuadro de «Agendar» (el de la Agenda y el de las fichas, que es el mismo) muestra los
próximos 8 horarios libres de quien lo atiende en las próximas dos semanas. Salen de `slotsForManualBooking`, que llama
a `getPublicSlots` como la página pública (sin el aviso mínimo: lo agenda el equipo); reglas puras en
`lib/scheduling/booking/free-slots.ts`. Elegir uno solo completa día y hora; se puede seguir escribiendo a mano. Al
agendar, el servidor vuelve a comprobar que quien atiende no tenga otra reunión a esa hora (la exclusión de la base) y
ofrece alternativas si se ocupó. Sin evento (una reunión suelta) no hay horarios sugeridos: no hay reglas de
disponibilidad que mirar.

## Agendar a mano en un solo paso (00269, 28/10/2026)

El botón «Agendar» abre UN modal, como en Google Calendar: título (escrito, o un evento elegido de la lista: activos arriba, inactivos abajo), invitado (un contacto que ya existe o uno nuevo con nombre y email), día, hora, duración y notas. Sin evento se elige además quién atiende y el área (por defecto «Otros»).

- **El horario es libre**: no se limita a los turnos del evento ni al aviso mínimo. La base sigue impidiendo que el anfitrión tenga dos reuniones a la vez (`bookings_no_overlap`): si se pisa, avisa y no la crea.
- **Sin evento, la reunión se cuelga del evento interno del anfitrión** (`event_types.is_internal`, uno por persona, lo crea `ensureInternalEvent`). Nunca se publica (queda `inactive`), no aparece en `listEventTypes` ni en `getEventType` (no se edita) y el agente no lo ve (filtra los inactivos). La reunión guarda su propio título. Así `bookings.event_type_id` sigue siendo obligatorio y la sincronización con Google, los avisos, los flujos y reagendar funcionan igual.
- Todo pasa por `create_booking` (no se tocó). Las reglas del modal son `planManualBooking` (`lib/scheduling/booking/manual-input.ts`), las mismas que repite `bookManuallyQuick`; el núcleo es `createManualBooking` (`lib/scheduling/booking/manual.ts`). Las notas van a `bookings.internal_notes`.
- `bookManually` (el asistente de cinco pasos con los turnos del evento) sigue existiendo, pero la pantalla ya no lo usa.
- **El mismo modal se abre desde las fichas del cliente y del servicio** (botón «Agendar llamada», 18/11/2026, `ScheduleCallButton`): con el contacto ya elegido y fijo (`presetContact`, sin «Cambiar») y el área «Servicio» por defecto (por su `system_key`; si no está, «Otros»). Lo que necesita el modal se pide al tocar el botón (`loadManualBookingForContact`, `bookings.manage`, el contacto con la sesión). Eventos, anfitriones y áreas se arman en UN lugar para los dos (`lib/scheduling/booking/manual-options.ts`, puro y con test; la lectura en `lib/scheduling/data/manual-options.ts`).

### Ubicación y Google Meet (3/11/2026)

El modal tiene un campo **Ubicación**: un texto libre (oficina, dirección, un link de Zoom) o el botón **Google Meet**.

- **El botón de Meet aparece solo si quien atiende puede crearlo**: tiene un calendario destino de Google (el del evento, si no el por defecto de su perfil), activo, con permiso de escritura, y su cuenta conectada con permiso para crear eventos. La regla es UNA: `meetAvailableFor` (`lib/scheduling/meet-availability.ts`, pura y con test); `loadMeetContext` (`lib/scheduling/data/meet-availability.ts`) la alimenta con el cliente de servicio. Si no puede, el modal lo dice («X no tiene Google Calendar conectado…») y queda solo el texto.
- **El servidor lo vuelve a comprobar** en `createManualBooking` (`canHostCreateMeet`): un Meet pedido a propósito para alguien que no puede se rechaza con un mensaje claro. Sin elegir ubicación se usa la del evento; si era Meet y quien atiende no puede, queda «A confirmar». Nunca más una reunión esperando un link que no llega (antes pasaba con el evento interno, fijo en `google_meet`).
- La ubicación elegida va por `p_location_type` / `p_location_text` de `create_booking` (sin migración, sin tocar la función). El job `booking_google_sync` crea el evento en Google con el Meet o con la ubicación escrita, como siempre, y Google manda la invitación al invitado.
- **Ver y entrar**: después de agendar se abre el panel de la reunión, que muestra «Creando el Meet…» y pregunta cada 2 s (hasta 1 minuto, `getBookingMeetState`, con la sesión) hasta que llega el link. El panel tiene «Unirse a Meet», y el calendario (semana y día), la lista y el tablero un iconito para entrar sin abrir el panel (`MeetJoinLink`). Solo se abre un link `https` (`meetJoinHref`) y solo en una reunión activa (`canJoinMeet`). Sin Meet, las tarjetas del calendario son exactamente las de antes (`calendar-grid.characterization.test.ts`).

## Editar una reunión desde el panel (7/12/2026, sin migración)

Hasta ahora una reunión solo se movía arrastrándola en el calendario (escritorio, vista Calendario) y la ubicación de una reunión con Meet no se podía tocar. Desde el panel:

- **«Cambiar fecha y hora»** (junto a «Cuándo», con `bookings.manage` y la reunión activa: `canEditWhen`). Día, hora y zona (arranca en la de quien mira). Llama a `rescheduleAsHost`, igual que el arrastre: queda «Reagenda», avisa al invitado, mueve el evento de Google y recalcula los recordatorios. Si el horario no está disponible ofrece los próximos libres o «Moverla igual» (`classifyRescheduleError`). La duración se conserva. Una reunión con resultado no cambia de fecha (le borraría el resultado).
- **«Dónde»**: Google Meet automático u otro link o lugar, en los dos sentidos, en cualquier reunión que no esté cancelada (`canEditLocation`). Las reglas son puras (`lib/scheduling/booking/edit-rules.ts`, `planLocationEdit`) y las aplica `updateBookingLocation`:
  - Pasar a un link propio le saca el Meet al evento (`conferenceData: null`); volver a Meet le pide uno nuevo (`conferenceData.createRequest`), las dos con `conferenceDataVersion=1` (`updateEvent`, `conference`).
  - El `requestId` del Meet se arma al encolar (`meetRequestId`), no en el job: los reintentos usan el mismo y nunca se repite el de la creación.
  - Meet solo si quien atiende puede crearlo (`canHostCreateMeet`, el panel lo sabe por `meetAvailable`). Una reunión pasada desde Google que organiza otra persona no cambia de Meet.
  - Sin evento en Google todavía, pasar a Meet encola un `create`. El job (`location_changed`) también escribe la ubicación en una reunión pasada desde Google que organiza quien atiende; sin esa marca solo se mueve el horario, como antes.
  - Un cambio solo del texto de un lugar sigue yendo por el autoguardado (`updateBookingDetails`).

## Eventos sin calendario ("solo en el sistema", 20/10/2026)

Un evento se puede **activar sin calendario**. Funciona solo dentro del
sistema: ofrece horarios según el horario de la persona y sus otras reuniones
del sistema, la base impide dos reuniones del mismo anfitrión a la misma hora
(`bookings_no_overlap`), y la sincronización con Google queda en
`not_applicable`. Lo que se pierde: no se crea el evento en Google y no se miran
los compromisos de Google de la persona.

- **Solo Google Meet exige calendario** (sin calendario no hay link): el ítem
  "Calendario" del chequeo "Listo para activar" es obligatorio solo con Meet;
  si no, es un aviso (`SYSTEM_ONLY_WARNING`, `lib/scheduling/event-validation.ts`).
  El editor lo muestra siempre, activo o no, y la lista de eventos marca
  "Solo en el sistema" (`isSystemOnly`, `lib/scheduling/system-only.ts`).
- **Se vincula solo al conectar Google**: un evento sin calendario propio usa el
  del perfil, y conectar la primera cuenta le pone uno al perfil (`syncCalendars`).
  La persona recibe un aviso con los eventos que pasaron a usar Google
  (`notifyEventsNowOnGoogle`, `lib/scheduling/data/calendar-switch.ts`).
- **Desconectar una cuenta limpia los eventos** (`clearEventCalendarRefs`): el
  destino y los calendarios de conflicto que apuntaban a esa cuenta se sacan, así
  vuelven a los del perfil (o a "solo en el sistema") y se vinculan solos al
  reconectar. Antes quedaban apuntando a un calendario apagado para siempre.
- **Una conexión ROTA (`invalid_grant`) sigue cortando los horarios**: ahí el
  evento prometió mirar Google y no puede; hasta reconectar, no se ofrece nada.

## Quién ve qué

- Owner/Admin: todo, de todos. Un rol personalizado con `scheduling.manage_others`
  gestiona eventos, horarios y perfil de otros; el **estado** de sus cuentas de
  Google lo lee el servidor (la RLS de `oauth_connections` solo se las muestra a
  Owner/Admin).
- **Nadie conecta, desconecta ni cambia los calendarios de la cuenta de Google de
  otra persona**: Google pide que cada quien inicie sesión con la suya.
- Los flujos de un evento los toca quien puede editar ese evento (su dueño o
  `manage_others`), no cualquiera con la agenda (`ownedFlow`).
- Una reunión la ve el anfitrión, Owner/Admin, `bookings.view` con alcance `all`
  y **el setter de su contacto** (00241). Un setter puede agendar en el evento de
  un closer: si el contacto no tenía setter, queda él (`assignSetterIfEmpty`), así
  no pierde de vista lo que agendó.

## Liberar espacio (Agenda v2)

La agenda sigue existiendo, activa, con su lead y su link de Meet; lo único
que cambia es que su horario deja de contar como ocupado, para que el equipo
pueda ofrecer ese mismo lugar a otro lead mientras este no se confirma (por
ejemplo, mientras se espera saber si descalifica). Volver a ocupar lo
revierte.

- `bookings.slot_released_at`/`slot_released_by` (00130). La exclusión
  `bookings_no_overlap` se recreó con `AND slot_released_at IS NULL`: una
  agenda liberada no bloquea el horario para una nueva reserva, pero volver a
  ocuparla choca (23P01) si alguien ya lo tomó mientras tanto —
  `lib/scheduling/booking/release.ts`.
- `lib/scheduling/data/slots-input.ts` saca las liberadas tanto del chequeo de
  conflicto como de los topes por día/semana del evento.
- En Google, el evento pasa a **"Disponible"** (`transparency: "transparent"`)
  con `sendUpdates: "none"`: el invitado no se entera, y `freeBusy.query` deja
  de verlo como ocupado. Job `booking_google_sync`, acciones `release`/
  `occupy` (`lib/jobs/handlers/booking-sync.ts`). Si todavía no hay evento
  sincronizado, no hay nada que tocar en Google — el efecto real ya lo tiene
  la base.
- **El ocupado de Google no tapa un espacio liberado** (7/11/2026). `freeBusy` no
  dice de qué evento es cada ocupado, y el de la reunión liberada puede seguir
  figurando: el job todavía no corrió, falló, es la copia del anfitrión nuevo
  después de reasignar, o la caché de 60 s. Por eso `splitHostBookings`
  (`slots-input.ts`) pasa el rango de cada liberada (y de la que se está
  reagendando) como `freed`, y `busyRanges` se lo RESTA al ocupado de Google
  antes de sumar los buffers. Es la doble reserva a propósito: dentro de ese
  rango se ofrece el horario aunque Google lo muestre ocupado. Lo que excede el
  rango (otro evento real pegado) sigue bloqueando.
- Botón en el panel de detalle, visible solo con `bookings.manage` sobre una
  agenda activa. La reunión liberada se ve punteada, con «Espacio liberado», en
  la lista, el Kanban y el calendario.

## Cambiar el anfitrión de un evento (00290, 4/11/2026)

En el editor del evento, sección **Detalles**, campo **Anfitrión**. Es distinto de
reasignar una reunión (abajo): esto cambia con quién se agendan las reuniones
**nuevas**. Las ya agendadas conservan su `host_user_id` y se reasignan una por una.

- **Lo puede cambiar quien tiene `scheduling.manage_others`** (Owner y Admin siempre),
  también si es el dueño del evento: dar un evento es tocar la agenda de otra persona.
  Sin el permiso, el campo solo muestra quién es.
- **El cambio es una transacción** (`change_event_type_host`, solo `service_role`; la
  llama `changeEventHost` después de chequear el permiso): el dueño, el horario y los
  calendarios en null (eran filas de la persona anterior; sin elegir, el evento usa los
  por defecto de quien atiende) y el link anterior. Queda en `audit_log`
  (`event_type.host_changed`). No se guarda ninguna copia de lo elegido: volver al
  anfitrión anterior no recupera su horario ni sus calendarios del evento.
- **El link anterior sigue funcionando sin redirigir** (`event_type_moved_links`, que
  `findPublicEvent` mira cuando en ese link no hay un evento real). Guarda el evento,
  no un destino: abre al anfitrión y el slug de hoy, sin cadenas. Por eso funcionan
  igual los embeds, los parámetros de atribución y agendar con una pestaña ya abierta.
  Un evento real en ese link le gana, aunque esté inactivo. Cambiar el slug de un evento
  sigue sin dejar un link anterior: solo cambiar de anfitrión lo hace.
- **Lo que frena el cambio** (`hostChangeBlocker`): en un evento activo u oculto, que la
  persona tenga la agenda desactivada, su Google desconectado con calendarios en uso, no
  tenga horario por defecto, o que el evento use Meet y ella no tenga un calendario donde
  crearlo. Sin eso, el link público dejaría de ofrecer horarios sin que nadie se entere.
  Un evento inactivo pasa siempre: lo que falte lo dice "Listo para activar".
- **Si la persona ya tiene un evento con ese slug**, se avisa (`slug_taken`) y no cambia
  nada: hay que cambiarle el link a uno de los dos.
- **Reagendar sale de la reunión, no del link**: el invitado ve los horarios de quien
  atiende SU reunión (`hostUserId` en `getPublicSlots`, `?reschedule=<uid>` en la ruta de
  horarios). También corrige reagendar una reunión reasignada, que daba 404.
- El editor se arma de nuevo al cambiar (`key={owner_user_id}`), porque lo elegido en
  Disponibilidad ya no aplica; por eso pide guardar antes los cambios pendientes.

## Reasignar anfitrión (Agenda v2)

Cambia quién atiende la llamada. Tiene dos modos (`ReassignMode`): **mantener**
(el de siempre y el que viene elegido: sin avisarle al invitado y sin crear un
evento nuevo, lo que describe esta sección) y **crear una reunión nueva**
(`recreate`): una reunión igual en el calendario del nuevo anfitrión, con Meet
nuevo a su nombre, y se borra la anterior; Google le manda al invitado la
cancelación de la vieja y la invitación nueva. `recreate` solo se puede si el
nuevo anfitrión tiene un calendario de Google donde crearla
(`canHostRecreateBooking`). Solo Owner/Admin (alcance total), sobre una agenda activa, a
alguien que ya tiene perfil de agenda en el workspace —
`lib/scheduling/booking/reassign.ts` / `components/scheduling/bookings/detail-panel.tsx`.

- **Por qué el modo mantener no mueve el evento de Google**: no hay forma de pasar un
  evento de una cuenta a otra sin permisos de edición compartidos entre
  calendarios (que acá no hay), y borrar y crear uno nuevo le manda al
  invitado un mail de cancelación y otro de invitación. El organizador en
  Google **sigue siendo para siempre quien creó el evento**
  (`bookings.google_connection_id`/`google_calendar_id`/`google_event_id` no
  cambian).
- **Lo que sí hace, con `sendUpdates: "none"`**: suma al nuevo anfitrión como
  invitado con `responseStatus: "accepted"` y `guestsCanModify: true`, y pasa
  el evento a "Disponible" en la copia del organizador original. Un invitado
  que acepta una reunión le aparece "Ocupado" en su propio calendario por
  default, sea quien sea el organizador — no hace falta una segunda llamada
  con la conexión del nuevo anfitrión para lograr eso.
- **El closer y el setter del contacto pasan al nuevo SOLO si eran el
  anfitrión original** (`transferAssignment`, tildado por default en el
  diálogo).
- **Reagendar una reunión reasignada mira la agenda del anfitrión de HOY**, con
  sus valores por defecto (horario y calendarios de su perfil), no los que el
  dueño del evento eligió (`settingsForHost`, `lib/scheduling/host-settings.ts`).
- **Agendar de nuevo una reunión reasignada lleva al dueño de HOY del evento**, no
  al anfitrión: el link público es `/calendario/<dueño>/<evento>` y con otro usuario
  da 404. Vale para el botón de la página de la reunión (`PublicBooking.rebookPath`)
  y para `{{scheduling.link}}` (`eventOwnerUsername`, `lib/scheduling/data/public-booking.ts`).
- **Choque con otra agenda activa de la nueva persona**: se revisa antes de
  intentar (mensaje claro) y la base lo vuelve a proteger con la misma
  exclusión de siempre (23P01) si alguien gana la carrera justo en el medio.
- **Límite conocido, no resuelto todavía**: si una agenda ya reasignada se
  **libera** (ver arriba), hoy el "Disponible" se escribe en la copia del
  **organizador original**, no en la del anfitrión actual — porque liberar
  usa `google_connection_id`, que nunca cambia. En la práctica el horario
  igual queda libre para que el equipo ofrezca el lugar (es la base, no
  Google, la que decide si se puede agendar encima), pero el calendario del
  anfitrión actual puede seguir mostrando el bloque como ocupado hasta que
  se revise. `google_host_connection_id`/`google_host_calendar_id` (00130)
  quedaron pensadas para resolver esto más adelante.

## Los reintentos de sincronización

Los agenda **el handler**, no la cola: 1, 5 y 15 minutos. La cola reintenta a
los 10 segundos y lo haría encima del reintento propio. Es la misma decisión
que tomó el despachador de contenido en la Etapa 2.

## Automatizaciones

Nueve tipos de trigger. Seis nacen de un evento (`booking_created`,
`booking_rescheduled`, `booking_cancelled`, `booking_updated`,
`booking_ended`, `booking_status_changed`) y tres son relativos a la hora de
la reunión (`booking_before_start`, `booking_after_end`,
`booking_after_created`).

Los relativos **se agendan**, no se evalúan: cuando una reunión nace o se
mueve, `syncRelativeJobs` anula los avisos viejos y planifica los nuevos. La
clave de idempotencia lleva el número de reagendas, así mover una reunión
vuelve a habilitar el recordatorio para la fecha nueva.

Sumar un trigger nuevo es declararlo en el registro con sus `eventTypes`: el
cron de `automation_events` enruta por el registro y no se toca.

Las variables `booking.*` viajan en `variables` de la sesión, que es lo único
que sobrevive a un Delay. Si un flujo espera dos horas y después manda el
email, las variables tienen que seguir ahí.

## Cómo agregar

**Un trigger de agenda:** declararlo en `lib/flow-engine/registry/booking-triggers.ts`
con sus `eventTypes`, y sumarlo al CHECK de `triggers` con una migración. El
cron y el editor lo toman solos.

**Una acción de flujo:** un archivo en `lib/flow-engine/nodes/`, su alta en
`registry/nodes.ts`, y su caso en el simulador y en el panel. Hay tests que
comparan las tres listas.

**Una herramienta del agente:** un archivo en `lib/agent/tools/scheduling/` y
su nombre en la lista de la habilidad. Con la habilidad apagada no se ofrece.

**Una red o un proveedor de calendario:** `lib/google-calendar/` está escrito
contra `fetch`, no contra un SDK. Otro proveedor sería otro archivo con la
misma interfaz.

## Tope de emails al invitado por dirección (noviembre 2026)

La página de la agenda es pública y el tope por IP no alcanza para que alguien no use las reservas para llenarle la
bandeja a un tercero. Una reserva pública (página o embed) cuenta por **evento y dirección**: pasadas **3 por día**
(`GUEST_EMAIL_LIMITS`, `lib/scheduling/booking/guest-email-limit.ts`), la reserva **se guarda igual** y al público no
se le dice nada distinto, pero queda `bookings.metadata.guest_emails_suppressed` y al invitado no le sale nada: ni la
invitación de Google (`booking-sync` no lo suma como invitado) ni los emails de los flujos que van al contacto
(`send_email` lo saltea con el motivo; al anfitrión o a una dirección fija, sí). Agendar a mano y el agente no cuentan.
La dirección viaja hasheada en `rate_limits`.

## Los guardias

Lo que no se puede romper sin que algo avise:

- `scripts/verify-scheduling.mjs` — RLS, únicos, la RPC y la purga, contra la base.
- `scripts/verify-booking-concurrency.mjs` — diez pedidos a la vez, una reunión.
- `lib/scheduling/booking-status-parity.test.ts` — los once estados del código y los del CHECK.
- `lib/embed/build.test.ts` — el script compilado está commiteado y no creció.
- `lib/flow-engine/registry/consistency.test.ts` — el editor, el simulador y el registro dicen lo mismo.
- `lib/vault-boundary.test.ts` — ningún componente de navegador llega a Vault.

## Áreas de sistema: Ventas, Servicio, Equipo y Otros (00240, 16/10/2026)

Equipo (tipos: Reunión interna, Uno a uno, Entrevista) y Otros (General) se suman a Ventas y Servicio. Las entrevistas
de candidatos son un tipo del área **Equipo**. Se precargan en los workspaces nuevos y se agregan a los existentes con
`seed_booking_categories_for_workspace`: idempotente, respeta un área con el mismo nombre que el negocio ya tuviera y
no cambia ninguna reunión ni el `category_snapshot` ya congelado. Se renombran pero no se archivan.

## La tarjeta al compartir el link (6/11/2026)

Al pegar el link de un evento en WhatsApp o una red se ve `<evento> · <anfitrión>`, la descripción en texto plano (o «30 min con Ana. Elegí un horario.») y una imagen generada con la marca del negocio. No hay nada que configurar: sale del logo, el nombre y el color de Ajustes → General → Marca. Las reuniones ya agendadas (`/calendario/agenda/<uid>`) no tienen tarjeta.

- **Las piezas:** `lib/og/text.ts` (textos, puro), `lib/og/logo.ts` (el logo a PNG con `sharp` y el fondo donde se lee), `lib/og/image.tsx` (el dibujo), `lib/og/share.ts` (las etiquetas y la respuesta de la imagen) y `lib/scheduling/share-preview.ts`.
- **La imagen** es `<link>/preview.png`, con tope de 120 pedidos por minuto y por IP. Pesa unos 20 KB y se cachea un día. Su URL lleva `?v=`, así que un cambio de marca genera una imagen nueva para los links que se compartan después.
- **Los links ya compartidos pueden seguir con la tarjeta vieja**: WhatsApp y Meta la guardan un tiempo, y eso no se controla desde acá. En Meta se puede forzar con su herramienta Sharing Debugger.
- **Cada app decide cómo la muestra.** WhatsApp puede usar una miniatura cuadrada, por eso logo y título van centrados, y al mandar desde la bandeja el mensaje sale por Evolution, que puede comportarse distinto.
- **Dos condiciones para que un lector vea las etiquetas:** `htmlLimitedBots: /.*/` en `next.config.ts` (las pone en el `<head>` para todos) y el grupo de `lib/og/robots.ts` en `robots.txt`.

## Atribución de una reunión (6/11/2026)

La lista suma columnas de UTM y de campaña, conjunto y anuncio de Meta, con un menú «Columnas» que recuerda lo elegido. El panel muestra toda la atribución, la URL de entrada y el vínculo con Meta, que se puede corregir ahí mismo. Kanban y calendario no cambian. Reglas en [atribucion.md](atribucion.md), «Vínculo con Meta: siempre por id».

## Eventos rotatorios (00557, 7/12/2026)

Un evento **rotatorio** es del NEGOCIO, no de una persona: reparte cada reserva entre varias personas del equipo. Requerimientos completos: «Requerimientos · Eventos rotatorios (SSA)» (artifact de claude.ai, 6/12/2026).

**Qué se guarda (sin tablas nuevas).**

- `event_types.owner_user_id` vacío y `scheduling_type = 'round_robin'`. La base lo exige junto (CHECK `event_types_owner_by_type`): un individual siempre tiene dueño; un rotatorio no tiene dueño, ni horario, ni calendarios propios (cada participante usa los suyos).
- `event_types.round_robin` (jsonb): reglas y participantes. La forma la valida `public.round_robin_settings_problems` (gemela de `lib/scheduling/round-robin/settings.ts`). Solo cambia por `set_round_robin_settings` y `set_round_robin_participant` (RR001); el tipo de un evento no cambia (RR007).
- `workspaces.scheduling_username`: el usuario del link del negocio, `/calendario/<usuario del negocio>/<evento>`. Comparte espacio con los usuarios de las personas: ninguno puede repetir al otro (SU001, en los dos lados).
- El motivo de cada asignación va en `bookings.metadata.round_robin` (`how`, `rule`, `count`, `priority`; nunca nombres). El conteo sale de las reuniones del evento.

**Cómo se elige a la persona.**

1. Quién puede: participante activo, miembro, con agenda activa y, si el evento usa Google Meet, con Google para crearlo (`loadCandidates`, `lib/scheduling/round-robin/engine.ts`).
2. Los horarios de cada persona salen del MISMO motor que un evento individual (`buildSlotsInput` + `availableSlots`), con sus topes propios contados sobre SUS reuniones del evento (`countHostUserId`). `getPublicSlots` sigue siendo la única puerta.
3. A quién le toca lo decide `roundRobinOrder` (`pick.ts`), gemela de `private.round_robin_order`, con los mismos casos (`pick.cases.json`). «Por igual»: en turno quien no queda con más de la ventaja máxima sobre quien menos tiene **entre quienes tienen horarios en los próximos 7 días**; gana quien menos lleva, después la prioridad, después quien lleva más tiempo sin recibir, después el orden de la lista. «Por prioridad»: la prioridad más alta libre, sin tope.
4. Al reservar, el servidor vuelve a mirar Google sin caché y llama a `book_round_robin`, que bloquea el evento, vuelve a contar, elige y crea la reunión con `create_booking` **sin modificarla**. Si a la elegida se le ocupó el horario, pasa a la siguiente.

**Reagendar (RR-07).** Lo hace el lead: con «misma persona», sigue con ella; si no tiene horarios en 7 días o ya no participa, se reparte de nuevo. Con «volver a repartir», se elige como si fuera nueva. Si cambia de persona es la MISMA fila (`rescheduleBooking` con `host_user_id` nuevo) y el job de Google es `rehost`. Cuando reagenda el equipo, la persona no cambia.

**Quién edita.** `scheduling.team_events` (Owner y Admin la tienen; el Member no). Lo mismo en las políticas de `event_types`. Un participante sin la clave ve la sección «Reparto» en solo lectura. La regla vive en `lib/scheduling/event-access.ts` (`canEditEvent`).

**Pantallas.** Agenda → Configuración → Eventos: grupo «Del negocio» y «Nuevo evento» → Rotatorio. Editor: sección «Reparto» (próxima reserva, participantes con guardado automático, reglas). Ajustes de la Agenda: «Usuario de agenda del negocio». Agenda: columna «Por qué le tocó» (oculta por defecto) y la línea bajo «Anfitrión» del panel. «Agendar a mano»: decide el reparto o se elige a mano quién atiende (con permiso).

**Verificación.** `node scripts/verify-round-robin.mjs` (gemelas SQL = TS, restricciones, permisos por rol, 10 reservas a la vez, 5 y 5, la huella de `create_booking`). Pruebas de punta a punta en memoria: `lib/scheduling/round-robin/round-robin.flow.test.ts`.
