---
titulo: Atribución
resumen: De dónde llegó cada contacto: qué es un toque, primer y último toque, el canal, la pieza de contenido que lo trajo y cómo se corrige.
pantallas:
cubre:
  - lib/attribution/channel.cases.json
  - lib/attribution/effective-medium.cases.json
  - lib/contacts/taxonomy.ts
  - lib/contacts/touch-inbound.ts
  - lib/attribution/settings.ts
huella: b818caa8d5d58ec4
---
# Atribución

La atribución responde una pregunta: ¿de dónde llegó esta persona? Cada vez que pasa algo que dice «esta persona nos conoció así» (escribió por primera vez, comentó una publicación, agendó desde un link con parámetros, se unió a un grupo), el sistema anota un **toque**. Con los toques se puede contestar «cuántos contactos trajo este reel» o «cuántas agendas salieron de esta campaña» sin adivinar.

Este capítulo explica qué es un toque, de dónde salen, cómo se clasifican y cómo se corrigen. El vínculo de cada toque con una campaña, un conjunto y un anuncio de Meta, y la tabla que cruza Meta con el CRM, están en el capítulo «Anuncios y campañas de Meta».

## Para qué sirve

- **Saber qué trae leads de verdad**: qué publicación, qué anuncio, qué campaña o qué link de un mensaje trajo a cada persona.
- **Dar el crédito correcto**: el **primer toque** es quién trajo al lead; el **último toque** es lo más reciente que hizo.
- **Separar lo pago de lo orgánico**: cada toque tiene un canal («Orgánico», «Pauta», «Referido» o «Directo»).
- **Medir el contenido**: cuántos contactos tienen a una pieza como primer toque, y cuántos leads trajo cada publicación.
- **Filtrar la lista de contactos** por la fuente, el medio, la campaña, el contenido o el canal por el que llegaron.

## Cómo se usa

### Ver de dónde vino un contacto

1. Abrí «Contactos» y entrá a la ficha de la persona.
2. En la sección «Atribución» vas a ver el «Primer toque» («No cambia nunca») y el «Último toque» («Se actualiza con cada interacción nueva»). Si la persona tiene un solo toque, se muestra una vez como «Único toque».
3. Cada toque se lee en una frase: la fuente, el medio, la pieza o el anuncio y la fecha (por ejemplo: «Instagram · comentario · «cómo cobrar en dólares» · 12 sep»). Si el toque trae una pieza de contenido, su nombre es un link a ella.
4. Con «Ver detalle» abrís la línea de tiempo completa de toques, con las marcas «Primer toque», «Último toque» y «Último con origen» (el último que no fue «Directo»). Si el negocio tiene varias cuentas de la misma red, cada toque dice por qué cuenta entró.
5. En la «Bandeja», el panel del contacto muestra la misma frase y un chip «Vino de…».

### Filtrar contactos por atribución

En «Contactos» → «Filtros» hay tres grupos:
- «Atribución · primer toque» y «Atribución · último toque»: «Fuente», «Medio», «Campaña», «Contenido» y «Término».
- «Atribución · todos los toques»: «Llegó por» (el canal, en cualquiera de sus toques) y «Vino de un anuncio de Meta».

Ojo: filtrar «Medio: comentario» en el primer toque muestra a quienes **entraron** por un comentario, no a quienes alguna vez comentaron.

### Medir una pieza de contenido orgánico

1. En «Contenido», abrí la pieza. Tiene un **código de atribución** (una «c» y cinco letras o números) con los botones «Copiar» y «Armar un link».
2. «Armar un link» le agrega al destino que elijas los parámetros con ese código. Podés pegar un destino a mano o elegirlo de una lista.
<!-- @plantilla-desde(formularios) -->
   En la lista aparecen también los formularios publicados (un formulario que no vincula las respuestas con contactos no suma, porque sin contacto no hay toque; el panel lo avisa).
<!-- @plantilla-hasta(formularios) -->
3. Usá ese link en la bio, en una historia o en un mensaje. Quien entre por él y agende o deje sus datos queda atribuido a esa pieza, como canal «Orgánico».

