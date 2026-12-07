# Dashboards

Hay siete (`DASHBOARDS`, `lib/dashboards/available.ts`), y se cambia entre ellos con el selector de la barra superior:

| Dashboard | Qué contesta | Quién lo ve |
|---|---|---|
| **Chat** | Cuánto se responde, qué tan rápido y quién. | `dashboards.chat.view`, con su alcance de leads |
| **Contenido orgánico** | Cómo rinde lo que se publica. | `dashboards.content.view` |
| **Agenda** | Reuniones, quién agenda y de dónde viene. | `dashboards.agenda.view` |
| **Llamadas** | Cómo le va al equipo en las llamadas analizadas. | `calls.view`, con su alcance |
| **Meta Ads** | Gasto, leads y costo por lead. | `dashboards.ads.view` |
| **Unificado** | Lo orgánico y lo pago del mismo período, lado a lado. | `dashboards.unified.view` (lo pago sigue pidiendo `dashboards.ads.view`) |

Tres reglas valen para todos:

1. **Un hueco se dibuja como hueco.** Un día sin dato no aparece como cero: el
   gráfico corta la línea. Un cero dice "ese día no pasó nada", que es una
   afirmación distinta de "ese día no sabemos".
2. **Cada cifra se calcula sobre los totales del período**, no promediando
   los diarios. El costo por clic del mes es el gasto del mes sobre los clics
   del mes; un día con dos clics y mucho gasto arrastraría el promedio.
3. **Una división por cero es una raya, no un cero.** Sin clics no hay costo
   por clic. "CPC: $0" se lee como que los clics salen gratis.

Los gráficos son SVG escrito a mano, sin librería: sumar medio mega de
JavaScript por cuatro tarjetas no se justifica.

---

## General (panel general, 6/12/2026)

`/dashboard/dashboards/general`, permiso `dashboards.general.view` (Owner y Admin siempre; un rol personalizado si se lo dan; el Member de sistema no). Es el que abre «Dashboards» para quien lo puede ver, salvo que la persona haya fijado otro como favorito. Copia el diseño «Dashboard CRM General» sin lo del holding.

**Bloques:** embudo del período en personas (Contactos → Agendas → Confirmadas → Asistidas → Cierres, con agendaron, confirmaron / cancelaron, show rate y closing rate), Cierres / Facturación / Revenue, Morosos / Por cobrar / Seguimientos, el comparador en el tiempo (una métrica en barras y otra en línea), cuatro tendencias con «Segmentar por» y el embudo por fuente. Cada número abre su panel (`?detalle=<clave>`, sin recargar la página) con la lista y el botón «Ver en la tabla de…», que lleva a Contactos, Agenda, Ventas o Pagos con los filtros que esas pantallas ya entienden por URL.

**Qué cuenta como qué** (una sola vez, en `lib/dashboards/general/definitions.ts`):
- **Agendas**: personas con una reunión de un área de agenda con `system_key = 'ventas'` (o un tipo de esa área) cuya **fecha de reunión** cae en el período. Una persona con dos reuniones cuenta una vez.
- **Confirmada**: la reunión no se canceló ni se reagendó. Con una cancelada y otra confirmada, la persona cuenta solo como confirmada. Las que no confirmaron se desglosan por el estado de su última reunión (en triaje = no califica + no contesta).
- **Asistida**: la reunión tiene resultado (`status_group = 'outcome'`). «No se presentó» no es asistida.
- **Cierre**: una venta con `sale_date` en el período que no está anulada, reembolsada ni esperando el primer pago (`pending_payment`, que se muestra aparte). «Cierres de agendas» = personas agendadas en el período que compraron desde el inicio del período hasta hoy.
- **Facturación (cash)**: pagos cobrados (`paid_on`) en el período; los reembolsos restan. **Revenue**: el total de las ventas cerradas.
- **Morosos**: `overdue` o `scheduled` con la fecha ya pasada. **Por cobrar**: `overdue` + `scheduled`. «Del período» mira los vencimientos del período; con «Este mes», del mes entero.
- **Fuente**: la primera fuente del contacto (`contacts.attribution.first_touch`), con nombre claro (`sourceLabel`: Meta Ads, Instagram orgánico, WhatsApp, Importados, Web…). Las cinco con más contactos van con nombre; el resto, «Otras fuentes».
- Un dato que no existe es «—», nunca 0. La plata se suma en céntimos.

**Cómo se lee:** con la sesión (la RLS decide qué cuenta). Los contactos nuevos los agrupa la base por día y primera fuente (`dashboard_general_contacts`, 00553, SECURITY INVOKER: solo cantidades); reuniones, ventas y pagos llegan como filas chicas (`lib/dashboards/general/load.ts`) y los gráficos se arman en el navegador (`series.ts`), así cambiar de día a mes o de segmentación no vuelve al servidor. Ventanas de los gráficos: por día, el período (hasta 92 días); por semana, las últimas 13; por mes, los últimos 6. Un bloque que no se pudo leer avisa y no tumba los demás.

**Plantilla:** el General sigue al módulo Ventas (`scripts/plantilla/perfiles/estudiantes.mjs`).

## Chat (Fase 3, Bloques 2e y 3)

Métricas de la operación de chat. Todo se calcula con funciones SQL que se llaman
con el cliente del usuario: la base aplica el scope de leads sin lógica extra en la
app. Un Member ve solo sus conversaciones; Owner y Admin, todo el workspace.

Las funciones pesadas (`chat_dashboard_core`, `chat_dashboard_patterns_v2`,
`chat_visible_messages`) son `SECURITY DEFINER` desde la 00305: ver "Por qué no se
corta" más abajo. El resto sigue `SECURITY INVOKER`.

**Ninguna función toca `cost_usd` ni los tokens de `agent_runs`.**
`authenticated` no puede leerlos (GRANT por columna de la 00060) y una función
`SECURITY INVOKER` que los mirara fallaría con "permission denied" para
cualquier persona real. El gasto se muestra en Settings → Tareas, en el servidor
y detrás de `requireWorkspaceAdmin`.

### Cada bloque se pide solo

La página crea **una promesa por bloque** y no las espera: se las pasa al
componente, que muestra cada pedazo cuando llega el suyo, con su skeleton.
Antes la pantalla entera esperaba las siete consultas y la más lenta marcaba el
tiempo de todas. "Quién responde" y "Patrones" ni siquiera vienen con la página:
los pide el navegador al llegar con el scroll (`DeferredBlock`), por la ruta
`/api/v1/dashboards/chat/block`, la misma que usa "Reintentar" para volver a pedir
un solo bloque.

