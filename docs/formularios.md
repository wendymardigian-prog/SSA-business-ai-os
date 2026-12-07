# Formularios (personalizados, encuestas con NPS y contratos firmados)

Cada formulario se arma con un editor, se publica con un link, se embebe en cualquier web o se pone en una página del propio proyecto. **Cada respuesta crea o vincula el contacto correcto, con de dónde vino (UTM, ids de clic, cookies de anuncios), y puede disparar automatizaciones.** Un contrato firmado queda atado al texto exacto que se firmó, con su PDF y la copia por email.

Plano: [requerimientos-formularios.md](requerimientos-formularios.md). Avance: [PROGRESS-formularios.md](PROGRESS-formularios.md). Decisiones y pendientes: [PENDIENTE-formularios.md](PENDIENTE-formularios.md). Las páginas públicas del propio proyecto: [sitio.md](sitio.md).

## Los tres tipos

| Tipo | Qué es | Lo propio |
|---|---|---|
| **Personalizado** | Cualquier formulario: aplicación, contacto, registro | Campos, condiciones, mapeo al contacto |
| **Encuesta** | Mide satisfacción | Un campo de puntaje (NPS 0-10 o estrellas 1-5), categoría, "una vez por contacto", panel con NPS y evolución |
| **Contrato** | Se firma | Texto versionado con huella, casilla de aceptación, firma dibujada, PDF y copia por email |

Los tres comparten editor, publicación, versiones, envío, respuestas, métricas y automatizaciones.

Hay un cuarto tipo, **Reporte de fin de día** (`eod`), que comparte el editor de campos (limitado
a cinco tipos), las versiones y la pestaña Automatizaciones, pero **no** tiene página pública,
link, embed, contacto ni respuestas: se completa con la sesión iniciada en "Mi reporte del día" y
se ve en la pestaña Reportes. Todo en [eod.md](eod.md).

## El editor (UI de octubre 2026)

Plano: `requerimientos-formularios-ui-menu.md`; avance en [PROGRESS-formularios-ui.md](PROGRESS-formularios-ui.md).

- **Menú:** Formularios vive en la sección **Herramientas** (desde el 9/11/2026 todas las secciones con título se colapsan y tienen pantalla favorita) (Automatizaciones, Formularios, Agentes IA, Ajustes). Conocimiento sale del menú (es un botón de la pantalla de Agentes IA) y Recursos e Integraciones se llegan desde Ajustes.
- **Lista** (`/dashboard/formularios`): tarjetas con buscador, Estado y Tipo en la barra superior (se guardan en la URL); por defecto muestra **todos**, también los archivados. La lógica de qué mostrar vive en `lib/forms/list.ts` y `form-card.ts`.
- **Barra del editor** (`components/forms/editor/editor-bar.tsx`, reglas en `lib/forms/editor-bar.ts`): ← Volver, ícono del tipo, nombre interno, pestañas, estado, guardado, Métricas, Vista previa y Publicar. La pestaña vive en `?tab=`. Respuestas, Métricas, Encuesta y Reportes usan la misma barra.
- **Diseño = lienzo + panel** (`components/forms/builder/`; antes la pestaña se llamaba Campos y el contrato tenía la suya, Contrato: las dos se unieron el 21/10/2026 y un link viejo `?tab=contrato` abre Diseño): el formulario como lo ve quien responde, con las preguntas editables en el lugar (arrastrar con HTML5 nativo, duplicar, borrar, "+ Agregar pregunta" dentro del lienzo) y a la derecha el panel de lo elegido: el formulario, una pregunta o "Después de enviar". No hay vista previa al costado (es el botón de la barra) ni `<details>`: `components/forms/no-details.test.ts` lo cuida. Las operaciones son puras (`lib/forms/builder-ops.ts`, `contact-map.ts`, `publish-issues.ts`, `canvas-view.ts`) y el reporte de fin de día usa el mismo lienzo.
- **"Se guarda en el contacto"** (panel de la pregunta) y la tabla de la pestaña Contacto son **el mismo dato** (`contactConfig.map`, `setFieldMapping`): un dato del contacto lo usa una sola pregunta.
- **Publicar con algo pendiente** lleva a Diseño, elige la primera pregunta con un problema y la muestra; cada pregunta con un problema se marca en rojo.
- **Flows** (antes "Automatizaciones" dentro del formulario): la lógica no cambió.
- **Publicar** en dos columnas: link, insertar en tu web, atribución (siempre activa), seguimiento y link para un contacto (con el armador de links con datos cargados) a la izquierda; Estado (Pausar, Reanudar, Archivar, Restaurar) y Versiones a la derecha.
- **Logo (18/11/2026):** «Mostrar el logo del negocio» en el panel del formulario (`design.showLogo`, regla en `lib/forms/show-logo.ts`). Prendido salvo que se apague a mano (los formularios que ya existían arrancan con logo). Es el logo de la marca del negocio (`resolveBrand`, Ajustes → General → Marca): sin logo cargado no se ve nada. Va arriba de `/f/<slug>` y **nunca incrustado** en otra web (`?embed=1`) ni en `<Formulario slug>` del sitio. En un contrato, también arriba de la primera hoja del PDF. Lo suma `loadPublicFormData` (`business_logo_url`), no `get_public_form`.

## Datos

Cuatro tablas nuevas. Todas con RLS; **escribe solo el servidor**. `form_versions` además tiene un candado en la base (00177): ni el service role puede cambiar una versión publicada.

- `forms`: el formulario, su borrador, su versión vigente, el mapeo al contacto, las etiquetas y los avisos, y la configuración de encuesta o de contrato.
- `form_versions`: **cada publicación**, inmutable. Una respuesta apunta a la versión con la que se respondió y guarda las etiquetas de entonces (renombrar un campo no cambia las respuestas viejas). En un contrato guarda el texto y su huella.
- `form_submissions`: las respuestas. Idempotencia por `(form_id, idempotency_key)`; "una vez por contacto" por `(form_id, once_key)`. Nunca se borran.
- `contract_signatures`: una firma por respuesta de contrato, con la huella, la imagen, la metadata legal y el estado del PDF y del email. **La evidencia no se puede cambiar, ni con el service role** (trigger).

Además: `flows.form_id` (las automatizaciones creadas desde el formulario), los buckets privados `form-uploads` y `contracts` (sin policies: solo el servidor). **Las vistas, los inicios y los rechazados no tienen tabla**: van a `analytics_events` (`form_view`, `form_start`, `form_rejected`, sin contacto ni datos personales); los envíos salen de `form_submissions`.

