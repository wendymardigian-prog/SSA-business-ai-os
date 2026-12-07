# Registro de nodos, triggers y condiciones

El motor de flows no sabe qué tipos de nodo existen. Le pregunta al registro y
ejecuta lo que le devuelve. Sumar un tipo nuevo es escribir un archivo y
registrarlo: `engine.ts` no se toca.

Esto existe para que las etapas siguientes (contenido, ventas, agendamiento,
tareas) puedan sumar lo suyo sin abrir el core.

## Por qué

Antes había un `switch` de dieciocho casos dentro del motor, otro en el
simulador, y cinco listas de tipos repartidas por la UI. Se desincronizaron sin
que nada avisara: el panel guardaba los once nodos de acción como
`type: "action"` con el tipo real en `data.actionType`, el motor no entendía esa
forma y los tiraba por el `default` del switch. Add Tag, Set Field, Human
Takeover y compañía pasaban el panel de Test y en producción no hacían nada.

## Dónde está

```
lib/flow-engine/registry/
├── types.ts       # los contratos (NodeDefinition, TriggerDefinition, ...)
├── registry.ts    # el registro y las funciones de consulta
├── nodes.ts       # alta de los tipos de nodo
├── triggers.ts    # alta de los tipos de trigger
├── conditions.ts  # alta de operadores y campos del nodo Condition
└── index.ts       # importar esto da de alta todo
```

Cada nodo vive en `lib/flow-engine/nodes/<nombre>.ts` y exporta su definición.

## Agregar un nodo

1. Creá `lib/flow-engine/nodes/mi-nodo.ts`:

```ts
import type { NodeDefinition, NodeExecutionArgs } from "../registry/types";

export const miNodo: NodeDefinition<MiNodoData> = {
  type: "miNodo",
  label: "Mi nodo",
  // Solo si el canvas lo guarda con otro `type` (los de acción lo hacen):
  aliases: [{ nodeType: "action", actionType: "miNodo" }],
  // Solo si escribe en context.variables y tienen que sobrevivir a una pausa:
  persistsVariables: true,
  async execute({ supabase, data, context, sessionId, runtime }) {
    // "pause" corta el recorrido, "handle:x" sigue por esa salida,
    // no devolver nada sigue por la única salida.
  },
};
```

2. Registralo en `registry/nodes.ts`.
3. Si va en el panel visual, sumalo a `components/flow-builder/node-palette.tsx`.
   El test de consistencia falla si el panel ofrece algo que el registro no
   conoce, así que no se puede olvidar.

**Nunca importes `engine.ts` desde un nodo.** Si necesitás arrancar otro flow,
usá `runtime.executeFlow` — está para eso, y evita el ciclo de imports.

## Agregar un trigger

En `registry/triggers.ts`:

```ts
registerTrigger({
  type: "mi_trigger",
  label: "Mi trigger",
  scope: "message",   // message | comment | event | scheduled
  priority: 50,       // mayor gana; la escala deja huecos a propósito
  matches: (args) => args.text.includes("algo"),
});
```

Si el tipo se guarda en la tabla `triggers`, hay que sumarlo también al CHECK de
`triggers.type` con una migración (el patrón está en `00016`, que hizo lo mismo
con `channels.platform`).

Los triggers de scope `event` o `scheduled` no usan `matches` —los dispara un
cron o un evento del CRM— pero se registran igual para que el editor los ofrezca
y para que la prioridad valga.

## Agregar una condición

En `registry/conditions.ts`. Un **operador** compara dos valores:

```ts
registerConditionOperator({
  operator: "starts_with",
  label: "empieza con",
  evaluate: (actual, expected) => actual?.startsWith(expected) ?? false,
});
```

Un **campo** dice de dónde sale el valor a comparar. Los que llevan `:` reciben
lo que viene después como `argument`:

```ts
registerConditionField({
  prefix: "secuencia:",
  label: "Está en la secuencia",
  resolve: async ({ supabase, argument, context }) => {
    // "secuencia:abc-123" llega acá con argument = "abc-123"
  },
});
```

Un campo sin resolver registrado se trata como campo personalizado del contacto,
que es el caso por defecto.

## Lo que viene en la Fase 3

`TriggerDefinition` tiene un campo `guard` opcional que hoy no usa nadie. Se
evalúa después del match y antes de disparar, y está puesto para las condiciones
de arranque del agente de IA: "ejecutar solo si el agente está apagado en esta
conversación", apoyado en `conversations.is_automation_paused`.

Del mismo modo, las acciones "pausar agente" y "reanudar agente" entran como dos
nodos más sobre esa misma columna. Nada de eso requiere tocar el motor ni
cambiar estos contratos.

## Etapa 4: los triggers y nodos de agenda

Nueve tipos de trigger (`lib/flow-engine/registry/booking-triggers.ts`) y tres
nodos (`send_email`, `cancel_booking`, `set_booking_status`). Tres cosas que
conviene saber antes de sumar algo:

- **El enrutado lo decide el registro.** Un trigger declara qué eventos de
  `automation_events` atiende (`eventTypes`), cómo se filtra (`eventMatches`) y
  cuál es su clave de idempotencia (`dedupeKeyFor`). El cron
  (`app/api/cron/automation-events`) ya no mapea a mano: sumar un tipo es
  declararlo y agregarlo al CHECK con una migración. Un tipo que nombra el
  evento le gana al comodín `crm_event`, que declara `"*"`.

- **Los triggers que no son de mensaje ahora SÍ se guardan.** Hasta la Etapa 4,
  `buildDesiredTriggers` descartaba todo lo que no fuera palabra clave o botón:
  `new_contact`, `crm_event`, `inactivity` y `email_received` se podían elegir
  en el canvas y al publicar no se escribía ninguna fila. Ahora la lista sale
  del registro (todo lo que tenga alcance `event` o `scheduled`).

- **Un flow puede correr sin canal.** `flow_sessions.channel_id` admite null
  desde la migración 00100. Un lead que agenda desde la página pública no tiene
  conversación: antes el insert de la sesión fallaba en silencio y el flujo no
  arrancaba. Los nodos que envían por un canal se saltean con motivo;
  `send_email` no lo necesita.

## Llamadas: los triggers `call_analyzed` y `call_linked`

Dos tipos de trigger (`lib/flow-engine/registry/call-triggers.ts`), tres campos
de condición (`call-conditions.ts`) y las variables `{{call.*}}`. Las reglas
puras viven en `lib/calls/automation/triggers.ts`; el registro solo declara.

| Trigger | Cuándo | Filtros (`triggers.config`) |
|---|---|---|
| `call_analyzed` | Una llamada **con contacto** queda analizada (análisis nuevo o regenerado; una corrección a mano NO lo dispara) | `area_ids[]`, `category_ids[]`, `call_types[]` (viejo), `outcomes[]`, `closer_ids[]`, `closer_score_min/max`, `lead_score_min/max`, `qualifications[]` |
| `call_linked` | Se vincula un contacto a una llamada (automático, importada con contacto o a mano) | `area_ids[]`, `category_ids[]`, `call_types[]` (viejo), `closer_ids[]` |

- **El panel filtra por área y tipo de la agenda** (`components/calls/call-category-filter.tsx`).
  `call_types` ya no se ofrece, pero un flujo que lo tiene lo sigue respetando y el panel
  deja sacarlo.
- **Vacío significa "cualquiera"**, nunca "ninguno". Con un límite de puntaje, una
  llamada sin puntaje no entra (no se adivina).
- **El evento** va a `automation_events` con `contact_id` y el payload
  `{ call_id, call_type, area_id, category_id, outcome, closer_score, lead_score, lead_qualification,
  closer_id, booking_id, analysis_run_id }` (`lib/calls/automation/emit.ts`).
  Emitir NUNCA lanza. **Una llamada sin contacto no emite nada**: cuando después
  se vincula, emite `call_linked`.
- **Idempotencia** (`dedupeKeyFor`, `trigger_fires`): `call:<callId>:<tipo>:<corrida
  o contacto>`. Un análisis regenerado tiene otra corrida y vuelve a disparar; el
  mismo evento procesado dos veces dispara una vez.
- **Condiciones** (todas sobre la última llamada ANALIZADA del contacto; sin
  ninguna devuelven vacío): `last_call_outcome:`, `last_call_lead_score:`,
  `last_call_type:` (viejo), `last_call_area:` y `last_call_meeting_type:` (por el nombre
  del área y del tipo). Están en el catálogo de la UI (`condition-fields.ts`).
- **Variables** (`lib/calls/automation/context.ts`, todas texto; lo que falta
  queda vacío): `{{call.title}}`, `{{call.date}}`, `{{call.outcome}}`,
  `{{call.next_step}}`, `{{call.closer_name}}`, `{{call.closer_score}}`,
  `{{call.lead_score}}`.
- En el editor (`TriggerPanel`) se configuran tipos, resultados, calificación y
  rangos de puntaje. El filtro por closer (`closer_ids`) existe en el motor pero
  todavía no tiene selector en el panel.
- **Dónde se emite**: `call_analyzed` al terminar `runCallAnalysisJob`;
  `call_linked` en la ingesta (`onLinked`), al importar con contacto y al
  vincular a mano.

## Formularios: los triggers `form_submitted`, `survey_answered`, `contract_signed` y `form_abandoned`

`form_abandoned` viaja con `partial_id` (no `submission_id`) y lee la incompleta; sus variables son las mismas
(`form.*`, `answer.*`) más `partial.id`, `partial.last_question` y `partial.answered_count`, y `submission.url` lleva a
«Incompletas». Si la persona termina el formulario, las ejecuciones que esperaban se cancelan (`end_reason = form_completed`).

Tres tipos de trigger (`lib/flow-engine/registry/form-triggers.ts`), `scope: "event"`,
prioridad 45. Las reglas puras viven en `lib/forms/automation/triggers.ts` y la
validación de la configuración en `lib/forms/automation/trigger-config.ts`; el
registro solo declara.

| Trigger | Cuándo | Filtros (`triggers.config`) |
|---|---|---|
| `form_submitted` | Se envía un formulario **personalizado** y la respuesta tiene contacto | `form_ids[]`, `answer_conditions` |
| `survey_answered` | Se responde una **encuesta** y la respuesta tiene contacto | `form_ids[]`, `score {operator: lte\|gte\|eq, value}`, `nps_categories[]`, `survey_categories[]`, `answer_conditions` |
| `contract_signed` | Se firma un **contrato** (cuando la firma quedó guardada; no espera al PDF) | `form_ids[]` |
| `form_abandoned` | «Formulario sin terminar» (00541): alguien dejó un dato para identificarlo y no envió en el tiempo del formulario | `form_ids[]`, `answer_conditions` (sobre lo que completó) |

- **Un solo evento por respuesta**, según el tipo del formulario: así un mismo envío
  no dispara dos flujos. Los emite `submit_form_response` (00156; el de contrato lo
  emite la 00157 al registrar la firma).
- **Vacío significa "cualquiera"**, nunca "ninguno". **Una configuración rota no
  dispara para nadie** (al revés que un vacío): es más seguro que mandar a todos.
- **El evento** va a `automation_events` con `contact_id` y un payload de **solo
  escalares**: `{ submission_id, form_id, form_type, score?, nps_category? }`. Nunca
  lleva `booking_id` (el cron trata como "reserva" cualquier payload con `booking_id`
  y se saltearía la marca "no contactar") ni las respuestas: el trigger las lee de
  `form_submissions` para filtrar y para armar las variables.
- **Una respuesta sin contacto no emite nada** (`automation_events.contact_id` es
  obligatorio). Si después se vincula a mano desde su detalle, la casilla "Disparar
  ahora las automatizaciones" emite el mismo evento; tildarla dos veces dispara una
  sola vez porque la clave de idempotencia es la misma.
- **Idempotencia** (`dedupeKeyFor`, `trigger_fires`): `form:<tipo>:<respuesta>`.
- **Variables** (`lib/forms/automation/variables.ts`, todo texto; lo que falta queda
  vacío): `{{form.name}}`, `{{form.url}}`, `{{form.type}}`, `{{form.slug}}`,
  `{{form.category}}`, `{{answer.<clave>}}` (las múltiples, unidas por `, `; las claves
  con guion pasan a guion bajo; un archivo sale como su nombre), `{{submission.url}}`
  (pide sesión: sirve para avisos al equipo, no para el contacto), `{{submission.id}}`,
  `{{submission.created_at}}`, `{{submission.score}}`, `{{submission.nps_category}}`,
  `{{submission.contact_created}}`.
- **`{{form_link.<slug_con_guion_bajo>}}`** en cualquier email o mensaje: el link
  firmado para el contacto del flujo, con `service.id` y `sale.id` si el flujo los
  trae. Se resuelve en un segundo pase dentro de `resolveBankVariables` y **solo si el
  texto trae el token** (`lib/response-assets/bank-variables.ts`); si el formulario no
  existe o no está publicado, el token queda tal cual.
- En el editor (`TriggerPanel` → `FormTriggerPanel`) se eligen los formularios, el
  puntaje y las condiciones. Con varios formularios, las condiciones ofrecen solo los
  campos que tienen la misma clave y el mismo tipo en todos.
- Los flujos creados desde la pestaña **Automatizaciones** de un formulario llevan
  `flows.form_id` (00155) y se editan en el editor de pasos compartido
  (`components/automations/step-tree-editor.tsx`, que usa también la Agenda; el
  `linear-flow-editor.tsx` quedó como envoltorio). Cómo se arman con
  condiciones: [formularios.md](formularios.md) y la sección siguiente.

## Condiciones con caminos: el nodo `branch`

Un nodo del registro (`lib/flow-engine/nodes/branch.ts`, alta en `registry/nodes.ts`)
que reparte el flujo por **caminos distintos según un dato**. Se llama "Condiciones"
en la pantalla. **El motor no sabe de él**: sigue `handle:<salida>` como con cualquier
otro nodo. Detalle de uso desde un formulario en [formularios.md](formularios.md).

**Los datos del nodo** (`BranchNodeData`):

```ts
{ label?: string, paths: [{ id, label, logic: "and" | "or", conditions: BranchCondition[] }] }
```

- **Las salidas son handles**: `handle:<id del camino>` y `handle:else` ("Si no", que
  no se guarda: existe siempre y es siempre la última).
- **La regla**: va por **el primer camino, en el orden en que están, cuyas condiciones
  se cumplen**; si ninguno se cumple, por "Si no". En cuanto uno se cumple los de
  abajo ni se miran (`pickPath`). Un camino o un "Si no" sin pasos termina la sesión
  sin error.
- **Los ids de camino** son `p_xxxxxx`, se generan una vez y **no cambian** aunque se
  renombre o se reordene el camino (son la salida). Prohibidos: `else`, `true`,
  `false`, `yes`, `no` (el motor tiene alias para los últimos). De 1 a 10 caminos y
  un nombre de hasta 60 caracteres (`lib/flow-engine/branch-paths.ts`).
- **Nunca lanza.** Un campo que no se puede leer (la pregunta ya no existe, la base no
  responde) hace que esa condición **no se cumpla** y el flujo sigue; datos del nodo
  rotos van por "Si no".

