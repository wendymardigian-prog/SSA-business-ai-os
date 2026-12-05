# Grabaciones de llamadas (Fathom + analizador de llamadas con IA)

En el menú se llama **Grabaciones** y en la barra de arriba **Grabaciones de
llamadas** (desde el 6/11/2026). Por dentro sigue siendo `calls` y la dirección
sigue siendo `/dashboard/llamadas`.

Cada persona con `calls.view` conecta su Fathom y todo lo que esa cuenta ve entra solo: se vincula
al contacto y a la agenda, se clasifican, se analizan con la metodología del
negocio (el SPSP), se pueden corregir sin perder lo que dijo la IA, y lo
aprendido vuelve al negocio (dashboard, memoria del contacto, ideas de
Contenido, base de Conocimiento y automatizaciones).

Plano: [requerimientos-llamadas.md](requerimientos-llamadas.md). Avance:
[PROGRESS-llamadas.md](PROGRESS-llamadas.md). Decisiones y pendientes:
[PENDIENTE-llamadas.md](PENDIENTE-llamadas.md).

## Las tres etapas del módulo

| Bloque | Qué hace | Dónde vive |
|---|---|---|
| **L1** Conexión, ingesta y vinculación | Conectar Fathom por persona, traer las llamadas cada 10 minutos, vincular contacto y agenda, lista y ficha, importar a mano | `lib/fathom/*`, `lib/calls/{linking,list,detail,…}.ts`, `/dashboard/llamadas` |
| **L2** Clasificación y análisis | Tipo de llamada (reglas + IA), análisis con salida estructurada, puntajes por código, corregir (a mano y con IA), regenerar, probar el borrador, propuestas, objeciones | `lib/calls/{classify,analyze,correction,…}.ts`, tareas de IA en Agentes IA |
| **L3** Uso de lo analizado | Resumen, próximos pasos e ideas de contenido, memoria del contacto, Conocimiento, triggers de flujos, dashboard, llamadas en la ficha del contacto y de la agenda | `lib/calls/{summary,memory,…}.ts`, `lib/dashboards/calls.ts` |

## Datos

Una sola tabla nueva: **`calls`**. Todo lo demás son columnas y funciones.

- `calls` (00145): la llamada, su transcripción, el vínculo (`contact_id`,
  `booking_id`, `link_method`), el área y el tipo con quién los decidió (`classification_source`:
  `human` | `booking` | `rule` | `connection` | `ai`, más `classification_rule` y
  `classification_confidence`, 00307), el estado del análisis (`analysis_status`), las dos
  copias del análisis, los puntajes, la rúbrica con la que se analizó
  (`rubric_snapshot`), el resumen y su estado, la memoria, las ideas y las
  objeciones del closer.
- **Dos copias del análisis.** `analysis_ai` es lo que dijo la IA y NO cambia
  salvo con una corrida nueva (un `analysis_run_id` distinto: lo exige el
  trigger `calls_protect_analysis_ai`). `analysis` es lo que se muestra y se
  corrige. Una corrección recalcula los puntajes con `rubric_snapshot`, no con
  la rúbrica vigente.
- Quién la ve (`can_see_call`): Owner y Admin, quien la grabó, quien ve su
  contacto, y un rol con `calls.view` de alcance `all` o, con el alcance `areas`,
  de una de sus áreas (ver "Alcance por área"). Los usuarios solo leen; escribe el servidor.
- `oauth_connections` suma `fathom` y las columnas de sincronización
  (`last_synced_at`, `sync_watermark`, `sync_cursor`, `sync_last_error`) y el
  candado del refresh token (`claim_oauth_refresh`, `release_oauth_refresh`: el
  refresh token de Fathom es de UN SOLO USO).
- `workspace_members` suma `closer_emails` (otros correos de la persona). Desde
  el 5/12/2026 ya no se cargan en pantalla; los que estaban se siguen usando para
  saber quién del equipo grabó cada reunión.
- `oauth_connections.history_import` y `calls.imported_from_history` (00297): ver
  "Importar el historial".
- `audit_log` suma `actor_type` y `actor_label` (00144): quién hizo cada cosa,
  incluidos los procesos del sistema ("Análisis automático", "Fathom").
  `<Historial/>` (`components/historial/`) lo muestra y lo usan otros módulos.