Quién ve qué (`can_view_forms`, `can_see_form_submission`): Owner y Admin ven todo; un Member ve las respuestas de **sus** contactos (la misma regla de alcance de leads); un rol personalizado necesita `forms.view`. Administrar (`forms.manage`) es aparte. Los totales de métricas son conteos del formulario entero y los ve cualquiera que pase `can_view_forms`.

Migraciones: **00150** a **00158** (la 00158 corrige "una vez por contacto"; ver PENDIENTE) y las **correcciones del 12/10 (00172 a 00177)**: `get_public_form` sin Turnstile (00172) y con `social` (00174), el CHECK de `integration_configs.type` sin `captcha` (00173), `find_contact_for_form` e índices por red (00175), `submit_form_response` v5 (00176) y el candado de `form_versions` (00177).

## La definición pública: una sola puerta

`/f/<slug>`, el embed y `<Formulario>` leen la definición **solo** por `get_public_form` (una lista blanca en la base). Nunca sale: el valor de un campo oculto `fixed`, la configuración de éxito, el mapeo al contacto, las etiquetas ni los avisos. Un formulario en borrador, pausado, archivado o inexistente se ve igual ("no disponible"): no se puede enumerar.

## El envío (`lib/forms/submit.ts`), en orden

1. Tope por IP (60/h) y por formulario (30/h): valores holgados a propósito, porque una oficina o un evento comparten la misma IP. Un envío cortado por el tope no deja rastro.
2. Formulario disponible (versión vigente).
3. Forma del pedido (Zod).
4. **Idempotencia**: si ya existe una respuesta con esa clave se devuelve la misma.
5. Honeypot: lleno → éxito falso, sin guardar, con `form_rejected`.
6. Versión: si se republicó mientras se completaba y ya no valida, 409 `form_changed`.
7. **Validación total**, con la visibilidad recalculada (lo oculto por condición se descarta) y el mismo `validateSubmission` que corre en el navegador.
8. Archivos por su **tipo real** (los primeros bytes, no el nombre) a un bucket privado.
9. Ocultos `fixed`: los pone el servidor.
10. **Contrato**: casilla aceptada, firma válida (PNG real, ≤ 200 KB, con trazos) y email del firmante; la imagen va al bucket antes de la RPC.
11. **RPC `submit_form_response`** (una transacción): lock → contacto → respuesta → firma si es contrato → evento de automatización.
12. Después del commit, en `try/catch`: el toque de atribución, la notificación al equipo y la limpieza. Si fallan, el envío sigue siendo un éxito.

**No hay captcha.** La protección anti-spam es honeypot + tope por IP + idempotencia, y publicar no depende de ninguna configuración externa. Cloudflare Turnstile se sacó el 12/10/2026 y está documentado para retomarlo en [docs/pendientes/turnstile-captcha.md](pendientes/turnstile-captcha.md).

Todo lo que toca base y Storage entra por `SubmitPorts`: el orden se prueba entero sin nada real, y `verify-forms.mjs` lo corre con los puertos de verdad. Los logs llevan solo `form_id`, `submission_id` y el resultado: nunca respuestas, emails, teléfonos ni la firma.

## El contacto

**El interruptor "Vincular las respuestas con contactos"** (pestaña Contacto, arriba de todo) decide si una respuesta toca contactos. Apagado (`contact_config.mode = "none"`): no crea, no vincula ni actualiza ningún contacto (tampoco con un link firmado: **la base lo hace cumplir**), la respuesta queda "Sin contacto", no dispara automatizaciones, una encuesta no puede limitarse a "una vez por contacto" (la opción se deshabilita y publicar lo rechaza) y no hay link firmado por contacto. **Apagar no borra el mapeo.** Prendido: "Si la persona no está en tus contactos" (crear / no crear: dejar la respuesta sin contacto) y "Si la persona ya está en tus contactos" (completar solo lo que le falta / actualizar con lo que respondió; nunca se borra un dato con un vacío).

**Identificadores y orden de búsqueda.** Un contacto se crea o se vincula por **teléfono, email, WhatsApp o un usuario de Instagram, TikTok, X o LinkedIn**. Se busca en este orden: **teléfono → email → Instagram → TikTok → X → LinkedIn** (`find_contact_for_form`, 00175; desde la 00201 y la 00204 la búsqueda y la creación son las de la regla única de contactos, ver [docs/contactos.md](contactos.md); `find_contact_by_phone_or_email` sigue sin crear nada, la usa Ventas). Gana el primero que encuentra un contacto (el más antiguo, solo vivos); lo que apuntaba a **otro** contacto queda como conflicto: `dedupe.conflict_contact_id` (el primero distinto) y `dedupe.conflicts: [{ by, contact_id }]`, y el detalle de la respuesta dice "El @ de Instagram coincide con otro contacto: verlo". **Nunca se busca por nombre.** Facebook y YouTube solo se guardan: sus formatos no son confiables para identificar a nadie.

- **Usuarios de redes sociales.** Campo nuevo "Usuario de red social" (tipo 14) con prefijo "@" en la página. `normalizeSocialHandle` (`lib/contacts/social.ts`) acepta el @ o la URL del perfil; Instagram, TikTok y X quedan sin "@" y en minúsculas (como `contacts.instagram_username`), LinkedIn como `https://www.linkedin.com/in/<slug>`. Un usuario que no cumple el formato es un error del campo. Un texto corto mapeado a una red se normaliza igual; si no es válido, ese dato no se guarda en el contacto (la respuesta queda).
- **`instagram_username` nunca se pisa** si el contacto tiene un canal de Instagram vinculado (lo mantiene la conversación real), ni siquiera con "actualizar". Un usuario que ya es de otro contacto no se escribe.
- **Un contacto nuevo sin nombre** y solo con un @ usa el @ como nombre ("@ana"): la app mostraría "Sin nombre" y la base lo marcaría anónimo (`is_anonymous` solo mira Instagram; ver PENDIENTE).
- **El país** se entiende por código o por nombre en español o inglés (`resolveCountry`, sobre los 250 códigos ISO con `Intl.DisplayNames`). Si no se reconoce, no se guarda en el contacto y el detalle dice "País no reconocido: <texto>".
- **El mapeo se arma solo** (`autoMapOnFieldAdded`): al agregar un campo de email, teléfono, red social o un texto corto llamado nombre/name, se mapea; nunca pisa un mapeo elegido a mano. Al borrar un campo se va su mapeo. **El mapeo se guarda junto con el borrador.** Publicar con el interruptor prendido y sin ningún identificador mapeado pide confirmación ("Ir a Contacto" / "Publicar igual"); con el interruptor apagado no hay aviso.
- Dos respuestas simultáneas con el mismo dato nuevo (teléfono, email o @) dejan **un** contacto: un lock por cada identificador, en orden fijo.
- `record_contact_touch` **no se tocó** (la huella md5 de su definición es la del punto de partida). `find_or_link_contact` y `create_booking` se reescribieron a propósito para usar la regla única de contactos (00202 y 00203, ver [docs/contactos.md](contactos.md)); sus huellas nuevas están en `scripts/verify-forms.impl.ts`.