Los loaders (`lib/dashboards/chat/loaders.ts`) **nunca lanzan**: devuelven
`{ ok: false, error }`. Eso es lo que permite leerlos con `use()` en el navegador
sin romper la hidratación, y es lo que arregla el problema de fondo que tenía la
versión anterior: **no miraba el `error` de ninguna consulta**, así que una
función caída se veía igual que un período sin actividad, todo en cero. Un cero
es una afirmación ("ese día no pasó nada") y era falsa. Ahora el bloque que falla
dice qué falló y ofrece Reintentar, y los demás siguen andando.

### Por qué no se corta

La base corta toda consulta de un usuario a los 8 s (`statement_timeout` del rol
`authenticated`). Con solo 6.361 mensajes se cortaba igual, por dos cosas: la RLS de
`messages` chequea permisos por CADA mensaje, y cada bloque repasaba toda la historia
por su cuenta. Medido en producción: la lectura base bajó de 520 ms y 51.586 bloques a
25 ms y 931 bloques, y el dashboard entero, de 8,6 s a 2,4 s.

- **En la base (00305).** El permiso se decide una vez por consulta (admin) o una vez
  por conversación (el resto), con la misma regla de siempre: `can_see_conversation`.
  `chat_dashboard_core` calcula de una sola pasada las cifras, las tendencias y la
  sección del agente. Las funciones de antes siguen ahí, para volver atrás y como
  referencia de `scripts/verify-chat-core.mjs`, que compara cada número por rol.
- **En la app.** Todo pasa por `chatRpc` (`lib/dashboards/chat/rpc.ts`): una cola de 4
  consultas a la vez (`query-limiter.ts`), un reintento si la base la cortó y un texto
  en castellano; el error crudo queda en el log del servidor. `rpc-boundary.test.ts`
  falla si aparece un `.rpc(` afuera.
- **Cache en memoria de 90 s por persona** (`block-cache.ts`): la clave lleva al
  usuario, solo guarda lo que anduvo y comparte lo que está en curso. "Actualizar" y
  las correcciones de categorías la hacen vencer con una cookie (`generation.ts`), que
  también vale para las otras réplicas. Los borradores no se guardan: tienen que
  coincidir con el contador del menú. Si a alguien le reducen el alcance, puede ver
  totales viejos hasta 90 s (solo agregados).

### Cuándo existe la sección "El agente"

La decide `agentSectionVisibility` (`lib/dashboards/chat/agent-visibility.ts`,
pura y con test). La sección **solo existe si el agente está o estuvo actuando**:

| Estado | Sección |
|---|---|
| El agente nunca actuó y no hay uno encendido, con canales y con IA | oculta (sin invitación) |
| Hay un agente encendido, con al menos un canal, que puede responder | completa |
| Actuó alguna vez y hoy está apagado | completa (los números del período son reales) |
| Actuó alguna vez, o está encendido con canales, y no puede responder (sin IA, proveedor desconectado, sin modelo) | completa con aviso |

"Actuó alguna vez" = hay una corrida con `agent_runs.source = 'agent'`
(`chatAgentEverActed`, `lib/agent/usage.ts`), leída con el cliente de servicio:
un Member ve la misma sección que un Admin. Usa el índice
`(workspace_id, source, created_at)` de la 00251. Oculta, la página ni consulta
los datos del agente. Hasta el 22/10/2026 había un modo "invitación" (IA
conectada y ningún agente encendido): se sacó, porque un negocio que todavía no
prendió el agente no tiene nada que medir.

## Funciones

| Función | Qué devuelve |
|---|---|
| `chat_episodes(ws, channel)` | Un episodio por (conversación, tramo). Arranca con un entrante que es el primero o viene tras una inactividad mayor que `close_after_inactive_hours`. Da `first_inbound_at`, `first_outbound_at`, `first_outbound_origin`. |
| `chat_origin_group(origin)` | El grupo de un saliente: `agent`, `team`, `automations` (flow + sequence + broadcast), `external`. Un `origin` desconocido devuelve NULL: no se inventa un grupo. |
| `chat_author_match(author, origin, sent_by_user)` | Helper del filtro "respondido por". Acepta `all`, `agent`, `automations`, `external`, `user` o un uuid. |
| `chat_dashboard_numbers(ws, from, to, channel, author)` | Conversaciones nuevas, recibidos, enviados y mediana de primera respuesta. Con filtro de autor, las conversaciones son **solo los episodios donde ese autor mandó algo** (§11.2). |
| `chat_waiting_now(ws, channel)` | Conversaciones abiertas con último mensaje entrante de hace más de 1 h, sin `do_not_contact` ni etiqueta que apague al agente. No depende del período. **Desde la 00259 la app usa `chat_waiting_now_v2`**; esta queda para volver atrás. |
| `chat_waiting_now_v2(ws, channel)` | Lo mismo, en tres: `can_reply` (todavía se puede responder desde el sistema), `window_closed` (la ventana de la red ya se cerró) y `no_reply_needed` (el último mensaje solo cierra la charla, o alguien lo marcó así). Lee columnas de `conversations` que mantiene el trigger de `messages` (00259). |
| `chat_response_turns(ws, channel)` | Cada espera del lead (tanda de mensajes seguidos) con quién la cerró y cuánto tardó, desde el primer mensaje sin responder (00261). |
| `chat_dashboard_response_time(ws, from, to, channel, author)` | Tiempo de respuesta del período: promedio y mediana de las esperas que cerró **una persona** (o el autor filtrado). Reemplaza a la primera respuesta en la tarjeta. |
| `chat_dashboard_response_time_daily(ws, from, to, channel, author, tz)` | Por día: cuántas esperas y la suma de sus tiempos. La pestaña "Tiempo de respuesta" de Tendencias divide y agrupa por semana. |
| `chat_agent_episode_flags(ws, channel)` | Por episodio: si el agente actuó, si tomó desde el primer mensaje y si derivó. **Fuente única** de los tres números y de la serie semanal. |
| `chat_dashboard_agent(ws, from, to, channel)` | Los tres números del agente sobre las conversaciones nuevas. |
| `chat_dashboard_agent_weekly(ws, channel, tz, weeks)` | Las tres tasas por semana ISO, para las mini líneas. |
| `chat_dashboard_first_responder(ws, from, to, channel)` | Episodios por quién respondió primero, incluido "todavía sin respuesta". Siempre cinco filas. |
| `chat_dashboard_escalation_reasons(ws, from, to, channel, limit)` | Derivaciones por motivo, top N + "Otros". |
| `chat_dashboard_agent_actions(ws, from, to, channel)` | Lo que hizo el agente por tipo de acción, desde `audit_log.performed_by_agent_id`, con cuántas se revirtieron. |
| `chat_dashboard_rule_results(ws, from, to, channel)` | Turnos por regla y acción. `rule_id` NULL = ninguna regla coincidió. |
| `chat_dashboard_drafts(ws, from, to, channel, tz)` | Los cinco resultados de §11.6, las dos medianas, el estado de ahora (pendientes, con menos de 6 h, ventanas perdidas en 7 días) y ocho semanas de aprobados sin cambios. |
| `chat_dashboard_team(ws, from, to, channel)` | Una fila por autor: el agente, **Automatizaciones (una sola)**, Fuera del sistema y cada persona. Con conversaciones, enviados, las dos medianas, % < 1 h, derivaciones recibidas y borradores aprobados. |
| `chat_dashboard_trends(ws, from, to, channel, author, tz)` | Serie diaria **densa**: todos los días del período, con recibidos, enviados, conversaciones nuevas, enviados por grupo de autor y la mediana diaria de primera respuesta. |
| `chat_dashboard_patterns(ws, direction, from, to, channel, author)` | Categorías con su volumen de MENSAJES, autor principal, % que obtuvo respuesta, y hasta 5 variantes con su `text_id`. |
| `chat_visible_messages(ws, channel)` | **DEFINER (00305).** Los mensajes de las conversaciones que la persona puede ver, sin texto. |
| `chat_dashboard_core(ws, from, to, prev_from, prev_to, channel, author, tz, include_agent)` | **DEFINER (00305). Es lo que usa la app** para cifras, tiempo de respuesta, tendencias, quién respondió primero y la sección del agente, en un jsonb y de una sola pasada. `prev_from` null = no comparar (Histórico). |
| `chat_dashboard_team_v2(ws, from, to, channel)` | **Lo que usa la app (00305)** para "Quién responde". Sigue INVOKER: lo que lee de `audit_log` depende del rol. |
| `chat_dashboard_patterns_v2(ws, direction, from, to, channel, author)` | **DEFINER (00305). Lo que usa la app** para Patrones. |
| `chat_dashboard_replies(ws, category_id, from, to, channel)` | "Qué le responden" a una categoría (§11.7), más los totales para el "% no respondió". |
| `message_text_volumes(ws, direction, from, to)` | Cada texto distinto con su volumen de mensajes. Entrada de las fórmulas de calidad en la pantalla de la tarea. La línea de calidad del dashboard ya no la usa: cuenta directo en `message_texts`. |
| `message_classification_status(ws, tz)` | Última corrida del clasificador, clasificados hoy y cuántos quedan sin clasificar. |