- `content_ideas.source = 'call'` y `content_ideas.call_id` (00149).
- `triggers.type` suma `call_analyzed` y `call_linked` (00149).

Migraciones: **00144 a 00149**. Cada una tiene en su cabecera cómo volver atrás.

## Permisos

`calls.view`, `calls.edit` y `calls.configure`, más el alcance `calls`
(`own` | `all`). El Member de sistema tiene `calls.view` con alcance `own`.

- **Ver**: la lista, la ficha, el dashboard y la sección del contacto, según el
  alcance. También conectar el propio Fathom, elegir qué entra e importar su
  historial. Desconectarse lo puede cualquier miembro, también si perdió el permiso.
- **Editar**: cambiar el área y el tipo, marcar "no se presentó", vincular, analizar, corregir, regenerar, resumir,
  mandar a Conocimiento, importar.
- **Configurar**: reglas, rúbrica, categorías y contexto del negocio de
  las dos tareas con configuración propia.
- Mandar a Conocimiento pide además `knowledge.edit`.
- El closer de una llamada (quien la grabó) puede objetar su análisis sin
  necesitar `calls.edit`.

## La ingesta (L1)

- El cron SQL `fathom-sync` (`private.enqueue_fathom_sync()`, 00146) encola un
  job `fathom_sync` por conexión activa, cada 10 minutos. NO toca
  `private.call_app_cron`.
- La ingesta es paginada (cursor), con solape de 2 horas sobre la marca de agua,
  un presupuesto de 9 pedidos por corrida y reencola a +70 s. Un 429 respeta el
  `Retry-After`; un 429 o un 5xx NUNCA marcan la conexión como `error`.
- El job no lanza por un problema de Fathom (la cola reintentaría a los 10 s
  encima de la espera propia).
- Un `analyzing` de más de 15 minutos vuelve a `pending` (lo barre el mismo
  cron).
- Detalle y límites no verificados (el endpoint de la transcripción,
  `recorded_by[]` con OAuth): ver PENDIENTE-llamadas.

### Qué entra

Entra **todo lo que ve la conexión** (5/12/2026): lo que grabó la persona, lo que le
compartieron y, con plan de equipo en Fathom, lo que grabaron sus compañeros. No se
pide `recorded_by[]` ni se le pide a nadie que cargue con qué correo graba: antes, si
el correo de Fathom no era el del sistema y nadie lo cargaba, no entraba nada.
Las reglas de la conexión (abajo) siguen filtrando. Si su rol pierde `calls.view`, la
consulta se saltea y vuelve a andar si lo recupera.

**A nombre de quién queda** (`attributeRecorder`, `lib/fathom/recorder-emails.ts`): de la
persona del equipo cuyo correo (el de su cuenta del sistema o uno de `closer_emails`)
coincide con el de quien grabó; si no coincide ninguno, de quien conectó. Así, si dos
conexiones ven la misma reunión, queda a nombre de la misma persona gane la que gane
(una reunión es una sola fila por `external_id`).

`/users/me` **no está en la documentación de Fathom** y Fathom no dice de quién es la
cuenta conectada: un compañero que graba con un correo distinto al de su ingreso queda
como «quien conectó». Lo que no entró antes del cambio se trae con Importar historial.

## Qué importa cada conexión (00304, 6/11/2026)

Cada persona elige en **Mi Fathom** qué entra de lo que graba (`oauth_connections.fathom_settings`, reglas puras en `lib/fathom/settings.ts`). Sin configurar es automático y sin área: una conexión vieja no cambia.