**En la ficha del contacto**, la sección **Formularios** (debajo de Llamadas y Ventas, solo con `forms.view`) muestra sus últimas 20 respuestas sin spam: formulario, tipo, fecha en la zona de quien mira, y el puntaje y la categoría NPS (encuesta) o "Firmado", la versión y el estado de la copia con "Ver PDF" (contrato). Lee con el cliente de quien mira: la RLS decide. "Ver todas" abre `/dashboard/contacts/<id>/formularios`.

## De dónde vino: la atribución

- **Las claves en un solo lugar**: `lib/attribution/keys.ts` (UTM, ids de clic de cada plataforma, ids del anuncio, cookies `fbp`/`fbc`/`ga_client_id`).
- **Atribución efectiva** (`effectiveAttribution`): si la URL trae un toque nuevo, gana; si no, vale el último guardado. La primera visita viaja aparte y **nunca se pisa**. El servidor vuelve a sanear todo lo que manda el navegador.
- **Persistente entre páginas** (`lib/attribution/store.ts`): cookie `ssa_attr` en las páginas del proyecto, `localStorage` de la web externa con el mismo `embed.js`, y un modo "solo seguimiento" (`data-agenda-track`). Ver [sitio.md](sitio.md).
- **La URL de entrada completa** (`entry_url`): la dirección con todos los parámetros con los que entró la persona (también `ad_name`, `campaign_name` o un `?ref=podcast` propio). Se guarda en `form_submissions.attribution` y en `contact_touches.entry_url`, sin los datos que identifican a la persona (tokens, claves) ni el `#`. Detalle en [atribucion.md](atribucion.md).
- **En la tabla de respuestas** (los tres tipos comparten `ResponsesTable`): después de las preguntas salen los UTM, «Campaña», «Conjunto» y «Anuncio de Meta» (los del toque de la respuesta; sin contacto, los de los ids de su URL; nombres solo con `dashboards.ads.view`), «Vínculo con Meta», «Id del anuncio», «De dónde vino» y «URL de entrada» con botón Copiar. El resto (`utm_id`, ids de conjunto y campaña, ubicación, página de llegada, página del envío, ids de clic y cookies) se prende desde el menú **Columnas**, que también oculta preguntas y recuerda lo elegido por persona y por formulario. El CSV exporta siempre todo lo que tiene datos, aunque esté oculto en pantalla. Catálogo y preferencias en `lib/attribution/columns.ts`. El detalle de una respuesta permite corregir el vínculo ([atribucion.md](atribucion.md)); vincular a mano una respuesta sin contacto le crea su toque.
- **«De dónde vino» suele ser solo un dominio** (`instagram.com`, `m.facebook.com`): los navegadores y las apps no dejan ver la dirección completa de la página anterior. En un embed se guarda el referrer real que manda el script de la página, nunca la página que contiene el formulario (esa queda en `page_url`). Un link a `/f/<slug>` sin UTM ni visita guardada conserva su referrer de otro sitio y su página de llegada.
- **El toque** (`formTouch`): `medium = "form"`, la campaña y los ids a sus columnas y el resto (`msclkid`, `gbraid`, `fbc`…) a `raw`. La regla del primer y último toque es la de `record_contact_touch`: contacto nuevo → este toque es el primero y el último; existente → pasa a ser el último y el primero no cambia.

### Respuestas: país, buscar, filtrar y agrupar (7/11/2026)

La barra de Respuestas va en una sola fila: **buscar**, el **botón de fecha** (el mismo de los dashboards y Anuncios, `DashboardPeriodControl`), **Filtros** y **Agrupar por** a la izquierda; **Columnas** y **Exportar CSV** a la derecha. Debajo, un chip por cada filtro puesto. Todo vive en la URL: `q`, `range` / `from` / `to`, `estado`, `contacto`, `pais`, `fuente`, `medio`, `campana`, `contenido` (varios valores separados por coma; `__none` = «Sin dato») y `agrupar`.

- **País**: sale del prefijo de la primera pregunta de teléfono (`countryFromPhone`, `lib/phone-country.ts`, tabla completa de prefijos; el +1 se decide por el código de área y el +7 por el 76/77). Se ve como columna «País» con bandera justo después del teléfono, se filtra y se agrupa. En el CSV va el nombre, sin bandera. Un formulario sin pregunta de teléfono no tiene país.
- **El período arranca en el Histórico** (`RESPONSES_DEFAULT_PERIOD`): un formulario de una clase vive pocas semanas y 30 días escondería lo viejo. `readDashboardPeriod` y `applyPeriodToParams` reciben ese default (las demás pantallas siguen en 30 días). Los links viejos con `desde`/`hasta` siguen filtrando mientras el botón esté en el Histórico, y se ven como un chip.
- **Agrupar por** país, fuente, medio, campaña o contenido muestra un resumen (grupo · respuestas · %, con el total). Cada respuesta cae en un grupo, así que **la suma es el total**; lo que no tiene dato va a «Sin país» / «Sin dato». Tocar un grupo filtra por él y vuelve a la lista. Las UTM se agrupan por su texto tal cual («ig» e «instagram» son grupos distintos).
- **Un solo camino para la tabla y el CSV** (`loadFormResponses`, `lib/forms/responses-load.ts`): la consulta aplica estado, contacto y fecha con el cliente de quien mira (la RLS decide), y `filterIndex` (`lib/forms/response-index.ts`, puro) la búsqueda, el país y las UTM. La página se corta en memoria y solo sus filas se completan con el contacto y Meta. Tope: 10.000 respuestas (`FORM_LIMITS.exportMaxRows`); con más, un aviso y se cuentan las más nuevas.

## Automatizaciones