El período anterior se calcula en la app (`lib/dashboards/period.ts`
`previousPeriod`) y se pide como otro rango de igual duración.

### Tres cosas que estaban mal y se arreglaron (00110)

1. **La primera respuesta de una persona se cuenta desde que la conversación le
   fue asignada o derivada** (§11.4). Antes las columnas "Primera respuesta" y
   "Respuesta" salían de la **misma consulta**, así que mostraban siempre el
   mismo número. El momento de la asignación sale de `audit_log` (`assign` sobre
   la conversación o el contacto, o `human_takeover`).
2. **Automatizaciones es UNA fila.** Flows, secuencias y broadcasts salían como
   tres, las tres con la misma etiqueta, y al tocar cualquiera se filtraba por
   `author=flow`, un valor que `chat_author_match` no reconoce: el dashboard
   quedaba en blanco. Ahora la función devuelve `automations`, que es el valor
   que el filtro entiende. La tabla además **no deja clickear** una fila cuyo
   autor no se pueda filtrar.
3. **La serie de tendencias es densa.** Antes devolvía solo los días con
   actividad: un día sin mensajes faltaba en vez de valer cero y el gráfico
   mentía la forma de la semana.

### Esperando respuesta y tiempo de respuesta (23/10/2026, 00259 a 00261)

- **"Esperando respuesta ahora" es lo que todavía se puede responder desde el
  sistema.** Instagram deja 24 h desde el último mensaje del lead; lo de ventana
  vencida va abajo con su link (se responde desde la app de la red) y lo que no
  necesita respuesta no cuenta. "Ver en Inbox" abre la bandeja con
  `?esperando=responder` (o `vencida`): **el mismo criterio que la tarjeta**
  (`lib/inbox/awaiting.ts`), así el número de la tarjeta es el de la lista.
- **"No necesita respuesta"** lo decide, en este orden: la regla de cierre en la
  base (un "gracias", un "ok", un emoji o un sticker; `chat_is_closure_message`,
  gemela de `lib/messages/closure.ts`), el agente (`no_hace_falta_responder`) o
  una persona (menú "⋯" del hilo). Nunca después de una pregunta o una promesa
  nuestra ("dame un momento"). Se borra sola cuando el lead vuelve a escribir.
- **"Tiempo de respuesta" reemplaza a "Primera respuesta".** Mide TODAS las
  esperas, no solo la primera, desde el primer mensaje del lead sin responder.
  Por defecto solo las que respondió una persona (desde el sistema o desde la
  app de la red); no cuenta al agente en envío directo, las automatizaciones ni
  las respuestas automáticas de otras herramientas (menos de 15 s,
  `chat_reply_is_human`, gemela de `lib/messages/reply-time.ts`). Un borrador
  aprobado cuenta como respuesta de quien lo aprobó. La tarjeta muestra el
  promedio y el tooltip la mediana. La bandeja muestra el mismo cálculo al lado
  de cada respuesta ("respondido en 2 h 15 min").
- La tabla "Quién responde" sigue con su "Primera respuesta" por persona
  (contada desde la asignación): no se tocó.

### Lo que hay que saber para leer estos números

- **Un promedio no se promedia.** El tiempo de respuesta semanal se arma con la
  suma y la cantidad de esperas de cada día, no promediando los promedios
  diarios; una semana sin esperas respondidas queda en `null` y se dibuja como
  hueco, no como cero.
- **Un porcentaje siempre va con la cantidad detrás.** 86 % sobre cuatro
  conversaciones no es lo mismo que sobre cuatrocientas, y sin el número no hay
  forma de saber cuál de los dos es.
- **Las tasas se comparan en puntos, no en porcentaje del porcentaje.** De 20 % a
  17 % son 3 puntos menos; decir "bajó 15 %" es cierto y confuso.
- **Bajar no siempre es malo.** En tiempo de respuesta y en "Derivó a una persona",
  bajar es lo bueno, y el color sale de la métrica y no del signo.
- **"Por qué derivó" agrupa texto libre.** El motivo de una derivación por
  herramienta lo escribe el modelo en una frase, así que se agrupa por el texto
  normalizado y se muestra la última redacción. Los de guardarraíl sí tienen
  clave estable y se traducen con el mismo diccionario que la pantalla de Runs.
  `rule:r_3` no aparece nunca en pantalla: se lee "Regla 3 · menciona precio".
- **Los cinco resultados de los borradores son excluyentes** y en ese orden, para
  que la barra de 100 % sume exactamente el total. Se excluyen `superseded`,
  `regenerated` y los descartes automáticos que no son una decisión.
  "Respondida a mano" se detecta por `discard_reason = 'auto:manual_reply'`, que
  es lo que escribe el trigger de la 00077: §11.6 lo describe como un descarte
  no automático más un saliente de una persona, pero en la práctica ese caso
  siempre llega marcado por el trigger.