- **Automático:** entra todo, cada 10 minutos.
- **Con reglas:** el nombre contiene o no contiene, duración mínima y con alguien de afuera del equipo. **Lo que no cumple no se guarda**, y se mira en `ingestItems` ANTES de pedir la transcripción, para no gastar ese pedido. Un dato que falta no cumple una condición. La marca de agua avanza igual: lo filtrado se recupera con Importar, si después se cambian las reglas.
- **Manual:** la consulta de cada 10 minutos no hace nada, ni pide un token. Las llamadas entran con Importar, que en este modo llega hasta ahora mismo.
- **Al salir de manual** se guarda `auto_since`: la consulta arranca en ese momento y lo anterior se trae con Importar, para no disparar flujos de golpe. Importar llega justo hasta ahí.
- **Área por defecto:** es el paso `connection` de la clasificación. Decide si la reunión vinculada o una regla no lo hicieron, y la IA solo puede completar el tipo dentro de esa área. Un área archivada no decide.
- **Conectar desde un módulo:** `/dashboard/llamadas/mi-fathom?area=<id>`. El área viaja en la vuelta firmada del OAuth y al conectar queda como la de la conexión (`applyConnectArea`), sin pisar una ya elegida. Con la conexión hecha, queda elegida en el formulario y se guarda con el botón.
- **Quién configura:** la propia persona, con `calls.view`. Quien tiene `calls.configure` ve y cambia las de los demás («Conexiones del equipo», en Mi Fathom), porque alguien podría dejar sus llamadas afuera pasando a manual. Todo queda en `audit_log`, con `on_behalf_of` si lo cambió otra persona. Escribe solo el servidor.

**Falta la prueba real con Fathom:** las reglas se apoyan en lo que devuelve la API (`calendar_invitees`, `is_external`, las horas de grabación). Está probado con respuestas simuladas.

## Importar el historial

Al conectar solo entran los últimos 14 días. Lo anterior se trae desde **Mi Fathom →
Importar historial**: todo, o desde una fecha. Un clic alcanza.

- Corre en la cola, por partes (`fathom_history_import`, `lib/fathom/history-import.ts`;
  las reglas son puras, en `history-state.ts`). Cada transcripción es un pedido aparte:
  9 pedidos por vuelta cada 70 s, unas 400 llamadas por hora como máximo.
- **Llega hasta la marca de agua** (`historyUpperBound`), salvo en manual, que llega hasta ahora, y al salir de manual, que llega hasta `auto_since`. Lo posterior lo cubre la
  consulta de cada 10 minutos: si no, una llamada nueva quedaría marcada como historia y
  no dispararía sus automatizaciones.
- **Lo importado es historia** (`calls.imported_from_history`): `emitCallEvent` no emite
  nada, ni aunque alguien la vincule o la analice después, y no se analiza sola (se
  analiza con el botón). Se vincula a contacto y agenda, y **aplica las reglas de la
  conexión**.
- **«Clasificar con IA» está apagado por defecto**, porque cuesta por llamada (`classify_ai`
  en el estado, `noAi` en el job). Sin eso siguen funcionando la reunión vinculada, las
  reglas y el área por defecto, y el resto queda por revisar con el motivo `imported_no_ai`.
  Cambiarle después la reunión tampoco gasta IA.
- Una corrida a la vez por conexión. El avance se guarda condicionado a `run_id` + `step`,
  así una vuelta vieja o repetida no avanza.
- No lanza por un fallo de Fathom: 429 y 5xx esperan 1, 5 y 15 minutos (o el `Retry-After`,
  si es mayor) y después queda incompleta con "Seguir desde donde quedó". Repetir no
  duplica: la llamada es única por `external_id`.

## Alcance por área (00301, 6/11/2026)

Un rol elige qué grabaciones ve en Ajustes → Roles: **«Solo los suyos»**, **«Los suyos + los de
ciertas áreas»** (con las áreas tildadas) o **«Todos»**. Se guarda en `permissions.scopes.calls`
y `permissions.call_areas`.

- **Con áreas ve:** las de esas áreas, las que grabó y las de los contactos que ve. Así un setter
  sigue viendo la llamada de su lead aunque sea de otra área.
- **Una grabación Sin clasificar no entra por el área**: podría ser de cualquiera. Queda para quien
  la grabó, quien ve su contacto y quien ve todas.
- **Sin ninguna área tildada**, ve lo mismo que «Solo los suyos». La pantalla lo avisa.
- **El Member de sistema no cambia**: sigue en «Solo los suyos». Owner y Admin ven todo.
- **Las reglas son gemelas** (`lib/auth/call-areas.ts` y `private.role_sees_call_area` /
  `private.call_areas_exceed`), con los casos de `lib/auth/call-areas.cases.json`.
