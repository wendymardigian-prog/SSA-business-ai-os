---
titulo: Anuncios y campañas de Meta
resumen: Cómo cada lead, agenda y toque se vincula con su campaña, conjunto y anuncio de Meta, cómo se lee la tabla Meta vs CRM y qué se le manda a Meta.
pantallas:
  - /dashboard/anuncios
cubre:
  - lib/attribution/meta-match.cases.json
  - lib/attribution/meta-match.ts
  - lib/dashboards/ads-crm-columns.ts
  - lib/dashboards/ads-tone.ts
  - lib/meta/capi/events.ts
huella: 27fd4cf5dc84f6a7
---
# Anuncios y campañas de Meta

La pantalla «Anuncios» (menú → Adquisición) cruza lo que dice Meta (gasto, impresiones, clics, leads) con lo que pasó de verdad en el CRM (leads que llegaron, agendas y, si el negocio vende con el sistema, ventas y cobros). Para que ese cruce funcione, cada toque de un contacto (ver el capítulo «Atribución») se vincula con su campaña, su conjunto y su anuncio de Meta.

Este capítulo explica de dónde sale el catálogo de Meta, cómo decide el sistema a qué anuncio corresponde cada toque, cómo se corrige cuando no puede, cómo se lee cada número de la tabla y qué le manda el sistema a Meta con la API de Conversiones.

## Para qué sirve

- **Saber qué anuncio trae leads, agendas y ventas reales**, no solo los leads que cuenta Meta.
- **Comparar el costo de verdad**: cuánto cuesta un lead nuevo, un lead total o una agenda, por campaña, conjunto o anuncio.
- **Encontrar lo que no se pudo vincular** y arreglarlo una sola vez, con reglas que valen para lo que ya llegó y lo que llegue.
- **Devolverle a Meta los resultados** (leads, reuniones, compras) para que optimice mejor los anuncios.

## Cómo se usa

### Antes de empezar

1. Conectá la cuenta publicitaria en «Ajustes» → «Integraciones» → «Meta (anuncios e Instagram)».
2. En cada anuncio de Meta, en «Parámetros de URL», pegá los parámetros que trae la pantalla «Cómo evitar que pase» (dentro de «Sin vincular»). Con el id del anuncio y los demás ids en el link, todo se vincula por id, sin dudas:
   utm_source=meta&utm_medium=paid&utm_campaign={{campaign.name}}&utm_id={{campaign.id}}&utm_term={{adset.id}}&utm_content={{ad.name}}&ad_id={{ad.id}}
   Meta reemplaza lo que está entre llaves por el nombre o el id real.
3. El sistema trae el catálogo (campañas, conjuntos y anuncios, también los pausados, archivados y borrados) y las métricas una vez por día, de madrugada en la hora del negocio. En el dashboard de Meta Ads, «Sincronizar ahora» lo trae en el momento (pide «Cambiar la configuración general»).

### La tabla de «Anuncios»

1. Arriba elegís la pestaña «Campañas», «AdSets» o «Anuncios», buscás por nombre, elegís el estado (Todos, Activos, Pausados), la cuenta y el período.
2. «Filtros» suma: con gasto, con leads, gasto desde y hasta, campaña, AdSet y objetivo de la campaña. Cada filtro puesto aparece como un chip con su X.
3. Un clic en una fila abre un menú: «Ver AdSets» o «Ver anuncios» bajan de nivel sin salir de la pantalla; «Abrir el detalle» lleva al detalle de esa campaña, conjunto o anuncio.
4. **Un clic en un número del CRM** (leads, agendas, ventas) abre la lista de personas o registros que lo forman, de a 50, y cada uno abre su ficha, su agenda o su venta. La cantidad de la lista es igual al número de la celda.
5. Un clic en el encabezado de una columna la ordena (de menor a mayor o al revés) o la fija a la izquierda, para comparar lado a lado. Lo vacío («—») va siempre al final.
6. «Columnas» elige qué columnas ves (se guarda por persona y por pestaña) y apaga los colores. «Exportar» baja lo que se ve en CSV (pide el permiso de exportar). Todo lo que elegís queda en la dirección de la página: el «atrás» deshace el último cambio y un link comparte la vista.
7. Arriba de la tabla, «N sin vincular» lleva a la revisión de toques sin vincular.