- **Descartar a propósito no es una ventana perdida.** Son dos resultados
  distintos y mezclarlos haría ver mal un trabajo bien hecho.
- **La referencia del 85 %** de aprobados sin cambios es una referencia visual,
  no una regla: si se sostiene arriba, conviene evaluar pasar el canal a envío
  directo. La decisión la toma una persona.
- **Para un Member, las derivaciones recibidas pueden quedar cortas**: la RLS de
  `audit_log` no le muestra las filas de otras personas. Los números de Owner y
  Admin son completos.

### Verificación

`node scripts/verify-dashboards.mjs` crea un workspace con Owner, Member A,
Member B, un agente, un canal y 6 conversaciones con fechas fijas, llama a las
funciones reales y compara contra los valores calculados a mano (incluido el
caso del Member A, que ve solo las conversaciones 1 y 3). Limpia al terminar.
Correr los scripts `verify-*` de a uno: comparten el prefijo `zz-test-` y la
limpieza de uno colisiona con el arranque del otro si se encadenan.

El script cubre también las funciones de la 00110 y la 00111, y el set fijo pasó
a **7 conversaciones**: la séptima tiene los tres orígenes de automatización y es
la que fija que sean una sola fila. Al 28/9/2026 sale Todo verde.

### Episodios vs. conversaciones

Al 26/9/2026 la base tiene 593 conversaciones. La cantidad de episodios reales
(que es la base de "conversaciones nuevas") se mide con `chat_episodes` cuando
el agente esté prendido y haya datos de operación; con el volumen actual la
diferencia viene sobre todo de conversaciones reabiertas tras inactividad.

### Rendimiento

Las funciones recorren `messages`/`conversations` con índices por
`(workspace_id, created_at)` y `(conversation_id, created_at)`. Con el volumen
actual (~2.400 mensajes) responden muy por debajo del objetivo de 1,5 s. Si al
crecer no se cumpliera, se mide y se anota antes de construir agregados (§14);
no se crean tablas de agregados todavía.

Cada bloque además tiene un tope de 15 segundos: una consulta colgada deja de
ser una respuesta HTTP abierta para siempre y pasa a ser un bloque con error.

---

## Contenido orgánico (Etapa 2, F48 a F53)

En `/dashboard/dashboards/content`. Se filtra por red y por período, y los
dos van en la URL.

- **Cinco cifras arriba**: seguidores, alcance y vistas, publicaciones,
  engagement promedio y follows orgánicos, cada una con su variación contra
  el período anterior del mismo largo.
- **Crecimiento de seguidores**, con selector Día / Semana / Mes. Cuando la
  red no separa ganados de perdidos —casi ninguna lo hace— se derivan de la
  diferencia entre días, y la pantalla lo llama "neto".
- **Actividad de publicación**, apilada por formato.
- **Engagement en el tiempo**, eligiendo guardados, compartidos, comentarios
  o me gusta.
- **Rendimiento por formato**.
- **Explorador de tendencias**: dos ejes, barras a la izquierda y líneas a la
  derecha, con cualquier métrica en cada uno y una serie por red. Se niega a
  apilar porcentajes y seguidores, y a dibujar una serie que esa red no
  tiene: dice por qué en vez de mostrar una línea en cero. Toda la
  configuración vive en la URL, así que compartir una vista es copiar un link.
- **Engagement a 7 días por semana de publicación**. La semana en curso se
  marca: sus piezas todavía no cumplieron siete días y su promedio va a
  subir. Mostrarla igual que las cerradas haría parecer que el rendimiento se
  derrumbó.
- **Tabla "Tus posts"**, ordenable por cualquier columna. Los que no tienen
  el dato van siempre al final: una columna vacía no puede quedar arriba de
  una llena. Cada fila abre el análisis del post.

Arriba de todo, **"Datos al …"** por red, con el último dato bueno cuando la
última lectura falló. Sin eso, nadie sabe si los números son de hoy o de hace
una semana porque algo se rompió.

### Por qué el engagement a 7 días

Comparar un post de ayer con uno de hace un mes por sus números totales es
comparar cualquier cosa: el viejo tuvo treinta días para juntar likes. A los
siete días el número se congela y recién ahí los posts se comparan entre sí.

## Análisis de un post (F51, F52)

Se abre desde la tabla, desde la grilla de Social y desde el detalle de la
pieza. Flechas para moverse por la lista, Esc para cerrar.

Las fotos diarias son **acumuladas**: el día 5 trae el total de los cinco
días. El gráfico muestra cuánto sumó cada día, que es la diferencia entre
fotos. Si falta una foto, lo que sumó se reparte entre los días sin dato y se
marca como estimado: atribuírselo al último inventaría un pico. Un acumulado
que baja suma cero, nunca un negativo: es una corrección de la red, no gente
que se arrepintió.

La línea punteada es el promedio de los posts del mismo formato y red a la
misma edad. Sin ella, 400 vistas al día 3 no se sabe si va bien o mal.

### Seguidores alrededor de la publicación

**Es una señal, no una atribución, y el rótulo lo dice.** Ninguna red informa
cuántos seguidores trajo un post. Lo que sí se puede saber es cuánto creció
la cuenta el día que salió y el siguiente, comparado con lo normal:

```
sumados = seguidores netos del día + el siguiente
normal  = mediana diaria de los 28 días anteriores × 2
ratio   = sumados ÷ normal
```

La mediana y no el promedio: un día con un post viral arrastraría el promedio
y haría que todo lo demás parezca flojo.

Tres casos borde que se muestran distinto: si el día siguiente no terminó,
dice **"parcial"** y no da ratio; si la cuenta gana uno o dos seguidores por
día, muestra el `+N` sin ratio, porque ahí cualquier post "multiplica por
tres"; y si ese día salieron otras piezas en la misma red, las lista, porque
el salto es de todas juntas.

## Anuncios (F55 a F58)

En `/dashboard/dashboards/ads`. Ocho cifras, evolución diaria de dos ejes,
embudo, retención de video y el desglose por campaña, conjunto y anuncio, con
fila de total.

El **CTR se pinta**: verde arriba de 3,5 %, rojo debajo de 2 %. Los **leads
en cero** se marcan en rojo. Son las dos cosas que se miran para decidir si
una campaña sigue o se apaga.

Cada fila abre su detalle, y un detalle muestra **solo lo suyo**: abrir una
campaña y ver los anuncios de otra es peor que no tener la pantalla, porque
las conclusiones que se sacan son falsas. La cuenta publicitaria y el período
viajan en cada link.

### Qué se guarda y qué se pide en vivo

Los insights diarios se guardan. El **alcance único del período** no: no es
la suma de los alcances diarios, porque la misma persona alcanzada el lunes y
el martes cuenta una vez. Se pide a Meta al abrir la pantalla, sin partir por
día, con caché de quince minutos por cuenta, nivel, objeto y período.

