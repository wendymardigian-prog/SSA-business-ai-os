# Pendiente · Módulo Llamadas

Formato: **qué quedó** · **por qué** · **qué se decidió**.

## Punto de partida

- **`verify-knowledge.mjs` falla antes de empezar** (caso "un documento eliminado desaparece de la busqueda").
  - Por qué: el script usa el único workspace real (`limit(1)`) y, desde que hay un documento de Wendy cargado ("Scaling Systems - Rediseño de Oferta"), la búsqueda con similitud mínima 0 lo devuelve. La función SQL `match_knowledge_chunks` sí filtra `deleted_at`.
  - Decisión: no es culpa de esta corrida. Se corrige el script al final para que el caso mire solo el documento de prueba (cambio mínimo), y se anota acá.
- **`verify-rls.mjs` sin flag falla una línea** esperada (la 00143 ya está aplicada). Se corre con `--despues-de-00143`.
- **Hallazgo ajeno:** `analyzeAdsWithAi` (`lib/actions/ads-analysis.ts`) abre la corrida con el cliente del usuario; `agent_runs` no tiene policy de INSERT, así que probablemente no registra el costo. No se toca acá.
- **Hallazgo ajeno:** `purge_rate_limits` no la llama ningún cron.

## Decisiones

- **SPSP:** en el prompt se reemplaza "SalesXcelerator" por **"Scaling Systems Academy"** (decisión de Wendy; `workspaces.name` es "Wendy's Workspace", el nombre automático).

## Bloque L1

- **Un error que solo vio el servidor de desarrollo.** `validateFathomApp` era una función sincrónica exportada desde un archivo `"use server"`: Next lo rechaza ("Server Actions must be async functions") y ni el typecheck, ni el build, ni los tests lo veían. Se movió a `lib/fathom/app-validation.ts` y se **reforzó `lib/vault-boundary.test.ts`**: ahora falla si un archivo `"use server"` exporta una función sin `async`.
- **Colores de los puntajes.** El plano (§13.0) dice ámbar por debajo de 50 y verde desde 65; prevxcrm usa 55 y 70 con rojo abajo. Gana el plano: `lib/calls/badges.ts` es el único mapa y lo usan el número, la barra y el chip. Entre 50 y 64 el chip es neutro.
- **Tipos de aviso.** El plano habla de "+5 tipos" pero solo enumera tres. Se sumaron los tres que usa el módulo (`fathom_connection_error`, `call_analysis_budget`, `call_objection`); si L2/L3 necesitan otro, se suma entonces.
- **`createNotificationOnce` y el destinatario.** No miraba a quién iba el aviso: con una lista de destinatarios, solo el primero lo recibiría. Se sumó la opción `perRecipient` (por defecto no cambia nada).
- **`closer_emails` lo puede leer cualquier miembro.** Vive en `workspace_members`, cuya lectura no se achicó (columnas con `select("*")` en el código existente se romperían). Son correos alternos que el propio equipo ya conoce; si se quiere ocultarlos, hace falta una vista aparte. No se tocó.
- **Identidad de Fathom.** `fetchIdentity` usa un id de cuenta fijo (`fathom`): Fathom es una cuenta por persona, y un id fijo hace que reconectar actualice la misma fila aunque `/users/me` falle una vez y funcione la siguiente (con el id del plano, `fathom:` + userId, no se puede armar: no recibe el usuario).
- **`audit_log` sin `entity_type 'integration'`.** Conectar/desconectar Fathom se audita como `oauth_connection` (como ya hace Google Calendar).
- **Pendiente para la verificación en vivo (§18), que no se hizo:** que `/users/me`, el endpoint de transcripción, `recorded_by[]` con OAuth, la rotación del refresh token y el límite real de pedidos de Fathom funcionen como los usa prevxcrm. Todo se probó contra Fathom simulado.
- **El botón "Sincronizar ahora" y la tarjeta Mi Fathom** se probaron con tests y a la vista, pero no con una conexión real (no se conectó ninguna cuenta).