### Links de los mensajes automáticos

En el paso «Enviar mensaje» de una automatización hay dos opciones:
- **«Agregar parámetros de atribución»**: a cada link del mensaje le suma la red, el medio «mensaje directo», la automatización y el código de la pieza (si la automatización salió de una pieza). Nunca pisa un parámetro que el link ya traía y no toca los links de WhatsApp, Messenger ni Instagram.
- **«Registrar el clic»**: el link sale acortado por el sistema. Cuando la persona hace clic, se anota un toque «link de un mensaje» (uno por día, persona y pieza) y se la manda al destino. Los lectores de vista previa (WhatsApp, Facebook, Slack) no cuentan como clic. En WhatsApp, estos links pueden llegar sin vista previa.

Los valores iniciales de esas dos opciones para los pasos nuevos se eligen en «Ajustes» → «General» → «Atribución».

### Configurar la atribución del negocio

En «Ajustes» → «General» → «Atribución» (pide el permiso «Cambiar la configuración general»):
- **«Crear contactos desde comentarios»**, por red. Instagram viene apagado: solo se vincula el comentario si esa persona ya es contacto. TikTok viene prendido: se crea un contacto discreto, que no cuenta como «contacto nuevo» ni aparece en las listas, porque en TikTok el comentario es la única señal que va a haber.
- **«Días que un mensaje hereda la pieza»** (de 1 a 30, por defecto 7): si una automatización que salió de una pieza le escribió a alguien, y esa persona responde dentro de ese plazo, su respuesta queda atribuida a la pieza.
- Los valores por defecto de «Agregar parámetros» (apagado) y «Registrar el clic» (prendido).

### Corregir la atribución a mano

- **El vínculo con Meta de un toque**: en la ficha, debajo de cada toque, «Vincular» (elegís el anuncio, el conjunto o la campaña), «Ignorar» (no es un anuncio) o «Quitar vínculo manual». Pide el permiso «Cambiar la configuración general» y poder ver al contacto. Queda en el historial del contacto. El detalle está en el capítulo de anuncios.
<!-- @plantilla-desde(ventas) -->
- **El origen de una venta**: al cargar la venta, el sistema sugiere el último toque con origen (si el último fue «Directo»). Con «Cargar a mano» elegís el canal: contenido orgánico (con buscador de piezas), un anuncio del catálogo de Meta, un referido, un evento u otro. Eso crea un toque manual y la venta queda con ese origen.
<!-- @plantilla-hasta(ventas) -->
- La fuente, el medio y la fecha de un toque **no se editan**: el toque es un registro de lo que pasó.

## Cómo decide por dentro

### El vocabulario

Cada toque tiene cinco datos, cada uno con su pregunta:

| Dato | Pregunta | Ejemplos |
|---|---|---|
| Fuente | Dónde pasó | Instagram, TikTok, YouTube, LinkedIn, Threads, WhatsApp, Email, Google, Web, Referido, Directo, Alta manual, Importación |
| Medio | Cómo llegó | mensaje directo, comentario, respuesta a una historia, mención en una historia, link de la bio, anuncio, contenido orgánico, formulario, reserva, código QR, importación, link de un mensaje, referido, grupo de WhatsApp, chat iniciado fuera del sistema |
| Campaña | La campaña u oferta | texto libre |
| Contenido | La pieza concreta | el título de la publicación, el nombre del anuncio o el código de la pieza |
| Término | La palabra clave | texto libre |

La lista es cerrada para poder agrupar, pero **lo que no está en la lista no se descarta**: se guarda tal como llegó (en minúsculas) y la ficha avisa «Este medio no es de la lista: se guardó tal cual llegó». Las formas obvias se traducen solas: «ig» o «insta» es Instagram, «yt» es YouTube, «tt» es TikTok, «wa» es WhatsApp; como medio, «paid» o «cpc» es anuncio, «social» u «organic» es contenido orgánico, «bio» es link de la bio, «newsletter» es email.

### De dónde salen los toques

