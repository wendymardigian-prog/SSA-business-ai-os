---
titulo: Bandeja
resumen: Cómo se usa la bandeja de conversaciones: la lista, los filtros, el responsable, las marcas, la espera de respuesta, los envíos, los adjuntos y el agente de IA dentro del chat.
pantallas:
  - /dashboard/inbox
cubre:
  - lib/messages/closure.cases.json
  - lib/messages/reply-time.cases.json
  - lib/inbox/known.cases.json
  - lib/inbox/assignment-rules.cases.json
  - lib/inbox/awaiting.ts
huella: 038630c8c8043a8f
---
# Bandeja

La bandeja junta en una sola lista todas las conversaciones del negocio: los chats de WhatsApp, los mensajes directos de Instagram, los emails que entran por el canal de email y los grupos de WhatsApp. Desde acá se lee, se responde, se asigna un responsable, se marca a un contacto como conocido o cliente y se ve qué hizo el agente de IA con cada mensaje.

Arriba de la pantalla hay cuatro pestañas: «Conversaciones» (la bandeja propiamente dicha), «Broadcasts», «Secuencias» y «Comentarios». Este capítulo explica «Conversaciones». Los envíos masivos y las secuencias están en el capítulo de envíos, y la conexión de cada canal en el de canales.

## Para qué sirve

- Que ningún lead quede sin respuesta: la lista muestra lo no leído, lo que espera respuesta y lo que el agente no pudo resolver.
- Responder por el mismo canal por el que escribió la persona, con texto, audio, archivos, recursos guardados, emojis y stickers.
- Repartir el trabajo: cada conversación tiene un responsable, que se puede poner a mano o con reglas por cuenta.
- Separar lo personal de lo comercial con las marcas «Conocido» y «Cliente».
- Trabajar junto al agente de IA: pedirle una sugerencia, aprobar sus borradores y ver qué hizo en cada mensaje.

## Cómo se usa

### La lista

- La lista arranca mostrando las conversaciones «Abiertas». Los grupos de WhatsApp aparecen mezclados con los chats, ordenados por la fecha de su último mensaje.
- Cada fila muestra el último mensaje de la conversación, sea del contacto o tuyo. Si lo último lo mandaste vos, arranca con «Vos:».
- La hora de la fila sigue el día de calendario de quien mira: la hora si es de hoy, «Ayer», el día de la semana si es de esta semana, o la fecha.
- El número de la fila es lo no leído. Sube con cada mensaje del contacto y se apaga al abrir el chat.
- El menú «⋯» de cada fila deja marcar o quitar «Conocido» y «Cliente», abrir la ficha del contacto y, con permiso, «Eliminar conversación» (va a la papelera). Sirve para marcar sin abrir el chat (abrirlo lo marcaría como leído).

### Buscar y filtrar

- El ícono de la lupa abre el buscador («Nombre, teléfono o usuario»). Busca por nombre, emails, teléfonos (también escritos con espacios, guiones o «+»), los usuarios de Instagram, TikTok y X (con o sin la arroba) y el identificador de WhatsApp de quien escribió sin compartir su número. La «×» o la tecla Escape lo borran y lo cierran.
- El botón «Filtros» abre un solo menú, en este orden: «Canal» (cada cuenta conectada), «Asignación» («Todas», «Asignadas a mí», «Sin asignar», «Agente IA» o una persona), «Estado» («Abiertas», «Cerradas», «Pospuestas», «Todas»), «Chats y grupos» (solo si hay grupos), «Respuesta», «Tags», «Conocidos y clientes» («Ocultar conocidos», «Ocultar clientes»), «Quién es» («Sin identificar»), «Agente de IA» («Con error del agente», «Necesita humano») y «Último mensaje» (por fecha).
- El contador del botón cuenta los filtros puestos, sin la búsqueda. «Abiertas» es el estado normal y no cuenta.
- «Limpiar filtros» saca todo pero deja abierta la conversación que estabas mirando.

### Dentro de un chat

- Arriba quedan siempre a la vista el interruptor del agente y el botón «Cerrar» (o «Reabrir» si ya está cerrada). El resto va en «Más acciones»: «Posponer conversación», «Reabrir conversación» (si estaba pospuesta), «No necesita respuesta», las marcas de conocido y cliente.
<!-- @plantilla-desde(tareas) -->
- En «Más acciones» también está «Crear tarea», para dejarle trabajo a alguien del equipo a partir de la conversación.
<!-- @plantilla-hasta(tareas) -->
- «Responsable del chat» muestra a quién está asignada. Con permiso de asignar se elige a cualquiera del equipo; sin ese permiso aparece «Tomar» cuando la conversación no tiene responsable.
- «Datos del contacto» abre el panel lateral con la ficha, donde el nombre y los datos se editan con el lápiz.