## Bloque L2 · decisiones y pendientes

- **`configurable` sigue siendo "tiene modo por lote".** El plano pedía `configurable: true` para Clasificación y Análisis de llamadas, pero `configurable` ya significa "tiene un modo por lote en `BackgroundSettings`" (lo lee `page.tsx`, lo fija `catalog.test.ts` y `CONFIGURABLE_AI_TASKS`). Para no mezclar dos cosas distintas, las tareas de llamadas llevan `configurable: false` y un campo propio `callTask` (`call_classification` | `call_analysis`) que activa su configuración propia en la pestaña. El efecto para quien usa la pantalla es el mismo.
- **El payload de `call_analyze` usa `manual` (no `regenerate`).** `manual: true` deja tomar una llamada que NO está `pending` (analizada, con error, por revisar); regenerar manda además `reason` y, con `falta_contexto`, `extraContext`. Es la misma idea que el `regenerate: true` del plano.
- **Reintentos propios del modelo.** Los handlers `call_classify` y `call_analyze` no lanzan por un fallo del proveedor (la cola reintentaría a los 10 s encima): reagendan ellos a 1, 5 y 15 minutos (`lib/calls/ai-retry.ts`). Una key inválida (401/403/400) no se reintenta; una respuesta cortada por largo es un error definitivo; un objeto que no cumple el esquema deja la llamada "Por revisar" (motivo `schema`).
- **Estados nuevos de "Por revisar"** (`status.ts`): `ai_off` (ninguna regla decide y la IA está apagada), `ai_error` (la IA no pudo clasificar), `schema`. Un tope de gasto en la clasificación deja `needs_review` con motivo `budget`; en el análisis deja `pending` con motivo `budget` y avisa a quienes tienen `calls.configure` una vez por día.
- **La pantalla de la tarea sigue siendo solo de Owner/Admin** (`requireWorkspaceAdmin`): un rol personalizado con `calls.configure` que no es Admin no la abre, aunque la acción de guardar sí le respondería. Abrirla a `calls.configure` toca el guard de toda la pantalla de Agentes IA: se deja para una decisión aparte. El ⚙ de la lista de Llamadas solo lo ve quien tiene `calls.configure`.
- **El esquema del análisis es más estricto que el texto del SPSP en dos cosas** (lo fija el plano): `resultado.categoria` es una de las siete de `OUTCOME_CATEGORIES` y el estado de una creencia es Firme / Parcial / Débil / No explorado. Si el modelo devuelve otra cosa, el análisis queda "Por revisar" (motivo `schema`) en vez de guardarse a medias. **Para comprobarlo con el SPSP real hace falta correr un análisis con IA de verdad, que esta corrida no hace** (ver "Verificación en vivo").
- **"Corregir con IA"**: el valor nuevo viaja como texto JSON (`despues_json`) y no como un campo libre del esquema, porque los proveedores no aceptan igual un campo "cualquier cosa".
- **Revisión visual limitada**: el panel del navegador de esta corrida mide ~800×512 px (y el modo celular de 375 px para la configuración), en oscuro y claro. No se revisó la ficha a 1440 px ni a 390 px en claro después de sumar las herramientas de sección; la estructura es la misma de L1.
- **Verificación en vivo pendiente (no se llama a IA real):** un análisis con el SPSP, una corrección con IA, una prueba del borrador y una clasificación con IA contra el proveedor de verdad. Todo está probado con el modelo simulado (`generate` inyectado).
- **Hallazgo ajeno (sin tocar):** ver más arriba, `analyzeAdsWithAi` abre la corrida con el cliente del usuario.


## Bloque L3 · decisiones y pendientes