- **Tres triggers**: `form_submitted`, `survey_answered`, `contract_signed`. Un solo evento por respuesta, según el tipo. El payload es de **solo escalares** y nunca lleva `booking_id` (ver [flow-registry.md](flow-registry.md)).
- **Variables**: `{{form.*}}`, `{{answer.<clave>}}`, `{{submission.*}}` y `{{form_link.<slug>}}` (el link firmado para el contacto del flujo).
- **Link firmado por contacto** (`lib/forms/signed-link.ts`): `?c=<token>` con HMAC-SHA256, el `contact_id` (y el `service_id` y `sale_id` si los hay) **dentro de la firma**, 60 días. Un id suelto en la URL o en el cuerpo se ignora. Es lo que reusan Ventas y CX.
- **Desde el formulario** (pestaña Automatizaciones): crear una, o una plantilla de un clic (avisarme por email, mensaje de gracias, ponerle un tag, alerta por detractor, email distinto según una respuesta), que nace apagada. Todo flujo sigue siendo un flujo normal (`flows.form_id`): también aparece en Automatizaciones y se abre en el canvas. "+ Nueva automatización" abre el editor con el disparador del formulario ya puesto.
- **La lista** muestra, de cada flujo, qué hace en una línea (`describeTree`, vía `summarizeFlow`): "Cuando se envía · 2 caminos + si no · 3 emails". Un flujo que no se puede leer como lista de pasos (caminos que se vuelven a juntar, un A/B, un ciclo) dice "Armado en el canvas".

### El editor de pasos (Cuándo / Solo si… / Pasos)

Es el mismo que usa la Agenda (`components/automations/step-tree-editor.tsx`). Lee el grafo como un **árbol de pasos** (`lib/automations/step-tree.ts`); no es el canvas, es la misma información. Si el flujo no es un árbol, el editor es de solo lectura con "Abrir en el canvas": guardar desde una vista simplificada borraría lo que no se ve.

- **Cuándo**: el disparador, **fijo**. El servidor toma el disparador de la base al guardar; de lo que manda el navegador solo acepta cambios en "Solo si…" (`answer_conditions`, validado con `parseFormTriggerConfig`, mismo formato de siempre).
- **Solo si…**: decide si el flujo **arranca**. Si no se cumple, no hay sesión ni pasos. Es el filtro de siempre.
- **Pasos**: email (al contacto o a una dirección fija), mensaje, esperar, agregar o quitar un tag y **Condiciones**. "+ Agregar paso", subir, bajar, duplicar y borrar (borrar un camino con pasos pide confirmación).
- **Condiciones** reparte el flujo por **caminos**: arriba va el primero que se cumple (en el orden en que están) y al final siempre hay un **"Si no"**. Cada camino tiene sus condiciones con "y / o" y sus propios pasos, y **termina en sí mismo**: lo que viene después de Condiciones va adentro de un camino (para repetir un paso en varios caminos, "Duplicar paso"). Hasta 3 niveles de Condiciones anidadas.
- **Las condiciones se arman con campos que existen**: las preguntas del formulario con su tipo (una selección se elige de un desplegable con sus opciones, nunca se escribe), el nombre del formulario, el puntaje y la categoría NPS en encuestas, lo que dejó un paso anterior del mismo camino y datos del contacto. Se comparan con el **valor real** de la respuesta, no con su texto.
- Si una pregunta se borra del formulario, la condición lo avisa ("esta pregunta ya no existe") y no se cumple.

**"Solo si…" vs. Condiciones.** "Solo si…" es un portón: o el flujo corre entero o no corre. Condiciones es una bifurcación: el flujo corre siempre y hace cosas **distintas** según la respuesta. Para "mandar el email A a quien facturó mucho y el B al resto", Condiciones; para "no hacer nada si no dejó teléfono", "Solo si…".

### Probar condiciones

Junto a "Enviarme una prueba" (solo si el flujo tiene algún paso Condiciones). Muestra **por qué camino iría** cada Condiciones y cada condición en palabras con ✓ o ✗ ("Facturación es «Más de USD 10.000» ✓; Presupuesto es mayor que 5000 ✗"), siguiendo el camino que toma si hay Condiciones anidadas. Se prueba con:

- **una respuesta real**: las últimas 20 que la persona puede ver (la RLS decide), leídas con la definición de **la versión con la que se respondió**; o
- **datos cargados a mano** en un formulario chico con las preguntas (las selecciones, con desplegable).

Lo que mira un paso anterior o el contacto figura **"sin dato en la prueba"** y no se cumple; una pregunta que ya no existe lo dice. **No ejecuta nada**: ni sesión, ni evento, ni email, ni mensaje (la acción solo hace `select`; la cuenta es `explainPaths`, pura, sobre el mismo `pickPath` del nodo; hay tests de paridad con el motor y un test con espías que prueban que no se crea nada). Se calcula en el navegador con el árbol que está en pantalla, aunque tenga cambios sin guardar.

### La plantilla "Email distinto según una respuesta"

Se elige una pregunta del formulario (selección única, número, calificación o NPS) y se arma un Condiciones con **dos caminos + "Si no"**, cada uno con un paso "Enviar email" **vacío** para completar (nace apagada: completá los tres emails antes de encenderla).

- Selección única: un camino por cada una de las **dos primeras opciones**; las demás van por "Si no".
- Número: dos umbrales, "Alto: X o más" y "Medio: Y o más" (gana el primero que se cumple, así arman tres rangos con "Si no"). Salen de partir el rango de la pregunta en tercios (7 y 3 en un NPS, 4 y 2 en una calificación de 1 a 5, 70 y 30 si no hay mínimo ni máximo). **Son un punto de partida: se editan en el flujo.**

## Encuesta

El puntaje es un campo de estrellas o de NPS **obligatorio** (se valida al publicar). La base calcula `score` y `nps_category` (promotor 9-10, pasivo 7-8, detractor 0-6; el espejo `npsCategory()` tiene su test de paridad). "Una vez por contacto": la clave guardada es `contact:<id>` (o `email:<email>` si no hay contacto); una respuesta marcada spam no cuenta. Con un link firmado válido, la página dice "Ya respondiste, ¡gracias!" **antes** de mostrar el formulario. El panel (`/formularios/<id>/encuesta`) calcula NPS, distribución y evolución sobre las respuestas que la persona ve.

## Contrato y su huella

### Dos modos (21/10/2026)