- **No se da un área que no se tiene**, y no alcanza con mirar el alcance: agregarle un área a un rol
  que ya es por áreas no sube su alcance. Lo revisan `assertCanGrant` en el servidor y, en la base,
  la política al crear, el trigger al editar y `can_give_role` al invitar. Sacar áreas siempre se
  puede. Un área tiene que ser de ese negocio (`patchRole`).
- **`private.scope_rank` conoce `areas`**: antes, un valor desconocido valía lo más bajo y alguien con
  «las suyas» podía darlo.
- **Avisos:** una objeción le llega a quien edita todas o las de esa área (`membersWithPermission`
  con `areaId`).

## Área y tipo de una grabación (00300, 6/11/2026)

Agenda y grabaciones usan **la misma lista** de áreas y tipos (`booking_categories`,
se edita en Agenda → Configuración → Categorías, con `scheduling.manage_categories`).
Cada fila puede tener una descripción ("cuándo se usa") que lee la IA.

`calls` guarda `area_id`, `category_id` (el tipo o, si solo se sabe el área, el área),
`category_snapshot` (misma forma que `bookings.category_snapshot`), `classification_source`
(`human` | `booking` | `rule` | `connection` | `ai`) y `no_show`.

**Decide el primer paso que da un área** (`lib/calls/classify-cascade.ts`, puro):

1. Lo que eligió una persona. Nada lo pisa.
2. La reunión vinculada: su área y su tipo.
3. Una regla (nombre, correo, duración, personas, solo equipo). Apuntan a un id de la
   lista; una regla vieja con una clave ("equipo") se sigue entendiendo.
4. El área por defecto de la conexión (Mi Fathom, `fathom_settings`; ver más arriba).
5. La IA, solo entre las opciones activas. Una opción que no está en la lista no se acepta.
6. Si nada decide, **Sin clasificar**: la lista lo avisa arriba y tiene su filtro (`?area=sin`).

Si un paso solo da el área, los siguientes pueden completar el tipo **dentro de esa
área**, sin cambiarla: a la IA se le ofrecen solo los tipos de esa área. Un área sin
tipos ya está completa y no se le pregunta a la IA.

- **"No se presentó" es una marca (`no_show`), no un tipo**: una llamada de ventas sigue
  siendo de ventas. Evita el análisis y el resumen.
- **Cambia la reunión → se vuelve a clasificar** (`lib/calls/reclassify.ts`, nunca lanza):
  al vincular, al desvincular y cuando la reunión cambia de área o tipo. Lo elegido a mano
  no se toca. Una grabación ya analizada conserva su análisis y la ficha avisa que se puede
  regenerar (`analyzed_category_id` distinto de `category_id`). Sin reunión ni regla, y sin
  analizar, vuelve a la cola de clasificación.
- **La clave vieja de tipo ya no se guarda (00308): se deriva** (`legacyCallTypeFor`, y
  `derivedCallType` en `lib/calls/legacy-type.ts` cuando hay que leer las áreas). De ella
  dependen qué no se resume, qué nunca va a Conocimiento (una reunión de equipo o sin nadie),
  la rúbrica de un análisis viejo y los filtros de los flujos viejos (`call_types`,
  `last_call_type:`). `derivedCallType` lanza si no puede leer las áreas: sin saber el área, una
  reunión de equipo podría pasar por otra cosa. Sale de `system_key`, una clave que no cambia
  al renombrar (`ventas`, `ventas.cierre`, `servicio`, `equipo`, `otros`...), nunca del
  nombre. Un tipo creado por el negocio toma el comportamiento de su área: uno nuevo de
  Ventas se trata como un cierre; Servicio, como `cliente`; Equipo, como `equipo`; el resto,
  como `otra`.
- **La IA ya no propone tipos nuevos**: los tipos se crean en una sola lista. Los tipos
  propios que tenía cada negocio pasaron a la lista, bajo Otros (migración 00300).
  `custom_types` se sigue leyendo solo para entender una regla vieja guardada con la clave de
  un tipo propio.

## Un analizador por tipo de reunión (00303, 6/11/2026)