- **Dashboard: el selector de closer sale de `workspace_members.is_closer`.** Un closer que grabó llamadas pero no está marcado en Equipo no aparece en el filtro (sus llamadas sí cuentan en los números del equipo). Si se prefiere, el selector puede armarse con quienes grabaron llamadas analizadas del período.
- **Dashboard: las semanas se agrupan por la fecha de la llamada** (`recorded_at`), no por la del análisis, y empiezan el lunes en la zona horaria de quien mira. "Llamadas analizadas" cuenta las que tienen el análisis terminado en ese período de llamada.
- **`call_summary` con el tope alcanzado** deja `summary_status = 'error'` (no hay un estado "esperando presupuesto" en ese campo). El botón "Resumir" lo reintenta; el aviso al equipo lo da el análisis, no el resumen.
- **El filtro `closer_ids` de los triggers** existe en el motor y en `triggers.config`, pero el panel del editor de flujos todavía no tiene un selector de closers (hace falta pasarle la lista de miembros). Se puede cargar a mano en la configuración del trigger.
- **Conocimiento**: el pedazo indexado lleva el minuto adelante (`[00:12:30 – 00:14:10]`) porque `knowledge_chunks` no tiene columnas de hablante ni de tiempo; el hablante ya va dentro del texto de cada turno.
- **`verify-knowledge.mjs` llama a Voyage de verdad** (embeddings, centavos del free tier): es el script de siempre y hace falta para su definición de listo. Se corrió dos veces en esta corrida (una vez para ver el fallo de antes y una al final). Corre contra el primer workspace, que tiene un documento real: por eso se corrigió el caso que fallaba.
- **Verificación en vivo pendiente** (no se llamó a ningún proveedor real): un resumen con IA, la integración de la memoria contra un cierre de conversación real, la indexación con Voyage de una llamada, y un flujo real que dispare `call_analyzed`.
- **Cuidado al probar a mano en producción:** "Resumir" y "Mandar a Conocimiento" encolan un job. Mientras el código de esta rama no esté desplegado, el runner de producción no conoce esos tipos y los marca fallidos.

## Sacar la marca de closer e importar el historial (6/11/2026)

- **`workspace_members.is_closer` se borró en la 00308** (7/11/2026 UTC; el respaldo quedó fuera del repo, en `Claude outputs/`). `closer_emails` se queda: son los otros correos de la persona. Las etiquetas de `lib/audit-history.ts` se quedan para el historial viejo.
- **Un clon con conexiones existentes:** quien había conectado sin la marca empieza a recibir sus llamadas al desplegar, y su primera consulta mira 14 días. En producción no hay ninguna conexión.
- **La conexión de un admin ya no trae las llamadas de otros.** Antes, una conexión podía traer lo compartido por otros closers; ahora cada persona conecta la suya.
- **Prueba real pendiente (lo más importante):** conectar una cuenta de Fathom e importar un rango chico. Confirma `recorded_by[]` con OAuth, la transcripción, el refresco del token y cuánto historial devuelve Fathom (su documentación no dice un límite de antigüedad). Todo se probó contra Fathom simulado.
- **`/users/me` no aparece en la documentación de Fathom** (revisada el 6/11/2026). Si no contesta, la etiqueta queda "Cuenta de Fathom". Desde el 5/12/2026 eso ya no frena nada: entra todo lo que ve la conexión. Lo que queda: una reunión que grabó un compañero con un correo de Fathom distinto al de su ingreso queda a nombre de quien conectó (no hay forma de saber de quién es la cuenta).
- **El primer ingreso de 14 días sigue disparando automatizaciones y análisis**, como siempre: no es la importación. Si molesta al conectar a alguien con mucho movimiento, se puede tratar igual que el historial.
- **Sin aviso al terminar la importación.** Puede tardar horas; el avance se ve en Mi Fathom. Un aviso en la campana pide sumar un tipo y su evento en `lib/notifications/preferences.ts`.

## Una sola clasificación: área y tipo (Etapa 1, 6/11/2026)