### Revisar «Sin vincular»

Desde el chip «sin vincular» o desde el dashboard de Meta Ads («Toques sin vincular») llegás a la revisión. Muestra **grupos**: los toques que llegaron con los mismos parámetros, con cuántas personas lo tienen como primer y último toque. Tiene cinco pestañas:
- **«Sin vincular»**: traen datos de un anuncio pero el sistema no pudo decidir cuál. Cada grupo dice por qué, en palabras.
- **«Para revisar»**: el sistema los vinculó por **parecido** del nombre. Están contados, pero conviene confirmarlos con «Confirmar» (o «Confirmar todas»).
- **«Sin anuncio»**: se sabe la campaña o el conjunto, pero no el anuncio. Con «Elegir el anuncio» se completa.
- **«Reglas»**: las decisiones guardadas.
- **«Hechos a mano»**: lo vinculado o ignorado por una persona, con «Quitar vínculo manual» o «Dejar de ignorar».

En un grupo podés «Vincular» (o «Vincular todos») con un anuncio, un conjunto o una campaña, o marcar «No es un anuncio». **Vincular un grupo crea una regla**: vale para todos los toques con esos mismos parámetros, de cualquier fecha, y para los que lleguen. Cada grupo tiene un link a la reunión o a la respuesta de origen.

**«Proponer con IA»** mira los grupos que las reglas no resolvieron, el catálogo y ejemplos ya vinculados, y propone. Nunca vincula sola: cada propuesta se confirma, y confirmar crea la regla. A la IA solo le llegan los parámetros y los conteos, nunca datos de contactos. La tarea se llama «Vincular anuncios» en «Agentes IA» y respeta los topes de gasto de IA.

Vincular, ignorar y crear reglas pide el permiso «Cambiar la configuración general». Ver la pantalla pide «Ver el dashboard de anuncios».

### Corregir un toque o una reunión sueltos

En la ficha del contacto, debajo de cada toque, y en el panel de una reunión de la Agenda, hay «Vincular» (o «Cambiar vínculo»), «Ignorar» y «Quitar vínculo manual». Vincular una reunión que no tenía vínculo propio le crea su propio toque, con la fecha de la reunión. Esa corrección es solo para ese toque: no crea una regla.

### El detalle de una campaña, un conjunto o un anuncio

- Muestra solo lo suyo: abrir una campaña nunca muestra anuncios de otra.
- Tiene el **funnel**, que cambia según para qué optimiza el conjunto (si no alcanza, según el objetivo de la campaña): visitas al perfil, tráfico a la web, mensajes, clientes potenciales, ventas, reproducciones, interacción o reconocimiento. Después de los pasos de Meta vienen, en todos, «Leads Meta» y «Leads CRM» (los dos comparados contra el último paso de Meta: son dos formas de contar lo mismo) y, si hubo, las agendas, comparadas contra los leads del CRM. Una campaña cuyos conjuntos optimizan cosas distintas muestra el funnel general y lo avisa.
- En el detalle de un anuncio, la tarjeta «Video y transcripción»: «Ver video» lo pide a Meta en el momento (el link vence en unas horas, no se guarda copia) y la transcripción se escribe a mano (pide «Ver el dashboard de anuncios» y poder crear contenido). Si el anuncio está vinculado a una pieza con guion, se ve el guion debajo.
- Desde el menú «⋯» del detalle del anuncio se vincula a mano con una pieza de «Contenido» («Vincular a una pieza de contenido» / «Desvincular»).

### La API de Conversiones

