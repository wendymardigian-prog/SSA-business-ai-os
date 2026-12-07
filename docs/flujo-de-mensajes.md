# Flujo de mensajes y política de datos

Dónde vive cada mensaje, quién lo escribe y cuánto dura. Hasta la Fase 3 esto
estaba solo en comentarios sueltos y la respuesta cambiaba según el archivo que
abrieras.

## La regla corta

> **Se guardan los mensajes de todos los canales. La bandeja los sigue leyendo
> de donde los leía siempre.**

Son dos cosas distintas y conviene no mezclarlas: **dónde se escribe** cambió en
la Fase 3, **de dónde se lee** no.

## Qué se guarda

Cada mensaje que entra o sale deja una fila en `messages`, con:

- el texto,
- los metadatos (dirección, fecha, quién lo mandó),
- el **link** a la imagen, el video o el audio.

**El archivo nunca se guarda.** De la media queda la URL que da la plataforma y
nada más.

## Los dos ids de un mensaje

Un mensaje de Instagram tiene dos identificadores y se guardan los dos, en
columnas distintas, porque sirven para cosas distintas. Es la fuente de error
más fácil de cometer en esta parte del sistema.

| Columna | Qué guarda | Para qué |
|---|---|---|
| `platform_message_id` | El id de **Zernio** (webhook y `recordSend`) | Es la columna del índice único `(conversation_id, platform_message_id)`. La usan el envío, la lectura de la bandeja (`toInboxMessage`) y el backfill |
| `platform_native_message_id` | El id de **Meta** (el `mid` largo) | El handle para un pedido de borrado o un reclamo de soporte ante Meta. **Y la segunda clave de deduplicación del backfill** |

**Ojo: el endpoint de historial de Zernio devuelve en `id` el id nativo de
Meta, no el de Zernio.** Verificado contra la API real el 24 de septiembre de
2026: un mensaje guardado por webhook con `platform_message_id = 6ab5…` (24
hex, ObjectId de Zernio) y `platform_native_message_id = aWdf…` vuelve del
historial con `id = aWdf…` y sin otro campo de id. La versión anterior de este
documento afirmaba lo contrario, y con esa suposición el backfill habría
duplicado todos los mensajes entrados por webhook.

Por eso el backfill deduplica contra **las dos columnas** y, como red de
seguridad, contra dirección + fecha (al milisegundo) + texto. Sus filas llevan
el id del historial en `platform_message_id` (para que la segunda corrida lo
descarte por el índice) y, si tiene forma de id de Meta, también en
`platform_native_message_id`. El receptor de webhooks sigue guardando los dos
ids, cada uno en su columna.

## De dónde lee la bandeja

| Canal | Escribe | **Lee** |
|---|---|---|
| Instagram (Zernio) | el receptor, en `messages` | **la API de Zernio**, en vivo |
| WhatsApp (Evolution) | el receptor, en `messages` | `messages` |

Para Instagram es un **dual-write**: se guarda en paralelo y la lectura no
cambió. Es a propósito, hasta tener confianza en la data local. Moverla es un
cambio de una línea en `app/api/v1/messages/route.ts`, y tiene una consecuencia
a tener en cuenta: el hilo de Zernio trae los salientes mandados **desde
cualquier lado** (incluida la app de Instagram en el teléfono), mientras que la
tabla local solo tiene los que salieron por el sistema.

## El guardado es siempre (ya no hay interruptor)

Los entrantes de **todos los canales conectados** (Instagram por Zernio,
WhatsApp por Evolution y los que vengan) se guardan siempre en `messages`. Los
comentarios, también (`social_post_comments`). No hay nada que prender ni apagar
en Ajustes.

Hasta octubre de 2026 existía `workspaces.persist_zernio_inbound` (Ajustes →
Guardado de mensajes) para apagar el guardado de Instagram mientras se confirmaba
si persistir el contenido de los DMs entraba en los términos de Zernio y de Meta.
Se decidió guardar siempre: el agente lee el historial de esta tabla y los
dashboards cuentan sobre ella.

- La columna `persist_zernio_inbound` **sigue en la base y ya nadie la lee**. Se
  borra más adelante, con el orden de siempre (primero el código desplegado).
- `scripts/purge-zernio-inbound.mjs` sigue sirviendo para borrar a mano lo
  guardado de Zernio si algún día hiciera falta.
- La retención de 12 meses (`purge_old_messages`) vale para todos los canales.

## Retención