| Qué pasó | ¿Deja un toque? |
|---|---|
| Un mensaje directo (Instagram, WhatsApp, email) | Solo si suma información (ver abajo) |
| Un comentario en una publicación | Sí, si la persona es contacto o pasa a serlo |
| Una respuesta o una mención a una historia | Sí |
| Una reserva desde la página pública de la agenda o el embed | Sí, también si el contacto ya existía |
| Una reserva hecha a mano por el equipo o por el agente de IA | **No** |
| Un alta manual | Sí, de fuente «Alta manual» |
| Una importación de CSV | Solo a los contactos **nuevos** |
| Alguien que se une a un grupo de WhatsApp que guarda contactos | Sí, una vez por persona y grupo |
| Un clic en un link con «Registrar el clic» | Sí, uno por día, persona y pieza |
| Un chat que empezó el negocio fuera del sistema | Sí, si el contacto es nuevo |

<!-- @plantilla-desde(formularios) -->
Una respuesta a un formulario también deja un toque, con todos los parámetros de la visita y la dirección completa por la que entró la persona. Un formulario con «Vincular las respuestas con contactos» apagado no deja toque.
<!-- @plantilla-hasta(formularios) -->

<!-- @plantilla-desde(webhooks) -->
Un webhook entrante deja un toque cuando el paso «Crear o actualizar contacto» crea o encuentra al contacto, con la fecha en que se recibió el envío.
<!-- @plantilla-hasta(webhooks) -->

La reserva hecha a mano no deja toque a propósito: no hay forma de saber de dónde vino la persona, y un toque inventado taparía el toque real (el mensaje o el comentario que la trajo).

### De los mensajes, solo lo que suma

Un contacto activo manda cientos de mensajes. Si cada «ok» fuera un toque, el último toque cambiaría todo el tiempo y no diría nada. Por eso un mensaje entrante deja un toque solo si es, en este orden de prioridad:
1. un mensaje que trae **datos de un anuncio** (el primer mensaje después de un clic en un anuncio de Instagram o de «clic a WhatsApp»): queda como anuncio;
2. una **respuesta a una historia**;
3. una **mención en una historia**;
4. el **primer mensaje** del contacto en esa conversación (aunque el contacto ya existiera, por ejemplo porque lo creó un mensaje del negocio);
5. un mensaje que llega **después de 7 días o más** sin escribir: cuenta como una vuelta.

Si un mensaje cumple varias, gana la que más dice del origen: un anuncio explica la conversación mejor que «fue el primer mensaje».

Meta manda los datos del anuncio solo en el primer mensaje después del clic. Si ese mensaje llegó sin ellos (en Instagram), el sistema le pregunta una vez al proveedor por la conversación y, si encuentra el anuncio, completa el toque.

### Primer y último toque

- El primer toque es el más viejo por fecha de lo que pasó, no por fecha en que se anotó. Si un toque viejo llega tarde (por ejemplo, un comentario de hace un mes que se vincula después), se acomoda en su lugar y puede pasar a ser el primero.
- El mismo hecho nunca deja dos toques: cada uno tiene una clave única (el mensaje, el comentario, la reserva).
- Anotar un toque **nunca hace fallar** lo que lo origina: si no se puede anotar, el mensaje, la reserva o el comentario se guardan igual.

### El canal: orgánico, pago, referido o directo

El sistema calcula el canal de cada toque con estas reglas, en orden (la primera que se cumple gana):
1. **«Pauta»**: el toque trae algún id de anuncio, de conjunto o de campaña, un vínculo con un anuncio de Meta, un id de clic de Google, TikTok o LinkedIn, el id de «clic a WhatsApp», o un medio pago (paid, cpc, ppc, display, paid_social, paid_search).
2. **«Referido»**: lo cargó una persona como referido al elegir el origen de una venta.
3. **«Orgánico»**: tiene una pieza o una publicación, un medio orgánico (comentario, respuesta o mención en una historia, contenido orgánico, social, link de un mensaje, grupo de WhatsApp), o es un mensaje directo de una red social (Instagram, TikTok, Facebook, YouTube, LinkedIn, Threads o X).
4. **«Directo»**: todo lo demás.