- En «Ajustes» → «Integraciones» → «Meta: API de Conversiones», cargá el ID del Pixel y el token de acceso (se genera en el Events Manager de Meta). «Probar y guardar» prueba el token contra ese Pixel antes de guardar.
- El código de prueba (opcional, del Events Manager) hace que los eventos se vean solo en «Probar eventos». Borralo al terminar de probar.
- Para leads y reuniones, sumá el paso **«Enviar evento a Meta»** en la automatización de un evento de la Agenda o en el lienzo de «Automatizaciones». Elegís el evento (Lead, Schedule, CompleteRegistration, SubmitApplication, Contact o uno propio), un valor opcional con su moneda y el nombre del contenido. En una reunión, «Solo reuniones que agendó el lead» viene prendido.
<!-- @plantilla-desde(formularios) -->
- En un formulario, el paso se suma igual desde sus automatizaciones.
<!-- @plantilla-hasta(formularios) -->
<!-- @plantilla-desde(ventas) -->
- Para compras, prendé «Mandar cada pago cobrado como compra» en la tarjeta: manda un evento por cada pago cobrado, con su monto en dólares. Los reembolsos y los pagos cobrados antes de prenderlo no se mandan.
<!-- @plantilla-hasta(ventas) -->
- La tarjeta muestra los últimos envíos: qué se mandó, qué no y por qué.

## Cómo decide por dentro

### Qué cuenta como dato de un anuncio

Antes de buscar, el sistema decide si el toque trae datos de un anuncio. Si no, queda sin vínculo y **no aparece en ninguna lista de pendientes**.
- **Los ids siempre cuentan**: id de anuncio, de conjunto o de campaña (incluido el que viene en un mensaje que salió de un anuncio).
- **El id de clic de Facebook solo no cuenta**: Meta lo agrega a cualquier link, también al de la bio.
- **Los nombres de los parámetros** (campaña, contenido, término) solo cuentan si el toque viene de una reserva, un formulario, un webhook, una importación o un alta manual. En un comentario o un mensaje orgánico, el «contenido» es el título de la publicación, no un parámetro.
- **Un medio orgánico gana**: si el link dice social, organic, bio, email, dm, story, comment, whatsapp, sms, referral o newsletter, esos parámetros no son de un anuncio.
- **La fuente**: «meta» o «facebook» alcanzan solas. «ig», «instagram», «fb» o sin fuente necesitan además un medio pago (paid, paid_social, cpc, ppc, cpm, display, ads). Así, el link de la bio con «utm_source=ig» no cuenta como anuncio.
- Si algún parámetro es un número, cuenta (puede ser un id).
- Un toque con parámetros de otra fuente (por ejemplo, WhatsApp o un grupo) y sin ids no se revisa.

### El orden de la regla

El sistema prueba en este orden y se queda con lo primero que encuentra:
1. **Por id**: el id del anuncio (o un «contenido» que es el id de un anuncio), el id del conjunto (o un «término» que es el id de un conjunto) y el id de la campaña (o una «campaña» que es su id, o el id que viene como «utm_id»).
2. **Una regla guardada**: «estos parámetros = este anuncio» o «no es un anuncio». Es por la combinación exacta de campaña, contenido y término (sin importar mayúsculas ni tildes). Nunca contradice un id: si el conjunto o la campaña vinieron por id y la regla dice otra cosa, la regla no se aplica, y una regla de «no es un anuncio» no le gana a un id.
3. **El nombre exacto del anuncio dentro de lo que ya se sabe por id**: si el conjunto (o, sin conjunto, la campaña) vino por id, se busca un anuncio con ese nombre exacto adentro. Si hay uno, ese.
4. **Sin ningún id: la campaña por su nombre exacto, solo si es única.** Si dos campañas se llaman igual, el sistema no elige ninguna por el nombre.
5. **El anuncio por nombre exacto dentro de esa campaña.**
6. **La campaña por parecido**: la única campaña cuyas palabras contienen todas las del parámetro.
7. **El anuncio por parecido**: el único anuncio, dentro del conjunto o la campaña ya encontrados, cuyo nombre contiene todas las palabras del «contenido». Hacen falta al menos dos palabras o un código con letras y números (como «n4»). Las palabras de relleno no cuentan (anuncio, campaña, copia, el, la, de...). Por ejemplo, «ad-n4-techo» encuentra «N4 · El techo». **Nunca se busca por parecido contra el catálogo entero**: hace falta un conjunto o una campaña.
8. **El único anuncio del conjunto**: si el conjunto vino por id y tiene un solo anuncio, ese. No aplica si llegó un id de anuncio que no está en el catálogo (sería otro anuncio).