**Una condición** es `{ field, operator, value?, value2?, values?, valueType? }`. El
`field` es la ruta del dato (`answer.facturacion`, `form.name`, `submission.score`,
`booking.status`, `contact.tags`, `variable:ai_response`...).

**Operadores por tipo** (`OPERATORS_BY_TYPE` en `condition-eval.ts`):

| Tipo | Operadores |
|---|---|
| texto | `is`, `is_not`, `contains`, `not_contains`, `is_empty`, `is_not_empty` |
| número | `eq`, `neq`, `gt`, `gte`, `lt`, `lte`, `between`, `is_empty` |
| selección única | `is`, `is_not`, `is_any_of`, `is_empty` |
| selección múltiple | `includes`, `includes_any`, `includes_all`, `not_includes`, `is_empty` |
| fecha | `before`, `after`, `between`, `within_last_days`, `older_than_days`, `is_empty` |
| sí / no | `is_true`, `is_false` |

### Un solo evaluador

`lib/flow-engine/condition-eval.ts` es **el único** que decide si una condición se
cumple. Lo usan el nodo, el simulador, el panel del canvas y "Probar condiciones".
Es puro (sin base, sin React, con el reloj por parámetro), así que corre igual en el
servidor y en el navegador. Reglas que no se discuten:

- **Se compara por tipo, con el valor real**: `"12" > 9`, no como texto. Las
  respuestas de un formulario se leen de la base con su tipo (un número es un número,
  una selección múltiple es una lista), no del texto de `{{answer.x}}`.
- Mayúsculas y espacios no cuentan. Los números no aceptan coma decimal (`"1,5"` no
  es número). Las fechas `YYYY-MM-DD` son UTC y se comparan por día.
- **Un valor que no se puede leer como el tipo** (un "abc" donde va un número) no
  cumple NINGUNA condición de ese tipo, ni siquiera "es distinto de".
- **Una condición incompleta no se cumple** (una lista sin elementos, una fecha sin
  fecha): una regla a medio armar no deja pasar a nadie.
- **Un grupo vacío**: `and` se cumple, `or` no (igual que el nodo viejo).
- **Los seis operadores viejos** del `condition` (`equals`, `not_equals`, `contains`,
  `exists`, `gt`, `lt`) viven en `legacy-operators.ts` y se evalúan con la semántica de
  siempre cuando la condición no trae `valueType`. El registro registra esa misma
  función: un test lo comprueba.

### De dónde sale cada campo

`resolveBranchFields` resuelve **cada campo una sola vez** y carga el contacto
**solo si algún campo lo necesita** (una condición sin `valueType`, la que viene del
nodo viejo, siempre lo necesita). Cada campo del registro puede declarar
`resolveTyped` (valor con su tipo) además del `resolve` de siempre.

- `answer.<clave>` (las claves con guion pasan a guion bajo): se lee `form_submissions`
  por `submission.id` y se usa la definición **de la versión con la que se respondió**
  (`answerValueOf`). Si la pregunta no está en esa versión: "la pregunta ya no existe"
  (no se cumple, y queda en el log). Si está pero no se respondió: vacía (`is_empty`
  se cumple). Sin `submission.id` cae al texto de la variable.
- `form.*`, `submission.*`, `booking.*`, `sale.*`, `payment.*`: las variables que dejó
  el disparador, por su ruta (no necesitan contacto).
- `contact.tags`, `contact.sequences`, `contact.lead_temperature`, los campos
  personalizados y los datos de llamadas y ventas que ya tenía el `condition`.

### Qué se puede comparar: `variableSchema` y `outputs`

El editor ofrece solo campos que existen, con su tipo y sus opciones:

- **`TriggerDefinition.variableSchema?(config, ctx)`** (asincrónico, corre en el
  **servidor**, devuelve `ConditionFieldSpec[]`): lo que aporta el disparador.
  Formularios (`formVariableSchema`): cada pregunta con su tipo, `form.name` y, en
  encuestas, `submission.score` y `submission.nps_category`; con varios formularios
  solo las preguntas con la misma clave y el mismo tipo en todos. Agenda: `booking.*`
  como texto. Ventas: solo las variables que son texto en serio. El canvas y el editor
  de pasos lo piden con la acción `getConditionCatalogInputs`.
- **`NodeDefinition.outputs?(data)`** (puro, en `node-outputs.ts`): lo que un nodo le
  deja a los pasos siguientes. Hoy solo `httpRequest` (`variable:<responseVariable>`)
  y `aiResponse` (`variable:ai_response`). **Solo cuentan los nodos que están ANTES
  en el mismo camino** (`upstreamNodesOf`): un camino no ve lo de otro.
- **`availableConditionFields`** (`condition-catalog.ts`, puro) junta todo en grupos
  ("Del formulario", "De pasos anteriores", "Del contacto"...) y `staleConditions`
  avisa de las condiciones sobre campos que ya no existen.

Sumar un trigger que aporte campos es declarar `variableSchema`; sumar un nodo que
deje una variable es declarar `outputs` y sumarlo a `node-outputs.ts`. El motor y el
catálogo no se tocan.

### `branch_taken`: lo que queda en el historial

Cada vez que el nodo corre inserta en `analytics_events` un `branch_taken` con
`{ nodeId, sessionId, pathId, pathLabel, checks: [{ pathId, field, operator, ok, missing?, error? }] }`.
**Nunca guarda valores** (pueden ser datos personales): solo el camino y, por
condición mirada, qué campo y si se cumplió. Si el insert falla, el flujo sigue. La
ficha del contacto (`lib/contacts/history.ts`) lo muestra como "en la automatización X
fue por el camino Y".

### Convertir el `condition` viejo

`conditionToBranch` (`convert-condition.ts`) arma un camino con las condiciones viejas
tal cual, `true` → ese camino, `false` → "Si no". Da las mismas salidas que el
original (misma tabla de contextos en los tests). **Única diferencia documentada**: un
nodo sin NINGUNA condición y sin contacto (el `condition` da `false`; el `branch`
convertido se cumple, porque un `and` vacío se cumple). No se da en la práctica: el
motor siempre corre sobre un contacto. El `condition` viejo **no se toca**.

## Ventas (seis triggers, once atajos, tres nodos)

Declarados en `lib/flow-engine/registry/sales-triggers.ts`, `sales-conditions.ts` y `lib/flow-engine/nodes/sales-actions.ts`; la lógica pura de cada filtro vive en `lib/sales/automation/`. Detalle del módulo en [ventas.md](ventas.md); migración del CHECK de `triggers.type`: **00166**.

| Tipo | Cuándo | Evento |
|---|---|---|
| `sale_created` | Se crea una venta | `sale_created` |
| `sale_status_changed` | Cambia el estado de la venta (y al nacer, sin `from_status`) | `sale_status_changed` |
| `payment_created` | Se crea un pago (programado, cobrado o reembolso) | `payment_created` |
| `payment_status_changed` | Cambia el estado de un pago (y al nacer cobrado) | `payment_status_changed` |
| `payment_before_due` | Relativo: X días **antes** del vencimiento | agendado |
| `payment_after_due` | Relativo: X días **después**, si sigue impago | agendado |

- **Los atajos** («Venta cancelada», «Venta saldada», «Pago cobrado», «Pago vencido», «Reembolso registrado») **no son tipos**: son presets del editor (`lib/sales/automation/presets.ts`) que llenan el tipo y el filtro. `consistency.test` exige que el array de tipos de `TriggerPanel` sea igual al registro, por eso los atajos van en una lista aparte.
- **Vacío significa «cualquiera»; una configuración rota no dispara para nadie.** Los filtros leen el **payload del evento** (solo escalares), nunca la venta de hoy.
- **Un cambio dispara una vez por flow**: `eventMatches` incluye `pickCanonicalTrigger`, que entre los triggers activos del mismo flow que coinciden con el mismo `change_id` elige uno por `(prioridad, trigger.id, event.id)`. Los relativos quedan fuera (se agendan, no vienen de un evento).
- **Relativos**: se agendan como `scheduled_jobs` `payment_relative_trigger`, con clave `rel:<trigger>:<pago>:<reprogramaciones>`; un duplicado (23505) se tolera. Mover un vencimiento cambia la clave y vuelve a habilitar el recordatorio.
- **Variables** (`lib/sales/automation/variables.ts`): `{{sale.*}}` y `{{payment.*}}`; `{{form_link.*}}` ya firma el link con la venta del flow.
- **Descripciones (00549)**: `{{sale.product_description}}` y `{{sale.variant_description}}` en los flujos de ventas (y de servicios, que reciben la venta), y `{{service.product_description}}` / `{{service.variant_description}}` en los de servicios (sirven también para un servicio sin venta). Es la descripción de HOY, leída al correr (`loadCatalogDescriptions`, `lib/catalog/descriptions.ts`); sin descripción, vacía. Un fallo al leerla nunca frena el flujo.
- **Variables del servicio (5/12/2026, sin migración)**: en TODO flujo con contacto (no solo en los de Servicios), en secuencias, broadcasts y el correo de la copia del contrato. `{{service.start}}` y `{{service.end}}` («3 de diciembre de 2026»), `{{service.duration}}` («6 meses», «De por vida»), `{{service.owner}}` (nombre del responsable), `{{service.status_label}}` («Activo»), `{{service.days_left}}` (días hasta el fin, en la zona del negocio; 0 si ya pasó), más `product`, `variant`, las descripciones y `phase`. **`{{service.start_on}}` / `{{service.end_on}}` / `{{service.status}}` siguen en AAAA-MM-DD y código**: las leen las condiciones. Qué servicio: el que nombra el flujo (`service.id`, el de un flujo de Servicios), si no el de su venta (`sale.id`) o el del link firmado del formulario (`__service_hint`), si no el **vigente** de la persona (`pickCurrentService`: activo o pausado más reciente → por confirmar → último terminado). Si el flujo no nombró el servicio, se suman solo los datos, **nunca `service.id` ni `sale`** (los `{{form_link.*}}` no cambian). Lo siembra el motor (`withServiceVariables` en `engine.ts`, `lib/services/variables-load.ts`); nunca frena un flujo.
- **Condiciones** de flow (`sales-conditions.ts`) sobre la venta y el pago del evento; el constructor es `components/conditions/condition-tree-editor.tsx`.
- **Nodos de acción**: cobrar un pago, reprogramarlo y cambiar el estado de la venta, todos por `lib/sales/payments-core.ts` con actor de sistema (la auditoría lleva el nombre del flow). Están en `node-palette.tsx` y en el simulador.
- Los eventos de venta **llevan solo escalares y nunca `booking_id`** (el cron trata como «reserva» cualquier payload con `booking_id` y se saltearía «no contactar»).
- Los flows con triggers de venta que se republican desde el lienzo no duplican filas de trigger (`app/api/v1/flows/[flowId]/publish/route.ts`); para los otros tipos esa duplicación es anterior y se dejó como estaba.

## Flujos sin contacto: `subject`, `needsContact` y `notify_team` (EOD, E15–E16)

Un reporte de fin de día es de una persona del equipo, no de un lead. En vez de inventar un
contacto, el registro declara sobre quién es cada flujo:

- **`TriggerDefinition.subject`**: `"contact"` (por defecto, todos los de siempre) o
  `"member"`. Hoy el único `member` es `eod_submitted` (`registry/eod-triggers.ts`), que
  además declara `auditEntityFor` (el disparo queda en el historial del reporte).
- **`NodeDefinition.needsContact`** (obligatorio). Los que sirven sin contacto reciben
  `NodeExecutionArgs<Data, FlowExecutionContext>` (`contactId: string | null`); los demás
  reciben `ContactFlowContext` (`contactId: string`) y el motor nunca los corre sin uno.
  La lista que usa el navegador es `lib/flow-engine/contact-free.ts`, y
  `consistency.test.ts` exige que coincida con el registro.
- **`FlowExecutionContext.memberUserId`**: la persona del flujo sin contacto. Viaja por
  "Esperar" (payload del job y `flow_sessions.member_user_id`).
- **El cron** (`lib/flow-engine/automation-events.ts`) hace `switch (eventSubject(...))`: la
  rama `contact` es la de siempre; la `member` solo mira disparadores `member` (nunca el
  comodín `crm_event`) y arranca el flujo sin conversación ni canal.
- **El motor**: un nodo con `needsContact` en un flujo sin contacto se saltea y se anota en
  `analytics_events` como `node_skipped`. Es la red de seguridad: el editor de pasos
  (pantalla `eod`) y la paleta del canvas no los ofrecen, y guardar o publicar uno se rechaza
  (`member-flow.ts` / `member-flow-db.ts`).
- **Campos de Condiciones**: `eod.`, `member.`, `metrics.`, `channel.` y `report.` se leen de
  las variables (`registry/conditions.ts`) y son "sin contacto" en el nodo `branch`. Los
  campos que solo tienen sentido con un contacto (secuencias, agendas, ventas del contacto)
  usan `requireContactId`: sin contacto, "no se cumplen".

### `notify_team` ("Avisar en la campana")

`{ to: "users" | "reporter" | "both", userIds, title, body }`. Título y texto con variables.
Solo llega a miembros del workspace. Con un reporte en las variables, abre el reporte; si no,
el flujo. Sirve también en flujos con contacto.

### `send_email` sin contacto

Destinos nuevos: `member` (quien envió el reporte) y `users` (personas elegidas). Sin
contacto no se lee el contacto ni se aplica "no contactar" (con contacto, igual que siempre:
lo fija su test).

**`to: "variable"` + `toVariable` (Tirón 2, D4).** La dirección sale de una variable del flujo (`{{webhook.body.email}}`, también se
acepta sin llaves). Se valida **al correr** (`EMAIL_ADDRESS_RE`, tope de 254 caracteres, sin comas, punto y coma ni paréntesis que
puedan romper un filtro): si la variable está vacía, no existe o no es un email, el paso se saltea con el motivo (`node_skipped` y el
aviso del envío de webhook). Si la dirección es de un contacto marcado «no contactar» (email principal o segundo, sin importar
mayúsculas), no se manda; **un error de la base al comprobarlo no se toma como «no es de nadie»**. `needsContact` sigue en `false`
(`nodeNeedsContact` solo pide contacto cuando el destino es el contacto). El panel del lienzo (`SendEmailPanel`) lo ofrece junto al
contacto y a una dirección fija. Los demás destinos no cambiaron (el «no contactar» del contacto del flujo sigue frenando también a las
direcciones fijas: queda anotado en `docs/PENDIENTE-atribucion.md`).

### `send_whatsapp_number` ("Enviar WhatsApp a un número", Tirón 2, D3)

`{ to: "fixed" | "variable", fixedPhone, toVariable, channelId, text, mediaUrl?, mediaType? }`, `needsContact: false`, alias
`{ nodeType: "action", actionType: "send_whatsapp_number" }`. Es un paso **aparte** y no una opción de «Enviar mensaje» a propósito:
`sendMessage` queda intacto (cero riesgo para los flujos que ya existen) y este paso tiene reglas propias.

1. **Destino**: un número fijo o el de una variable, normalizado con `lib/phone.ts` (`resolveWhatsAppTarget` en
   `lib/flow-engine/whatsapp-target.ts`, puro: lo comparten el paso, el simulador y el editor). Variable vacía, inexistente o número
   inválido → se saltea con el motivo.