| Qué | Cuánto dura | Quién lo borra |
|---|---|---|
| Mensajes crudos | **12 meses** | `purge_old_messages`, cron diario a las 5:00 UTC |
| Mensajes de un contacto borrado | 30 días desde el soft delete | `purge_soft_deleted` los arrastra por las FK en cascada |
| Agregados de dashboards | indefinido | — (son conteos, sin texto ni datos personales) |

Dos aclaraciones que suelen sorprender:

- **"No contactar" no borra nada.** Esa marca dice que no le escribamos más, no
  que borremos lo que dijo. Sus mensajes siguen la retención normal.
- **No hay soft delete en `messages`.** El borrado es físico. Un `deleted_at`
  dejaría el texto del lead en la base aparentando estar borrado, que es lo
  contrario de lo que la política se compromete a cumplir.

## El historial de WhatsApp (revisión, 30/10/2026)

WhatsApp no tiene una API de historial: lo único que existe es lo que WhatsApp le
manda a Evolution **cuando se escanea el QR** (el historial reciente, salvo que la
instancia tenga `syncFullHistory`) y lo que Evolution recibe desde entonces. Evolution
lo guarda en su propia base si su `DATABASE_SAVE_DATA_HISTORIC` está prendido.

**La revisión** (Canales → la tarjeta del número → "Historial" → "Revisar historial")
lee esa base, sin escribir nada y sin hablar con WhatsApp, y dice cuántas
conversaciones con personas hay guardadas, cuántas no están en la bandeja, cuántos
mensajes y desde cuándo, y si hay mensajes de antes de conectar el número.

## Importar el historial de WhatsApp (5/11/2026)

La tarjeta del número → "Historial" → **Importar**, con confirmación. Pide
`channels.manage`. Corre en la cola por partes (`whatsapp_history_import`,
`lib/whatsapp-history/run-import.ts`; las reglas, puras, en `import-state.ts` e
`import-chat.ts`) y guarda el avance en `channels.inbox_import`, con su propia forma
(`kind: "whatsapp_history"`). Lee solo la base de Evolution: no le pide nada a WhatsApp.

- **Por chat, no por mensaje.** La identidad sale del chat entero: el teléfono puede
  estar en cualquier mensaje de un chat con `@lid`, y mirarlos de a uno partiría a la
  persona en dos contactos. Sin teléfono en ninguno, la identidad es el `@lid`.
- **Los chats se recorren por su id, no por fecha**: uno que recibe un mensaje nuevo
  no cambia de lugar, así que ninguno se saltea.
- **Es historia.** No suma no leídos ni dispara automatizaciones, el agente, reglas de
  asignación o toques. Los eventos que nacen de crear el contacto (`contact_created`)
  se marcan procesados y su `sales_contact_eval` se cancela. Una conversación que ya
  existe no cambia de estado, responsable ni no leídos; las nuevas sin movimiento hace
  más de 7 días nacen cerradas, para no llenar "Esperando respuesta".
- **Volver a importar no duplica**: índice único `(conversation_id, platform_message_id)`.
- **Los archivos no se traen**: el adjunto queda en `none` (la burbuja dice qué tipo
  era). Reacciones, votos y avisos de protocolo no entran, y un chat sin ningún mensaje
  real no crea un contacto.
- **El historial completo se pide al crear el número** (`syncFullHistory` en
  `/instance/create`): WhatsApp solo lo manda al escanear el QR. Un número viejo lo pide
  al reconectar (`ensureFullHistory`): se cierra la sesión en el teléfono, se toca
  Reconectar y se escanea. Cuánto manda lo decide WhatsApp.
- **Ojo:** cada chat pasa a ser un contacto, también los personales, y puede entrar en
  un broadcast por WhatsApp (que va a quien ya le escribió al número). Por eso es un
  botón con confirmación y no algo automático.

## Reconectar un número de WhatsApp sin repetir ni perder (00544, 2/12/2026)

Al reconectar un número, WhatsApp vuelve a mandar mensajes viejos, y el registro de
eventos (`webhook_events`) solo recuerda 48 horas. Antes, un mensaje viejo repetido no
se guardaba dos veces pero pasaba por el camino de uno en vivo: `increment_unread`
(un no leído, `last_message_at = now()`, el preview pisado con el texto viejo y el chat
reabierto), y después automatizaciones, «no contactar», secuencias y el agente. Por
eso todo quedaba «no leído» y la lista se desordenaba. Y lo que llegaba mientras el
número estaba caído quedaba en la base de Evolution (WhatsApp lo manda al escanear el
QR, pero no por el webhook) y solo entraba con «Importar historial».