Además:
- **Con dos candidatos, no se elige ninguno**: queda vinculado lo que sí se sabe (la campaña o el conjunto) y un aviso «Hay varios anuncios con el nombre…».
- **Coherencia**: si el anuncio es de otra campaña que la indicada, gana el anuncio, que es más específico, y queda el aviso.
- Lo hallado por parecido (pasos 6 y 7) queda **vinculado y cuenta en todos los números**, pero va a «Para revisar».

### Los estados de un toque

- **Sin datos de un anuncio** (la ficha no muestra ningún estado): no trae nada de un anuncio. No aparece en las revisiones.
- **Vinculado**: con anuncio, o al menos con conjunto o campaña (en ese caso aparece en «Sin anuncio»).
- **Sin vincular**, con su motivo: «El anuncio … no está en la cuenta» (puede ser de otra cuenta o muy nuevo; se vuelve a intentar en cada sincronización), «Hay varios anuncios (o campañas) con el nombre…», «El nombre … no coincide con ningún anuncio ni campaña», «Trae solo el nombre del anuncio, sin ningún id ni campaña».
- **A mano** o **Ignorado**: lo decidió una persona.
- **Orgánico**: un link con el código de una pieza queda ignorado para Meta, con el motivo «Es tráfico orgánico».

**Lo automático nunca pisa lo que hizo una persona**: ni la regla al llegar el toque, ni el re-vínculo, ni la sincronización tocan un vínculo hecho a mano ni un toque ignorado. Después de cada sincronización, el sistema vuelve a resolver los toques sin vincular de los últimos 90 días (por si llegó el anuncio que faltaba), sin empeorar uno ya vinculado. Borrar una regla vuelve a resolver sus toques.

### Los números de la tabla

Cada columna mira su propia fecha. Una campaña aparece si tuvo datos de Meta o del CRM en el período, sin importar cuándo se publicó. Los días del CRM se cuentan en la zona horaria del negocio.

- **Gasto, impresiones, clics y «Leads Meta»**: el día en que Meta entregó el anuncio. «Leads Meta» cuenta cada lead una vez (Meta informa el mismo lead con varios nombres).
- **«Leads nuevos»**: personas cuyo **primer** toque fue este anuncio, creadas en el período. Una persona cuenta una sola vez en toda su vida, así que el total es la suma de las filas.
- **«Leads totales»**: personas con algún toque de este anuncio en el período, aunque no sea el primero. Una persona que tocó dos anuncios cuenta en cada uno, pero en el Total una sola vez. Puede ser mayor que «Leads Meta»: cuenta a quien llegó por un mensaje, una agenda o un formulario.
- **«CPL nuevo»** = gasto ÷ leads nuevos. **«CPL total»** = gasto ÷ leads totales (por eso es menor). **«CPL Meta»** usa los leads de Meta.
- **«Agendas»**: reuniones creadas en el período (por la fecha en que se agendaron, no la de la reunión), con las canceladas y sin las liberadas. Si la reunión no trae un toque con anuncio (a mano, por el agente o sin parámetros), cuenta para el último toque con anuncio del contacto anterior a la reunión. **«Asistidas»** son las que llegaron a un resultado.
- **«Alcance»** y **«Frec.»**: se le preguntan a Meta en vivo, solo si esas columnas están a la vista, y pueden ir un poco adelantadas respecto del resto de la fila. El alcance de varios días no es la suma de los días (la misma persona cuenta una vez); si Meta no lo dio, la celda muestra la suma con «≈». En el Total solo se muestran cuando la tabla muestra todo.
- **Una división por cero es «—», nunca 0.** El Total suma lo sumable y calcula los costos sobre los totales.