| | **Aceptación de términos** (`mode: "terms"`, el de siempre) | **Contrato** (`mode: "contract"`) |
|---|---|---|
| Orden | Texto → preguntas → casilla y firma | **Paso 1**: las preguntas → **Paso 2**: el contrato con esos datos, «Volver a mis datos», casilla y firma |
| Texto | Igual para todos (sin variables: no deja publicar con `{{…}}`) | Con **variables**: `{{respuesta.<clave>}}`, `{{contacto.*}}` y `{{venta.*}}` (solo con un link firmado de una venta), `{{negocio.nombre}}`, `{{fecha}}` (`lib/forms/contract/variables.ts`). `{{servicio.inicio}}`, `{{servicio.fin}}`, `{{servicio.duracion}}`, `{{servicio.responsable}}`, `{{servicio.estado}}` y `{{servicio.dias_restantes}}` (5/12/2026) salen del servicio de la venta; si todavía no existe, inicio, fin y duración se calculan con la venta (`lib/services/contract-values.ts`, gemela de `svc_create_service` en `serviceEndFromDuration`) y el resto queda en «—». `{{venta.inicio_servicio}}` sale legible desde el 5/12/2026 (el prellenado por URL sigue con AAAA-MM-DD). `{{venta.plan_pagos}}` lista cada pago de la venta (menos anulados y devoluciones) con monto, estado y fecha: sola en su renglón es una lista numerada; dentro de una frase, una línea separada por «; » (`paymentPlanLines`, `lib/sales/contract.ts`). `{{venta.descripcion_producto}}` y `{{venta.descripcion_variante}}` (00549) son la descripción de HOY del producto y de la variante: sola en su renglón conserva párrafos y saltos de línea (cada renglón escapado); dentro de una frase, una línea. Una variable que no existe no deja publicar |
| Firmas | La de quien acepta | La de la persona y, con **«Firma de ambas partes»**, la del negocio (dibujada o subida una vez, con nombre y cargo), lado a lado abajo del texto |
| PDF | Texto, firmante, respuestas, firma y «Datos de aceptación» | Texto firmado, las firmas abajo, lo que completó la persona y una página **«Certificado de firma»** con la evidencia y las dos huellas |

El modo, la firma del negocio y las copias viven en `forms.contract_config` (`lib/forms/contract/config.ts`); los contratos que ya existían quedan en Aceptación de términos. Se configuran en la pestaña **Diseño**: el texto se escribe en el lienzo y la casilla y la firma son un bloque con sus ajustes en el panel.

### El texto y su huella

- El texto se escribe con un **editor con formato** (títulos 1 a 3, negrita, cursiva, viñetas, numeradas y links; `components/editor/rich-text-editor.tsx`) pero **se guarda en Markdown acotado**, el de siempre: el editor lo abre y lo vuelve a armar (`lib/forms/contract/editor-markdown.ts`, con 5000 combinaciones al azar en su test). La página y el PDF lo dibujan con los mismos bloques (`blocksWithBlankLines`, `lib/forms/contract/blank-lines.ts`: `renderContractMarkdown` más los renglones vacíos). Links: solo `http`, `https`, `mailto` y `tel` (clicables en el PDF). Sin HTML ni imágenes. Un emoji no sale en el PDF (Helvetica/WinAnsi): el editor avisa (`pdf-charset.ts`).
- Al publicar, el texto (la **plantilla**, con sus variables) se congela en `form_versions.contract_text` con su **SHA-256, calculado en la base**. La RPC la vuelve a calcular al firmar; si no coincide, la firma falla y no queda nada.
- **Modo Contrato:** el texto que se firma lo arma **el servidor** al enviar (`lib/forms/submit.ts`, `buildContractRender`) con la plantilla congelada y las respuestas YA validadas, y viaja en `meta.contract_render`. **Nada de lo que manda el navegador entra.** La base (`record_contract_signature` v2, 00242) comprueba con `contract_render_matches` que sea la plantilla con **solo los huecos completados** (gemela de `renderMatchesTemplate`, casos en `render-match.cases.json`), calcula su huella y guarda `rendered_text`, `rendered_sha256` y la firma del negocio usada (`business_signer`), todo protegido por el trigger de evidencia. El paso 2 de la página muestra lo mismo armado en el navegador, solo para leer.
- La firma guarda la versión, las huellas, el firmante, la hora **del servidor**, la imagen y la metadata legal (la IP va en claro **solo acá**). Publicar una versión nueva **no toca** las firmas de la anterior. Cambiar la firma del negocio tampoco: cada firma guarda la imagen que se usó (una ruta nueva por imagen, nunca se pisa).

- **Renglones (18/11/2026):** Enter es un párrafo nuevo; Shift+Enter, un salto de línea en el mismo párrafo; Enter dos veces deja un **renglón vacío**, que se guarda como dos saltos de línea de más (`a\n\n\n\nb`, la misma convención que la comunidad del portal) y se ve en la página y en el PDF. Un texto plano pegado conserva sus renglones vacíos; uno en Markdown, su formato. La huella no cambia: es sobre el texto guardado, y solo cambió cómo se lee.
- **Sangría y espacios dobles (18/11/2026, traído de ALMA-BAIOS):** se guardan tal cual (también en el primer renglón: `editorDocToMarkdownWithBlankLines` solo recorta los saltos de las puntas), la página los muestra (`whitespace-pre-wrap` en `ContractText`) y el PDF dibuja la sangría de un renglón que empezó la persona, nunca la de uno que cortó el ancho. La regla de los renglones vacíos no cambió.

### PDF, correo y descarga