- **Uno que ya tenemos no hace nada** (`whatsappMessageAlreadyStored`,
  `lib/whatsapp-history/late-inbound.ts`): se mira por `platform_message_id` en las
  conversaciones del canal antes de tocar el contacto. El eco EN VIVO de un envío
  nuestro sigue el camino de siempre (descarta los borradores pendientes). Si dos
  entregas del mismo entrante chocan en el insert (`InsertedMessage.duplicate`), la
  segunda no dispara los bots.
- **Uno tardío que no teníamos** (`classifyInboundTiming`: su fecha es de más de 10
  minutos antes de llegar, `lib/whatsapp-history/late-message.ts`) se guarda como
  historia por el camino de la importación (`saveHistoricChat`): con su fecha real, sin
  automatizaciones, agente, toques, secuencias ni «no contactar». La media se trae igual.
- **El no leído lo decide la base** (`note_late_inbound`, 00544, solo `service_role`):
  bloquea la conversación y, si el último mensaje real es uno de los entrantes recién
  guardados, suma uno por cada uno posterior a nuestra última respuesta y reabre una
  cerrada (una pospuesta no se toca). Fecha y preview los sigue poniendo el trigger del
  último mensaje (00265/00356). Una conversación NUEVA que queda esperando respuesta
  pasa por las reglas de asignación.
- **Al volver a conectarse se trae solo lo que falta** (`whatsapp_gap_sync`,
  `lib/whatsapp-history/gap-sync.ts`). Lo encola el que ve primero que el número volvió:
  el webhook `connection.update` `open`, la pantalla del QR, «Actualizar» o el control
  de salud, siempre que antes no estuviera `connected`. Desde cuándo (`since`) se fija
  en ese momento: el último `last_message_at` del canal menos una hora, con tope de 14
  días (`gapWindowStart`); un canal sin mensajes no recupera nada (eso es «Importar
  historial»). Dos pasadas, a los 2 y a los 15 minutos (WhatsApp manda el historial de a
  poco); lee la base de Evolution de lo más nuevo hacia atrás (`findRecentStoredMessagesPage`,
  hasta 50 páginas de 200) y guarda por chat con `saveLateChat`. No corre si hay una
  importación completa en curso. Un fallo de Evolution reagenda a 1, 5 y 15 minutos.
- **«Desconectar»** (`POST /api/v1/channels/whatsapp/[channelId]/disconnect`,
  `channels.manage`) cierra la sesión (`logoutInstance`) y conserva el canal, la
  instancia y todo el historial; marca `disconnected_notified_at` para que el control de
  salud no avise una caída a propósito. **«Eliminar»** sigue borrando todo (cascada
  desde `channels`) y ahora pide escribir el nombre del canal.

## WhatsApp sin teléfono (`@lid`, 30/10/2026)

WhatsApp ya no siempre comparte el número de la persona: a veces la identifica con
un `@lid` (`98765432101234@lid`), un id interno. Evolution 2.3.7 lo reemplaza por el
teléfono antes de mandarnos el webhook **solo cuando lo sabe** (`key.remoteJidAlt`;
otras versiones lo mandan en `senderPn`, `participantPn` o `participantAlt`). Si nos
llega un `@lid`, nadie sabe el número.

Hasta el 30/10/2026 el receptor descartaba esos mensajes y la conversación, que se
veía en el celular, no entraba nunca. Ahora:

- La identidad es el teléfono o, si no hay, el `@lid` (`lib/whatsapp-sender.ts`). El
  contacto nace con el nombre del perfil de WhatsApp (o "Contacto de WhatsApp") y sin
  teléfono, y se le responde al `@lid` (Evolution lo acepta como destino).
- Si esa persona después llega con su número, sigue en el mismo contacto y se le suma
  el teléfono. Si llega por otro lado sin pasar por el `@lid` (por ejemplo, alguien
  le carga el número a mano en otro contacto), pueden quedar dos: se juntan con la
  fusión de contactos.
- Grupos, estados, difusiones y canales de WhatsApp siguen afuera: no son un lead.

## Las conversaciones que entran (importación de Zernio, 00267)

Una conversación de Instagram entra a la tabla `conversations` por uno de estos
caminos. Ninguno dispara automatizaciones ni el agente salvo el primero:

1. **Un mensaje de la persona** (`message.received`): el de siempre.
2. **El eco del primer mensaje del negocio** (`message.sent`): si el negocio
   escribió primero (desde el celular, o una automatización de comentarios
   mandó el DM) y la persona todavía no contestó, `handleMessageSentEcho` crea
   el contacto y la conversación con la persona que Zernio manda en
   `conversation` (`ensureZernioConversation`, sin no leídos). Antes se
   descartaba con "conversación no encontrada".
3. **El aviso de conversación nueva** (`conversation.started`): lo mismo, sin
   mensaje. Es el cinturón de seguridad del 2. Una instalación que ya existía lo
   recibe recién después de tocar **"Sincronizar canales"** una vez (así Zernio
   suma el evento al webhook).
4. **La importación** (trabajo `inbox_import` de la cola): trae las
   conversaciones que la cuenta ya tenía. Recorre TODO lo que Zernio tenga,
   activas y archivadas, de a 100 por vuelta, sin tope. Arranca al guardar la
   clave de Zernio, al conectar una cuenta y con "Sincronizar canales", y se
   repite sola **a las 24 horas y a los 7 días** de la primera, porque Zernio
   sigue trayendo el historial viejo de Instagram un rato después de conectar y
   no avisa cuando termina. Ante un 429 o un 5xx espera 1, 5 y 15 minutos y
   vuelve a pedir la misma página; después queda "incompleta" con el motivo y
   un botón **Reintentar** en la tarjeta del canal. El avance vive en
   `channels.inbox_import` (lo lee y lo pinta `lib/channels/import-status.ts`);
   las reglas, puras, en `lib/inbox-import/state.ts`, y lo que habla con la base y
   con Zernio en `lib/inbox-import/run.ts`.

**Antes de la 00267 la importación se cortaba en 200 por cuenta** y corría una
sola vez: todo lo anterior a las 200 más recientes nunca entraba, y volver a
sincronizar miraba las mismas 200. Se vio en un cliente (dos cuentas con
exactamente 200 importadas) el 28/10/2026. Plan y diagnóstico en
`docs/instagram-importacion/PLAN.md`.

**El techo de Meta sigue:** de antes de conectar la cuenta, Zernio puede traer
hasta 500 conversaciones. Más atrás no existen por API. Y las conversaciones de
una cuenta donde OTRA app es la dueña del hilo (ManyChat como app principal)
no le llegan a Zernio: eso se cambia en Meta, no acá.

La importación trae la conversación, no sus mensajes viejos: en Instagram la
bandeja lee el hilo en vivo de Zernio, así que se ven igual. Copiarlos a
`messages` es el backfill de abajo.

## El contacto sin identificar (00296 y 00298, 6/11/2026)

Cuando el negocio o ManyChat le escribe a alguien que nunca interactuó, Instagram
no da su nombre ni su usuario: solo el id. El contacto se guarda igual, con el id
como nombre, pero **queda oculto hasta saber quién es**:

| | Hasta identificarse | Después |
|---|---|---|
| Contactos | Oculto (`is_anonymous`), filtro «Sin datos» | Visible, también si solo escribió |
| Bandeja | Oculto si nunca escribió, filtro «Sin identificar» | Visible |
| Asignación y «Contacto creado» | No corren | Corren una vez |
| Toques y mensajes | Se guardan | Son los mismos, en el mismo contacto |

Deja de estar oculto de tres maneras, sin mover ni fusionar nada:

1. **Responde.** El chat aparece en la Bandeja y el contacto en Contactos en el
   momento (`contact_wrote_at`, `first_inbound_at`), aunque todavía no se sepa quién
   es: una persona de WhatsApp con solo su `@lid` nunca se completa sola. En Instagram
   Zernio trae el perfil: desde el 28/10 respondió el 22 % y todos quedaron
   identificados.
2. **Comenta.** El comentario trae el @ y el nombre (`completeProfileFromComment`).
3. **Alguien carga un dato** en la ficha.

Una conversación vieja sin `contact_wrote_at` puede tener mensajes de antes de que se
guardaran los entrantes. Vuelve sola con cualquier mensaje nuevo y se ve con el filtro.

El costo: la lista de la Bandeja mira el contacto de cada chat que nunca escribió
(unos 110 ms con 600). Si esos chats pasan los 10.000, conviene guardar el dato en una
columna en vez de calcularlo.

## Backfill

`scripts/backfill-zernio-messages.mjs` trae lo que la API todavía tenga. El
techo es de Meta y no se puede mover: **500 conversaciones por cuenta y 500
mensajes por conversación**. Lo anterior no existe para nadie.