### Escribir y mandar

- La caja de texto tiene dos botones al lado: el principal y «⋯». Con la caja vacía, el principal graba un audio; cuando hay algo para mandar, pasa a ser «Enviar».
- «⋯» trae, en este orden: recursos guardados, adjuntar archivo, emoji, stickers y «Sugerir respuesta».
- Escribir «/» (o Ctrl + /) abre los recursos guardados: textos, enlaces, audios, videos, imágenes y archivos de la banca del negocio. Un texto o un enlace se inserta en la caja; lo demás abre una vista previa antes de mandarlo. La tecla Enter nunca manda un recurso por sí sola.
- Si el contacto está marcado «no contactar», el sistema pregunta «¿Mandás el mensaje igual?» antes de enviar.

### Mensajes que no salieron

Un mensaje que falló queda en el chat con lo que escribiste y el motivo al lado. Tiene «Reintentar» (vuelve a mandar el mismo mensaje, una sola vez aunque hagas doble clic) y «Copiar texto».

### Reacciones, borrados y links

- A un mensaje del contacto se le puede poner una reacción. En WhatsApp se acepta cualquier emoji; en Instagram, solo el corazón; en email no hay reacciones.
- En WhatsApp, un mensaje tuyo que ya salió se puede eliminar para todos durante los primeros dos días, con «Eliminar para todos». Lo que borra el contacto o el teléfono del negocio aparece como «Mensaje eliminado», y el equipo puede tocar «Ver lo que decía».
- Los links de los mensajes son clicables y, en WhatsApp e Instagram, llevan una tarjeta de vista previa. Mientras escribís un link, la caja avisa que la otra persona puede verlo distinto.

### El agente de IA dentro del chat

- El interruptor tiene tres estados: «Heredar» (hace lo que diga el canal, es lo normal), «Prendido» (el agente responde en esta conversación aunque el canal no lo tenga) y «Apagado».
- «Sugerir respuesta» le pide al agente que redacte una respuesta. Siempre queda como borrador arriba de la caja: nunca sale sola.
- Un borrador se puede enviar tal cual, editar y enviar, regenerar o descartar. Una sugerencia descartada a mano se puede recuperar con «Sugerencia descartada · Ver».
- En cada mensaje del contacto, «Qué hizo el agente» cuenta lo que pasó: si respondió, si dejó una sugerencia, si intervino una automatización, si pasó la conversación a una persona, si no hizo nada y por qué, o si falló.
- Si el agente no pudo entender algo (un audio sin transcribir, por ejemplo), la conversación muestra «Necesita humano» con el aviso «No pudo entender lo que llegó. Contestale vos.» y el botón «Ya lo vi».

## Cómo decide por dentro

### Quién ve cada conversación

- Owner y Admin ven todo.
- Cada rol tiene, por cuenta conectada (o para todas, incluidas las futuras), un alcance: «Solo asignadas», «Asignadas + sin asignar» o «Todas», y si «responde» o solo lee. Una cuenta que no figura en el rol no se ve.
- El Member de sistema ve todas las cuentas pero solo lo asignado a él (es responsable del chat, o setter o vendedor del contacto) y puede responder.
- Ver un chat deja ver la ficha del contacto.

### El responsable

- Cambiar el responsable de cualquier chat pide el permiso de asignar contactos. Sin ese permiso solo se puede «Tomar» una conversación sin responsable, para uno mismo, en una cuenta donde respondés.
- Las reglas de asignación por cuenta están en «Ajustes», pestaña «Asignación», sección «Conversaciones». Gana la primera regla activa que coincide con la cuenta, en el orden de la lista. Cada regla es «Siempre a la misma persona» (la primera de la lista que sigue en el equipo) o «Por turnos» (la siguiente a la última que recibió una, dando la vuelta y salteando a quien ya no está). Si nadie de una regla sigue en el equipo, se prueba la siguiente.
- Las reglas corren solo cuando nace una conversación nueva y nunca pisan un responsable que ya existe. Lo importado del historial no se asigna.
- El aviso de asignación nunca le llega a quien asignó.

### Conocido y Cliente