- El **PDF** (`pdf-lib`, solo servidor) se genera en un job (`contract_pdf`) encolado en la misma transacción que la firma; al pie de cada página, la versión y la huella (la del documento firmado en modo Contrato). Con «Mostrar el logo» prendido, el logo del negocio va arriba de la primera hoja (convertido a PNG con `sharp`, `lib/forms/contract/pdf-logo.ts`); un logo que no se puede bajar o leer deja el PDF sin logo y nunca lo frena. Entre párrafos queda un aire claramente mayor que entre dos líneas. Lo que ya se generó no se regenera.
- La **copia por email** (`contract_email`) va a quien firmó, a las copias (hasta 3) y, con **«Mandarme una copia firmada»** (prendido por defecto), al Owner, con otro texto y sin repetir direcciones; la fecha en la zona del negocio. Los jobs **no lanzan por un fallo de un proveedor**: reintentan a 5, 15 y 30 minutos y después quedan visibles (**No se pudo generar** / **No enviado**) con «Regenerar PDF» y «Reenviar copia». **La firma queda guardada igual.** **Tope por dirección**: más de 3 copias automáticas por día a la misma dirección desde el mismo formulario (`CONTRACT_COPY_LIMITS`, `lib/forms/contract/email-run.ts`) y la copia no sale (queda **No enviado** con el motivo, para que el equipo la reenvíe a mano si corresponde); al público no se le dice nada. Un reintento o «Reenviar copia» no cuentan.
- **El correo de la copia, personalizable (18/11/2026, traído de ALMA-BAIOS):** en el editor del contrato, «Correo de la copia» deja escribir el asunto y el texto que recibe **quien firma** (`contract_config.copyEmail`; las copias al equipo no cambian). Variables: `{{contact.first_name}}`, `{{contact.name}}`, `{{contact.email}}`, `{{workspace.name}}`, `{{contract.title}}`, `{{contract.signed_at}}` (con respaldo `{{x|y}}`) y `{{form_link.<slug>}}`, el link personal a otro formulario publicado, firmado con el contacto, el servicio y la venta de la firma (`resolveFormLinkVariables`). Los valores van escapados y el HTML se limpia con la lista blanca DESPUÉS de pegar los links (`lib/forms/contract/copy-email.ts`). Un link que no se pudo firmar (sin contacto, formulario despublicado) se saca y el correo sale igual. **No se guarda un link a un formulario que no está publicado** (`saveContractConfig`). **Sin configurarlo, el correo de siempre sale byte por byte igual** (snapshot en `email-run.test.ts`).
- El editor avisa si la copia no va a salir (`lib/email/readiness.ts`): Resend sin conectar, sin remitente o **rechazando los envíos** (por ejemplo, un dominio sin verificar en resend.com → Domains).
- **«Descargar contrato»** (Después de enviar → Mostrar un mensaje; prendido por defecto en los contratos nuevos): el envío devuelve un link firmado (`lib/forms/contract/copy-link.ts`, la clave de Vault de los formularios, **24 horas**, una respuesta de un formulario) a `/api/public/forms/<slug>/copy`; si el PDF todavía no está, se arma en el momento.
- Ver el PDF desde el panel es un link firmado de 60 segundos, solo para quien ve la respuesta (la RLS de `contract_signatures`).

## Teléfonos con país y datos prellenados desde el link (10/11/2026)

- **Todo campo de teléfono de un formulario público lleva el selector de país** (`PhoneField` → `components/ui/phone-input.tsx`): el desplegable trae TODOS los países con su prefijo y la persona escribe el número sin prefijo. Lo que viaja y se guarda sigue siendo `+<dígitos>`. El selector es angosto a propósito (muestra la bandera y el prefijo; el nombre del país queda cortado) para dejar lugar al número en el celular. Arranca en el país de la zona horaria del navegador (Costa Rica si no se sabe). La lista (`lib/scheduling/phone-countries.ts`) es FIJA, con los nombres en español escritos a mano: con `Intl.DisplayNames` el servidor y el navegador no coincidían y el formulario fallaba al hidratar. Un test la compara con la tabla de prefijos de `lib/phone-country.ts` (mismos países y prefijos) y comprueba el orden.
- **Un link firmado (`?c=`) abre el formulario con el nombre, el email y el teléfono de la persona ya puestos** (`loadLinkPrefill`, `lib/forms/link-prefill.ts`), editables. Qué campo recibe qué dato lo dice el mapeo al contacto del formulario; sin mapeo, el primer email y el primer teléfono. Solo viajan esos tres datos. Un formulario con «Nombre» y «Apellidos» por separado (mapeados a `contact.first_name_part` / `contact.last_name_part`) recibe el nombre partido: la primera palabra y el resto (18/11/2026). Un nombre de relleno ("Instagram User", un id) no se prellena, y lo que la URL ya trae gana sobre el link. Un link roto o vencido deja el formulario vacío: nunca rompe la página. Solo en la página `/f/<slug>` (no en la vista previa ni en el embed).

## El campo Link (Servicios A2, F127.8)

Un tipo de campo más (`link`, en el grupo «Texto» del editor): una línea que tiene que empezar con `https://`, con un
dominio y sin espacios (hasta 2000 caracteres). Lo valida `validLink` (`lib/forms/submission-schema.ts`) en el
navegador y en el servidor; la página pública usa el teclado de URL. En las respuestas, el link se abre en una
pestaña nueva (tabla y detalle); en el CSV va como texto. Se puede guardar en un campo personalizado de tipo url o
texto. No va en EOD ni en las evaluaciones y actividades del portal. **La base no cambió**: ningún SQL mira el tipo de
un campo.

## Embed y sitio

El mismo `embed.js` de la Agenda con el link `f/<slug>`, el modo botón flotante y el seguimiento. Para páginas del propio proyecto: `<Formulario slug="…" />` ([sitio.md](sitio.md)).

**El alto y los pasos en un embed (1/12/2026).** El formulario avisa hasta dónde termina su contenido (`<main data-embed-content>`, `embedHeight` con `fitContent`): medir la página no servía porque su marco tiene `min-h-dvh`, que dentro de un iframe es el propio iframe, y el recuadro nunca achicaba. `embed.js` le da al iframe de un formulario `max(contenido, alto mínimo del contenedor de la web)` (`formFrameHeight`): la tarjeta no cambia de tamaño en cada paso y solo crece si una pregunta no entra. La Agenda mide como siempre. Al cambiar de pregunta, el formulario no hace scroll desde el iframe: emite `form:step` (sin datos) y `embed.js` sube la página hasta el recuadro solo si su parte de arriba quedó fuera de la pantalla (`scrollFrameIntoView`). Una opción, estrellas o NPS pasan solos en 250 ms; la última pregunta espera el botón.

**Aviso de envío para el Pixel de la web (1/12/2026).** Un formulario embebido que se envía bien emite `form:submitted` (`Agenda("on", { action: "form:submitted", callback })`) con `{ form, continues, metaEventId }`:

- `form` es el slug.
- `continues` es true si el final lleva a otra página, por ejemplo a una agenda.
- `metaEventId` es el mismo código que usaría la API de Conversiones (`capiEventId`): el `meta_event_id` de la web o `form.<id>`. La web lo pasa como `eventID` y Meta cuenta el evento una sola vez.

**Nunca lleva respuestas.** El aviso sale antes de `form:navigate`. Si la web escucha `form:submitted`, el embed espera `FORM_NAVIGATE_GRACE_MS` (400 ms) antes de cambiar la página, para que el pedido del Pixel alcance a salir. Sin nadie escuchando, la página cambia en el acto, como antes. La respuesta del envío trae `meta_event_id`.

### La tarjeta al compartir el link (6/11/2026)

Al pegar `/f/<slug>` en WhatsApp o una red se ve el título del formulario (si no tiene, el nombre del negocio), su introducción recortada y una imagen con la marca del negocio. Sale de `lib/forms/share-preview.ts` y `lib/og/`, con la definición de `get_public_form`; de `forms` solo se lee de qué negocio es. Un formulario no disponible no tiene etiquetas y su imagen da 404, un link firmado (`?c=`) muestra la misma tarjeta y `?preview=1` no cambia nada. Las reglas comunes están en [agendamiento.md](agendamiento.md), «La tarjeta al compartir el link».