2. **Canal**: un WhatsApp por Evolution, activo y de ESTE workspace, que se elige en el paso. Sin canal, o con uno que no sirve →
   se saltea. El editor dice «Conectá un WhatsApp en Canales para usar este paso» si no hay ninguno.
3. **Contacto** (`findContact`, modo `find_only`: nunca crea nada; un error de la base no se toma como «no es de nadie»):
   - marcado «no contactar» → no se manda y queda anotado;
   - con conversación en ese canal → sale por `sendChannelMessage` + `recordSend` y queda guardado en su conversación;
   - un contacto SIN conversación en ese canal (agendó o llenó un formulario y nunca escribió) → se le abre el chat con
     `ensureWhatsappChat` (`lib/inbox/start-whatsapp.ts`, lo mismo que los broadcasts: pregunta si el número tiene WhatsApp, lo
     vincula y abre la conversación sin no leídos) y sale como el caso anterior. Lo mismo hace la cola al entregar un envío a un
     número de un contacto (`deliverToNumber`). Hasta el 5/12/2026 salía «por afuera» y el chat arrancaba con la respuesta del lead;
     lo viejo se recuperó con `scripts/backfill-whatsapp-number-sends.mjs`;
   - de nadie, o si no se le pudo abrir el chat (sin WhatsApp, el número es de otro contacto, un error) → `sendEvolutionDirect`:
     no crea contacto ni conversación; queda en el historial del flujo (`analytics_events`: `whatsapp_number_sent` / `whatsapp_number_failed`
     con el número, el texto —hasta 500 caracteres— y el resultado).
4. **Nunca dos veces**: la reserva `(sesión, paso, número)` en `flow_send_claims` (00222, índice único) va ANTES de mandar.
5. **Tope**: `claim_automated_send` con 200 mensajes por hora y canal (el mismo contador del resto del motor).

Todo lo que no se puede hacer es un `node_skipped` con `reason` y el aviso `onStepSkipped` (aparece en «pasos salteados» del envío de
webhook). Nunca lanza.

## Webhooks entrantes: el trigger `webhook_received`, el nodo `upsert_contact` y el sujeto `webhook` (Extra L, WH2)

Detalle de producto en `docs/webhooks.md`. Lo que importa para el registro:

- **`webhook_received`** (`registry/webhook-triggers.ts`): `scope: event`, **`subject: "webhook"`** y **sin `eventTypes`**, asi que el cron de
  `automation_events` nunca lo levanta: corre directo desde el procesamiento del envio (`lib/webhooks/run-flows.ts`), con el mismo reclamo en
  `trigger_fires` (`webhook:<envio>:<flujo>:<reproceso>`). Su `variableSchema` sale del ejemplo del endpoint (`webhook.payload.*`, `webhook.query.*`).
  `triggers.type` pasa a 32 valores (00187).
- **`TriggerSubject`** suma `"webhook"` (ademas de `contact` y `member`). `FlowExecutionContext` suma `inboundWebhookId`; `flow_sessions` admite
  `contact_id` null **si** hay `member_user_id` o `inbound_webhook_id` (CHECK de tres vias).
- **`upsert_contact`** (`nodes/upsert-contact.ts`): `needsContact: false`, salidas `handle:ok` / `handle:fail`, `outputs` `contact_result` y
  `contact_fail_reason`. Escribe `context.contactId` y `flow_sessions.contact_id`: **es el unico paso que cambia de contacto a mitad de sesion**.
  Un «Esperar» toma el `contactId` del contexto *al momento de esperar*, asi que si el paso va antes, el contacto sobrevive a la espera.
- **El motor saltea (no corta) un paso con `needsContact` en un flujo sin contacto** y lo anota (`node_skipped`, «paso salteado: no habia contacto»).
- **Regla por camino** (`lib/flow-engine/contact-requirement.ts`, pura): para el sujeto `webhook`, un paso con `needsContact` solo es valido si en
  **todos los caminos** desde el disparador lo precede la salida «Listo» de un `upsert_contact` (maneja ciclos). Un `branch` que lee `contact.*` cuenta
  como «necesita contacto». La regla frena la **publicacion** (rutas `publish`), no el guardado a medias; EOD (`member`) no cambia.
- **Condiciones** `webhook.*`: se registran en `registry/webhook-conditions.ts` sin tocar `conditions.ts`, `branch.ts` ni `condition-eval.ts`.
- **Disparadores de mensaje** (AT1): `keyword` suma los filtros `fromAdOnly` y `storyMentionOnly`; las variables `message_origin.*` se siembran en el
  motor al correr un flujo por un mensaje.

## Tareas: el nodo `create_task` y los triggers `task_completed` / `task_overdue` (Extra A, T4)

Detalle del módulo en [tareas.md](tareas.md). Migración del CHECK de `triggers.type` y de los eventos sin contacto: **00199**.

### `create_task` («Crear tarea»)

`nodes/create-task.ts`, `needsContact: false` (sirve con y sin contacto). Datos:
`{ title, description, owner: "none" | "user" | "member" | "seller" | "contact_assigned", ownerId, followerIds, project, priority, dueMode: "none" | "date" | "days", dueDate, dueDays, sourceKey }`.

- Título, descripción y proyecto admiten variables; **lo que no se pudo resolver se saca** (`stripUnresolved`): una `{{...}}` suelta en una tarea es ruido.
- `owner: "member"` es la persona del flujo sin contacto (`memberUserId`); `owner: "user"` una persona fija. Si ya no es del equipo, la tarea queda sin responsable y se avisa a Owner/Admin.
- Vencimiento: fecha fija o «+N días» (hoy en la zona horaria del workspace, tope 365).
- Origen `flow`, `source_ref = flow_id:sesión:nodo` (o la **clave de origen**, ver abajo): **la misma ejecución no crea dos tareas abiertas**. Sin título después de interpolar: no crea y lo advierte.
- **Nunca lanza ni frena el flujo** (`createTaskFromAutomation` captura y registra con `[tareas]`).
- Alta en `registry/nodes.ts`, en `contact-free.ts` (`CONTACT_FREE_NODE_TYPES`), en la paleta (`node-palette.tsx`), el panel (`panels/CreateTaskPanel.tsx`, desde `ActionPanel`), la tarjeta del lienzo (`nodes/action-node.tsx`) y el simulador. El panel carga las personas del equipo con `loadTaskNodeOptions`.

### Los dos triggers

`registry/task-triggers.ts`, `scope: "event"`, prioridad 45 (debajo de `crm_event`, como agenda, llamadas, formularios y ventas), `eventTypes: [type]`.

| Tipo | Cuándo | Evento |
|---|---|---|
| `task_completed` | Se completa una tarea (también al reabrirla y volver a completarla) | `task_completed` |
| `task_overdue` | Una tarea con responsable o seguidores vence sin completarse (una vez por vencimiento) | `task_overdue` |

- **`contactOptional: true`** (campo nuevo de `TriggerDefinition`, opcional): el trigger atiende **también un evento sin contacto** con una persona del equipo. `eventAllowsNoContact(eventType)` lo consulta el registro; es lo único que `processEvent` mira para decidir.
- **El enrutado es por fila, no por tipo**: en `processEvent`, un evento **sin `contact_id` y con `member_user_id`** de un tipo que lo admite va por la rama `member` (el flujo corre sin conversación, canal ni «no contactar»). Cualquier otro evento sigue por `eventSubject(event_type)` exactamente como antes. `subject` de estos dos triggers sigue siendo `contact`.
- **Con contacto, el camino de siempre** (el contacto y su conversación más reciente).
- **Sin contacto**, la persona es: responsable, si no quien creó la tarea, si no quien hizo el cambio. Si no hay ninguna, el evento **no se emite** (queda en el log).
- **Filtros** (`lib/tasks/automation/trigger-config.ts`): proyectos (por clave normalizada) y orígenes. Vacío es «cualquiera»; una configuración rota no dispara para nadie. Se leen del **payload del evento**, nunca de la tarea de hoy.
- **Idempotencia** (`taskDedupeKey`): completar → `task:completed:<tarea>:<completed_at>` (reabrir y volver a completar dispara de nuevo); vencida → `task:overdue:<tarea>:<vencimiento>`.
- **El evento lleva solo escalares y nunca `booking_id`** (`taskEventPayload`). Emitir (`lib/tasks/automation/emit.ts`) **nunca rompe** la operación que lo origina.
- **Variables** (`lib/tasks/automation/variables.ts`): `{{task.title}}`, `{{task.project}}`, `{{task.status}}`, `{{task.priority}}`, `{{task.source}}`, `{{task.due_date}}`, `{{task.owner}}` y `{{task.url}}`. El `variableSchema` expone los siete primeros a las Condiciones (todo texto).
- `automation_events_contact_or_member` (00182) ahora acepta un evento sin contacto de `eod_submitted`, `task_completed` y `task_overdue`, siempre con `member_user_id`.
- UI: el panel `TaskTriggerPanel` (filtros) se muestra bajo la lista de tipos del `TriggerPanel`; `consistency.test` exige que la lista de tipos del panel coincida con el registro.

### Tareas × CRM: `create_task` ampliado y el nodo `complete_task` (octubre 2026)