Ejemplos:
- El id de clic de Facebook solo (el que Meta agrega a cualquier link, también a uno orgánico) **no alcanza** para «Pauta».
- Un mensaje directo de WhatsApp o un email sin más datos es «Directo»: en esos canales no hay forma de saber qué lo originó.
- En una reserva (o en un formulario, un webhook, una importación o un alta manual) el sistema usa el medio que vino en el link: una reserva con medio «paid» es «Pauta», y una que llegó desde el link de la bio con medio «social» es «Orgánico». Si el link no trajo medio, queda «Directo».

### La pieza que trajo al lead (atribución orgánica)

- Si el contenido del link (el parámetro utm_content) es el código de una pieza, el toque queda vinculado a esa pieza (y a la publicación, si en esa red hay una sola). Ese toque es orgánico y nunca aparece en «Sin vincular» de los anuncios.
- Un comentario se vincula a su publicación y a su pieza. Si la persona comentó dos publicaciones de la misma pieza, cuenta una sola vez para la pieza.
- **Un lead por comentario** es un contacto cuyo **primer** toque fue un comentario en esa publicación. Si ya era contacto (llegó por un mensaje el mes pasado), su comentario de hoy no cuenta como lead de esa publicación.
- Una respuesta a una historia propia queda vinculada a su pieza cuando el sistema reconoce la historia.
- **Herencia**: si una automatización que salió de una pieza le escribió a la persona y ella responde dentro del plazo configurado, su respuesta queda atribuida a la pieza. Un anuncio en el mensaje le gana a la herencia.
- Cuando un contacto gana su usuario de Instagram o TikTok, el sistema busca sus comentarios viejos y los vincula, con la fecha del comentario: alguno puede volverse su primer toque.

### Cómo mandan la atribución la web y la agenda

- **La página pública de la agenda y el embed** leen todos los parámetros de la visita: los cinco de UTM más su id, los ids de clic de cada plataforma (Meta, Google, Microsoft, TikTok, LinkedIn, X, Snapchat, Pinterest, Reddit), los ids de anuncio, conjunto y campaña, y las cookies de Meta y de Google. También guardan la dirección completa de entrada, la página de llegada y de dónde vino la persona.
- **El navegador recuerda la visita**: guarda la primera visita que trajo datos de un anuncio y la última, por 90 días. Una visita sin parámetros (alguien que vuelve por el menú) no pisa la campaña que lo trajo, y la primera nunca se pisa. En una web externa con el embed, lo guarda la web que lo contiene.
- **La dirección de entrada completa** se guarda con todos sus parámetros, menos los que identifican a una persona (contraseñas, claves, tokens) y los internos del sistema, hasta 2000 caracteres. Sirve para ver parámetros que no son de la lista (por ejemplo un «ref=podcast» propio).
- «De dónde vino» (la página anterior) casi siempre es solo un dominio, como instagram.com: los navegadores y las apps no dejan ver más, y eso no se puede mejorar desde el sistema.
<!-- @plantilla-desde(formularios) -->
- **Los formularios** hacen lo mismo: el formulario público, el embebido y el de una web propia del negocio mandan las mismas claves y la dirección de entrada. Una web externa que no manda la dirección completa muestra su página de llegada, que trae los parámetros de atribución pero no el resto.
<!-- @plantilla-hasta(formularios) -->

### ManyChat, chats empezados afuera y contactos sin identificar

- Cuando el negocio le escribe primero a alguien desde ManyChat o desde la app de Instagram, el sistema ve ese mensaje y crea el contacto con un toque «chat iniciado fuera del sistema», orgánico en Instagram. Instagram no avisa si fue por un follow, un comentario o una historia, así que el toque no lo distingue.
- Si esa persona todavía no escribió y no hay ningún dato suyo (solo un id como nombre), el contacto queda **oculto** («sin datos») hasta saber quién es, con su toque guardado. Cuando escribe, comenta o aparece su usuario, se completa y aparece en las listas.
- Cuando la persona responde, su primer mensaje también queda como toque.

### La importación de CSV