### La web propia de un negocio (otro dominio, 2/11/2026)

Una web externa (un sitio estático, sin servidor) manda sus formularios **desde el navegador** a `POST /api/public/forms/<slug>/submit`. La guía paso a paso que viaja a los clientes es el comando `/conectar-web` (`.claude/commands/conectar-web.md`); la pantalla es **Ajustes → Integraciones → Tu sitio web**.

- **Orígenes por negocio** (`workspaces.website_settings`, 00277): dominios exactos (`https://`, sin ruta; `http://localhost` solo marcado de desarrollo). Validación en `lib/settings/website.ts`, CORS en `lib/http/cors.ts`. El negocio sale del recurso: el slug del formulario (`lib/forms/site-origins.ts`) o el del workspace. Nunca `*`, sin credenciales, `Vary: Origin` siempre.
- **El servidor también rechaza** un `Origin` que no es la propia app ni uno permitido: **403 `origin_not_allowed`**, sin guardar. CORS solo esconde la respuesta y un envío con FormData no tiene preflight. Sin `Origin` (curl) o de la propia app (`/f/`, embed, dominio propio apuntado a la app), igual que siempre.
- **JSON o multipart.** Con `origin: "site"`, `version_id` es opcional: se usa la versión publicada y no hay 409 `form_changed`.
- **Tope del cuerpo antes de leerlo** (413): 35 MB con archivos o firma, 64 KB solo texto, cortando un cuerpo sin tamaño declarado (`lib/http/read-capped.ts`).
- **Qué manda la web en `attribution`**: lo que guardó cuando la persona llegó (`entry_url`, `landing_page`, `referrer_url`, los UTM, los ids del anuncio, `fbclid`) y `page_url` al enviar. Con esos nombres exactos; una clave con otro nombre se descarta. Sin `entry_url`, la tabla muestra `landing_page`, a la que el servidor solo le deja los UTM y los ids de clic.
- **`meta_event_id`** (el id del evento del Pixel) va en `attribution` y se guarda en `form_submissions.meta.meta_event_id`, **no** en la atribución (es del envío, no del toque). `fbp`/`fbc` ya entraban por `attribution`. Lo mismo con **`external_id`** (el id anónimo del navegador que la web le pasó al Pixel): se guarda en `form_submissions.meta.meta_external_id` y viaja como primer `external_id`. El paso «Enviar evento a Meta» usa el `meta_event_id` como `event_id` de la API de Conversiones: si la web disparó el Pixel con el mismo código y el mismo nombre de evento, Meta lo cuenta una vez (ver [meta-capi.md](meta-capi.md)).
- **La casilla de emails de marketing**: una pregunta de consentimiento mapeada a "Suscripción a emails de marketing" (`MARKETING_CONSENT_TARGET`, solo de formularios: no está en `FIXED_TARGETS`). Sin marcar y con contacto NUEVO → **Sin suscribir** (00278); marcada → modo `consent`, que solo saca de Sin suscribir. Se aplica después de guardar (`marketingConsentAction`), en `try/catch`; `submit_form_response` no se tocó.
- **Link de baja nuevo**: `POST /api/public/email/unsubscribe-link?workspace=<slug del workspace>` (`lib/email/unsubscribe-link.ts`): siempre `{ ok: true }`, el envío va en `after()`, 5/h por IP y 3/día por email.

## Después de enviar según las respuestas (00540, 30/11/2026)

«Qué pasa al enviar» tiene tres modos:

- **Mostrar un mensaje**: título, texto y botón opcional, con variables («Insertar variable»).
- **Llevar a otra página**: a una dirección o a un evento de la agenda (activos y ocultos). Una tabla de parámetros `clave = valor`: la clave se escribe libre y el valor es una variable (respuestas, contacto, número de respuesta, puntuación de la encuesta, UTM) o un texto fijo. Con un evento vienen puestos `name`, `email`, `phone` y las preguntas que coinciden con las del formulario del evento, y el sistema suma siempre `rid` (el número de respuesta). «Así queda el link» muestra el resultado ya codificado. Se avisa que esos datos quedan en el historial y en la analítica de la web de destino.
- **Según las respuestas**: caminos con nombre, condiciones (todas o alguna, con el evaluador de las automatizaciones) y un final (mensaje u otra página). Gana el primero que se cumple; «Si no se cumple ninguno» va siempre último. Se ordenan arrastrando o con Subir/Bajar. Condiciones disponibles: las preguntas, la puntuación de la encuesta, las UTM y «Contacto nuevo».

**Cómo funciona al enviar.** El servidor elige el camino y arma el link (`lib/forms/success-paths.ts`, `lib/forms/success-link.ts`, los dos puros). La página pública muestra «Te estamos llevando…» y salta en la misma pestaña; insertada en otra web, cambia la página entera; «Ir ahora» a los 3 segundos. Qué camino tomó y el link quedan en `form_submissions.outcome`.

**El final rige al publicar.** Se congela con la versión (`form_versions.success`). Un formulario publicado antes de la 00540 sigue con su final hasta la próxima publicación. El editor marca «cambios sin publicar» también por el final.

**La reunión unida a la respuesta.** Al reservar con `rid`, la reunión queda con `bookings.form_submission_id` solo si es del mismo contacto que la respuesta (`lib/forms/booking-link.ts`). Esas respuestas se ven en el panel de la reunión («Formulario «nombre»», con la sesión: si quien mira no ve la respuesta, no hay sección) y en la descripción del evento de Google (ver «La descripción del evento» en docs/agendamiento.md). No hace falta un campo oculto: las respuestas nunca viajan por la URL. Para que se una, el final del formulario tiene que apuntar a **un evento** (no a un link pegado a mano, que no lleva `rid`).

**Destino roto.** Si el evento de un camino se apaga, se borra, es interno o su dueño queda inactivo, la persona ve el final por defecto, el camino se marca y se avisa (campana y correo) a Owner y Admin y a quien editó el formulario por última vez, una vez hasta que se arregle (`forms.success_alerts`).

**En el editor.** Una pestaña por camino debajo del formulario para ver su final; la pregunta que usan los caminos lleva «Decide los caminos…»; borrarla pide confirmación y deja el camino «Incompleto»; «Probar caminos» evalúa en el navegador con respuestas de ejemplo o una ya recibida. Un camino incompleto no frena Publicar (se saltea y se avisa); lo que no funcionaría nunca (página sin dirección o sin evento, clave inválida) sí frena.