Se corre a mano desde la raíz del repo. Sin flags es una **simulación** (no
escribe nada); con `--apply` escribe; con `--limit=N` prueba con pocas
conversaciones.

```bash
node scripts/backfill-zernio-messages.mjs
```

**Hay que volver a correrlo unos días después de cada pasada.** El replay de
Meta hacia Zernio corre en segundo plano y puede terminar después del primer
barrido: el propio SDK recomienda no confiar en una sola pasada. Correrlo de
nuevo es gratis, la deduplicación descarta lo que ya está y solo suma lo que
apareció en el medio. La primera pasada en firme fue el 24 de septiembre de
2026 (ver `BITACORA.md`); **la segunda conviene hacerla en la semana del 1 de
octubre de 2026.** Mientras la ventana de 500 mensajes por conversación siga
corriéndose, lo que se cae del borde no lo recupera nadie.

Zernio limita la cantidad de llamadas seguidas ("Rate limit exceeded. Please
retry after N seconds"): el script espera lo que pide y reintenta hasta tres
veces por página, así que una corrida completa de ~580 conversaciones tarda
varios minutos. Es normal.

No trae los mensajes que el remitente borró (`isDeleted`), por la misma regla de
Meta que se honra en la retención.

## Cuándo se reabre una conversación (00354, 8/11/2026)

Una conversación cerrada se reabre en dos casos:

- **Escribe el contacto**: lo hace el receptor (`lib/inbound.ts`), como siempre.
- **Sale un mensaje nuestro**, venga de donde venga (bandeja, broadcast,
  automatización, secuencia, agente o el teléfono): lo hace la base, con el
  trigger `messages_zzz_reopen_conversation` (función
  `messages_reopen_conversation`). Una sola regla para todo lo que sale.

El trigger reabre solo si el mensaje **salió** (ni `failed` ni `pending`; un
reintento que sale también cuenta), es **reciente** (creado hace menos de 10
minutos: lo importado del historial trae su fecha vieja y no reabre nada) y la
conversación se cerró **antes** de ese mensaje (responder y cerrar la deja
cerrada). Una conversación pospuesta (`snoozed`) no se toca, y `closed_at` se
conserva. Nunca tumba el insert de un mensaje.

Por qué: un broadcast de WhatsApp a chats importados del historial (que nacen
cerrados) quedaba guardado como último mensaje, pero la conversación seguía
cerrada y la bandeja, que muestra «Abiertas», no la mostraba. Al aplicarla se
reabrieron las conversaciones de broadcasts que ya habían salido (27, el
8/11/2026 UTC, versión `20261108190520`).

`node scripts/verify-chat-awaiting.mjs --despues-de-00354` prueba los casos.

## Quién escribió cada mensaje

`messages` distingue cuatro autores, todos nullables:

| Columna | Quién |
|---|---|
| `sent_by_user_id` | una persona del equipo |
| `sent_by_flow_id` | un flow del builder |
| `sent_by_node_id` | el nodo puntual — **declarado desde la 00001 y nunca escrito**. Deuda conocida |
| `sent_by_agent_id` | el agente de IA. FK a `agents` desde la 00058. El run que lo generó queda en `agent_run_id` (00059) |

## Qué pasa después de guardar un entrante

En `runInboundAutomation` (`lib/inbound.ts`), en este orden:

1. **Conversación tomada a mano** (`is_automation_paused`): los flows no corren.
2. **Palabra clave global** (STOP, START): consume el mensaje.
3. **Sesión de flow esperando respuesta** (un "Esperar respuesta"): se retoma con
   este mensaje, **matchee o no un trigger**.
4. **Triggers de flows**: el primero que matchee arranca su flow.
5. **Agente de IA**: `runInboundAutomation` devuelve quién reclamó el mensaje y,
   si nadie lo hizo, `maybeScheduleAgentTurn` agenda el turno del agente. Ver
   [agente-ia.md](agente-ia.md).

Desde la Fase 3 los envíos manuales desde la bandeja también se guardan en
`messages` (con `sent_by_user_id`), para Instagram y WhatsApp: el agente lee el
historial de la base y necesita ver lo que contestó una persona.

El paso 3 cambió en la Fase 3 (Bloque 2a). Antes el chequeo de la sesión en
espera vivía adentro de `executeFlow`, que solo se llamaba si algún trigger
reclamaba el mensaje: una conversación parada en "Esperar respuesta" quedaba
dormida si la respuesta del lead no matcheaba nada. Con el agente de IA eso
hubiera sido peor: el agente se habría llevado las respuestas que el flow estaba
esperando. Test de regresión: `lib/flow-engine/resume-on-inbound.test.ts`.

## Dónde mirar

| Archivo | Qué hace |
|---|---|
| `lib/inbound.ts` | `insertMessage` y `persistInboundMessage`: la puerta por la que pasan los entrantes |
| `app/api/webhooks/late/route.ts` | receptor de Zernio (HMAC, idempotencia, ack inmediato) |
| `app/api/webhooks/evolution/route.ts` | receptor de WhatsApp |
| `app/api/v1/messages/route.ts` | de dónde sale el hilo para la bandeja |
| `lib/zernio-message.ts` | traduce la respuesta de Zernio (tres trampas documentadas ahí) |
| `lib/backfill-messages.ts` | el backfill |
| `lib/inbox-import/` y `lib/inbox-sync.ts` | la importación de conversaciones de Zernio (00267) |
| `scripts/verify-message-persistence.mjs` | la verificación contra la base real |

## Los adjuntos (Mejoras de Chat)

Hasta esta fase `messages.attachments` era una columna `jsonb` libre y cada
origen escribía una forma distinta: el objeto de email, el array crudo de Zernio,
el nodo crudo de Baileys y lo que registraba un flow al enviar. Cuatro formas
quiere decir que la burbuja no podía decidir qué pintar.

Ahora se guarda **una sola forma**:

```ts
{ v: 2, items: ChatAttachment[] }
```

Cada item dice qué es (`kind`), dónde está el archivo (`storagePath`), de dónde
vino (`sourceUrl`, sólo como respaldo) y en qué estado está:

| `status` | Qué significa |
|---|---|
| `pending` | Se está bajando del proveedor |
| `ready` | Está en nuestro bucket, se puede reproducir |
| `failed` | No se pudo bajar; `error` dice por qué, en castellano |
| `none` | No hay archivo que bajar (una ubicación), o ya no está (media vieja, o purgada por retención) |

**Los cuatro formatos viejos se siguen leyendo.** `parseAttachments`
(`lib/messages/attachments.ts`) los adapta al vuelo: no hubo backfill y no hay
fecha de corte. Lo único que no vuelve es el archivo de los mensajes anteriores,
porque su URL ya venció: esos se ven como "ya no disponible".

### Y el archivo, ¿dónde vive?

En el bucket privado `chat-media`, en
`<workspace_id>/<conversation_id>/<message_id>-<n>.<ext>`. El primer segmento es
el workspace y el segundo la conversación.

**Quién lo lee (00313, noviembre 2026):** Owner y Admin, todo lo de su workspace; un
Member, solo lo de una conversación que ve (`can_see_conversation`), lo de un grupo que
ve (`<ws>/groups/<grupo>/…`, `can_see_whatsapp_group`) y las carpetas compartidas
del negocio (`<ws>/library/…`, la banca, y `<ws>/stickers/…`). Cualquier otra forma
de path no la lee un Member: **un archivo nuevo en `chat-media` tiene que usar una de
esas formas** o sumarse a `public.can_read_chat_media`. Los adjuntos de email
(`<ws>/<id del email>/…`) siguen la conversación de su mensaje
(`public.can_read_email_attachment`). Antes alcanzaba con ser miembro del workspace.

Se copia dentro del `after()` del webhook y no en la cola, por una razón
concreta: la URL que da Instagram es del CDN de Meta y vence, y WhatsApp borra la
media de su servidor pasado un tiempo. Si se esperara al cron del minuto, a veces
se llega tarde y después no hay nada que escuchar ni que transcribir.

Los adjuntos de **email no se movieron**: siguen en su bucket
`email-attachments`, con su ruta de descarga, y se ven igual que antes. El item
lleva `meta.bucket` para que la burbuja firme donde corresponde.

### Cuánto dura

El **archivo** se borra a los 180 días (configurable por workspace; `0` es no
borrar nunca), en el mismo cron diario que limpia la media publicada. El item
conserva todos sus metadatos y queda en `none`.

La **transcripción nunca se borra por retención**. Es texto, pesa nada, y es el
contexto con el que el agente entiende la conversación: borrarla sería ahorrar
bytes a cambio de que el agente se olvide de lo que le dijeron. Sigue la
retención de 12 meses de los mensajes, que no cambió.

## Lo que no está resuelto

**Tres sistemas reciben los mismos DMs de la misma cuenta de Instagram** (este
OS, WenOS y Agente Chat). No genera duplicados acá —cada sistema tiene su base—,
pero desde la Fase 3 este sistema **guarda el contenido** de esos DMs. Va junto
con la confirmación de los términos de Zernio y Meta, porque es la misma
conversación.

## Reacciones (00237, 16/10/2026)

Una reacción NO es un mensaje: vive en `message_reactions` (una por actor y mensaje; quitarla pone `removed_at`).
Se guarda por el id con el que el PROVEEDOR conoce el mensaje, porque el hilo de Instagram se lee en vivo de Zernio y
muchos mensajes no tienen fila propia. Los dos webhooks la atajan antes del camino de los mensajes. Enviar: Evolution
(`sendReaction`, v1 y v2) y Zernio (`addMessageReaction` / `removeMessageReaction`, probando el id nativo y el propio).

## Mensajes borrados para todos (00356, 8/11/2026)

Cuando alguien borra un mensaje de WhatsApp «para todos» (el contacto, el teléfono del negocio, la API de Evolution o el botón de la bandeja), la fila **no se borra**: se marca con `deleted_for_everyone_at`, `deleted_for_everyone_source` (`contact`, `business` o `app`) y, desde la bandeja, `deleted_for_everyone_by`.

- **Un borrado no es un mensaje.** Evolution 2.3.7 lo avisa por `MESSAGES_DELETE` y por `MESSAGES_EDITED` (ahí manda cualquier `protocolMessage`, también el de borrar); el receptor los ataja antes del camino de los mensajes, como las reacciones (`lib/messages/revoke.ts`, puro, con lo que se verificó en el código de Evolution). Un `protocolMessage` que llegara por `messages.upsert` también se ataja y nunca entra como un mensaje vacío. Una edición se ignora por ahora.
- **Por la API, `data.id` es el id de la base de Evolution, no el de WhatsApp**: el bueno es `data.key.id`.
- **La única puerta es `mark_message_deleted_for_everyone`** (solo `service_role`): busca por el id de WhatsApp dentro del canal y no pisa un borrado anterior (el aviso llega dos veces), salvo que el botón de la app le gana al eco de Evolution. Con la sesión de una persona no se puede escribir nada de esto (trigger `messages_guard_deleted_for_everyone`).
- **La bandeja** muestra «Mensaje eliminado» en gris, quién lo borró y «Ver lo que decía» para el equipo. La lista dice «Mensaje eliminado» si era el último (`messages_refresh_last_message`, con un trigger al marcar).
- **El agente y el resumen al cierre no lo leen** (`withoutDeletedMessages`).
- **«Eliminar para todos»** aparece en un mensaje nuestro de WhatsApp que salió hace menos de 2 días (`canDeleteForEveryone`), para quien puede responder por esa cuenta, con confirmación. Llama a `DELETE /chat/deleteMessageForEveryone/{instancia}`.
- **Un número conectado antes de este cambio no recibe los avisos de borrado** hasta que se vuelva a registrar su webhook (reconectarlo o guardar «Llamadas» una vez): los eventos se suscriben en `setWebhook`.
- Pendiente: los grupos (sus mensajes viven en `whatsapp_group_messages`) y las ediciones.

## Entregado y leído (00558, 7/12/2026)

Las tildes de cada mensaje nuestro, como en WhatsApp: ✓ gris salió, ✓✓ gris le llegó, ✓✓ azul lo leyó (una nota de voz escuchada cuenta como leída). Están en la burbuja (con la hora al pasar el mouse) y en la lista, al lado del «Vos: …».

- **WhatsApp** (Evolution 2.3.7): el aviso es `MESSAGES_UPDATE` (`keyId` = nuestro `platform_message_id`, `status` `DELIVERY_ACK` / `READ` / `PLAYED`). Lo lee `parseEvolutionReceipts` (`lib/messages/receipts.ts`): solo lo que mandamos nosotros (`fromMe`), nunca grupos ni estados. Un número conectado antes de este cambio recibe los avisos recién después de volver a registrar el webhook (abrir Grupos de WhatsApp una vez o reconectar).
- **Instagram** (Zernio): solo avisa la lectura (`message.read`); Instagram no tiene aviso de entrega. Se busca por el id de Zernio y el de Meta. Además el hilo en vivo de Zernio trae `readAt`, así que los mensajes viejos también se ven leídos. Una instalación vieja suma el evento al guardar la clave o al tocar «Sincronizar canales».
- **Un aviso no es un mensaje**: no pasa por `claimWebhookEvent` (es idempotente), no dispara automatizaciones ni el agente, no toca «Esperando respuesta» ni el no leído.
- **Una sola puerta**: `record_message_receipts` (solo `service_role`, `lib/messages/receipts-record.ts`). Solo avanza (leído implica entregado), no escribe si no cambia nada y nunca marca un entrante, un fallido o uno en vuelo. La guardia `messages_guard_receipts` cierra esas columnas a la sesión de una persona.
- **La lista** lee `conversations.last_message_receipt`, que mantiene `messages_refresh_last_message` (el mismo que elige el último mensaje). Un aviso sobre el último mensaje actualiza la conversación, y con eso el hilo abierto se vuelve a pedir: las tildes cambian solas sin publicar `messages` en Realtime.
- **Qué se dibuja** lo decide `lib/inbox/receipt-state.ts` (puro): canal con avisos (rama explícita por proveedor), saliente, ni fallido ni borrado ni email.
- Si la persona apagó la confirmación de lectura en WhatsApp, nunca llega el «leído»: queda ✓✓ gris.

## Una cuenta nueva en Zernio (22/10/2026)

Un DM entra a la bandeja solo si su cuenta tiene **canal** (`channels.late_account_id`): si no, el receptor responde 404 y el mensaje se pierde. Antes los canales se creaban solo al guardar la clave de Zernio o con «Sincronizar canales», así que una segunda Instagram conectada en Zernio después no recibía nada hasta apretar el botón.

Ahora el sistema escucha `account.connected` y `account.disconnected` (`SUBSCRIBED_EVENTS`):

- **De qué negocio es el aviso.** La cuenta nueva no tiene canal, así que se prueba la firma contra el secreto del webhook de cada negocio (`findWorkspaceForSignedEvent`); el que valida es el dueño. Sin firma válida, 401. Idempotencia con `webhook_events`.
- **Qué hace.** En el `after()` vuelve a leer la lista **completa** de Zernio y pasa por el mismo camino que el botón (`syncZernioChannels`, `lib/channels/zernio-channels.ts`): crea el canal nuevo (con el aviso a Owner y Admin si un rol no lo ve), trae sus conversaciones anteriores y sincroniza las cuentas de Social. Si Zernio no responde, **no se desactiva ningún canal**. Nunca lanza.
- **Instalaciones que ya existían:** el webhook registrado en Zernio suma los dos eventos la próxima vez que se guarda la clave o se aprieta «Sincronizar canales» (`ensureWebhookRegistered` corrige los eventos que faltan). Hay que hacerlo **una vez** después del deploy.


## Grupos y votos (noviembre 2026)

- Un mensaje de un grupo (`remoteJid` `@g.us`) se guarda en `whatsapp_group_messages` solo si el grupo está activado;
  si no, se ignora como antes. Nunca entra a `messages`.
- `group-participants.update` (quién entra o sale) se procesa para los grupos activados.
- Un voto de encuesta (`pollUpdateMessage`) NO es un mensaje: en un chat privado se ignora; en un grupo activado se
  guarda en `whatsapp_poll_votes`.

Detalle en [whatsapp-grupos.md](whatsapp-grupos.md).

## Links y vista previa

La tarjeta de la bandeja la armamos nosotros leyendo la página. **No es la que ve la otra persona**, y por eso el composer lo aclara.

| Canal | Lo que recibe la otra persona | En la bandeja |
|---|---|---|
| WhatsApp (Evolution 2.3.7) | Clicable. Evolution arma el preview al mandar, sin que se lo pidamos, si puede leer la página | Link y tarjeta |
| Grupos de WhatsApp | Igual, usan el mismo envío | Link, sin tarjeta |
| Instagram y demás redes por Zernio | Decide cada red. El SDK no tiene opción de preview para mensajes | Link y tarjeta |
| Email (Resend) | Link de verdad (`<a>`). El preview no existe en email | Link, sin tarjeta |

**Cuándo WhatsApp no arma el preview.** Según el código de Evolution y Baileys: si la página no trae título o no deja leerla, si tarda demasiado, o si redirige a otro dominio. Por eso un link con «Registrar el clic» (`/l/...`) o un acortador llegan clicables pero sin tarjeta. **Todavía falta confirmarlo en un celular.**

**Instagram.** Meta admite mandar links por texto, pero no documenta si se muestra preview. Si ManyChat es la dueña de los hilos, ningún envío del sistema sale (409 `not_thread_owner`). Si el link común no alcanza, Zernio permite botones y tarjetas (`buttons`, `template`), que no se usan todavía: las tarjetas no se ven en Instagram de escritorio.