Cada tipo de reunión se evalúa con lo suyo. **Sin analizador, ese tipo no se analiza ni gasta IA**, y la ficha dice «Falta configurar el analizador de este tipo». Se configura en Agentes IA → Análisis de llamadas → Configuración, con la lista por área y tipo y su estado (Sin configurar, Manual o Automático).

- **Cómo se busca:** el analizador del tipo; si no tiene, el de su área («Toda el área»); si tampoco, ninguno (`resolveProfile`, `lib/calls/profiles.ts`). Una tabla, `call_analysis_profiles`, una fila viva por tipo o área. Escribe solo el servidor con `calls.configure` (`lib/actions/call-profiles.ts`); se archiva, no se borra.
- **Dos formatos, no uno libre.** Un formato libre rompería la ficha, el dashboard y los flujos. **Ventas**: puntaje de quien vende y del lead, resultado, objeciones y creencias. **General**: resumen, puntaje de quien atendió, alertas y próximos pasos, sin datos de venta (`generalAnalysisSchema`). Lo guardado lleva `analysis_shape`; lo viejo, sin la marca, es de ventas.
- **Cuándo corre:** `statusAfterClassification`, en este orden: poca confianza → Por revisar; no show → No aplica; sin analizador → No aplica (`no_profile`); sin transcripción → Por revisar; manual o importado → Pendiente; no cumple las reglas → Pendiente (`rules`); si no, se encola. **Lo importado del historial nunca corre solo.** Uno nuevo arranca en manual, y copiar de otro tipo no copia cuándo corre: una copia no empieza a gastar sola.
- **Cada analizador se usa entero.** `aplica_a` ya no filtra: `callType = null` en el armado del prompt, en el puntaje y al corregir una sección (`analysis_profile_id` lo decide). Lo analizado antes de esto conserva su snapshot y sigue filtrando como antes.
- **Instrucciones:** `ai_task_prompt_versions.variant` es el id del analizador y cada uno numera aparte. `variant` NULL son las generales de la tarea: **toda consulta de instrucciones generales lleva `.is("variant", null)`**, o tomaría las de un analizador. Sin versión activa, el formato de ventas usa las generales de la tarea y el general, `CALL_ANALYSIS_GENERAL_DEFAULT_INSTRUCTIONS`.
- **Lo que comparten todos** sigue en `workspaces.ai_background_settings.call_analysis`: el contexto del negocio y las categorías, así el dashboard puede comparar objeciones entre tipos. Los resultados de venta siguen fijos (`OUTCOME_CATEGORIES`): de ellos dependen los filtros de los flujos.
- **Configurar un analizador no gasta nada:** las grabaciones que esperaban pasan a Pendiente a mano (`no_profile` → `manual`), y la ficha ofrece Analizar.
- **Probar** (`testCallDraft`) corre lo que tiene el editor sobre grabaciones de ese tipo, aunque no estén analizadas. No escribe nada; cada una gasta un análisis, y por eso arranca con una sola elegida.
- **Dashboard:** los puntajes no se promedian entre tipos (`withoutMixedScores`). Sin un tipo elegido y con más de uno en el período, solo cantidades.
- **Lista:** «Analizar seleccionadas», hasta 20, en escritorio (`analyzeSelectedCalls`); salta lo analizado y lo que no tiene analizador, y dice cuántas saltó.

La migración es aditiva y va **antes** de desplegar: sin ella, nada se analiza (`loadCallProfiles` da la lista vacía). Un negocio que ya tenía configuración guardada arranca con un analizador de ventas por cada tipo que analizaba, con su rúbrica (solo los criterios de ese tipo), su modo y sus instrucciones.

## Clasificación y análisis (L2)

Tres tareas de IA en **Agentes IA** (`call_classification`, `call_analysis`,
`call_summary`). Las dos primeras tienen **configuración propia** en la pestaña
Configuración; todas tienen las mismas cinco pestañas que el resto de las tareas.

- **Dónde vive la configuración**: `workspaces.ai_background_settings`, claves
  `call_classification` y `call_analysis`, con su esquema Zod en
  `lib/calls/task-settings.ts`. Se escribe SOLO con la función de la base
  `set_ai_background_task_settings` (cambia UNA clave) a través de
  `saveCallTaskSettings`. Guardar una tarea en segundo plano no borra estas
  claves (`mergeBackgroundSettings`).