**En Respuestas.** Columnas «N.º» y «Camino»; el detalle muestra el número, el camino, el link que se generó y la reunión agendada desde ese link.

Contratos y EOD no tienen caminos. Pendiente: escribir `{{` en un texto para buscar una variable (hoy se inserta con el botón).

## Una pregunta por pantalla, respuestas parciales y abandono por pregunta (00541, 1/12/2026)

**Formato.** Cada formulario elige en el editor (Diseño → panel del formulario → «Formato») entre «Todo en una página»
(el de siempre) y «Una pregunta por pantalla». Vive en `forms.design` (`layout`, `welcome`) y se aplica en vivo, como
el título. En pasos:
- **Pantalla de inicio** opcional (prendida por defecto): título, intro, imagen y botón («Empezar» si no se escribe
  otro). La imagen se sube con `uploadWelcomeImage` (validada por bytes, webp de hasta 1600 px) al bucket público
  `brand-assets` en `<ws>/forms/<form>/cover-<uuid>.webp`; `get_public_form` devuelve la ruta solo con esa forma y
  `loadPublicFormData` la cambia por su URL.
- Una pregunta por vez (`lib/forms/steps.ts`): barra de avance, Anterior/Siguiente, Enter avanza, una opción, estrellas
  y NPS avanzan solos (nunca en la última). «Siguiente» valida SOLO esa pregunta con la misma regla del envío. Lo oculto
  por condiciones no es un paso. En un contrato, el texto para firmar es la pantalla final.

**Respuestas parciales.** En TODOS los formularios (de pasos o no), lo que la persona va completando se guarda en
`form_partial_responses` (una fila por visita, `session_id` del navegador): al salir de un campo, al cambiar de paso,
1,5 s después de un cambio y al cerrar la pestaña (`keepalive`). Endpoint `POST /api/public/forms/<slug>/partial`
(`lib/forms/partial-save.ts`): mismo orden y CORS que el envío, 64 KB, honeypot silencioso, solo guarda lo que pasa la
validación (sin archivos, firma ni ocultos `fixed`), con la atribución completa (`entry_url`). El navegador guarda la
visita en `localStorage` (`ssa-form-session:<slug>`, 30 días) para **seguir donde quedó**, con «Empezar de nuevo»; nunca
se le pide un parcial al servidor. **Las incompletas no se borran nunca.** Se ven en Respuestas → Estado →
«Incompletas» (`?estado=incompletas`).

**Formulario sin terminar.** Cada guardado agenda el job `form_partial_abandon` (`lib/forms/partial-abandon.ts`) para
`forms.partial_settings.abandonAfterMinutes` (15 min a 24 h, 30 por defecto; pestaña Automatizaciones → «Si alguien no
termina»). Si no hubo actividad: la reclama (`in_progress → abandoned`), y con el vínculo de contactos prendido y un
dato que identifica crea o vincula el contacto (regla única), anota el toque `form_partial:<id>`, un contacto nuevo
queda «Sin suscribir», y emite `form_abandoned` una vez. Al enviar (`partial_session_id` en el envío) la visita pasa a
`completed` y se cancelan las ejecuciones de recuperación que esperaban (`end_reason = form_completed`).

**Abandono por pregunta.** Cada visita guarda qué preguntas VIO (`seen_fields`: en pasos, la que se muestra; en una
página, la que aparece en pantalla al bajar, con IntersectionObserver) y cuáles COMPLETÓ (`answered_fields`, también
lo enviado). Una visita que solo vio preguntas crea su fila con 0 respuestas: no es una incompleta ni agenda nada.
`form_question_funnel` (solo cuentas, `can_view_forms`) alimenta Métricas → «Por pregunta»: vistas, completadas, % y
abandono contra la anterior (`lib/forms/question-funnel.ts`). Cuenta desde que existe la medición.

## Lo que no se puede romper

- La definición pública **solo** por `get_public_form`.
- La huella sobre el texto **guardado**, calculada en la base. En modo Contrato, el texto firmado lo arma el servidor y la base comprueba que sea la plantilla con solo los huecos completados.
- La idempotencia es un índice único, no una comprobación previa.
- La protección anti-spam es honeypot + tope por IP + idempotencia (el captcha está en `docs/pendientes/turnstile-captcha.md`).
- Una versión publicada no se puede cambiar (trigger `form_versions_protect`, también para el service role).
- Con el interruptor de contactos apagado, la base no toca ningún contacto (aunque el servidor mande datos).
- Las claves de atribución están en **un solo lugar** (`lib/attribution/keys.ts`). `entry_url` es un dato aparte (`lib/attribution/entry-url.ts`): **nunca se loguea**.
- Un `service_id` o `sale_id` suelto nunca se guarda: solo viaja dentro de un link firmado válido.
- Los eventos de automatización llevan solo escalares y nunca `booking_id`.
- Un flujo con Condiciones se guarda desde el servidor (`saveFormFlowTree`): el disparador sale de la base y solo "Solo si…" es editable; "Probar condiciones" nunca escribe nada.
- Nada de lo de acá tumba un envío: el toque, el aviso y el correo van después del commit y dentro de `try/catch`.

## Scripts de verificación

```
node scripts/verify-forms.mjs   # RLS, la huella, la RPC, el envío real (Resend simulado), el PDF, la atribución, el interruptor de contactos y las redes sociales
node scripts/verify-form-partials.mjs   # 00541: RLS, guardado parcial, sin terminar, cancelar al enviar, fusión, abandono por pregunta y huellas
```

Crea y limpia sus datos (prefijo `zz-test-`) y no se corre en simultáneo con los otros `verify-*`.

## «No avisarme más de este formulario» (6/12/2026)

Desde Notificaciones, en el aviso de una respuesta, quien tiene `forms.manage` se saca de los avisos de ESE formulario (`muteFormNotificationsForMe`, regla pura `muteMeFromFormNotify` en `lib/forms/notify.ts`):

- Si estaba en la lista de «Avisar cuando llega una respuesta», sale de ella; si la lista queda vacía, el aviso se **apaga** (vacía significaría «todos los Owner y Admin», justo lo contrario).
- Si la lista estaba vacía (avisaba a todos los Owner y Admin), pasa a ser esos Owner y Admin menos quien lo pidió; sin nadie más, se apaga. Un Admin que entre después no recibe esos avisos hasta que alguien lo sume en la pestaña Contacto.
- Queda en `audit_log` como `form.updated`. Silenciar TODAS las respuestas para una persona sigue siendo Mi cuenta → Notificaciones.