- «Conocido» es alguien personal que escribe por la misma cuenta que los leads. «Cliente» es alguien que ya compró. Son marcas del contacto, no etiquetas.
- Las dos hacen lo mismo: apagan el agente en sus chats, pausan sus secuencias y muestran un aviso antes de abrir el chat. Las automatizaciones siguen corriendo.
- Al marcar a un conocido, sus chats pasan a la persona elegida para esa cuenta en «Ajustes» → «Asignación» → «Conocidos»; si no hay nadie para esa cuenta, a la persona por defecto; si tampoco, al Owner. Una persona que ya no está en el equipo se saltea.
- Con «Cliente» es igual, pero sin nadie configurado el chat se queda con el responsable que ya tenía.
<!-- @plantilla-desde(ventas) -->
- Un contacto queda marcado «Cliente» solo cuando se le cobra un pago de una venta. En ese caso la marca dice «Cliente (compró)».
<!-- @plantilla-hasta(ventas) -->
- Marcar pide poder editar contactos. Quitar la marca la puede quien la puso o quien puede borrar contactos. Al quitarla, el agente se prende solo si esa marca era lo que lo tenía apagado.
- El aviso «Es un conocido de…» aparece a quien no puso la marca ni es el responsable del chat. Es un aviso, no un bloqueo: «Abrir igual» entra, y recién ahí el chat se marca como leído.

### Esperando respuesta

Una conversación «espera respuesta» cuando el último mensaje es del contacto, pasó más de una hora, está abierta, el contacto no está en «no contactar», ninguna etiqueta apagó al agente y nadie marcó que no necesita respuesta. El filtro «Respuesta» tiene dos opciones:

- «Esperando respuesta»: se puede responder desde acá.
- «Sin respuesta, ventana vencida»: en Instagram pasaron más de 24 horas desde el último mensaje del contacto, así que hay que responder desde la app de Instagram. WhatsApp no tiene ventana.

Es el mismo criterio que la tarjeta «Esperando respuesta ahora» del dashboard de Chat: el número de la tarjeta es el que muestra el filtro.

«No necesita respuesta» tiene tres orígenes:

- La regla de cierre: el último mensaje solo cierra la charla («gracias», «ok», «dale, perfecto», «jajaja», un emoji, un sticker o un GIF). Es conservadora: cualquier pregunta, un «sí», un «hola», una nota de voz, una foto o una palabra que no esté en su lista hace que pida respuesta. Y nunca cierra si lo último que dijimos fue una pregunta («¿te paso el link?») o una promesa («dame un momento», «ya te lo paso»).
- El agente, que puede decidir que no hace falta responder solo si el mensaje no trae una pregunta ni adjuntos (salvo stickers o GIF) y no quedó pendiente una pregunta o una promesa nuestra. Cuando una persona le pidió la respuesta (por ejemplo con «Sugerir respuesta»), esa opción no existe.
- Una persona, desde «Más acciones» → «No necesita respuesta».

La marca se borra sola cuando el contacto vuelve a escribir o cuando le respondés.

### Tiempo de respuesta

Pasando el mouse por una respuesta se ve cuánto tardó, contado desde el primer mensaje del contacto que quedó sin responder. Solo cuenta como respuesta humana:

- lo que escribe una persona desde la bandeja;
- un borrador del agente aprobado por una persona;
- lo que sale desde fuera del sistema (el celular, la app de Instagram) si tardó 15 segundos o más. Si salió en menos, se toma como otra herramienta automática.

El agente en envío directo, las automatizaciones, las secuencias y los broadcasts no cuentan como respuesta humana.

### No leídos

Un mensaje del contacto suma un no leído y además reabre la conversación si estaba cerrada o pospuesta. El no leído se apaga al abrir el chat, y también cuando lo último que se dijo es una respuesta tuya, aunque haya salido desde el celular o desde otra app. Una respuesta del agente, de una automatización, de una secuencia o de un broadcast no apaga el no leído: nadie del equipo lo leyó todavía.

### Cerrar y reabrir

- «Cerrar» la saca de «Abiertas». Un mensaje nuevo del contacto la reabre.
- Un mensaje nuestro que sale también reabre una conversación cerrada, venga de donde venga, siempre que haya salido en los últimos minutos y la conversación se haya cerrado antes. Responder y cerrar la deja cerrada. Una pospuesta no se reabre por un mensaje nuestro.
- El agente cierra solo por inactividad las conversaciones donde está activo y ya participó, después de las horas configuradas en el agente (12 por defecto). No cierra las que llevan más de 14 días sin movimiento (esas se cierran a mano) ni las que tienen un borrador vivo. Al cerrar, el agente puede guardar un resumen en la ficha; si el contacto no dijo nada útil (nunca escribió, o solo «sí» y «gracias»), no gasta IA en eso.

### Audios, imágenes y archivos