Lo mismo con los desgloses, el objetivo, el presupuesto y el creativo:
guardarlos por día multiplicaría la tabla para algo que se mira de a un
período por vez.

Si una consulta en vivo falla, **solo esa tarjeta** muestra el error.

### Alcance y frecuencia de cada fila en «Meta vs CRM»

Sumar los días infla mucho: el 6/11/2026, en 30 días, «Imagenes - LP1» tenía 18.919 personas únicas y frecuencia 3,28 según Meta, y la suma daba 49.545 y 1,20. Un público saturado parecía fresco.

- **Se pide solo si se ve.** Alcance y Frec. están ocultas por defecto. La tabla llama a `loadCrmObjectReach` (`lib/actions/ads-crm.ts`) recién cuando alguna está a la vista, una vez por nivel y período, con la caché de 15 minutos de siempre. Cada consulta tarda cerca de 1 s y gasta cupo de Meta, por eso abrir Anuncios no pide nada por objeto. El dashboard y Anuncios usan el mismo camino.
- **La frecuencia también viene de Meta**, en la misma respuesta (`fetchObjectReach`, `lib/meta/live.ts`). No se calcula con las impresiones guardadas: esas llegan hasta el último sync y el alcance en vivo hasta ahora, y una campaña que recién arranca daba 0,83, que es imposible. Por eso estas dos columnas pueden ir adelantadas respecto del resto de la fila: en una campaña recién prendida el alcance puede superar a las impresiones guardadas, y la tabla lo aclara debajo de los filtros (`reachAheadOfSync`).
- **Las tarjetas de arriba hacen lo mismo**: la Frecuencia es la de `fetchUniqueReach`, de la misma respuesta que el Alcance. Antes `computeTotals` dividía impresiones guardadas por alcance en vivo: el 6/11/2026 el dashboard mostraba 1,71 cuando Meta daba 1,87, y «Clase 9 Nov · Público nuevo» 0,72. Si Meta da el alcance sin la frecuencia es «—»; si no respondió, los dos salen de la suma de los días, con el aviso de siempre. La variación del Alcance solo se muestra si los dos períodos salen de la misma fuente (`computePreviousTotals`, igual en el dashboard y los detalles): si solo falló el período anterior, el Alcance sigue siendo el de Meta y queda sin flecha. Si el alcance supera a las impresiones, una línea debajo explica que son de dos momentos (`ReachAheadNote`). La tabla pide el alcance de sus filas sola: el dashboard y los detalles ya no piden el de campañas ni el de conjuntos al cargar, solo el de anuncios, para la comparativa.
- **Lo que Meta no dio se marca.** Si no respondió, si el período arranca hace más de 37 meses (`canAskUniqueReach`; «todo el historial» ni se pregunta) o si un objeto no vino en la respuesta (se lee una sola página, de 500), esa fila muestra la suma de los días con «≈» (`CrmRow.reachIsSum`). La tabla lo explica en un aviso, y en el CSV el encabezado dice «con suma de los días». Mientras Meta contesta, la celda muestra «…»: nunca una suma que parezca el dato real.
- **La cuenta se valida.** Tiene que ser una de las que sincroniza el workspace de la sesión, porque el token puede leer más cuentas que las elegidas.
- **El Total usa alcance y frecuencia de a pares, de la misma fuente** (`totalReachOptions`, `lib/dashboards/ads-crm.ts`). Si Meta contestó el alcance de la tabla, el de la cuenta de esa respuesta, con su frecuencia. Si no contestó, falló o todavía carga, el de las tarjetas, con SU frecuencia: `AdsTotalsWithSource.reachIsSum` dice si ese alcance es la suma de los días, y solo entonces lleva «≈». Un alcance en vivo sin su frecuencia es «—»: `totalRowDetailed` nunca divide impresiones guardadas por un alcance en vivo. Con un filtro de estado o un padre, el Total no tiene alcance. Antes, sin respuesta de la tabla, el Total tomaba el alcance en vivo de las tarjetas, lo dividía por las impresiones guardadas (0,72 en una campaña recién prendida, con las tarjetas en 1) y lo marcaba «≈» como si fuera una suma.

### Valor de compras y ROAS Meta

Meta informa el mismo evento con varios nombres, y en `action_values` repite el valor con cada uno: una respuesta real trae `lead`, `onsite_web_lead` y `offsite_conversion.fb_pixel_lead`, los tres con 350. Por eso el valor sale de **un solo nombre, el mismo que el conteo** (`purchaseValueOf`, `lib/meta/action-counts.ts`: `omni_purchase` › `purchase` › `offsite_conversion.fb_pixel_purchase`). Antes se sumaba todo lo que contenía «purchase».

`action_values` no se guarda crudo, así que **lo ya guardado no se puede recontar sin volver a leerlo de Meta**. El sync solo relee los últimos 3 días: en una instalación con compras, los días viejos siguen inflados y se mezclan con los nuevos. Los tooltips de las dos columnas lo avisan.

Para saber si una instalación tiene algo que corregir:

```sql
select ad_account_id, level, count(*), min(date), max(date), sum(purchase_value)
from meta_ads_insights_daily
where purchase_value is not null
group by 1, 2;
```

- **Sin filas:** no hay nada que hacer. Así estaba la instalación principal el 6/11/2026 (0 de 1.373 filas, y la cuenta nunca registró una compra).
- **Con filas de hasta 90 días:** vaciar `first_sync_completed_at` de esa cuenta en `integration_configs.config.ad_accounts`. El próximo sync relee 90 días, con los cuatro niveles y sus páginas. Ojo: también reescribe los demás campos con el valor actual de Meta.
- **Con filas más viejas:** hace falta un script de una sola vez que relea `action_values` por día (Meta guarda hasta 37 meses) y actualice solo `purchase_value`, con un respaldo antes, como la 00220. Un anuncio borrado que Meta ya no devuelva queda con su valor viejo.

### Analizar con IA

El botón le pasa al modelo los números reales de la cuenta, en texto, y le
pide que diga qué funciona, qué no y qué conviene hacer. Ve **solo esos
números**: no hay contexto general sobre publicidad.

Se mandan las campañas, conjuntos y anuncios de más gasto (10, 15 y 15), que
son sobre los que hay algo que decidir. Una cuenta con cien anuncios llenaría
el contexto de filas irrelevantes.

El costo queda registrado y los topes de IA del negocio se respetan **antes**
de llamar.

## Video y transcripción de un anuncio (7/11/2026, 00323)

En el detalle de un anuncio hay una tarjeta «Video y transcripción».