- **Clasificar**: ver "Área y tipo de una grabación" más abajo. Lo elegido por una
  persona NUNCA lo pisa una reunión, una regla ni la IA. Bajo el umbral de confianza
  queda "Por revisar".
- **Analizar**: una sola función (`runCallAnalysis`) para producción,
  "regenerar" y "probar el borrador". Salida estructurada (Zod), 32.000 tokens
  de salida. Los puntajes los calcula el código con la rúbrica; la IA no da
  totales. Las citas se verifican contra la transcripción.
- **Automático o a mano**: lo decide el analizador de cada tipo (ver "Un analizador por tipo de reunión"). Uno nuevo arranca en manual: el primer gasto lo decide una persona. Respeta el tope de gasto del workspace; si lo
  alcanzó, la llamada queda `pending` con motivo `budget` y se avisa a quienes
  tienen `calls.configure` una vez por día.
- **Corregir a mano / con IA / regenerar con motivo / probar el borrador /
  propuestas de categoría / objeción del closer**: ver los criterios de F23 a
  F28 del plano. Lo que escribe una persona como pedido viaja SIEMPRE como dato
  en el mensaje del usuario, nunca en el system prompt.
- **Reintentos de la IA**: los handlers no lanzan por un fallo del modelo;
  reagendan a 1, 5 y 15 minutos. Una key inválida (401/403/400) no se
  reintenta. Un intento que falla igual deja en `agent_runs` lo que se gastó
  (`usageOfFailure`): el proveedor lo cobra.
- **El modelo de cada tarea** (18/11/2026): sin elección, la clasificación usa
  el modelo más barato con precio cargado entre los proveedores conectados
  (`defaultModel: "cheapest"` en el catálogo; con Anthropic, Haiku) y el resto
  el del negocio. Su respuesta tiene tope de 1.500 tokens
  (`CLASSIFIER_MAX_TOKENS`; con 600 se cortaba). Con Anthropic la salida va por
  herramienta JSON (`STRUCTURED_OUTPUT_PROVIDER_OPTIONS`): el esquema del
  análisis tiene más de 24 campos opcionales y la salida nativa lo rechaza.
- **Ningún texto que va a un prompt se corta con `slice`**: `headText` /
  `tailText` (`lib/text/safe-slice.ts`) no parten un emoji; una mitad suelta deja
  el pedido con JSON inválido.
- El SPSP del negocio se carga como instrucciones y rúbrica del analizador de cada tipo de venta. No está en el repo.

## Lo que se hace con lo analizado (L3)

- **Resumen** (`call_summary`): resumen, próximos pasos, puntos clave,
  sentimiento y hasta cinco ideas de contenido. Solo con transcripción y tipo
  distinto de `equipo`, `no_show` y `clase`. Las **ideas** se crean solo la
  primera vez (`ideas_created_at`): resumir de nuevo no las duplica.
- **Memoria del contacto**: en la MISMA corrida del resumen, la memoria previa
  entra y sale la integrada. La escritura es condicional
  (`ai_summary_updated_at IS NOT DISTINCT FROM <lo leído>`): si el cierre de una
  conversación escribió en el medio, se relee y se integra otra vez (una vez);
  si vuelve a chocar, `memory_status = 'conflict'` y una persona reintenta con
  "Resumir". Queda en el historial del contacto ("Resumen de llamada").
- **Conocimiento** (`call_index_knowledge`): la transcripción por turnos, con el
  hablante y el minuto, como documento **interno** (`internal_only = true`,
  etiqueta `llamadas`). Entra cualquier tipo salvo una reunión de equipo o una a
  la que nadie vino (`NOT_KNOWLEDGE_TYPES`). Mandarla dos veces deja UN documento.
- **Triggers de flujos**: `call_analyzed` (una llamada CON contacto queda
  analizada: análisis nuevo o regenerado, no una corrección) y `call_linked` (se
  vincula un contacto a una llamada). Filtros y variables `{{call.*}}` en
  [flow-registry.md](flow-registry.md). Una llamada sin contacto no emite nada.