<!-- @plantilla-desde(ventas) -->
**Ventas y plata**:
- **«Ventas»** y **«Revenue»**: ventas con fecha de cierre en el período, sin las canceladas ni las reembolsadas, en dólares. **«Cash»**: los pagos cobrados en el período, menos los reembolsos, de las ventas de ese anuncio. **«UF cash»**: el primer pago de cada venta, si se cobró en el período. **«ROAS»** = revenue ÷ gasto; **«ROAS cash»** y **«UF ROAS»** igual, con la plata que entró. **«Costo por nuevo deal»** = gasto ÷ ventas.
- El ROAS cruza gasto y ventas del mismo período, no de la misma camada: una venta de este mes puede venir de un gasto del mes pasado.
- **A qué anuncio cuenta una venta**, en cada nivel: si el toque guardado en la venta tiene anuncio (o conjunto, o campaña), ese. Si no, y la venta **no** tiene el origen elegido a mano, cuenta para el último toque del contacto con anuncio anterior a la venta (sin límite de antigüedad). **Una venta con el origen elegido a mano nunca hereda**: si es un referido, no le cuenta a ningún anuncio. Esto solo cambia lo que cuenta la tabla: la ficha, la lista de ventas y las comisiones siguen mostrando el toque guardado en la venta. Por eso la ficha puede decir «Grupo de WhatsApp» y la tabla contársela a un anuncio.
<!-- @plantilla-hasta(ventas) -->

### El semáforo

Cada número de eficiencia se compara con la **mediana** de las filas que se ven (con los filtros puestos). Verde si es al menos un 20 % mejor, rojo si es al menos un 20 % peor; al apoyar el mouse dice cuánto y contra qué. Solo se pintan los costos (menor es mejor), el CTR, el hook y hold rate, la retención, el tiempo visto, los ROAS y «Lead → Agenda» (mayor es mejor). Los volúmenes (gasto, impresiones, leads, ventas) y la frecuencia no se pintan: dependen del presupuesto. Con menos de 3 valores o una mediana de 0, no hay color. El Total nunca se pinta.

### El selector de fechas

Es el mismo en todos los dashboards: atajos y un calendario de dos meses. Un rango a medida gana sobre el atajo. Los links entre pantallas de anuncios conservan el período. Un detalle sin datos en el rango muestra «Sin actividad en este período».

### Qué se le manda a Meta (API de Conversiones)

- Desde el servidor, con todos los datos de la persona juntos (email, teléfono con código de país, nombre, país, el id del contacto, la IP, el navegador y las cookies de Meta). Los datos se convierten en un código irreversible (hash) antes de mandarlos, y se leen al momento de mandar: nunca se guardan en el registro de envíos.
- **Un evento se manda una sola vez**: cada uno tiene un código fijo. Si la web mandó el mismo evento por el Pixel con ese mismo código, Meta los junta y no cuenta doble.
- **La hora es la de lo que pasó**, no la de cuando corrió la automatización. Un evento de más de 7 días no se manda (Meta ya no lo acepta).
- No se manda si: pasaron más de 7 días, no hay datos para reconocer a la persona (email, teléfono o cookies de Meta), la respuesta está marcada como spam, la reunión no la agendó el lead, no hay contacto, ya no existe lo que lo disparó o la API no está configurada. Cada motivo se ve en la tarjeta.
- El paso solo anota y encola: la automatización sigue enseguida. Si Meta falla, se reintenta a los 1, 5 y 15 minutos; después queda como fallido, con el motivo. Un dato inválido o un token vencido fallan de una.
- La IP y el navegador de la visita se guardan solo si el negocio configuró la API, y se borran a los 8 días.
<!-- @plantilla-desde(ventas) -->
- La compra no se ofrece en el paso: la manda sola cada pago cobrado (si el interruptor está prendido), así no hay dos caminos que cuenten la misma plata.
<!-- @plantilla-hasta(ventas) -->

### Quién ve qué