- **El id del video se guarda** en `meta_ads.video_id`. El sync lo toma del creativo (`video_id`, `object_story_spec.video_data` o `asset_feed_spec.videos`, `creativeVideoId`). Como el sync es incremental, `CATALOG_FIELDS_VERSION` (`lib/meta/entities.ts`) hace que una cuenta leída con campos viejos se lea entera una vez; se sube cada vez que se suma un campo al catálogo.
- **El archivo se pide en el momento** («Ver video», `getAdVideo` → `fetchAdVideoSource`): `/{video_id}?fields=source`, y si Meta no lo da, el `media_url` de la publicación de Instagram. No se guarda una copia: el link vence en unas horas. Si Meta da un `video_id` que faltaba, se guarda ahí mismo.
- **La transcripción se escribe a mano** (`saveAdTranscript`, pide `dashboards.ads.view` y `content.create`, queda en `audit_log` como `transcript.updated` / `transcript.cleared`). Vacía la borra. La regla vive en `manualTranscriptWrite` y coincide con el CHECK `meta_ads_transcript_shape`: con texto, `ready` + `manual`; sin texto, `none`.
- **El sync nunca manda las columnas `transcript*`**: no puede pisar lo que escribió una persona. La transcripción automática queda para más adelante: va a escribir `auto` (con `pending`/`failed` mientras corre) y nunca pisar una `manual`; por eso hay un índice por `(workspace_id, video_id)`, para transcribir una vez cada video aunque corra en varios anuncios.
- **Si el anuncio está vinculado a una pieza con guion**, la tarjeta muestra el guion (lo que se planeó decir) debajo de la transcripción (lo que se dijo).

## Unificado (F59)

Lo orgánico y lo pago del mismo período, lado a lado.

**No hay columna de total.** El alcance orgánico y el pago se superponen y
Meta no dice cuánto, así que sumarlos daría un número más grande que la
realidad. Se muestran uno al lado del otro y la tabla lo aclara.

Si falta una de las dos fuentes, se muestra la otra con un aviso. Una
pantalla vacía porque todavía no se conectó Meta escondería lo orgánico, que
sí está.

## Social (F54)

En `/dashboard/social`. El perfil de cada red conectada y su grilla de
publicaciones, con las métricas que la red no muestra al pasar el mouse.

Cada red usa **sus propias cifras y su propia proporción**: Instagram dice
"publicaciones, seguidores, seguidos" en una grilla 3:4; YouTube dice
"suscriptores, videos, vistas" en 16:9. Las mismas tres etiquetas para todas
obligarían a traducir mentalmente, y una grilla cuadrada recorta el Reel y
deja aire en el video.

Entran también las publicaciones hechas a mano, marcadas: la grilla tiene que
parecerse a la real, y la real las incluye.

### De a una cuenta y «Cargar más» (6/12/2026)

Cada cuenta pide **sus** 120 publicaciones más nuevas (`lib/social/posts-page.ts`,
`loadAccountPosts`); antes eran las 120 más nuevas del negocio entero y una cuenta que
publica mucho tapaba a la otra. Debajo de la grilla, «Cargar más» trae las 120 que siguen
de la cuenta que se está mirando (`loadMoreSocialPosts`, `social.view`, el negocio sale de
la sesión). El cursor es (fecha de publicación, id): no repite ni saltea publicaciones con
la misma hora. Lo que no tiene cuenta va con la más antigua de su red, como en
`tileBelongsToAccount`.

Los números de cada baldosa son la **última foto diaria** de esa publicación, leída de a
páginas (`fetchAllPages`): PostgREST corta cada respuesta en 1.000 filas y la lista
ascendente perdía justo las fotos más nuevas.

### El historial de publicaciones (00551)

Todas las publicaciones quedan guardadas en `social_posts` para siempre (fecha, link, id
en la red, texto, tipo, miniatura y, desde la 00551, `provider_details`: el id de Zernio,
si se publicó desde afuera y las imágenes de un carrusel). Sus números se guardan como una
foto por día en `social_post_metrics_daily`.

La sincronización de cada noche solo pide la ventana que todavía cambia (30 días, hasta
90). Para no perder lo anterior a conectar una cuenta, **cada cuenta de Instagram o TikTok
importa una vez todo lo que Zernio tiene guardado** (`lib/metrics/history-import.ts`, job
`social_history_import`): de a una página de 50 por vuelta, hasta 1.000 publicaciones. La
arranca sola la sincronización de esa cuenta (`startSocialHistoryImport`, idempotente); el
avance vive en `social_accounts.history_import` (`running` / `done` / `partial`, con
`run_id` y `page` para que una vuelta repetida no escriba). Un fallo de Zernio reagenda la
misma página a 1, 5 y 15 minutos y después queda `partial`; la sincronización siguiente la
retoma desde esa página.

Lo importado entra con **una sola foto de sus números: la del día en que se importó**. Su
engagement a 7 días queda vacío («—»): `D7_MAX_LAG_DAYS` no congela una foto tardía. No se
traen sus comentarios ni el alcance por tipo de seguidor.

## De dónde salen los datos

Un cron corre cada hora y encola la recolección para los negocios donde son
las 3 de la mañana en **su** zona horaria. Cada cuenta es un trabajo aparte,
así una red lenta o caída no deja a las otras sin datos.

La frecuencia depende de la antigüedad del post: hasta 30 días, todos los
días; de 31 a 90, una vez por semana; después, no se actualiza más. Pedirle a
la API los mil posts históricos cada noche quema la cuota sin aportar un
dato.

"Actualizar ahora" está en los dashboards y en Social, con un tope de quince
minutos: cada actualización son decenas de llamadas contra APIs con cuota
diaria, y apretar cinco veces seguidas no trae datos más nuevos.

El tope es **por cuenta**, no del negocio entero: que Instagram se haya leído
hace un minuto no dice nada de YouTube. El botón actualiza la red que se está
mirando; con "Todas" (dashboard de contenido) encola las que ya pueden y
saltea las demás.

**Una red recién conectada se lee en el momento**, sin esperar a las 3 AM.
`syncSocialAccounts` devuelve `newAccountIds` (una red que no estaba, o que
estaba desactivada) y quien la llama (`lib/social/sync-hook.ts` y el regreso de
OAuth) encola su primera lectura. Si encolar falla, la cuenta queda conectada
igual: la lee el cron de la noche. Los tres caminos —cron, botón y conexión—
encolan con `queueMetricsSync` (`lib/metrics/queue.ts`) y la misma clave de
dedupe, así apretar Actualizar justo después de conectar no suma una segunda
lectura.

**LinkedIn no da métricas de publicaciones** con los permisos de una app sin
partnership. Se dice en pantalla; no es un error que alguien pueda arreglar
reconectando.

## El selector de fechas (6/11/2026)