- **Dashboard** (`/dashboard/dashboards/llamadas`): promedio por criterio, foco
  de cada closer, objeciones y cuántas terminaron en venta, calificación ×
  resultado y evolución por semana. Lee con el cliente del usuario: la RLS decide
  qué números ve cada quien.
- **Ficha del contacto y detalle de la agenda**: sus llamadas, con link a la
  ficha; "Ver todas" lleva a la lista filtrada por ese contacto.

## Reuniones de servicio y propuestas (Servicios A4, noviembre 2026)

- **Unidas al servicio**: `calls.service_id` + `service_link` (`auto`, `booking`, `manual`, `review`). Lo decide la base
  al guardar o clasificar la grabación (`svc_call_link_apply`, gemela `callLinkPlan`); con dudas queda «Por revisar».
  Grabaciones suma la columna y el filtro «Servicio» (solo con el módulo prendido; la columna se puede ocultar) y la
  franja «N por revisar».
- **Cargar a mano** una reunión sin análisis (`summary.manual`: resumen, próximos pasos y notas): el resumen automático
  no la pisa. Desde cada próximo paso, «+ Tarea» (`source = 'call'`, con la reunión, el contacto y el servicio).
- **Restar puntos** en la rúbrica de cierre: un criterio con «Resta si pasa» descuenta su peso, con piso 0, solo con una
  cita verificada (`closerScoreWithPenalties`). Los casos de siempre dan igual.
- **Propuestas de acción** (analizador de formato general, «Proponer acciones»): tareas, un mensaje al cliente, completar
  un paso o avisar al equipo. **Nada sale solo**: alguien aprueba, edita o descarta (`resolveCallProposal`, reclamo
  `call_proposal_claim` para que dos personas no aprueben lo mismo). El mensaje aprobado sale en el momento por el
  envío de siempre de la bandeja; si falla, se reintenta el mismo mensaje. Con menos de 600 caracteres de
  transcripción no se propone nada. El menú muestra cuántas hay por aprobar.
- **Actividad**: la pestaña Actividad del detalle junta los comentarios del equipo (con @menciones) y lo que pasó con la
  reunión.

## Lo que no se puede romper

- **`audit_log_select` no se reescribe.** El acceso al historial de las llamadas
  es una política ADICIONAL (`audit_log_select_calls`, 00147): las políticas de
  SELECT se suman. Convención para los módulos que sigan:
  `audit_log_select_<módulo>`. `scripts/verify-audit-visibility.mjs` compara la
  visibilidad completa antes y después de tocar políticas.
- **`private.call_app_cron` no se toca.** Los crons de este módulo son de SQL
  directo (`enqueue_fathom_sync`).
- **`readSecret` solo con el cliente de servicio** (00143); la app de Fathom
  (Client ID y Secret) y los tokens viven en Vault, nunca en el `.env`.
- **Nunca se confía en el horario ni en el id del cliente**: el workspace sale
  siempre de la sesión.
- **Los jobs de Llamadas no lanzan por un fallo de un proveedor externo**; se
  reagendan solos o dejan la llamada en un estado que una persona ve.
- **Una cita de la IA que no está en la transcripción no cuenta**, y una
  corrección con IA que la usa se descarta.
- **Los puntajes salen del código**, nunca del modelo.

## Verificación

```
node scripts/verify-calls.mjs --despues-de-00300 --despues-de-00301 --despues-de-00303 --despues-de-00304  # RLS, únicos, trigger de analysis_ai, candado, cron, configuración, claim, L3
node scripts/verify-audit-visibility.mjs --despues-de-00147
```

Valen las mismas reglas que los demás `verify-*`: crean y limpian lo suyo
(prefijo `zz-test-`) y no se corren dos a la vez. Ninguno llama a Fathom ni a un
proveedor de IA; los tests de Vitest usan dobles (`generate`, `fetchImpl`).


## Panel, selección múltiple y analizadores por área (25/11/2026, traído de RER)

Qué cambia en la pantalla de Grabaciones:

- **Panel instantáneo.** Tocar una fila abre la ficha en un panel al costado de la lista, sin recargar. El detalle se pide aparte (`loadCallPanel`, `lib/actions/calls-panel.ts`) y la URL (`?llamada=`, `?tab=`) se cambia con la API del navegador, igual que la Agenda. El armado de la ficha vive en un solo lugar, `loadCallDetail` (`lib/calls/load-detail.ts`), y lo usan la página `/dashboard/llamadas/<id>` (sigue andando) y el panel. Cerrar con la X, Esc o un clic afuera; flechas a la grabación anterior y la siguiente de la página.
- **Lista.** Columna «Participantes» (host con aro del color de marca, invitados con foto o iniciales y «+N»; reglas puras en `lib/calls/participants.ts`), «Sin vincular» en rojo, título sin el «| marca» repetido (`cleanCallTitle`, la marca sale de `resolveBrand`) y el tipo se cambia desde la fila con un lápiz (`calls.edit`). Filtro **«Reuniones internas»** (`?internas=ocultar|solo`): las internas son las del área Equipo (por su clave fija `equipo`, en la consulta).
- **Selección múltiple con barra roja** (`components/calls/calls-bulk-bar.tsx`): **Cambiar tipo** (hasta 30, `changeCallTypeMany`), **Volver a clasificar** (hasta 30, `reclassifyCalls`: primero las reglas sin IA y la IA solo si ninguna decide; no toca lo elegido a mano, lo analizado ni lo que está en curso, `reclassifyDecision`; a pedido de una persona la IA también se usa en lo importado del historial), **Analizar con IA** (hasta 20, una cada 30 s, `classifyAndAnalyzeCalls`: si falta el tipo o está por revisar, una ventanita lo pide antes; respeta «sin analizador no se gasta IA» y lo importado) y **Eliminar**.
- **Confirmar el mismo tipo que puso la IA en una grabación «por revisar» la saca de la revisión** (queda elegido por una persona). Antes salía sin cambiar el estado.
- **El corte de no-show por defecto baja a 5 minutos** (`DEFAULT_RULES`); un negocio con reglas guardadas no cambia.

### Un analizador por área (migración 00536)

Dos agentes declarados, uno por negocio y **apagados al nacer**: «Analizador de reuniones de Ventas» (`type = sales_analyzer`) y «de Servicio» (`service_analyzer`). Cada uno aporta su **modelo** al análisis de las grabaciones de SU área (`withAreaAnalyzerModel`, `lib/ai-tasks/area-analyzer-models.ts`; `lib/calls/area-analyzers.ts` dice qué agente es de qué área por la clave fija `ventas` / `servicio`). Encendido y con modelo, ese modelo se usa y, si su proveedor ya no está conectado, falla con un mensaje claro (nunca cambia de modelo en silencio, como `resolveTaskModel`). Apagado, sin modelo o de otra área: el modelo de la tarea «Análisis de llamadas», igual que antes.

- **Las instrucciones, la rúbrica y el modo de cada tipo se editan en la página del agente** (sección «Analizadores por tipo de reunión»: `ProfileList` filtrada por su área). Siguen siendo `call_analysis_profiles` (00303): no se duplicó nada. El historial de versiones de las instrucciones de un analizador muestra **quién la guardó y su nota**.
- **El respaldo del agente (`fallback_*`) todavía no se usa**: las tareas de IA de SSA no tienen un motor de respaldo. Se guarda el campo y queda para cuando llegue.
- **Quién los crea:** `ensure_area_analyzer_agents` (solo `service_role`, candado por negocio, idempotente, nunca pisa un agente ni resucita uno borrado) la llama `ensureAreaAnalyzerAgents` al abrir Agentes IA o Grabaciones con `agents.edit`. Nunca lanza.
- **Botón «Agentes IA» en Grabaciones** (con `calls.configure` o `agents.view`, `lib/calls/ai-agents.ts`): el clasificador (si usa IA y cuántas reglas), los dos analizadores (cuántos tipos corren solos o a mano), el contexto común del análisis y el resumen, cada uno con su enlace para editar. Reemplaza al engranaje que solo tenía dos enlaces.

La 00536 es aditiva (un índice único parcial y una función): **va ANTES de desplegar el código**. **Aplicada y registrada** el 25/11/2026 UTC (versión `20261125201211`). Sin ella, la pantalla funciona igual, pero los dos agentes no se crean (el error se anota y no se muestra).