- **Lo que sigue del plan:** Etapa 2 (qué importa cada conexión, necesita la prueba real con Fathom), Etapa 3 (un analizador por tipo: `call_analysis_profiles`, necesita las rúbricas de Wendy), Etapa 4 (alcance por área) y Etapa 5 (limpieza).
- **El dashboard sigue con `call_type`** y promedia puntajes entre tipos. Se corrige en la Etapa 3, junto con el analizador por tipo.
- **El paso "área de la conexión" está en la cascada pero nadie lo llena todavía** (`connection`): llega con la Etapa 2.
- **Se quedan a propósito después de la Etapa 5:** `custom_types` y `LEGACY_TO_SYSTEM_KEY`. Por qué: las cuatro reglas por defecto y las guardadas por cada negocio apuntan con esas claves (`equipo`, `no_show`), y el motor de los flujos viejos sigue entendiendo `call_types`. Decisión: se sacan cuando se conviertan las reglas guardadas a ids.
- **Sin revisar en pantalla con datos reales:** producción tiene 0 grabaciones. Falta ver una agendada de Servicio y una sin vínculo.

## Alcance por área (Etapa 4, 6/11/2026)

- **Sin revisar en pantalla:** el selector de áreas en Ajustes → Roles nunca se abrió en un navegador.
- **La lista ofrece todas las áreas en el filtro**, también las que esa persona no ve por área: puede ver una grabación de otra área por su contacto, y sacarla del filtro la escondería. Filtrar por un área ajena solo devuelve esas.
- **Quien ve por área puede moverla a otra área** si tiene `calls.edit`, y entonces deja de verla. No se frena: es lo mismo que le pasa a quien corrige una clasificación equivocada.
- **El dashboard de llamadas** cuenta lo que la RLS deja ver: con alcance por área, solo eso. Sus filtros por área y tipo están desde la Etapa 3.

## Etapa 3: un analizador por tipo (00303, 6/11/2026)

- **El historial de la rúbrica de cada analizador no tiene pantalla.** Por qué: cada guardado queda en `audit_log` (entidad `ai_task`, con la rúbrica vieja y la nueva) y las instrucciones sí tienen versiones. La pantalla «Cargar en el editor» de la rúbrica única se fue con ella. Decisión: se suma si hace falta.
- **Una rúbrica copiada de la configuración vieja puede no sumar 100** en un tipo, porque sus criterios se filtran por `aplica_a`. Por qué: los pesos se pensaron para el conjunto. Decisión: el análisis funciona igual (los pesos se normalizan), y el editor pide corregirla antes de guardar.
- **«Analizar seleccionadas» no está en el celular:** cada tarjeta es un link entero. Sigue «Analizar pendientes».
- **«Closer» se conserva en lo que puntúa una llamada de ventas** (la rúbrica y la pestaña del formato de ventas), porque ahí es el rol. La persona que grabó ya dice «Quien grabó» o «Grabó» en la lista, la ficha, el dashboard y el historial (Etapa 5).

## Qué importa cada conexión (Etapa 2, 6/11/2026)

- **Falta la prueba real con Fathom.** Todo está probado con respuestas simuladas. Hay que confirmar con una cuenta real que `calendar_invitees` e `is_external` llegan como se espera: la regla «con alguien de afuera» depende de eso, y si no llegan, esa regla deja afuera grabaciones que deberían entrar.
- **Lo que no cumple las reglas no deja rastro:** no se guarda, y Mi Fathom no dice cuántas quedaron afuera (el log del job sí cuenta `skippedByRules`, solo en la corrida). Decisión: se suma si hace falta.
- **Ningún módulo usa todavía el link con `?area=`:** el de Servicio está fuera de este plan.
- **El cron sigue encolando un job por conexión en manual:** termina enseguida sin pedir nada. No se tocó `private.enqueue_fathom_sync`.