Todos los dashboards usan `PeriodPopover`: atajos y un calendario de dos meses en la zona de quien mira. Meta Ads, sus detalles, Anuncios, Contenido y Unificado lo usan por `DashboardPeriodControl` y leen el período con `lib/dashboards/period-filter.ts`: `range` es el atajo, `from` y `to` el rango a medida (el rango gana). `periodo` es el nombre viejo: se sigue leyendo para no romper links guardados, y ya no se escribe. Los links entre pantallas de anuncios conservan el rango con `periodQuery`. Un detalle sin datos en el rango elegido muestra «Sin actividad en este período» en vez de un 404, y sigue siendo 404 si el objeto no es de esa cuenta.

## El funnel y los tooltips de Meta Ads (6/11/2026)

El funnel aparece en los detalles de una campaña, un AdSet y un anuncio, y cada paso lo explica al pasar por encima. Las ocho cifras de arriba también explican qué son (`buildKpiItems`).

### Un funnel según el objetivo (8/11/2026)

Los pasos de Meta cambian según para qué optimiza el AdSet (`meta_adsets.optimization_goal`), y si no alcanza, según el objetivo de la campaña (`lib/dashboards/ads-funnel.ts`, `funnelKindFor`):

| Funnel | Pasos de Meta, después de Impresiones |
|---|---|
| Visitas al perfil | Visitas al perfil → Conversaciones (si hubo) |
| Tráfico a la web | Clics en el enlace → Visitas a la página (si hubo) |
| Mensajes | Clics → Conversaciones |
| Clientes potenciales y General | Clics (los salientes si Meta los da) |
| Ventas | Clics en el enlace → Visitas a la página |
| Reproducciones, Interacción, Reconocimiento | Reproducciones, Interacciones o Alcance |

- **Después, en todos, lo mismo**: Leads Meta (si Meta contó alguno, o siempre en un funnel de leads o ventas) y Leads CRM, **los dos contra el último paso de Meta**: son dos formas de contar lo mismo, uno no se calcula contra el otro. Agendas y Ventas, si hubo, **contra el CRM** (las agendas contra los leads del CRM, las ventas contra las agendas). Compras Meta, si hubo, contra los Leads Meta. Cada paso guarda contra qué se compara (`base`), y la caída solo se dibuja entre dos pasos que se comparan entre sí.
- **Una campaña cuyos AdSets activos optimizan cosas distintas** muestra el funnel general y lo avisa: sumar visitas al perfil con leads daría un número sin sentido. Un anuncio o un AdSet tienen siempre uno solo.
- **Las visitas al perfil no vienen en las acciones de Meta**, solo en su campo `results` (indicador `profile_visit_view`). El sincronizado lo pide en campaña, AdSet y anuncio (a nivel cuenta Meta no lo da, porque mezcla objetivos) y lo guarda dentro de `actions` con el prefijo `result:` (`resultsMap`, `lib/meta/insights.ts`). Lo sincronizado antes del 8/11/2026 no lo tiene: el paso queda en «—» con una nota, hasta releer esos días: vaciar `first_sync_completed_at` de la cuenta, como en «Valor de compras y ROAS Meta», y el próximo sync relee 90 días.
- El funnel aparece siempre que hay impresiones, también sin leads. Un porcentaje menor a 0,1 se escribe «<0.1%», no como un cero ni como una caída del 100 %.

## La pantalla Anuncios (menú → Adquisición)

`/dashboard/anuncios` muestra la tabla «Meta vs CRM» sin el resto del dashboard. Pide el mismo permiso (`dashboards.ads.view`), y los números salen de la misma consulta que el dashboard (`loadCrmForRows`). La tabla sigue también en el dashboard de Meta Ads. Los datos se cargan en `lib/dashboards/ads-table-page.ts`: al abrir, de lo que se pide en vivo a Meta, esta pantalla solo necesita el alcance único de la cuenta, para el total. El de cada fila lo pide la tabla si Alcance o Frec. están a la vista (ver «Alcance y frecuencia de cada fila»).

### La barra superior (7/11/2026)

Todo lo que controla la tabla vive en la barra de arriba (`components/dashboards/ads-table-page.tsx`, `ads/ads-table-toolbar.tsx`): las pestañas Campañas / AdSets / Anuncios, el buscador por nombre, el desplegable de estado (Todos / Activos / Pausados, con cuántos hay de cada uno con los demás filtros puestos), el botón **Filtros** (con gasto, con leads, gasto desde/hasta, campaña, AdSet y objetivo de la campaña), la cuenta y el período, y a la derecha Columnas, Exportar y Actualizar. Como son muchos controles la barra usa `filtersBreakpoint="wide"`: abajo de 1080 px los filtros bajan a su franja y abajo de 860 las pestañas a la suya. Arriba de la tabla quedan los chips de los filtros puestos (cada uno con su X) y «sin vincular».

- **Pestaña, filtros y orden viven en la URL** (`nivel`, `q`, `estado`, `campana`, `conjunto`, `objetivo`, `gasto_min`, `gasto_max`, `con_gasto`, `con_leads`, `orden`; `lib/dashboards/ads-table-filters.ts` y `ads-drill.ts`) y se escriben con `history.pushState`: filtrar no le pide nada al servidor, el «atrás» deshace el último cambio y un link comparte la vista. Cambiar de cuenta saca campaña y conjunto (son de la cuenta anterior); lo demás queda.
- **Campaña y conjunto valen en las tres pestañas**: en Campañas, una campaña elegida es esa campaña y un conjunto muestra la campaña que lo contiene; en AdSets y Anuncios, lo que cuelga de ellos. El objetivo de un conjunto o un anuncio es el de su campaña.
- **Un clic en una fila abre un menú y no saca de la pantalla**: «Ver AdSets» y «Ver anuncios» cambian de pestaña y ponen el filtro de campaña o conjunto (un chip más, que se saca igual que los otros); «Abrir el detalle» lleva al de siempre, que cuelga de Dashboards. Un link viejo con `campana=<un id>` sigue andando.
- **Con un filtro puesto, el Total se calcula sobre lo que se ve**, igual que con el estado: «Leads totales» del total se pide para esos objetos (`loadCrmDistinctTotals`).
- El CSV exporta lo que se ve, con los filtros y el orden.

### Ordenar, fijar columnas y el semáforo (7/11/2026, en las tres pantallas)

Valen en Anuncios, en el dashboard de Meta Ads y en los detalles (es la misma tabla, `components/dashboards/ads/crm-table.tsx`).