- Lo que manda el contacto se copia al almacenamiento del sistema apenas llega, porque los links de Instagram vencen y WhatsApp borra la media de su servidor. Los archivos se borran a los 180 días (cada negocio lo puede cambiar); la transcripción de un audio nunca se borra por eso.
- Una nota de voz se transcribe sola y el texto aparece debajo del reproductor. Si falla, dice por qué y ofrece reintentar. Una foto la describe la IA para que el agente la entienda.
- Ubicaciones, contactos compartidos y encuestas no tienen archivo que bajar.
- Qué se puede mandar depende del canal: WhatsApp acepta todo (texto, imagen, video, audio, archivo y stickers); Instagram acepta imagen y video, audio solo en algunos formatos y no acepta archivos ni stickers; por email solo se mandan texto y enlaces desde la bandeja. El tope de un archivo es de 16 MB.

### Llamadas de WhatsApp

El sistema no puede atender ni hacer llamadas: WhatsApp solo avisa que hubo una. Cada llamada queda como una línea en el chat (no es un mensaje: no la lee el agente ni dispara automatizaciones). Una llamada perdida suma un no leído y avisa al responsable. En la tarjeta del número se puede elegir rechazarlas solas y mandar un mensaje.

### Conversaciones ocultas

Cuando el negocio o una herramienta como ManyChat le escribe a alguien que nunca respondió y no se sabe quién es, el chat queda oculto para no llenar la lista. Se ven con «Filtros» → «Quién es» → «Sin identificar». Aparece solo en cuanto la persona responde.

## Preguntas frecuentes

**¿Por qué no veo un chat que sé que existe?**
Puede estar cerrado (cambiá «Estado» a «Todas»), ser de una cuenta que tu rol no ve, estar asignado a otra persona si tu alcance es «Solo asignadas», o ser de alguien que nunca respondió y todavía no se sabe quién es (filtro «Sin identificar»).

**Respondí desde el celular y el chat sigue como no leído, ¿por qué?**
No debería: una respuesta desde afuera apaga el no leído si es posterior al último mensaje del contacto. Si el contacto volvió a escribir después, vuelve a quedar sin leer.

**¿Por qué el agente dejó de contestar en un chat?**
Cuando una persona responde a mano, el agente queda apagado en esa conversación para no hablar encima. Se vuelve a prender con el interruptor («Heredar» o «Prendido»). También se apaga si el contacto es conocido o cliente, o si tiene una etiqueta que apaga al agente.

**¿Qué diferencia hay entre «Con error del agente» y «Necesita humano»?**
En el primero el agente falló (por ejemplo, la IA no respondió). En el segundo decidió no responder porque no pudo entender lo que llegó y dejó la conversación a una persona.

**¿Por qué un chat con «gracias» no aparece en «Esperando respuesta»?**
Porque la regla de cierre lo marcó como «No necesita respuesta». Si después de un «gracias» quedaba algo pendiente de tu lado (una pregunta o una promesa), no se marca.

**Marqué a alguien como conocido y su chat cambió de responsable, ¿es normal?**
Sí. Los chats de un conocido van a la persona configurada para esa cuenta, o al Owner si no hay nadie. Se cambia en «Ajustes» → «Asignación» → «Conocidos».

**¿Puedo borrar un mensaje de Instagram o un email?**
No. Eliminar para todos solo existe en WhatsApp, para mensajes nuestros de menos de dos días.

**Le mandé un link y en el celular de la persona no aparece la tarjeta, ¿por qué?**
La tarjeta de la bandeja la arma el sistema. La que ve la otra persona la decide su app: WhatsApp no la arma si no puede leer la página o si el link redirige a otro dominio (por ejemplo un link con seguimiento de clics).

**¿Qué pasa si escribo a un contacto marcado «no contactar»?**
El sistema te pregunta antes. Si confirmás, el mensaje sale.

## Qué no hace

- No atiende ni hace llamadas de WhatsApp: solo las registra.
- No reacciona a mensajes propios ni manda reacciones por email; en Instagram solo el corazón.
- No elimina para todos mensajes de Instagram ni emails, ni mensajes de WhatsApp de más de dos días.
- No deja responder por Instagram después de las 24 horas del último mensaje del contacto: eso se hace desde la app de Instagram.
- No responde por Instagram si otra app (por ejemplo ManyChat) es la dueña de la conversación.
- No manda archivos por email desde la bandeja, ni archivos o stickers por Instagram.
- Un grupo de WhatsApp no tiene estado, responsable, etiquetas ni agente: con esos filtros puestos los grupos no aparecen.
- «Posponer» no tiene fecha de vuelta: la conversación vuelve a «Abiertas» cuando el contacto escribe o cuando alguien la reabre.
- Las reglas de asignación no reasignan conversaciones viejas: solo actúan sobre las nuevas.