- La pantalla «Anuncios», el dashboard de Meta Ads y sus detalles piden «Ver el dashboard de anuncios» (incluye los montos).
- Los números del CRM respetan el alcance de quien mira: un Member con alcance propio ve solo sus contactos, agendas y ventas, y la pantalla lo dice.
- Vincular, ignorar, crear reglas y «Sincronizar ahora» piden «Cambiar la configuración general». Para vincular un toque suelto, además, hay que poder ver al contacto.
- Exportar pide el permiso de exportar datos.

### Si Meta falla

- Si una consulta en vivo falla, solo esa tarjeta o esa columna muestra el error; el resto sigue.
- Si la sincronización se corta por el límite de uso de Meta o por demasiadas páginas, queda anotado en la cuenta (no en silencio) y se completa en la próxima.
- Un fallo al vincular un toque nunca impide guardar el toque, el mensaje ni la reunión.

## Preguntas frecuentes

**¿Por qué este lead aparece sin campaña?**
Lo más común: el link del anuncio no tenía los ids en «Parámetros de URL», o llegó por un mensaje directo sin datos del anuncio. Mirá su toque en la ficha: el motivo dice qué pasó. Si tiene solo el nombre del anuncio, vinculalo en «Sin vincular» y queda una regla para los próximos.

**¿Por qué «Leads Meta» y «Leads totales» no coinciden?**
Cuentan cosas distintas. Meta cuenta formularios o eventos de lead; el CRM cuenta personas que llegaron con un toque de ese anuncio, también por un mensaje o una agenda. Y el CRM solo ve lo que llegó con datos del anuncio.

**¿Qué diferencia hay entre «Leads nuevos» y «Leads totales»?**
«Nuevos» son personas que no te conocían y cuyo primer contacto fue ese anuncio. «Totales» incluye a quienes ya estaban y volvieron a tocar el anuncio.

**Dos anuncios se llaman igual. ¿Cómo sabe a cuál fue?**
Por el nombre solo no lo sabe. Si vino el id del conjunto o de la campaña, busca adentro; si siguen siendo dos, no elige ninguno y queda el aviso para que lo elijas a mano.

**¿Qué hago con lo que está en «Para revisar»?**
Ya está contado, pero se vinculó por parecido. Si está bien, «Confirmar» lo deja como regla; si está mal, vinculalo al anuncio correcto o marcá «No es un anuncio».

**Vinculé un grupo y cambiaron los números de semanas anteriores. ¿Es normal?**
Sí: una regla vale para todos los toques con esos parámetros, de cualquier fecha, y para los que lleguen.

<!-- @plantilla-desde(ventas) -->
**¿Por qué una venta cuenta para un anuncio si en la ficha dice otro origen?**
Si el toque guardado en la venta no tiene anuncio, la tabla la cuenta para el último anuncio que tocó la persona antes de comprar. Si no querés eso, elegí el origen de la venta a mano: una venta con origen manual nunca hereda.
<!-- @plantilla-hasta(ventas) -->

**¿Por qué el alcance tiene «≈»?**
Meta no dio el alcance único de ese objeto, y la celda muestra la suma de los días, que cuenta dos veces a quien vio el anuncio en días distintos.

**¿Se manda algo a Meta si no configuro la API de Conversiones?**
No. Sin el Pixel y el token no se manda nada, y tampoco se guardan la IP ni el navegador.

## Qué no hace

- No vincula por un nombre que se repite, ni busca por parecido en todo el catálogo.
- No cuenta el id de clic de Facebook solo como un anuncio.
- No cambia lo que una persona vinculó o ignoró a mano.
- No crea ni edita anuncios, campañas ni presupuestos en Meta: solo lee y manda eventos de conversión.
- No transcribe los videos de los anuncios solo: la transcripción se escribe a mano.
- No guarda copia de los videos.
- No calcula la frecuencia con datos guardados: la pide a Meta.
- No manda a Meta eventos de más de 7 días ni sin datos para reconocer a la persona.
<!-- @plantilla-desde(ventas) -->
- No cambia el origen guardado en una venta: la herencia del último anuncio es solo para la tabla.
<!-- @plantilla-hasta(ventas) -->