- **Un clic en el encabezado de una columna abre su menú**: ordenar de menor a mayor o al revés (el nombre, de la A a la Z), quitar el orden y **fijar la columna a la izquierda**. Lo vacío («—») va siempre al final; el Total queda abajo. En Anuncios el orden va en la URL (`orden=cplTotal:asc`); en el dashboard y los detalles dura mientras la pantalla está abierta (`lib/dashboards/ads-table-view.ts`).
- **Las columnas fijas** se dibujan justo después del nombre, en el orden en que se fijaron, bajo la franja «Fijadas», y quedan quietas al desplazar la tabla de costado: así se comparan lado a lado. Se guardan por persona y por pestaña en `localStorage` (`ssa:ads-pinned:<nivel>`), aparte de las columnas elegidas, y se sueltan desde el encabezado o desde Columnas (alfiler). Dónde empieza cada una se mide sobre la tabla dibujada (`ResizeObserver`). Las líneas de color de los grupos son sombras y no bordes: con `border-collapse` la tabla pinta los bordes por encima de las celdas fijas.
- **El semáforo** (`lib/dashboards/ads-tone.ts`): cada número se compara con la **mediana de las filas que se ven** (con los filtros puestos). Verde si es un 20 % o más mejor, rojo si es un 20 % o más peor; al apoyar el mouse dice cuánto y contra qué valor. Solo en métricas de eficiencia (`COLUMN_BETTER`: costos y CPL, menor es mejor; CTR, hook y hold rate, retención, tiempo visto, ROAS y Lead → Agenda, mayor es mejor). Los volúmenes (gasto, impresiones, leads, ventas) y la frecuencia no se pintan: dependen del presupuesto. Con menos de 3 valores, o una mediana de 0, no hay color. El Total nunca se pinta. Se apaga en Columnas («Colores de mejor y peor», `ssa:ads-colors`, una sola preferencia para todas las pestañas).

## Tabla «Meta vs CRM» en el dashboard de Anuncios (Extra L, AT4)

Cada pestaña del desglose (Campañas, AdSets, Anuncios) cruza lo que dice **Meta** (gasto, clics, leads) con lo que paso en el **CRM** (leads, agendas,
ventas, revenue y cash). Las cuentas estan en `lib/dashboards/ads-crm.ts` (puras), las columnas y sus tooltips en `ads-crm-columns.ts`, el selector
guardado en `ads-columns.ts`, el CSV en `ads-crm-csv.ts`, y la carga en `ads-crm-load.ts`.

- **Los datos del CRM** salen de `public.ads_crm_metrics_v2(nivel, desde, hasta, cuenta, workspace)`, **SECURITY INVOKER**: la RLS de quien mira decide
  que contactos, toques, agendas y ventas cuenta (un Member con alcance propio ve solo lo suyo y la pantalla lo dice). Las fechas se interpretan en la zona
  del workspace.
- **Que cuenta el filtro de fechas.** Nunca filtra por la fecha de publicacion de la campaña: una campaña aparece si tuvo datos de Meta o del CRM en el
  rango. Cada columna mira su propia fecha:

  | Columna | Que decide si entra en el rango |
  |---|---|
  | Gasto, impresiones, clics, leads de Meta | El dia de entrega del anuncio (`date`) |
  | Leads nuevos | El contacto se creo en el rango y su primer toque es de ese anuncio |
  | Leads totales | Tuvo un toque de ese anuncio en el rango (una persona cuenta una vez por anuncio; el Total, una vez) |
  | Agendas | La reunion se agendo en el rango (`created_at`, no la fecha de la reunion), sin las liberadas y con las canceladas. La que no trae toque propio hereda el ultimo toque con anuncio anterior |
  | Asistidas | Las mismas agendas, con `status_group = 'outcome'` |
  | Ventas y Revenue | La fecha de la venta (`sale_date`) esta en el rango, aunque el lead haya entrado antes. Sin `cancelled` ni `refunded`. Revenue en centavos USD. La que no tiene anuncio en su toque hereda el ultimo toque con anuncio anterior a la venta (ver abajo) |
  | Cash | El pago se cobro en el rango (`paid_on`), aunque la venta sea anterior. Pagos cobrados menos reembolsos. El anuncio sale de la misma regla que Ventas |

  Por eso el ROAS cruza el gasto y las ventas del mismo rango, no los de una misma cohorte: una venta de este mes puede venir de un gasto del mes pasado.
- **A que anuncio cuenta una venta (00302).** Una venta guarda por defecto el ultimo toque del contacto, y ese toque muchas veces no es el anuncio (la persona entra por un anuncio y despues se une a un grupo). En cada nivel (campaña, conjunto, anuncio), en este orden:
  1. Si el toque guardado en la venta tiene un objeto en ese nivel, cuenta ese.
  2. Si no, y la venta **no** es `manual`, cuenta el ultimo toque del contacto con un objeto en ese nivel, anterior a la venta: hasta que se guardo y antes de que termine el dia de la venta (en la zona del workspace). Sin limite de antiguedad, igual que las agendas.
  3. Una venta `manual` (elegida del historial, cargada a mano o con la sugerencia aplicada) es la decision de una persona: cuenta solo su toque. Si no tiene anuncio (un referido), no le cuenta a ninguno.

  Ventas, Revenue, Cash y UF cash salen de la misma busqueda (`ads_crm_items`), asi que ROAS y costo por venta se mueven juntos. **Lo guardado en la venta no cambia**: la ficha, la lista de Ventas y las comisiones siguen leyendo su toque, asi que la ficha puede decir «Grupo de WhatsApp» y esta tabla contarsela al anuncio. Es lo buscado. Para que no le cuente, se elige el origen a mano en la venta.
- **Grupos con encabezado de color**: Informacion, Meta, Meta vs CRM y CRM. Las columnas salen del catalogo `lib/dashboards/ads-crm-columns.ts`.
- **Una division por cero es «—», nunca 0.** La fila de Total suma lo sumable y calcula los cocientes **sobre los totales**. Un objeto que solo tiene CRM
  (sin gasto en el periodo) aparece con el gasto en «—».
- **Nombre y estado salen del catalogo** de Meta (`meta_*`), no de la fila de metricas mas reciente. Filtro por estado (Todos · Activos · Pausados, esta
  ultima incluye `CAMPAIGN_PAUSED` y `ADSET_PAUSED`). Miniatura firmada en la pestaña de anuncios.
- **Selector de columnas por persona y por pestaña** (`localStorage`, clave `ssa:ads-columns:<nivel>`, siempre en `try/catch`; si falla, las columnas por
  defecto). Exportar CSV de lo visible (con proteccion contra inyeccion de formulas).
- **Cabecera**: «N sin vincular» lleva a `/dashboard/dashboards/ads/sin-vincular`; «Sincronizar ahora» (`settings.manage`) esta en el panel de la cuenta.
- **Permiso**: el dashboard de Anuncios y su detalle piden **`dashboards.ads.view`** (antes, el cargo de Admin). La lista de cuentas publicitarias se lee con
  el cliente de servicio filtrado por el workspace de la sesion (`integration_configs` solo la lee un Admin).
- **Costo**: bajo RLS la funcion tarda ~0,9 s con 10.000 toques en 90 dias (78 ms como superusuario); con los volumenes reales son milisegundos. Detalle
  y la salida posible en `docs/PENDIENTE-atribucion.md`.