- Un contacto **nuevo** queda con un toque «Importación». Si la planilla no trae atribución, la fuente es «Importación», el medio «importación», la fecha es la de la importación y el canal sale «Directo».
- Si la planilla trae las columnas opcionales de fuente, medio, campaña o «fecha del primer contacto», el toque las lleva y el canal se calcula con ellas (un medio «cpc» es «Pauta»). La fecha no puede ser futura.
- Un contacto que **ya existía** no recibe toque ni cambia su atribución: queda una entrada en su historial.

### Quién ve qué

- Los toques los ve quien puede ver al contacto: Owner y Admin ven todos; un Member, los de los contactos que tiene a su alcance. Los conteos de la pantalla de Contenido respetan ese mismo alcance.
- Los toques solo los escribe el sistema; nadie los carga ni los edita a mano (salvo el toque manual del alta, de la venta y el vínculo con Meta).
- Los nombres de campañas y anuncios se ven con el permiso «Ver el dashboard de anuncios»; sin ese permiso se ven los ids.

### Si falla algo externo

- Si no se puede anotar un toque, lo que lo originó se guarda igual.
- Si el proveedor de Instagram no responde al buscar el anuncio de origen de una conversación, se reintenta a los 1, 5 y 15 minutos.
- Una configuración de atribución dañada nunca frena un mensaje ni un comentario: se usan los valores por defecto.

## Preguntas frecuentes

**¿Por qué este lead aparece como «Directo» si vino de Instagram?**
Probablemente llegó por WhatsApp o por email sin un link con parámetros, o agendó desde un link sin parámetros. Un mensaje directo de Instagram sí cuenta como orgánico. Para medir de dónde vienen, usá links con el código de la pieza o con los parámetros del anuncio.

**¿Por qué el primer toque no es el anuncio, si sé que vio el anuncio?**
El sistema solo sabe lo que pasó por él. Si la persona vio un reel o un anuncio y escribió semanas después por WhatsApp sin un link, su primer toque es el mensaje.

**Una persona comentó y no aparece como contacto. ¿Por qué?**
En Instagram, comentar no crea un contacto salvo que lo prendas en «Ajustes» → «General» → «Atribución» o que una automatización de palabra clave lo cree. Si después escribe, su comentario se vincula.

**Agendé una reunión a mano para un lead y no se anotó ningún toque. ¿Está mal?**
No: una reserva a mano o por el agente no deja toque, para no tapar el origen real. En la tabla de anuncios, esa reunión cuenta para el último toque con anuncio que el contacto tuvo antes.

**¿Por qué el último toque no cambió si la persona me escribió hoy?**
Un mensaje común de alguien que ya escribía no es un toque nuevo. Recién cuenta si vuelve después de 7 días o más sin escribir, si responde a una historia o si viene de un anuncio.

**¿Puedo cambiar la fuente o el medio de un toque?**
No. Podés cambiar su vínculo con un anuncio de Meta: vincular, ignorar o quitar el vínculo manual.
<!-- @plantilla-desde(ventas) -->
En una venta, además, podés elegir a mano su origen con «Cargar a mano».
<!-- @plantilla-hasta(ventas) -->

**¿Qué es «Último con origen» en la línea de tiempo?**
El último toque que no fue «Directo». Sirve cuando el último toque fue, por ejemplo, un mensaje de WhatsApp sin datos, y querés saber qué lo trajo antes.

**¿Los contactos importados cuentan como leads de un anuncio?**
No, salvo que la planilla traiga una fuente y un medio de anuncio. Por defecto quedan como «Importación», canal «Directo».

## Qué no hace

- No reparte el crédito entre todos los toques: hay primer y último toque, no un modelo multitoque ponderado.
- No atribuye seguidores: ninguna red informa cuántos seguidores trajo una publicación.
- No adivina qué publicación originó un mensaje directo por una palabra clave.
- No sabe nada de lo que no pasó por el sistema (alguien que vio algo y llegó sin link ni mensaje).
- No muestra la dirección completa de la página anterior: los navegadores solo dan el dominio.
- YouTube, LinkedIn y Threads no vinculan comentarios con contactos.
- No deja editar la fuente, el medio ni la fecha de un toque.
- No crea un toque por cada mensaje ni por una reserva hecha a mano.