Detalle en [tareas.md](tareas.md#tareas--crm-octubre-2026-rama-featareas-crm). Sin migración propia y sin tocar el motor.

- **`create_task` — responsable nuevo**: `seller` («Vendedor de la venta»: vendedor, si no el setter) y `contact_assigned` («Persona asignada al contacto»:
  vendedor, si no setter, si no quien tiene su conversación más reciente). Se resuelven al ejecutar (`resolveSaleResponsible` / `resolveContactResponsible`
  en `lib/tasks/create-from-automation.ts`); la venta sale de `event_sale_id`. Sin nadie, o alguien que ya no es del equipo: la tarea queda sin
  responsable y se avisa a **cada** Owner/Admin. `dueMode: "days"` con 0 es «hoy».
- **`create_task` — `sourceKey`**: clave de origen con variables (`payment:{{payment.id}}`); se guarda como `source_ref`. Mientras haya una tarea
  **abierta** con esa clave no se crea otra (el índice parcial de flujo/agente ya existía). Si alguna variable de la clave no se resuelve
  (`resolveSourceKey`), **la clave se descarta** y vale la de siempre: nunca se colapsan todos los pagos en una sola tarea.
- **`complete_task` («Completar tarea»)**: `nodes/complete-task.ts`, `needsContact: false`. Datos: `{ sourceKey }`. Cierra las tareas abiertas, no
  borradas, del workspace con ese `source_ref` (`lib/tasks/complete-from-automation.ts`, cliente de servicio): historial con actor `system`, avisos
  de siempre, evento `task_completed`, **sin mover fechas**. Sin clave resuelta o sin coincidencia no hace nada; **jamás** cierra una tarea sin
  `source_ref` coincidente. Nunca lanza. Alta en `registry/nodes.ts`, `contact-free.ts`, paleta, `CompleteTaskPanel`, tarjeta del lienzo y simulador
  (el test de consistencia lo exige): son **31** nodos. Como `create_task`, se castea a `NodeType`.
- **Variables de los eventos de Ventas**: se suman `{{contact.first_name}}` y `{{contact.display_name}}` (el trigger carga el contacto). Antes,
  `Hola {{contact.first_name}}` en los flujos de cobranza salía literal.
- **Los dos flujos del interruptor «Crear una tarea cuando un pago vence»** (`lib/tasks/automation-templates.ts`): `task_payment_overdue`
  (`payment_status_changed` a vencido → `create_task` con `payment:{{payment.id}}`) y `task_payment_paid_close` (pagado → `complete_task`).
  Tienen `template_key` propio y **no** están en `SALES_TEMPLATE_KEYS`. `ensureTaskPaymentFlows` es idempotente y no pisa un grafo editado.
- **Los editores simplificados (`step-catalog`) no ofrecen estos pasos**: se editan en el lienzo.

## Origen de las automatizaciones y qué pasos necesitan contacto (Tirón 2, D1–D2)

Avance y decisiones en `docs/PROGRESS-atribucion.md` ("Correcciones (Tirón 2)"). Migración `00218_automation_source`.

### D1 · El origen: `source_type` / `source_id`

Cualquier disparador nuevo sin contacto (Tareas, por ejemplo) chocaba con un `CHECK` cableado en la base ("contacto, o persona, o envío de webhook"). Ahora cada sesión de flujo y cada evento dice **qué la disparó**, y la base exige *contacto o un origen*.

- **Columnas** (`flow_sessions` y `automation_events`): `source_type` (`contact | member | webhook | task | form | booking | sale | call | system`) y `source_id` (la entidad que la disparó, como texto). La lista es una sola: `AUTOMATION_SOURCE_TYPES` (`registry/types.ts`) y el `CHECK` de la 00218; un test las compara.
- **`CHECK` nuevo = superconjunto del viejo**: `flow_sessions_contact_or_source` acepta todo lo que aceptaba `flow_sessions_contact_or_member` y además cualquier fila con `source_type`. `automation_events_contact_or_source` acepta contacto; o una persona del equipo con los tres tipos de siempre (`eod_submitted`, `task_completed`, `task_overdue`); o, lo nuevo, un evento **sin contacto ni persona** con origen declarado. **Un evento de contacto** (`tag_added`, `booking_created`…) **sin contacto sigue rechazado**, aunque traiga una persona: esa protección no se perdió. `member_user_id` e `inbound_webhook_id` se quedan (el código los usa). Las definiciones viejas están en la cabecera de la migración para volver atrás.
- **La base completa el origen sola** cuando no viene (trigger `fill_source_before_insert`): webhook si trae envío, persona si trae persona y no contacto, contacto si trae contacto. Por eso el código viejo (y los emisores en SQL, como el reporte de fin de día) siguen andando sin tocarse.
- **El disparador lo declara** (`TriggerDefinition.sourceType`, obligatorio: `registry/consistency.test.ts` falla si falta): los de mensajes y del CRM, `contact`; agenda, `booking`; llamadas, `call`; formularios, `form`; ventas, `sale`; Tareas, `task`; fin de día, `member`; webhook, `webhook`. Una sesión que arranca desde un evento (`processEvent`) queda con ese origen y el **id del evento**; la de un webhook, con el id del envío.
- **`subject` admite `system`** (además de `contact`, `member` y `webhook`): un flujo sin contacto **ni persona**. `eventSubject()` lo devuelve para los eventos de un disparador `system`, y `processEvent` los manda a su rama (`processSystemEvent`, que comparte el ciclo con la de persona del equipo). Todavía no hay ningún disparador `system` registrado: el camino está probado con uno de prueba.
- **Una reanudación conserva el origen.** El job de «Esperar» no manda el envío de webhook ni el origen; ahora `resumeSession` los recupera **de la sesión** (`restoreOriginFromSession`: completa solo lo que el contexto no trae, nunca pisa nada). Antes, un flujo de webhook sin contacto que seguía después de una pausa —y el flujo al que saltaba «Ir a otro flujo»— abría una sesión sin contacto, persona ni envío; la base la rechazaba y `if (!session) return` lo tragaba: el flujo destino no corría y nadie lo veía.
- **«Ir a otro flujo» a un flujo sin contacto** funciona desde cualquier flujo, con o sin contacto. Si el destino necesita un contacto y no lo hay, sus pasos se saltean y se anotan (`node_skipped`), como antes. En el editor, un flujo de persona o de sistema solo puede saltar a otro flujo sin contacto (de persona o de sistema).
- **Lo que NO cambia**: los flujos con contacto se comportan igual (`resume-characterization.test.ts` lo fija antes y después), el EOD también, y un evento de Tareas sin contacto **ni persona** sigue sin correr (no se emite; `automation-events-routing.test.ts`).

#### Lecturas de `flow_sessions` y `automation_events` que asumen contacto o persona

| Lugar | Qué asume | Cómo queda |
|---|---|---|
| `engine.ts` · `findWaitingSession` | Exige contacto y canal | Igual: «Esperar respuesta» necesita contacto |
| `engine.ts` · alta de la sesión | `member_user_id` solo sin contacto; `inbound_webhook_id` si viene | Suma `source_type/source_id` cuando el contexto trae `source`; sin él lo completa la base |
| `engine.ts` · `resumeSession` | El contexto trae contacto/persona/envío | Los recupera de la sesión (`restoreOriginFromSession`) |
| `engine.ts` · eventos `flow_started` / `node_executed` / `flow_completed` | `contact_id` (null sin contacto) | Igual: una sesión sin contacto no aparece en la ficha de nadie |
| `nodes/delay.ts` y job `resume_flow` | Payload con contacto o persona | Igual; el origen se lee de la sesión, no del job |
| `app/api/cron/jobs/route.ts` · `resume_flow` | `contactId` del payload | Igual, más: avisa al historial del webhook cuando la sesión retomada termina o falla |
| `nodes/go-to-flow.ts` | Hereda contacto, persona y envío | Hereda también el origen |
| `lib/flow-engine/automation-events.ts` | Rama de contacto o de persona | La de contacto no cambia (declara el origen); persona y sistema comparten ciclo |
| `app/api/cron/automation-events/route.ts` | Lee `contact_id`, `member_user_id` | Lee además `source_type`, `source_id` |
| `lib/inbound.ts`, `lib/agent/runner.ts` (reanudar al recibir un mensaje) | Por contacto y canal | Igual |
| `lib/contacts/history.ts` | `analytics_events` por contacto | Igual |
| `lib/flow-engine/simulator.ts` | Solo simula disparadores de mensaje | Sin cambios: los de evento, persona, webhook y sistema responden «No coincide» y no se simulan |
| `member-flow.ts`, `contact-requirement.ts`, `contact-free.ts` (validador y paleta) | Sujetos `webhook` y `member` | Suman `system` (`isNoContactSubject`, `isNoContactTriggerType`) |
| `lib/webhooks/sweep.ts` | Borra sesiones de webhook sin contacto ni persona antes de borrar el envío | Igual (el origen ya las sostiene, pero siguen siendo basura) |

### D2 · Qué pasos necesitan contacto, y por qué

`needsContact` lo declara cada nodo (`registry/nodes.ts`); `registry/consistency.test.ts` exige que todos lo declaren y que la lista del navegador (`CONTACT_FREE_NODE_TYPES`) diga lo mismo. El motor **saltea y anota** (`node_skipped`) un paso que necesita contacto en un flujo que no lo tiene; el editor lo rechaza al guardar o publicar.

**Sirven sin contacto**

| Paso | Por qué |
|---|---|
| Condiciones (`branch`) | Compara datos del evento o del flujo. Solo necesita contacto si una condición lee algo **del contacto** (tags, campos…) |
| Esperar (`delay`) | Es un reloj |
| A/B split (`abSplit`) | Reparte al azar entre caminos |
| Ir a otro flujo (`goToFlow`) | Salta. Sirve sin contacto si el destino tampoco lo necesita |
| Llamada HTTP (`httpRequest`) | Habla con una URL |
| Avisar en la campana (`notify_team`) | Va al equipo |
| Enviar email (`send_email`) | Sin contacto si el destino no es el contacto (dirección fija, equipo, persona, **la dirección de una variable**) |
| Enviar WhatsApp a un número (`send_whatsapp_number`) | Va a un número fijo o al de una variable: puede no ser de ningún contacto |
| Crear o actualizar contacto (`upsert_contact`) | **Lo consigue**: después de su salida «Listo» ya hay contacto |
| Crear tarea / Completar tarea (`create_task`, `complete_task`) | Trabajo de una persona; la tarea queda sin contacto |

**Necesitan contacto: actúan sobre él o sobre su conversación**

| Paso | Por qué |
|---|---|
| Enviar mensaje, Enviar recurso, Respuesta con IA (`sendMessage`, `sendAsset`, `aiResponse`) | Salen por la conversación del contacto |
| Esperar respuesta (`smartDelay`) | Lo despierta el próximo mensaje de ese contacto en ese canal |
| Agregar tag, Quitar tag, Definir campo (`addTag`, `removeTag`, `setCustomField`) | Escriben en el contacto |
| Suscribir, Desuscribir (`subscribe`, `unsubscribe`) | Cambian su suscripción |
| Pausar agente, Reanudar agente, Derivar a una persona (`pauseAgent`, `resumeAgent`, `humanTakeover`) | Operan sobre su conversación |
| Inscribir en secuencia (`enrollSequence`) | La secuencia es del contacto |
| Responder comentario, Responder por privado (`commentReply`, `privateReply`) | Responden a una persona concreta |
| Condición (vieja, `condition`) | Compara datos del contacto |

**Necesitan la reunión o la venta del disparador, no un contacto suelto**

`cancel_booking`, `set_booking_status` (reunión) y `mark_payment_paid`, `reschedule_payment`, `set_sale_status` (venta) leen `event_booking_id` / `event_sale_id` y los datos del evento. Siguen declarando `needsContact: true` (la reunión y la venta tienen contacto), pero **lo que se le dice a quien edita es otra cosa**: en un flujo que no arrancó por una reunión o una venta (un webhook, un reporte de fin de día, el sistema) el mensaje dice «actúa sobre la reunión (o la venta) que dispara el flujo… solo se puede usar en un flujo que empieza con un disparador de agenda (o de venta)», en lugar de mandar a poner «Crear o actualizar contacto», que no se las da (`TRIGGER_ENTITY_NODES`, `contact-requirement.ts`).


## «Responder por privado» y los comentarios de Instagram

- **Un solo mensaje por comentario.** Meta no deja mandar otro hasta que la persona responda, y después solo dentro de las 24 horas de esa respuesta.
- **Sale siempre como respuesta al comentario** (`privateReply`), aunque la persona ya tenga un chat. «Enviar mensaje» usa la respuesta privada solo si no hay chat, y su respaldo manda únicamente el texto (lo fija `send-message-characterization.test.ts`): para un botón, este es el paso.
- **Hasta tres botones con link** (`sendablePrivateReplyButtons`, `lib/flow-engine/private-reply.ts`). Lo que no se puede mandar se descarta antes de llamar a Zernio.
- **Instagram puede rechazar los botones si la persona no sigue la cuenta**, y el intento gasta la respuesta del comentario. El rechazo no afecta a todas las cuentas por igual: hay que probarlo con una que no siga. El motivo queda en `messages.send_error`.
- **Si otra app es la dueña de los chats** (ManyChat), puede responder al comentario antes y gastar esa única respuesta. Una palabra clave se atiende en una sola app.
- **Solo se publica con el disparador `comment_keyword`** (`triggerProblems`): sin un comentario no tiene a qué responder.
- **Cuenta y publicaciones se eligen en el disparador del lienzo** (`channelId`, `postIds` en el nodo; `CommentScopePicker`). Sin cuenta, todas las de Instagram; sin publicaciones, todas. Publicar arma la fila de `triggers` con ese canal y la marca `config.origin = "canvas"`. Contenido, al publicar una pieza, completa el id también en el nodo (`withNodePostIds`): si no, se perdía al republicar.
- **El motivo de un fallo queda con su clave** (`describeSendError` → `flow_session_steps.error_kind`, 00317): `already_replied` (otra app, por ejemplo ManyChat, contestó primero: pasó el 6/11/2026), `buttons_not_allowed` (subcódigo 1545133), `not_thread_owner`, etc. Solo lo pasajero (`rate_limited`, `temporary`) se reintenta solo, a 1, 5 y 15 minutos (`provider-retry.ts` + `deferFlowNode`): un intento de más puede gastar la única respuesta.
- **La respuesta pública va DESPUÉS del flujo** y solo si la privada salió (o si la automatización no intentó ninguna): `shouldPostPublicReply`. `comment_logs.dm_sent` es que el mensaje salió de verdad, no que el flujo no lanzó.
- **Contar clics de los botones:** el bloque «Atribución de links» del paso (igual que «Enviar mensaje»). Con «Registrar el clic», cada botón sale con su propio link medido, que lleva el paso, la clave (`b0`, `b1`…) y la ejecución.

## Todo en el lienzo: la pestaña Comentarios (antes Growth, 00317)

- **Growth ya no configura nada.** Escribía en la misma tabla `triggers` que el lienzo y se pisaban (editar ahí una regla del lienzo la duplicaba al republicar). Ahora es **Comentarios** (`/dashboard/comentarios`, `/dashboard/growth` redirige): las automatizaciones de comentarios con su cuenta, sus palabras y cómo les fue en 30 días, y la actividad reciente. Solo lectura; cada fila lleva al lienzo (`lib/comments/automation-list.ts`).
- **El lienzo es el dueño de sus filas:** republicar borra y recrea las sin canal y las que tienen `config.origin = "canvas"` (`CANVAS_TRIGGER_ROWS_FILTER`). Una regla vieja de Growth (con canal, sin la marca) no se toca y la pestaña la muestra como «regla vieja». La 00317 pasa al lienzo las que encajan (una por flujo, con disparador de comentario sin cuenta).
- **«Nueva automatización de comentario»** crea el flujo con el disparador ya elegido; el link que arma Contenido cuando falta la automatización de una pieza (`createAutomationHref`) ahora lleva a Comentarios, con la palabra y la cuenta.

## Métricas por paso en el lienzo (00317)

- **Botón «Métricas»** en la barra del editor, con período (7, 30, 90 días o desde siempre). Prendido, cada paso muestra una insignia (personas que pasaron y fallos) y un clic abre el detalle: bien / fallaron (con los motivos y «Ver las que fallaron» → `ejecuciones?paso_fallido=`), mensajes enviados y respondieron en 24 h, clics por botón, emails abiertos y con clic, y por dónde siguieron.
- **Una sola consulta:** `flow_node_stats` (SECURITY INVOKER: la RLS de quien mira decide). Formato largo; lo arma `buildNodeMetrics` (`lib/flows/node-metrics.ts`). El estado de cada ejecución en un paso es su ÚLTIMA fila: un paso que quedó para después y salió cuenta una vez.
- **Nunca en `node.data`:** viven en un contexto (`components/flow-builder/metrics-context.tsx`); en el nodo, el lienzo las vería como cambios sin guardar.
- **Clics:** `flow_link_clicks` (sin `contact_id` a propósito: la persona sale de la ejecución). Solo existen con «Registrar el clic» prendido en el paso. «Respondieron» es: la conversación tuvo un entrante dentro de las 24 h del primer mensaje del paso (cuenta también respuestas a otra app).
- **`exit_handle`** guarda el handle crudo de cada salida; al retomar un «Esperar respuesta» se completa con `reply` o `timeout` (`noteWaitExit`).

## Reintentar desde un paso (00317)

- **En Ejecuciones**, el último paso fallido de una ejecución terminada muestra «Reintentar desde este paso» (pide `flows.edit`). La regla es `canRetryStep` (`lib/flows/runs.ts`): nunca con un motivo que no se arregla reintentando (`NOT_RETRYABLE_KINDS`) ni con una respuesta privada de más de 7 días.
- **`retryFlowStep`** (`lib/actions/flow-runs.ts`) reabre la sesión en ese paso con un reclamo condicional (doble clic = un reintento) y encola un `resume_flow` con `rerunNode`, el mismo camino que un paso que quedó para después. Queda en `audit_log` (entidad `flow`).

## Atribución en los flujos de mensajes (Extra I)

- **Nodo «Enviar mensaje»:** `attribution?: { append, trackClicks }` a nivel nodo (ver [atribucion.md](atribucion.md)). Ausente o con `append` apagado, el mensaje es idéntico al de siempre. Se aplica sobre el mensaje YA adaptado a la plataforma, también en el respaldo por respuesta privada (solo el texto).
- **Variables de pieza:** `{{content.title}}` y `{{content.code}}` (más los ids `content.social_post_id` y `content.content_post_id`) en los flujos disparados por un comentario (`comment_keyword`), por la respuesta a una historia propia, por un anuncio vinculado a una pieza y por la respuesta a un DM de una automatización. Si no hay pieza, el token queda escrito tal cual (como cualquier variable que no resuelve).
- **Lo que guarda el saliente:** un DM de un flujo con pieza guarda `messages.origin_context.content = { social_post_id, content_post_id, via: "flow", flow_id, title }`; es lo que usa la herencia de pieza cuando la persona responde.
- **Jobs nuevos** (registrados en `registerPublishing()`): `finance_daily`, `comment_backfill`, `comment_backfill_workspace` y `commissions_payment`. El de comisiones lo encola el trigger de `payments` (00235, después del merge).

## Conexiones que necesita cada acción (G1, 16/10/2026)

Un nodo puede declarar `requires: Requirement[]` (`email`, `whatsapp_channel`, `ai`, `agent`, `channel`, `meta_capi`). El editor
muestra la acción bloqueada si falta (atenuada, con candado, "Necesita: …" y el link para conectarlo) pero se puede
agregar y guardar en borrador; **publicar o prender un flujo con un paso bloqueado que se alcanza desde el disparador
se rechaza** (`publishFlow`, `toggleFormFlow`, `toggleEventFlow`, todos por `connectionProblemsForGraph`).

La copia del navegador es `lib/flow-engine/node-requirements.ts` (`NODE_REQUIREMENTS`); `registry/consistency.test.ts`
exige que diga lo mismo que el registro. Sumar un requisito: declararlo en el nodo, en esa lista y en
`REQUIREMENT_INFO` (texto y a dónde conectar), y enseñarle a `loadAutomationCapabilities` cómo saber si está conectado.
El estado se calcula al abrir la pantalla: no se guarda en el flujo.

## Pipeline de contactos (00245, 00246)

- **Disparador:** "Evento del CRM" con `event: "status_changed"`. El valor es el rol (`setter` / `closer`: cualquier cambio de ese estado)
  o rol y estado (`setter:calificado`: cuando pasa a ese estado); vacío, cualquier cambio. Lo resuelve `crmEventMatches`. El evento lo
  emite `set_contact_status` con `{ role, status, previous_status, change_id }`. No hizo falta tocar el CHECK de `triggers.type`.
- **Condiciones:** `contact.setter_status`, `contact.closer_status`, `contact.last_status` (`rol:clave`) y `contact.interest_product`
  (id del producto). El catálogo las ofrece con las listas del workspace (`getConditionCatalogInputs`).
- **"Definir campo"** valida por tipo con `normalizeCustomValue`: vacío borra el valor, una variable sin resolver o un valor que no
  corresponde al tipo no se escriben. El panel elige el campo de una lista.

## Auditoría de automatizaciones (octubre 2026)

Revisión de punta a punta del motor, los disparadores, los pasos y la pantalla. Avance y decisiones en
`docs/PROGRESS-automatizaciones-auditoria.md`; lo que quedó abierto en `docs/PENDIENTE-automatizaciones-auditoria.md`.

### Catálogos que comparten el navegador y el servidor

- **Disparadores**: `lib/flow-engine/trigger-catalog.ts` (tipo, nombre, descripción, grupo, sinónimos). Lo usan el
  selector de disparador, el panel, el nodo del lienzo y la lista. `registry/consistency.test.ts` exige que diga lo
  mismo que el registro **y** que el CHECK vigente de `triggers.type` en las migraciones. Sumar un disparador es sumarlo
  en los tres lugares.
- **Valores por defecto de un disparador**: `lib/flow-engine/trigger-defaults.ts`. El panel los guarda al elegir el
  disparador y `buildDesiredTriggers` los completa al publicar (antes se mostraban sin guardarse).
- **Variables por disparador**: `lib/flow-engine/variable-catalog.ts`. El selector de variables junta lo fijo de cada
  disparador, el esquema que manda el servidor (`getConditionCatalogInputs`), lo que escriben los pasos anteriores y
  `contact.*`/`workspace.*`, que el motor siembra al arrancar (`seedContactVariables`). `variable-catalog.test.ts`
  comprueba que lo que se ofrece se resuelve.

### Reglas del motor que cambiaron

- **Arrancar un flujo no retoma una sesión en espera.** Retomar con un mensaje lo hace solo el receptor
  (`lib/inbound.ts`). Antes un evento (una etiqueta, una reunión) despertaba otra automatización.
- **Retomar «Esperar respuesta» es un reclamo** (`waiting_for_input` de true a false): dos mensajes juntos no corren el
  resto dos veces. Una sesión de un flujo despublicado se cancela al retomar.
- **«Esperar respuesta» tiene tiempo máximo** (`timeoutEnabled`, `timeout`, `timeoutUnit`): al vencer sigue por la
  salida `timeout` («No respondió») o, si no está conectada, por la de siempre. Sin tiempo máximo vence a los 7 días y
  la sesión se cierra. Lo despierta el job `flow_wait_timeout` (`lib/jobs/handlers/flow-wait-timeout.ts`).
- **«Esperar»** respeta `waitUntil` (ISO con zona) y no pausa con una duración vacía o cero.
- **«Esperar hasta» va en la hora del negocio** (`waitUntilLocal`, `AAAA-MM-DDTHH:mm` sin zona, lo lee `delayPlan` con `workspaces.timezone`). Gana sobre el `waitUntil` de los nodos viejos, que sigue valiendo. **Si la fecha ya pasó cuando el contacto llega, se saltea el paso siguiente** (el nodo devuelve `SKIP_NEXT_STEP`; queda `node_skipped` con `reason: "date_passed"`) y el flujo sigue con el que viene: un recordatorio «del sábado» no sale el domingo. Si ese paso reparte en varios caminos corre normal (no se puede saber por cuál seguir). Una fecha inválida sigue de largo sin saltear. El editor de pasos no reconoce una espera por fecha como suya: se edita en el canvas.
- **A/B split**: el nodo devuelve `handle:split-N`, que es lo que dibuja el lienzo.
- **«Ir a otra automatización»**: solo del mismo workspace; la cadena de saltos viaja en `variables.__flow_chain` y un
  ciclo (o más de 10 saltos) se corta con `flow_loop_blocked`.
- **Una sesión nunca queda activa para siempre**: sin pasos conectados se completa; si un paso lanza, se cancela y queda
  `flow_failed`. Pasar de 50 pasos seguidos queda como `flow_depth_limit`.
- **Llamada HTTP** por `lib/net/safe-fetch.ts`: sin direcciones internas, 10 s, 256 KB; deja `<var>_status` y `<var>_ok`.
- **IA**: el modelo vacío usa el del proveedor conectado; el formato viejo `openai/gpt-4o-mini` se entiende; si se cae a
  otro proveedor no viaja el modelo del pedido; aplican los topes de gasto; lo del lead va envuelto como no confiable.
- **Publicar**: un solo disparador, elegido (`triggerType: null` = sin elegir), con lo mínimo de su tipo y un paso
  conectado (`lib/flow-engine/publish-rules.ts`). Republicar reconcilia TODAS las filas del lienzo (sin canal, o con la
  marca `origin: "canvas"`) de los tipos que arma el editor (`persistableTriggerTypes`) y no toca ni reactiva las reglas
  viejas de Growth.
- **Borrador de una automatización publicada** (00254): guardar escribe `draft_nodes`/`draft_edges`; publicar los copia a
  `nodes`. Los editores de Formularios, Agenda, EOD y Cobranza siguen escribiendo `nodes` directo.

### Disparadores

- **Palabras clave**: sin tildes ni mayúsculas, «contiene» exige empezar en un borde de palabra, «exacta» ignora los
  signos de los costados. Empate entre automatizaciones: gana la publicada más reciente. `storyReply` se guarda. «Solo
  menciones» sin palabras dispara con la mención sola.
- **Recordatorios de agenda**: la clave del job lleva el trigger (`relativeJobDedupeKey`) y el matcher compara
  `payload.trigger_id`: «24 h antes» y «1 h antes» salen los dos.
- **Inactividad**: cuenta lo que quedó inactivo después de crear la fila del disparador, y la clave lleva la última
  interacción (una inactividad nueva vuelve a disparar).
- **Email recibido y comentarios**: respetan «no contactar» y la conversación tomada a mano, y reclaman el disparo en
  `trigger_fires` (`email:<id>`, `comment:<canal>:<id>`).

### Pasos

- **Etiquetas**: agregar o quitar sale del tipo del paso (antes «Agregar etiqueta» del lienzo QUITABA); el nombre acepta
  variables; quitar no crea etiquetas.
- **Enviar mensaje**: las variables se reemplazan en todo el mensaje (`interpolateDeep`), una sola vez.
- **«No contactar» en Enviar mensaje, Enviar recurso y Respuesta con IA (noviembre 2026, cambio aprobado)**: un
  contacto marcado no recibe nada por WhatsApp ni Instagram (tampoco la respuesta privada a un comentario), con la MISMA
  regla que Enviar email: salvo que el flujo haya arrancado por un disparador de la agenda (`trigger_scope = booking`,
  `isBookingTriggered`). El paso se saltea con el motivo (historial y `node_skipped`) y el flujo sigue. Respuesta con IA
  que se iba a mandar ni se genera; si solo guarda `{{ai_response}}`, sigue igual. Si la base no contesta, no se manda.
  Todo en `lib/flow-engine/do-not-contact.ts`. Antes WhatsApp e Instagram mandaban igual.
- **Enviar email, vista previa y saludo**: `preheader` (opcional, con variables) es la línea que la bandeja muestra al lado del asunto; se pone después de limpiar el HTML (`withPreheader`). Un respaldo vacío saluda bien en los dos casos: `Hola, {{contact.first_name|}}.` da «Hola, Ana.» o «Hola.» (`dropDanglingComma`).
- **Enviar email, enlace a una variable** (18/11/2026, traído de ALMA-BAIOS): en el editor de correos, el destino de un enlace puede ser una variable sola (`{{form_link.onboarding}}`, `{{design.link}}`; `normalizeLink`, `lib/editor/email-body.ts`). Se completa al enviar y RECIÉN DESPUÉS la lista blanca decide: si no quedó `http`, `https`, `mailto` o `tel`, se saca el enlace y queda el texto.
- **Enviar email, variables dentro de un enlace** (3/12/2026): en la ventanita del enlace, «Una variable…» suma la variable donde está el cursor (ya no reemplaza la dirección) y «Agregar parámetro» arma `?nombre={{variable}}` o `&nombre=…` (`lib/editor/link-params.ts`). Al mandar, una variable que va DENTRO de un `href` se adapta para la URL (`encodeURIComponent`, `mapHrefVariables` en `lib/email/html.ts`): «Ana María» sale `Ana%20Mar%C3%ADa`. Un `href` que es SOLO una variable (`{{design.link}}`, `{{form_link.x}}`, `{{unsubscribe_url}}`) no se toca. Vale para «Enviar email» (`interpolateHtml`) y para los broadcasts (`renderTemplate` con `escape`). Una variable que completa después la banca de recursos (un texto insertado de Recursos) no pasa por esta regla.
- **Enviar email**: `attachments: [{ assetId }]`, recursos de la banca con archivo, hasta 10 y 25 MB
  (`lib/email/attachment-limits.ts`, `lib/email/flow-attachments.ts`).
- **WhatsApp**: Evolution manda botones y respuestas rápidas como lista numerada; tope de 200 envíos automáticos por hora.

### Variables en los flujos: respaldo y fechas (noviembre 2026)

- **Respaldo:** `{{contact.first_name|hola}}` o `{{contact.first_name | "hola"}}`, con el mismo sentido que en broadcasts (`lib/templates/fallback.ts`). Un valor vacío, o un nombre de relleno en `contact.first_name|name|display_name`, usa el respaldo. Sin `|`, un token que no resuelve sigue quedando literal. Motor, email y simulador comparten la regla, y `interpolate-parity.test.ts` lo cuida.
- **Fechas de un formulario:** `{{answer.x}}` las muestra para leer («6 de octubre de 2026», «lunes 9 de noviembre de 2026, 19:00»), armadas con los números del propio valor. Una hora sin desfase no se toca. `{{answer_raw.x}}` conserva lo guardado, para una Llamada HTTP.
- **Pregunta sin responder:** queda vacía; antes llegaba `{{answer.x}}` literal.

### «Una sola vez por contacto» (noviembre 2026)

`oncePerContact` en la configuración de un disparador de contacto (apagado por defecto; lo ofrece `supportsOncePerContact`, comparado con el registro en un test): quien ya tuvo una sesión de ese flujo, activa, terminada o vencida, no vuelve a entrar. Lo aplica `processContactEvent`: el envío del formulario se guarda igual, nadie ve un error y queda `flow_once_skipped` en `analytics_events`.

- Se mira `flow_sessions` y no solo `trigger_fires`, porque publicar borra los triggers y sus marcas. Una sesión cancelada no cuenta.
- La marca `once-contact:<contacto>` en `trigger_fires` cubre dos eventos a la vez; si el flujo falla, se libera.
- Sin poder leer las sesiones no corre: el evento queda con el motivo.
- No vale para los disparadores de mensaje, comentario, inactividad y email (entran por otro camino) ni para «Contacto nuevo» (ya dispara una vez). «Webhook recibido» tiene la suya.

## Grupos de WhatsApp (00282, noviembre 2026)

Tres disparadores de evento, de contacto, en `registry/whatsapp-group-triggers.ts`: `whatsapp_group_joined`,
`whatsapp_group_reaction` y `whatsapp_group_poll_vote`. Filtros y claves de idempotencia en
`lib/whatsapp-groups/automation/trigger-config.ts` (puro). Declaran `conversationFor` (hook nuevo del registro): el
flujo responde por el chat privado en el número del grupo, creándolo si no existe, recién después de reclamar el
disparo. Su `eventMatches` saltea un contacto «no contactar». Nodo nuevo: `send_poll` («Enviar encuesta», sin
contacto, `requires: whatsapp_channel`). Desde la 00344, dos más: `send_to_group` («Enviar al grupo», texto y/o un
recurso de la banca, sin contacto) e `invite_to_group` («Invitar a un grupo», con contacto: lo suma o le manda el
link). Los tres eligen el grupo con `GroupSelect` (agrupado por comunidad) y saltean con `skipGroupStep`. Detalle en
[whatsapp-grupos.md](whatsapp-grupos.md).

## Historial de ejecuciones (00292, noviembre 2026)

Cada automatización tiene su pantalla: `/dashboard/flows/[flowId]/ejecuciones`, con el botón «Ejecuciones» en el editor y un link en la tarjeta de la lista. Muestra quién pasó, cuándo, cómo terminó y qué pasó en cada paso. «Exportar» ya no está en el editor: sigue en la tarjeta, junto a «Importar», para copiar una automatización a otro negocio.

- **Un paso que corre deja una fila en `flow_session_steps`.** Lo anota el motor (`traverseNodes`) al terminar el paso, también si lanza. El nombre queda congelado: sobrevive a que después editen el flujo.
- **Un paso que falla sin lanzar tiene que avisar** con `context.noteStep?.({ status, reason, resumesAt })`: si no, queda como «Salió bien». Gana lo más grave (`mergeStepNote`). `recordSend` ya avisa por los envíos rechazados. `run-history-boundary.test.ts` falla si un nodo anota `node_failed`, `node_skipped` o `message_failed` sin avisar. **Un nodo nuevo con una salida silenciosa (`console.warn` + `return`) también avisa.**
- **Anotar nunca frena un flujo.** `recordStep`, `noteSessionEnd` y `noteSessionVersion` (`lib/flow-engine/run-log.ts`) están en try/catch y van en una escritura aparte de los cambios de `status`: sin la migración, los flujos corren igual.
- **Motivos sin datos personales.** Todo pasa por `sanitizeRunText`: sin emails, sin teléfonos, sin el camino ni los parámetros de una URL, hasta 300 caracteres. De un camino se guarda la etiqueta, nunca los valores comparados.
- **Quién ve qué lo decide la base** (`can_see_flow_session`): `flows.view` y, si hay contacto, poder ver ese contacto. Owner y Admin, todo. La pantalla lee con el cliente del usuario.
- **`flow_sessions.variables` no se lee con la sesión** (permiso por columna): nunca `select("*")` sobre `flow_sessions` con la sesión. Una columna nueva que tenga que leer la pantalla se suma al `GRANT` (`lib/flows/runs.test.ts` lo compara).
- **`finished_at` lo pone un trigger** cuando la sesión deja de estar activa. `end_reason` lo escribe el primero que lo anota (la causa original gana).
- **El estado que se muestra y el filtro dicen lo mismo:** `deriveRunState` (`lib/flows/runs.ts`) y `applyState` (`lib/flows/runs-query.ts`). Si se cambia uno, se cambian los dos; `verify-flow-runs` los compara contra la base.
- **Retención:** los pasos se borran a los 12 meses (`sweepFlowStepHistory`). La fila de `flow_sessions` queda, porque «Una sola vez por contacto» la mira.
- **Lo que corrió antes de la 00292 no tiene pasos ni hora de fin.** No se reconstruye: sería adivinar.
- **Un disparo que no arrancó** (ya pasó una vez, un ciclo bloqueado, la automatización sin publicar) no crea ejecución, así que no aparece.

```
node scripts/verify-flow-runs.mjs   # quién ve qué, variables, el trigger, el motor, la consulta y la limpieza
```

## «Generar desde plantilla» (Diseñador IA, noviembre 2026)

Paso del grupo **Diseñador IA** (`type: "designGenerate"`, alias `action/designGenerate`). Genera una pieza de una plantilla del Diseñador IA (un certificado, una constancia…) para el contacto del disparador (`needsContact: true`). Motor en `lib/flow-engine/nodes/design-generate.ts`; reglas puras en `lib/designer/automation/node-config.ts`; panel `components/flow-builder/panels/DesignGeneratePanel.tsx`.

- **Con qué se llena cada variable**: valor de la plantilla (por defecto), una variable del disparador o de pasos anteriores, del contacto, la fecha de hoy, un texto fijo o «Combinar…» (`{{answer.nombre}} {{answer.apellido}}`). Lo que no se resuelve no se pasa y decide «Si falta un dato» (por defecto «No generar y avisarme»).
- **La generación** la crea `createGeneration` (`lib/designer/generate-core.ts`, sin sesión) con `source: "automation"` y la corrida en `source_ref`. Si el contacto ya tiene una pieza válida de esa plantilla, el flujo sigue con esa.
- **«Esperar el PDF antes de seguir»** (prendido por defecto): el render corre en el momento. Si el servicio falla de forma pasajera, el paso se deja para después (`deferFlowNode`) y reintenta a 1, 5 y 15 minutos LA MISMA generación (su id queda en `__design_pending`). Si sigue fallando, o si falta un dato con «No generar», el camino termina (`handle:design_stopped`, sin conexión: la ejecución queda «con fallos») con el motivo en el historial. El paso nunca lanza: lanzar haría fallar el evento entero y la cola volvería a correr todos sus flujos.
- **Salidas** (`variables.design`, se guardan en la sesión): `design.id`, `design.link`, `design.pdf_url`, `design.code`, `design.status`, `design.doc_type`. Los links con el dominio del negocio (`loadDesignLinks`). `design.` está en `FLOW_VARIABLE_PREFIXES` y en `CONTACT_FREE_PREFIXES`: Condiciones las ofrece DESPUÉS del paso.
- **Al publicar**: sin plantilla no se publica (`configProblems` en `node-requirements.ts`); un flujo que genera diseños con un disparador de formulario SIN formulario elegido tampoco («Falta elegir el formulario.»: vacío = cualquier formulario).
- **«Enviar email» con el PDF**: `EmailAttachmentRef` admite `{kind: "design", from: "design"}` («Adjuntar el PDF del diseño generado», solo con un «Generar desde plantilla» antes). Al enviar se busca la generación de ESA corrida (`design.id`): sin ella el paso falla con «No hay un diseño generado en esta automatización.»; si todavía se está armando, el email no sale y el paso espera 1, 5 y 15 minutos. Los adjuntos de Recursos no cambiaron (`lib/email/attachments-characterization.test.ts`).
- **«Automatizar»** desde la plantilla crea el borrador «Formulario enviado → Generar desde plantilla → Enviar email» (`lib/designer/automation/flow-template.ts`).

Pruebas: `design-generate.test.ts`, `send-email-design.test.ts`, `node-config.test.ts`, `flow-template.test.ts`, `node-outputs.test.ts`, `node-requirements.test.ts`; `verify-designer --bloque ds7`.


## «Enviar evento a Meta» (API de Conversiones, 00328)

El nodo `send_meta_event` le avisa a la API de Conversiones de Meta que pasó algo que vale. Se arma en el editor de pasos
de Formularios y de la Agenda (`meta_event` en `ACTION_KINDS`) y en el lienzo. El detalle del módulo está en
[meta-capi.md](meta-capi.md).

- **`needsContact: true`** y **`requires: ["meta_capi"]`**: el requisito nuevo, la integración «Meta: API de Conversiones»
  activa y con el ID del Pixel (`loadAutomationCapabilities`). Sin ella, el paso se ve bloqueado y el flujo no se publica.
- **De qué se trata lo decide el paso** con las variables del flujo:
  - `submission.id` (o `event_submission_id`) es la respuesta del formulario;
  - `event_booking_id` es la reunión;
  - si no hay ninguna de las dos, el contacto.

  El código del evento sale de `capiEventId` y la hora es la de la respuesta o la reunión.
- **No manda en línea**: anota en `meta_capi_events` y encola `meta_capi_send`. Un evento repetido choca con el índice
  único y se anota como salteado. Un salteo o un fallo queda en el historial de ejecuciones con `noteStep`.
- **Purchase no se ofrece**: lo manda cada pago cobrado (trigger de `payments`), con el interruptor de la tarjeta.
- El panel del lienzo y el editor de pasos usan el mismo formulario (`components/automations/meta-event-fields.tsx`).

## «Calificar lead» y «Cambió la calificación» (00329)

El nivel de calificación del lead (1 a 5) se cambia desde una automatización con el nodo `qualify_lead`, se compara con la condición
`contact.qualification_level` y dispara flujos con el evento `qualification_changed`. Detalle del dato en
[pipeline-contactos.md](pipeline-contactos.md).

- **El paso** (`lib/flow-engine/nodes/qualify-lead.ts`, reglas puras en `lib/flow-engine/qualify-lead.ts`), `needsContact: true`,
  nunca lanza. Se arma en el editor de pasos de Formularios y de la Agenda (`qualify_lead` en `ACTION_KINDS`) y en el lienzo
  (`QualifyLeadPanel`). Cuatro modos:
  - **Fijar un nivel** (1-5);
  - **Sumar o restar puntos** (de -4 a +4);
  - **Según reglas**: cada regla tiene condiciones (el mismo constructor y el mismo evaluador que «Condiciones») y sus puntos. Se
    miran **todas** y se suman las que se cumplen, desde el nivel actual o desde un nivel fijo. Un solo cambio por paso;
  - **Quitar la calificación**.

  Pasa por `set_contact_qualification` con origen `automation` y el flujo; el motivo del historial nombra las reglas que se
  cumplieron (nunca los valores de las respuestas). Sin reglas que se cumplan, o si el nivel queda igual, se anota como salteado.
- **La condición** «Calificación del lead (1 a 5)» es de tipo número: «Sin calificar» cuenta como vacío.
- **El disparador** es una opción de «Evento del CRM»: «Cambió la calificación», con `config.value` = `""` (cualquiera), `up`,
  `down`, `eq:N`, `gte:N` (al cruzar hacia N o más) o `lt:N` (al bajar de N). La regla es `qualificationEventMatches`, y las
  variables `event_level` y `event_previous_level` viajan al flujo.

## «En una fecha y hora» (`scheduled_time`, 00339)

Una automatización que arranca sola el día y la hora que se eligen: **una vez**, **todos los días**, **ciertos días de la
semana** o **un día del mes** (el 31 en un mes de 30 cae el último día). Es el primer disparador de **sistema**
(`subject: "system"`, `source_type = 'system'`): corre sin contacto ni persona, así que el lienzo solo ofrece los pasos
que sirven sin contacto («Enviar encuesta» a un grupo, «Avisar en la campana», «Enviar email» a una dirección fija,
«Enviar WhatsApp a un número», Esperar, Condiciones, Llamada HTTP...). Publicar con un paso que necesita contacto se
rechaza, como en los demás flujos sin contacto.

- **La hora es la del negocio** (`workspaces.timezone`), nunca la del navegador: «lunes a las 9» sigue siendo a las 9
  cuando cambia el horario de verano. Reglas puras y con test en `lib/scheduled-flows/schedule.ts` (`nextOccurrence`,
  `isOccurrenceOf`, `describeSchedule`).
- **No suma ningún cron**: al publicar, `publishFlow` anula la vez pendiente y agenda la próxima en la cola
  (`scheduled_jobs.type = 'flow_scheduled_run'`, `lib/scheduled-flows/jobs.ts`). El trabajo
  (`lib/jobs/handlers/flow-scheduled-run.ts`) corre el flujo y agenda la siguiente **antes** de correrlo, así un flujo
  que revienta no corta la repetición. Si la versión anterior era programada y la nueva no, su vez pendiente se anula.
- **Nunca corre algo viejo ni dos veces**: el trabajo lleva la versión publicada (otra versión = no corre), vuelve a mirar
  que esa vez siga siendo de la config, y reclama el disparo en `trigger_fires` (`schedule:<vez>`).
- **Más de dos horas tarde** (la app estuvo caída) esa vez se saltea y se agenda la siguiente (`MAX_LATE_MINUTES`).
- **Una sola vez que ya pasó no se publica** (no correría nunca). Cambiar la fecha pide volver a publicar.
- Variables: `{{schedule.date}}` («9 de noviembre de 2026»), `{{schedule.weekday}}` («lunes») y `{{schedule.time}}`
  («09:00»), en la hora del negocio. También se comparan en Condiciones (`schedule.*`).
- Despublicar no anula la vez pendiente: el trabajo la descarta al ver que la automatización no está publicada.

## «Agenda del día de cada persona» (`daily_agenda`, 00545)

Una automatización que sale a una hora, **todos los días** o **ciertos días de la semana**, y corre **una vez por cada
persona del equipo que tiene reuniones ese día** (`subject: "member"`, `source_type = 'member'`, con `member_user_id`).
A quien no tiene ninguna no le corre nada. Sirve para mandarle a cada closer su agenda por WhatsApp: después del
disparador va «Enviar WhatsApp a un número» a `{{member.whatsapp}}` con `{{agenda.list}}` en el texto.

- **Config** (en el nodo y en `triggers.config`, reglas puras en `lib/scheduled-flows/daily-agenda.ts`): `repeat`
  (`daily` | `weekly`; cualquier otro valor se lee como `daily`), `time`, `weekdays`, `day` (`today` | `tomorrow`),
  `areaIds` (vacío = todas) y `memberIds` (vacío = todas las que atienden).
- **Misma maquinaria que «En una fecha y hora»**: el mismo trabajo `flow_scheduled_run`, la misma agenda al publicar
  (`SCHEDULED_TRIGGER_TYPES`, `isScheduledTriggerType`) y la hora del negocio. El horario se normaliza con
  `dailyAgendaSchedule` antes de `nextOccurrence`.
- **El día** (hoy o mañana) se cuenta en la zona del negocio desde la vez que corre (`agendaDayRange`). **La hora de cada
  reunión** se muestra en la zona de quien atiende: la guardada en la reunión (`host_timezone`), si no la de su perfil de
  agenda, si no la del negocio.
- **Qué reuniones**: `status_group = 'active'`, sin el espacio liberado (`slot_released_at is null`), del área elegida
  (`category_snapshot.area_id`) y de una persona que sigue en el equipo. La carga es `loadDailyAgendas`
  (`daily-agenda-load.ts`, cliente de servicio).
- **Cada línea**: `N. <nombre> — <hora>` y debajo `wa.me/<dígitos>`. El nombre es el del contacto salvo que sea un relleno
  (un id, un @usuario), y entonces el que escribió al agendar. Sin teléfono (o con un `@lid`) la línea va sin link.
- **Nunca le corre dos veces a la misma persona**: cada persona se reclama aparte en `trigger_fires`
  (`agenda:<vez>:<persona>`). El reclamo de la vez (`schedule:<vez>`) no corta un reintento: si leer las reuniones
  falló, el trabajo lanza, la cola reintenta y termina lo que faltó. Una persona que falla no frena a las otras.
- **Variables**: `{{member.name}}`, `{{member.whatsapp}}` (el de Mi cuenta → Perfil, `profileWhatsapp`), `{{member.email}}`,
  `{{agenda.date}}` («viernes 4/12»), `{{agenda.count}}`, `{{agenda.list}}` y `{{agenda.first_time}}`, además de
  `{{schedule.*}}`. Se comparan en Condiciones (`member.*`, `agenda.*`). A quien no cargó su WhatsApp, el paso de envío
  se saltea con su motivo de siempre.
- Es una foto del momento: una reunión que se mueve después de que salió el mensaje no se vuelve a mandar.

## Servicios (Corrida A1, noviembre 2026)

- **26 disparadores de contacto** (`lib/flow-engine/registry/service-triggers.ts`, reglas en `lib/services/automation.ts`):
  servicio creado, empezó, está por terminar (N días), cambió de estado, se extendió, se pausó, se reanudó; fase que
  empieza y termina; paso completado y vencido; semáforo; clase y módulo completados; evaluación aprobada y no
  aprobada; actividad entregada y revisada; faltó a una clase en vivo; Reto empezado, repetición por vencer y vencida,
  Reto terminado; certificado emitido; acceso por vencer y vencido. Los emite la base (`app_servicio.emit` /
  `emit_service`), viajan por `automation_events` con solo escalares (nunca `booking_id`) y con el módulo apagado no
  se emiten. Los de tiempo los emite el barrido diario (`svc_daily_run`) una sola vez.
- **7 acciones** (`lib/flow-engine/nodes/service-actions.ts`, panel `ServiceActionPanel`): «Completar un paso del
  servicio», «Cambiar de fase», «Empezar la fase Reto», «Extender servicio», «Pausar servicio», «Emitir certificado»
  (con la plantilla del paso Certificado; uno vigente por servicio) y «Dar acceso al portal». Actúan sobre el servicio
  del evento o, si no trae uno, el activo más reciente del contacto. Nunca frenan el flujo: un problema se anota en el paso.
- **«Dar acceso al portal»** (`svc_portal_invite`, 4/12/2026): manda la invitación al portal del contacto por el mismo
  camino que el botón de la ficha (`lib/services/portal-invite-core.ts`), como sistema (`portal_admin_invite`, solo
  `service_role`). No tiene configuración. A una cuenta ya **activa** no le manda nada (se saltea); sin dirección del
  portal, cuenta suspendida o una invitación de hace menos de un minuto, se saltea. Sin email, email de otra cuenta o
  un email que no sale: falla y avisa en la campana (`svc_hook_failed`, «Algo de Servicios necesita una mirada»).
- **Afiliados:** `affiliate_lead_created`, `affiliate_sale_created`, `affiliate_assignment_expired` (ver
  [afiliados.md](afiliados.md)).

## Servicios A4 (noviembre 2026)

- **«Días antes o después de…»** (`service_relative`) y **«Cada N días en una fase»** (`service_phase_periodic`): los emite
  el barrido diario (`svc_daily_run`), uno por disparador, servicio y día; el evento lleva su `trigger_id` y solo lo
  toma ese disparador. Reglas puras en `lib/services/relative-triggers.ts` (gemela `svc_relative_due`). Un servicio
  pausado no emite; no hay recuperación de días pasados.
- **«Termina en N días»** ya filtra bien: el editor guarda `days_before` y el barrido viejo emitía `days`.
- **«El responsable del servicio»** en «Crear tarea» y «Avisar en la campana»: el del servicio del evento o el activo
  más reciente del contacto, con un **plan B obligatorio** al publicar (`serviceOwnerFallbackProblem`).
- **«Enviar a Slack»** (`send_slack`, sin contacto, requiere Slack conectado): a un canal o, por mensaje directo, a una
  persona que cargó su ID de Slack en Mi cuenta. Un fallo queda anotado en el paso y no frena el flujo.
- **«Completar tarea»** deja el motivo cuando la tarea es de un paso bloqueado o sin evidencia.

## Traídos de RER-BAIOS (18/11/2026, 00460 y 00461)

- **«Días u horas antes o después de…»**: el mismo `service_relative`, ahora también en HORAS (`unit: "hours"`,
  `offset_hours` de −720 a 720; sin `offset_days`, así el barrido diario no lo toma). Lo emite
  `app_servicio.svc_relative_hours_tick` desde el cron horario `svc-daily` (`private.enqueue_svc_daily`, SQL directo):
  sale si su hora llegó hace menos de 2 h, lo que nace vencido no se manda. El inicio cuenta desde las 00:00 del primer
  día y el fin desde las 24:00 del último (hora del negocio). «Antes» solo con el inicio o el fin (publicar lo exige,
  también en días).
- **«Una cifra del estudiante llega a…»** (`service_metric_reached`): puntos del programa, facturación cargada (como la
  Sala de la fama: por defecto solo pagos verificados; la cifra va en unidades de la moneda) o proyectos reales ganados
  (estas dos con la extensión de proyectos). La emite la base en el momento en que la cifra CAMBIA (triggers de sentencia
  en `points_ledger`, `student_revenue_entries` y `student_projects`) y solo si CRUZA el número: publicar no le escribe a
  quien ya estaba arriba. Variables `{{cifra.nombre}}`, `{{cifra.meta}}`, `{{cifra.valor}}`.
- Los dos van para UNA automatización: un solo envío por automatización, servicio y ocurrencia
  (`app_servicio.trigger_anchor_fires`, por `flow_id`) y el evento lleva `flow_id`, que es lo que compara
  `serviceEventMatches` (republicar recrea las filas de `triggers`; el `trigger_id` de la fila vieja ya no existe).
- **«Firmar la llamada»** en la Llamada HTTP (`sign: true`): headers `X-Webhook-Id` (sesión:nodo, el mismo en un
  reintento), `X-Webhook-Timestamp` (segundos) y `X-Webhook-Signature: v1=<hex>`, el HMAC-SHA256 de
  `<id>.<timestamp>.<cuerpo>` con la clave del negocio (`automation_webhook_secret` en la bóveda; se genera o se pega
  desde el paso, con `flows.edit`). Quien recibe compara en tiempo constante y rechaza firmas de más de 5 minutos
  (`verifyWebhook` en `lib/automations/webhook-signature.ts` es la referencia). Sin la clave guardada el paso NO manda
  nada y queda fallido con su motivo. Probado contra un receptor local de verdad en `webhook-signature.test.ts`.
- **«Completar una tarea»** ya estaba en el lienzo (`complete_task`): no se trajo nada.

## Horario de envío del WhatsApp y vigencia de una reunión (9/11/2026)

Dos cosas que hicieron falta para las series de Admisión (confirmación, recordatorios, no show y cancelada).

**Horario de envío en «Enviar WhatsApp a un número».** El paso tiene «Mandar solo en este horario» (`windowEnabled`, `windowFrom`, `windowTo`, `HH:mm`, hora del NEGOCIO: `workspaces.timezone`). Fuera de la ventana el paso no falla ni se pierde: queda para cuando abre (`deferFlowNode`, `reason: "send_window"`, el mismo mecanismo de la guardia de entrega de los emails) y vuelve a correr ESE paso entonces. Las reglas son puras y están en `lib/flow-engine/send-window.ts`:
- La hora de inicio es anterior a la de fin. No hay ventanas que crucen la medianoche (se arma el horario en que SÍ se puede mandar); el fin no se incluye.
- Va **antes** de la reserva del envío (`flow_send_claims`) y del tope por hora, así que lo que queda para después no gasta ninguno de los dos.
- Un horario mal armado no frena el envío (sale como siempre), pero **no se puede publicar** (`configProblems`).
- Sin `windowEnabled` el paso sale a la hora que le toca, igual que antes. «Enviar mensaje» (el paso común) no tiene horario todavía.

**`{{booking.days_since_end}}`.** Días enteros desde que terminó la reunión, contados al momento en que se arma el contexto del evento (un número como texto; «0» si todavía no terminó). Es el único dato de la reunión que se compara como NÚMERO (`bookingVariableSchema`): sirve en un camino de «Condiciones» («mayor que 2») para la vigencia de una serie de recuperación: si el no show se marcó o la cancelación se registró más de 2 días después de la llamada, la serie no arranca. Como las demás variables de agenda, se guarda en la sesión y no cambia al esperar.

**`{{booking.when_host}}` y `{{contact.whatsapp_link}}` (1/12/2026).** Sirven para un aviso que suene a persona, por ejemplo el WhatsApp a quien atiende cuando entra una agenda.
- `booking.when_host` dice cuándo es la reunión: «hoy a las 15:00», «mañana a las 10:30» o «el jueves 3/12 a las 15:00». Va en la zona de quien atiende y cuenta por día civil (`relative-when.ts`). Se calcula al armar el contexto: un flujo que espera no lo recalcula.
- `contact.whatsapp_link` es `https://wa.me/<dígitos>`, armado con el WhatsApp del contacto o, si no tiene, con su teléfono (`getDmLink`). Un `@lid` o un contacto sin teléfono dejan la variable vacía.
- `contact.inbox_link` (7/12/2026) es el link para el EQUIPO al chat de WhatsApp de ese contacto en la bandeja, desde el número del negocio: `https://<dirección principal>/dashboard/inbox/abrir/<contacto>`. Apunta al contacto y se resuelve al tocarlo (`app/(dashboard)/dashboard/(comunicacion)/inbox/abrir/[contactId]/page.tsx`): si la persona ya ve un chat de WhatsApp con él, va ahí; si no hay, lo abre vacío sin mandar nada (`openContactWhatsappChat`, `lib/inbox/open-contact-whatsapp.ts`, el mismo núcleo que el botón del teléfono de una reunión); con varios números, pregunta desde cuál. El contacto y el chat se leen con la sesión (la RLS decide); sin sesión pide entrar, así un lector de vista previa nunca abre un chat. Es un link interno: nunca va al dominio de los links de un lead.
- Para que el texto varíe, se usa un paso A/B con un «Enviar WhatsApp a un número» en cada camino. Ejemplo: la automatización «Aviso a Wendy · nueva agenda».

**`{{booking.host_whatsapp}}` (2/12/2026).** El WhatsApp de quien atiende, como lo cargó en Mi cuenta → Perfil, o vacío si no lo cargó.

**`{{sale.vendedor_whatsapp}}` (6/12/2026).** El WhatsApp del vendedor de la venta (`sales.vendedor_id`), como lo cargó en Mi cuenta → Perfil, o vacío si la venta no tiene vendedor o no lo cargó. Está en los disparadores de Ventas (y en los de Servicios, que leen la misma venta) y en «Condiciones» («WhatsApp del vendedor»). Ejemplo: las automatizaciones «Cobranza · Aviso de cobro», que le escriben al closer con `to: "variable"` solo si el número existe y no es el del dueño.

**`{{booking.host_first_name}}` (4/12/2026).** El nombre de pila de quien atiende («Ignacio» de «Ignacio Zamora»), sacado de su nombre visible en la agenda con `firstNameOf`; vacío si no tiene perfil (nunca «El» de «El equipo»). Sirve en un texto («¿Te escribió {{booking.host_first_name}}?») y en «Condiciones» («Nombre de quien atiende» es igual a…).

**El panel del disparador manda (4/12/2026).** Lo que muestra el panel es lo que corre: al publicar, `buildDesiredTriggers` aplica primero la copia `data.config` que guardan algunos nodos y después lo que escribió el panel en `data` (una lista vaciada borra la de la copia: «para todos»). Antes la copia iba después y pisaba lo editado sin avisar. Además, publicar un recordatorio relativo a una reunión («24 h antes») agenda los avisos de las reuniones que ya existen (`backfillRelativeJobs`), igual que prenderlo desde la Agenda.
- La regla es la misma de los avisos por WhatsApp: «es el mismo teléfono» usa el teléfono; si no, el WhatsApp aparte (`profileWhatsapp`, `lib/account/whatsapp.ts`). La lee la cola de eventos con el cliente de servicio; un error deja la variable vacía y nunca tumba el flujo.
- Sirve como destino de «Enviar WhatsApp a un número» (`to: variable`): con la variable vacía, el paso se saltea con su motivo.
- En «Condiciones» se compara como texto. Ejemplo: «Aviso a Wendy · nueva agenda» pregunta si es igual al número de la dueña. Si lo es, le avisa una sola vez. Si no, le avisa con quién agendaron y además le escribe a quien atiende.

El selector «Cuánto antes / después de la reunión» suma **10 minutos**.

## Filtros de los disparadores y «Solo si…» (20/11/2026, 00507)

**Productos y variantes, uno, varios o todos.** Los disparadores de Servicios y de Ventas eligen con `ProductScopePick` (`components/flow-builder/panels/multi-pick.tsx`). Se guarda como dos listas: `product_ids` (productos ENTEROS, también sus variantes futuras) y `variant_ids` (variantes sueltas). Las dos vacías = todos, también los productos que se creen después. Un evento pasa si su producto está en `product_ids` O su variante en `variant_ids`. Lo decide una sola función pura, `productScopeMatches` (`lib/automations/product-scope.ts`). Los filtros viejos de un solo valor (`product_id`, `variant_id`) se siguen entendiendo, y al guardar se reemplazan por las listas. Lo elegido que ya no existe queda a la vista con «ya no existe»: no se vacía solo, porque vacío quiere decir «todos».

- **Servicios.** Los relativos, los periódicos y «una cifra llega a…» se filtran en SQL por el valor viejo de un solo valor. La elección múltiple se mira en `serviceEventMatches`, con el producto y la variante que el evento ya trae (`app_servicio.emit`), así que no hizo falta tocar el barrido. Filtros nuevos: `to_statuses` y `from_statuses` en «Cambió el estado», y `lights` en «Cambió el semáforo». El selector muestra todos los productos, tengan camino o no. Fase y paso siguen saliendo del camino.
- **Servicios: la venta (3/12/2026).** `sale_statuses` y `financing_types` en todos los disparadores de Servicios. `eventMatches` (async) primero mira `serviceEventMatches` y, solo si la regla tiene esos filtros, lee `services.sale_id` y la venta (`status`, `financing_type`) del workspace del evento: `serviceSaleMatches` (`lib/services/automation.ts`). Sin venta o con un error de lectura, no pasa. `variablesFor` suma los `sale.*` de `loadSaleFlowVariables` (`lib/sales/automation/load-variables.ts`, la misma que usan los disparadores de Ventas) sin pisar `sale.id`, y `variableSchema` suma `salesVariableSchema("sale_created")` (grupo «De la venta»). `sale.financing_type` es nueva también en Ventas.
- **Ventas.** Los seis tienen `variant_ids`. «Venta creada», «Pago creado» y «Cambió el estado del pago» tienen `sale_statuses` («Estado de pago de la venta»), que se compara con el `sale_status` del evento (00507).
  - En `sale_created` es el estado con el que nace la venta. Si se carga sin pagos y se paga después, el que corresponde es «Cambió el estado de la venta → Pagada».
  - En los de pagos es el estado de la venta CON ese pago: se deriva con `derive_sale_status` (dentro de `create_sale`, el estado con el que nació).
  - Un evento viejo sin `sale_status` no pasa un filtro de estado.

**«Solo si…»** (`lib/flow-engine/trigger-only-if.ts`, panel `trigger-only-if-section.tsx`): condiciones extra sobre los datos del disparador y del contacto, con el mismo editor y el mismo evaluador que «Condiciones». Se guarda en `onlyIf: { logic, conditions }`.
- **Dónde está.** En todos los disparadores que pasan por la cola de eventos. La lista del panel es `trigger-only-if-types.ts` y un test la compara con el registro. El webhook conserva su `conditions`. Los de mensajes, comentarios, email, inactividad y «En una fecha y hora» no lo tienen.
- **Cuándo se evalúa.** En `processContactEvent` y `processNoContactEvent`, DESPUÉS de `eventMatches` y ANTES de reclamar `trigger_fires`. Si no se cumple, no se gasta la marca: la persona puede entrar más adelante.
- **Qué queda anotado.** `analytics_events.flow_only_if_skipped`, con el campo y si se cumplió, nunca el valor.
- **Variables.** `variablesFor` se calcula antes del reclamo SOLO si hay condiciones (sin «Solo si…», el orden de siempre).
- **Publicar.** Una condición a medias no se publica (`ONLY_IF_INCOMPLETE_PROBLEM`).
- **En el editor de pasos de la Agenda** está la misma sección (`OnlyIfEditor`, prop `triggerOnlyIf` de `StepTreeEditor`). Se guarda con `saveEventFlowTree`, que valida con `parseTriggerOnlyIfInput` y nunca cambia el resto del disparador. Formularios conserva su «Solo si…» sobre las respuestas (`answer_conditions`) y el fin de día no lleva ninguno: para eso está el paso Condiciones.

**Datos que «Condiciones» no sabía leer.** `service.*`, `cifra.*`, `task.*`, `group.*`, `reaction.*`, `poll.*`, `message.*` y `affiliate.*` no tenían resolutor: la condición caía al campo personalizado del contacto y nunca se cumplía. Ahora están en `FLOW_VARIABLE_PREFIXES`, y `consistency.test.ts` falla si un `variableSchema` ofrece un campo que nadie lee.

**Filtros que el motor leía y el lienzo no dejaba elegir.**
- Agenda: evento, «sin evento», área o tipo, anfitrión, y en «Cambió el estado» los estados de verdad, el grupo y «venía de».
- Afiliados: qué afiliado y qué tipo de asignación.
- Llamadas: quién grabó.
- Inactividad: en qué cuenta (`channel_id`, con la marca del lienzo).
- «Se envió un fin de día»: un panel en el lienzo.
- «Evento del CRM → cambió la asignación»: se elige el rol de una lista, y `closer` y `vendedor` son lo mismo.

**La prueba de todos los disparadores.** `registry/trigger-matrix.test.ts` tiene un evento de ejemplo por tipo. Sin filtros, el disparador arranca; con un filtro que no coincide, no. Un tipo nuevo sin ejemplo (o sin decir dónde se prueba) hace fallar el test.

## Borrador y versiones (20/11/2026, 00508)

Una automatización tiene **una sola versión publicada** (lo que corre, `flows.nodes`), **el historial** de las anteriores (`flow_versions`) y, si alguien está editando, **un borrador** (`flows.draft_nodes` / `draft_edges`, desde la 00254). El borrador es uno solo por automatización, compartido por todo el equipo. Una automatización que nunca se publicó no tiene borrador: guarda directo en `nodes`.

- **El aviso al entrar.** Si hay borrador, una franja dice de quién es (`draft_updated_by`) y cuándo se guardó, con **Ver cambios**, **Publicar**, **Descartar** y **Seguir editando**. La lista de automatizaciones dice «Cambios sin publicar de …».
- **Ver cambios** (`lib/flow-engine/graph-diff.ts`, PURO; panel `DraftChangesPanel`). Compara lo que corre con lo que está en el lienzo, paso por paso (por id) y conexión por conexión. Mover un paso no cuenta. Lo muestra como frases, y tocar una lleva al paso. En el lienzo, mientras el panel está abierto, lo nuevo se ve en verde y lo cambiado en ámbar. Las marcas van en la copia que se dibuja (`className`), **nunca en `node.data`**.
- **Dos personas a la vez.** `flows.draft_rev` sube con cada escritura del borrador: guardar, descartar, publicar y restaurar. El lienzo guarda, descarta y publica con la revisión que vio, en un `UPDATE … WHERE draft_rev = <la vista>`. Si otra persona escribió en el medio, no se pisa: vuelve un conflicto con su nombre y el lienzo ofrece «Recargar». Publicar responde 409. Sin la columna (antes de la 00508), todo funciona como antes.
- **Publicar** pide una nota opcional (`flow_versions.note`, hasta 280). Además revisa el error de cada escritura: si no se pudo publicar, lo dice.
- **El historial** muestra quién publicó cada versión y su nota. «Restaurar» carga esa versión como borrador, sin publicar nada.
- **Los editores de pasos de Formularios y Agenda** siguen activando al guardar (`lib/flows/step-editor-versions.ts`):
  - si hay un borrador del lienzo, no guardan (`CANVAS_DRAFT_BLOCK`): el próximo «Publicar cambios» los pisaría;
  - cada guardado de una automatización publicada suma una versión al historial.

## Webhooks auditables (traído de RER el 25/11/2026, 00515)

**Cualquier formato de payload.** Además de `{{webhook.payload.…}}` (tal como llegó), cada flujo de webhook tiene `{{webhook.data.…}}` y `{{webhook.query_data.…}}`: la copia **normalizada** (`lib/webhooks/normalize.ts`, pura). Expande las claves con corchetes de un formulario (`cliente[email]` → `cliente.email`, `items[0][precio]` → `items.0.precio`), lee un JSON metido como texto en un campo y pasa cada clave a una forma segura (minúsculas, sin tildes; espacios, puntos y signos → `_`; dos claves que chocan, `_2`). Se calcula al armar las variables, así que sirve para envíos viejos y reprocesos. El selector, el «Solo si…» y «Elegir del ejemplo» de «Crear o actualizar contacto» ofrecen `webhook.data.*` primero. En el mapeo, una ruta `webhook.data.x` lee la copia normalizada; lo guardado como `payload.x`, `query.x` o `x` sigue igual.

**`{{contact.*}}` después de crear el contacto.** «Crear o actualizar contacto» carga los datos del contacto (y `contact.id`) para los pasos siguientes: un flujo de webhook arranca sin contacto y antes `{{contact.email}}` quedaba sin resolver.

**Qué usó y qué dejó cada paso.** El motor guarda en `flow_session_steps.input` la configuración del paso con las variables ya reemplazadas, y en `.output` lo que el paso declaró (`noteStep({ output })`), las variables que cambió y el contacto si cambió (`lib/flow-engine/step-io.ts`, recortado a 32 KB). Tiene datos personales: la sesión del navegador **no puede leer esas columnas** (GRANT por columnas, 00515; `lib/flows/step-columns-grant.test.ts` lo cuida). Las lee el servidor (`lib/flows/run-audit.ts`) solo para quien tiene `flows.edit`, y el barrido de 90 días las vacía. Las cabeceras del envío (`inbound_webhooks.headers`, sin secreto, credenciales ni IP: `lib/webhooks/headers.ts`) se guardan y se vacían igual. **Una columna nueva de `flow_session_steps` que tenga que leer la pantalla se suma al GRANT** en su migración.

**La ficha de la ejecución** muestra, para una ejecución de webhook, el envío (Datos, Variables `webhook.data`, URL y Cabeceras), por paso «Usó» y «Resultado» con el enlace al contacto, y la duración. **«Volver a ejecutar con el mismo webhook»** (`rerunFlowRunFromWebhook`, `flows.edit`, solo ejecuciones terminadas) reprocesa el envío limitado a esa automatización (`onlyFlowId`) forzando volver a correr; queda en `audit_log`. El contacto no se duplica; un mensaje sí se repetiría (la confirmación lo avisa). El detalle del envío enlaza a su ejecución y la ficha del envío se abre con `?envio=<id>`.

**«Esperar» en una ejecución terminada** se lee «Esperó»: la pantalla mira si la ejecución sigue activa y, al retomarse, la fila de la espera guarda cuándo siguió (`noteWaitResumed`; el estado sigue `waiting` para las métricas del lienzo).

**«Agregar campo» en «Crear o actualizar contacto»** suma la fila: la ruta principal puede estar vacía mientras se arma (`editablePath`, `lib/webhooks/upsert-config.ts`). Al correr, una ruta vacía no lee nada y nunca escribe.

## Variables «grupo.campo» (traído de RER el 25/11/2026, sin migración)

Toda variable se escribe `{{grupo.campo}}` y admite respaldo: `{{contact.first_name|amigo}}`.

**Datos del contacto** (`lib/flow-engine/contact-variables.ts`, puro; lo lee `contact-variables-load.ts` en UNA consulta con etiquetas y campos personalizados, más los nombres del setter y el vendedor):

| Grupo | Variables |
|---|---|
| `contact.` | `first_name`, `display_name`, `name`, `email`, `phone`, `id`, `secondary_email`, `whatsapp`, `instagram`, `tiktok`, `twitter`, `linkedin`, `country`, `timezone`, `tags`, `setter_name`, `vendedor_name`, `setter_status`, `vendedor_status`, `last_status`, `qualification`, `qualification_level`, `temperature` |
| `contact.custom.` | Un campo personalizado por slug (`{{contact.custom.presupuesto}}`), formateado con `displayCustomValue` (Sí/No, dd/mm/aaaa) |

Todo es texto; un dato que falta es `""` (la variable desaparece y el respaldo funciona). `first_name` sale de `firstNameOf` (un nombre de relleno queda vacío). Los estados salen con su nombre (también uno archivado); una clave que ya no existe, vacía. No se exponen notas ni el resumen de la IA. `CONTACT_VARIABLES` sigue siendo las cuatro que comparte el Diseñador IA; las demás están en `CONTACT_EXTRA_VARIABLES`.

**Cuándo se leen.** Al arrancar (`existing-wins`: lo que trae el disparador gana, como siempre), **al retomar después de una espera** (`fresh-wins`: si cambió el vendedor, el mensaje usa el nuevo) y después de «Crear o actualizar contacto» (`fresh-wins`). Si la lectura falla, el flujo sigue con lo que tenía.

**Nombres nuevos para lo que no seguía la regla** (`lib/flow-engine/variable-aliases.ts`, puro). `resolveVariablePath` y el simulador miran primero la ruta tal cual y, si no existe, la del alias: lo publicado no cambia y los nombres viejos siguen funcionando. El selector ofrece solo los nuevos (`preferredName`).

| Nuevo | De siempre |
|---|---|
| `form.answer.x`, `form.answer_raw.x` | `answer.x`, `answer_raw.x` |
| `booking.answer.x` | `booking.answers.x` |
| `message.text`, `message.origin.*` | `message`, `message_origin.*` |
| `comment.text`, `comment.id`, `comment.author_name`, `comment.post_id` | `comment_text`, `comment_id`, `commenter_name`, `post_id` |
| `email.subject`, `inactivity.hours` | `email_subject`, `inactivity_hours` |
| `event.type`, `event.source`, `event.tag_name`, `event.value`, `event.role`, `event.reason`, `event.level`, `event.previous_level` | `event_*` |
| `ai.response`, `contact.result`, `contact.fail_reason` | `ai_response`, `contact_result`, `contact_fail_reason` |

**Respuestas de la agenda en el selector.** El esquema de los disparadores de agenda suma las preguntas propias del formulario de reserva de los eventos elegidos (o de todos): `bookingAnswerSchema`, ruta `booking.answers.<clave>`, que «Condiciones» ya sabía leer.

**El selector.** Un solo componente (`components/flow-builder/panels/variable-chips.tsx`): botón «Insertar variable», lista agrupada con nombre y `{{ruta}}`, y buscador con más de 12. Grupos y nombres en `lib/flow-engine/variable-labels.ts`; los rótulos del disparador y los nombres de los campos personalizados llegan por `VariableLabelsProvider` desde el panel lateral. Ningún panel arma su propia lista de fichas; una variable fija nueva lleva su nombre en `variable-labels.ts`.

**Broadcasts** entienden también `{{contact.custom.x}}` (igual a `{{custom.x}}`).

**Lo que no cambió:** el Diseñador IA, las secuencias, la banca de recursos y las condiciones (leen las rutas reales). El panel «Probar» sigue sin datos reales del contacto.

## Links del sistema en los mensajes (4/12/2026, sin migración)

En un email (lienzo y editor de pasos), el correo de la copia de un contrato y un mensaje de WhatsApp, el destino de un enlace se elige con **«Elegir del sistema»** (Enlace → «Elegir del sistema»; en un mensaje de texto, el botón «Link del sistema»). Nadie escribe `{{form_link…}}` a mano. Reglas puras en `lib/editor/system-links.ts`; la lista sale de `loadSystemLinkTargets` (`lib/actions/system-links.ts`, sobre `loadLinkDestinations`).

- **Un formulario o contrato publicado** queda como `{{form_link.<slug_con_guion_bajo>}}`: el link personal, firmado con el contacto y, si el flujo los trae (`service.id`, `sale.id`), su servicio y su venta (`resolveFormLinkVariables`). Así un contrato abre con las variables de la venta completas. Un id suelto en la URL (`?servicio=…`) el sistema lo ignora a propósito (`lib/forms/signed-link.ts`).
- **Una agenda** queda con su link público y, en un email, `?name={{contact.display_name}}&email={{contact.email}}&phone={{contact.phone}}` (el correo de la copia, sin teléfono: no lo tiene). En un mensaje de texto, sin datos: un mensaje no adapta las variables a la URL.
- **«Enviar WhatsApp a un número» firma el `{{form_link…}}`** con el contacto del flujo o el del número (antes lo mandaba crudo). Sin contacto, o si no se puede firmar, se saca del texto.
- **Red de seguridad** (`lib/flow-engine/link-problems.ts`): publicar (y guardar desde un editor de pasos) se frena si un enlace apunta a una variable que no es una dirección (`{{service.id}}`: el email saldría sin link) o a un formulario sin publicar (en el editor de pasos, solo si la automatización ya corre). Qué variable sola es una dirección lo decide `isLinkVariable`.
- En el correo de la copia del contrato, los «Link a…» ya no son variables: van por el mismo botón.

## Condiciones: producto y variante de la lista, incompletas y duplicar (5/12/2026, sin migración)

- **«Producto (de la lista)» y «Variante (de la lista)»**: los disparadores de servicio (`service.product_id`,
  `service.variant_id`) y de venta/pago (`sale.product_id`, `sale.variant_id`) los ofrecen como `single_select`
  por id. Las opciones salen de `loadProductVariantOptions` (`lib/catalog/condition-options.ts`; incluye lo
  archivado, la variante se lee «Producto · Variante»); si la lectura falla, esos dos campos no se ofrecen. Los
  campos por nombre (`service.variant`, `sale.variant_name`) siguen como estaban: comparar por nombre se rompe si
  alguien renombra la variante, por id no. Las variables las arman `serviceVariables` y `salesVariables`.
- **Una condición sin valor nunca se cumple** (`condition-eval.ts`): `is`, `is_not`, `contains`, `not_contains`,
  `includes` y `not_includes` con el valor vacío dan `false` (antes `is_not ""` y `contains ""` dejaban pasar a
  todos). Los seis operadores viejos guardados sin tipo no cambiaron.
- **No se publica un Condiciones a medio armar** (`branchNodeProblems`, `lib/flow-engine/branch-problems.ts`,
  dentro de `configProblems`): sin dato, sin operador, sin valor, sin «hasta» o un camino sin condiciones. Solo
  mira los pasos que se alcanzan desde el disparador. El editor de pasos ya lo frenaba con `treeConditionProblems`.
- **Duplicar en el lienzo** (`duplicateNodes`, `lib/automations/canvas-duplicate.ts`): botón «Duplicar paso» del
  panel o Ctrl/Cmd + D sobre lo seleccionado. Copias con ids nuevos, corridas al costado y sin conectar a lo
  anterior; se copian solo las flechas entre los pasos copiados. Un Condiciones copiado recibe ids de camino
  nuevos (y sus flechas se remapean). «Crear tarea» con clave sale sin clave, con aviso. El disparador no se duplica.
- **Duplicar un camino** en el editor de pasos (`duplicateBranchPath`, `lib/automations/step-tree-edit.ts`):
  condiciones y todos sus pasos (anidados incluidos) con ids nuevos, como «Copia de X», hasta el tope de caminos.
  Una Condiciones entera no se duplica ahí porque tiene que ser el último paso de su lista.

## Varios pasos, fases y valores en un mismo disparador (6/12/2026, sin migración)

- **«Qué paso» / «Qué fase»** de los disparadores de Servicios por evento (`service_item_completed`,
  `service_item_overdue`, `service_phase_started`, `service_phase_completed`) tienen dos modos
  (`lib/services/key-filter.ts`):
  - **«Es cualquiera de»**: `item_keys` / `phase_keys`, claves exactas de una o varias variantes. Vacía = cualquiera.
    El panel tiene «Sumar los que se llaman igual» (`sameNameKeys`): en un clic, el mismo nombre en las variantes del
    alcance (cada variante tiene sus claves al azar).
  - **«Contiene»**: `item_match: "contains"` + `item_name_contains` (lo mismo con `phase_`). El evento trae la clave,
    no el nombre: lo compara `nameFiltersMatch` (`registry/service-triggers.ts`) leyendo el camino de la variante al
    disparar, sin mayúsculas ni tildes. Una variante nueva con ese nombre entra sola; renombrar el paso lo saca. Si la
    base no contesta, `AutomationEventRetryableError` (`lib/flow-engine/event-retry.ts`): el evento se reintenta.
    El panel muestra «Hoy coincide con» (`nameMatchesPreview`). Vacío no se publica (`serviceKeyProblems`).
- **Lo viejo se sigue entendiendo**: `item_key` / `phase_key` solos se leen como «Es cualquiera de» uno
  (`readKeyFilter`); al guardar desde el panel se reescribe al formato nuevo (`writeKeyFilter`, con `null`).
- **Los relativos y periódicos** (`service_relative`, `service_phase_periodic`) siguen con UNA clave: los calcula
  `svc_daily_run` en la base.
- **Workflows del camino**: `slotsOf` ubica una automatización en TODOS los pasos que cubre (por variante, `variant_ids`
  o el producto). `slotOf` sigue siendo «de un solo lugar» (una clave, vieja o lista de uno) y es lo único que pausan
  los huérfanos y copia duplicar un paso; una de varios pasos o de «Contiene» nunca se pausa ni se copia sola.
- **«Evento del CRM»** acepta varios valores (`values`, `lib/flow-engine/crm-event-values.ts`; el `value` viejo se lee
  como lista de uno): varias etiquetas, campos o motivos separados por coma, y varios estados del pipeline del mismo
  rol (`setter:a`, `setter:b`). Alcanza con que coincida uno. «Cambió la calificación» sigue de un solo valor.
