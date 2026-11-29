---
titulo: Broadcasts, secuencias y envíos
resumen: Cómo se manda un mensaje a muchos contactos, cómo funcionan las secuencias y qué reglas protegen al número de WhatsApp y al dominio de email.
pantallas:
cubre:
  - lib/broadcasts/audience.ts
  - lib/send-queue/pace.ts
  - lib/email/subscription-transitions.cases.json
  - lib/email/delivery-guard.cases.json
  - lib/email/categories.ts
huella: 5b23510e7596651c
---
# Broadcasts, secuencias y envíos

Este capítulo explica todo lo que sale a muchos contactos o de forma programada: los broadcasts (un mensaje a muchos, por WhatsApp o por email), la cola que los manda de a poco, las secuencias (varios mensajes en el tiempo a una misma persona) y las reglas de email que cuidan el dominio: la suscripción, la baja en un clic, los rebotes, las quejas y la guardia de entrega.

Broadcasts y Secuencias son pestañas de la «Bandeja», al lado de «Conversaciones».

## Para qué sirve

- Avisar algo a una lista de contactos armada con los mismos filtros de «Contactos».
- Mandar ese aviso sin poner en riesgo el número de WhatsApp: de a uno, con esperas al azar y topes.
- Mandar emails de marketing sin quemar el dominio: con tope diario, calentamiento y un freno automático.
- Hacer seguimientos automáticos con secuencias que se frenan solas cuando la persona responde.
- Respetar a quien se dio de baja, en todos los envíos, sin tener que acordarse.

## Cómo se usa

### Armar un broadcast

1. Entrá a «Bandeja» → «Broadcasts» y creá uno nuevo, o desde «Contactos», con los filtros puestos, tocá «Mandar un broadcast a estos contactos».
2. «A quiénes»: los mismos filtros de la lista de «Contactos», con el buscador. Sin filtros, son todos los contactos (sin los anónimos). «Ver a quiénes» muestra la lista.
3. «Por qué canal»: un número de WhatsApp o el email del negocio. Debajo se ve a cuántos les llega y por qué quedan afuera los demás.
4. «El mensaje»: el texto con variables. Por WhatsApp se pueden escribir hasta 5 versiones del mensaje. Por email, «Asunto», «Texto de vista previa (opcional)» y «Cuerpo del email». «Ver cómo les llega» lo arma con contactos reales.
5. «Cuándo y a qué ritmo»: «Enviar ahora» o «Programar» (con «Día y hora» en la hora del negocio). Se ve el ritmo del número y cuándo termina. «Ir más lento con este broadcast» deja bajar los topes, nunca subirlos.
6. «Poner en cola».

### Variables y respaldo

- Se pueden usar datos del contacto, del negocio y de los campos personalizados, por ejemplo «{{contact.first_name}}» o «{{workspace.name}}».
- Si un dato puede faltar, se le pone un respaldo después de una barra: «{{contact.first_name|hola}}» escribe el nombre o, si no hay, «hola».
- En email, un respaldo vacío saluda bien en los dos casos: «Hola, {{contact.first_name|}}.» saluda con el nombre si lo hay, o queda «Hola.» si no.
- Un nombre que en realidad es un número de identificación o un usuario cuenta como vacío. El primer nombre también queda vacío si la primera palabra no sirve para saludar (una inicial, «Prof.», un email).
- Si alguna variable no tiene respaldo, aparece la casilla «Si a un contacto le falta…, no mandarle». Sin marcar, el dato que falta queda vacío en el mensaje.

### Seguir un broadcast

- El detalle muestra «En cola», «Enviados», «Salteados», «Fallidos» y «Cancelados», con la lista de destinatarios filtrable.
- «Pausar» y «Reanudar» frenan y siguen el envío. Si el canal se pausó solo por fallos, aparece «Los envíos por este canal están pausados» con «Reanudar envíos»: revisá que el número esté conectado antes.
- En email, «Resultados del email» muestra entregados, abiertos (aproximado), clics, rebotes, quejas y bajas de ese envío, con link a cada ficha.

### Editar, cancelar y eliminar

- «Editar»: solo en uno programado o pausado que todavía no mandó nada. Vuelve a borrador y se puede cambiar todo; al programarlo de nuevo, la lista se vuelve a armar con los filtros de ese momento.
- «Editar mensaje»: en uno programado o pausado, aunque ya haya mandado algunos. Cambia solo el texto; los que ya lo recibieron no cambian y los que faltan reciben el nuevo.
- Cancelar: lo que falta no se manda; lo que ya salió no se deshace.
- Eliminar: solo si nunca salió ningún mensaje. Un broadcast que mandó algo queda como historia de quién recibió qué; para ordenar la lista está el filtro por estado.
- La lista se ordena por fecha de creación y se filtra por estado (borrador, programado, enviando, pausado, terminado, cancelado).

### Ajustar el ritmo de un número

En «Ajustes» → «Integraciones» → «Evolution API (WhatsApp)» → pestaña «Cuentas», cada número tiene «Ritmo de envíos masivos»: «Espera mínima (s)», «Espera máxima (s)», «Máx. por minuto», «Máx. por hora», «Máx. por día», «Pausar tras fallos seguidos» y los días y el horario de envío.

### Secuencias

1. Entrá a «Bandeja» → «Secuencias» → «Nueva secuencia».
2. Sumá pasos: «Mensaje», «Mensaje con IA», «Recurso» y «Espera». En un mensaje se pueden usar variables como «{{contact.display_name}}». Si la secuencia sale por email, cada paso elige si es de marketing o transaccional.
3. Activala con «Activar». «Pausar» la frena entera.
4. Los contactos entran desde una automatización (paso «Inscribir en secuencia»), desde su ficha o con «Inscribir contacto» en la pantalla de la secuencia.
5. En «Inscriptos» se ven todas las inscripciones y las pausadas por motivo («Pausadas por «no contactar»», «Pausadas por la baja de emails», «Pausadas por otro motivo»). Cada una se puede reanudar o sacar de la secuencia.

### Emails de marketing: la configuración

En «Ajustes» → «Integraciones» → «Resend», la sección «Entrega de marketing» tiene:

- «Máximo de emails de marketing por día».
- «Calentar el dominio»: 100, 200, 400 y 800 por día, subiendo solo.
- «Freno automático: pausar el marketing si en 24 h se pasa de»: «Rebotes (%)» y «Quejas de spam (%)».
- Si el freno saltó, un aviso con el botón para reanudar, con confirmación.

## Cómo decide por dentro

### A quién le llega un broadcast

La regla es la misma para contar y para mandar, así el número que ves es el que sale.

- Nadie marcado «no contactar».
- Por WhatsApp:
  - Queda afuera quien tiene apagado recibir difusiones por chat.
  - Por defecto, solo quien ya escribió a ESE número.
  - La casilla «Sumar a los … que solo tienen teléfono (nunca escribieron a este número)» suma a quienes tienen un teléfono cargado. Es opcional porque escribir en frío es lo que más bloqueos trae.
  - Antes del primer mensaje a alguien que nunca escribió, el sistema pregunta si el número tiene WhatsApp. Si no tiene, lo saltea («El número no tiene WhatsApp»). Si tiene, le abre la conversación y le manda. Si ese teléfono ya es de otro contacto en el número, lo saltea.
- Por email: sale como marketing, así que queda afuera quien no tiene email, está «Sin suscribir», se dio de baja, rebota o marcó spam. Lleva el pie y el link de baja.
- Instagram no se ofrece como canal: no deja escribir en frío.
- El tope de una audiencia es de 50.000 contactos.

La lista se arma y se congela al poner en cola. Antes de cada envío se vuelve a mirar si el contacto se borró, pasó a «no contactar» o se dio de baja. Si el filtro usaba etiquetas, también se mira que todavía tenga alguna (si no, queda salteado: «Ya no tienen la etiqueta de la audiencia»). Quien entra a los filtros después de poner en cola no se suma.

Si un mensaje tiene varias versiones, a cada contacto le toca siempre la misma, así un reintento manda lo mismo.

### La cola y el ritmo del número

Todo lo que sale en cola por un número comparte su ritmo, porque WhatsApp bloquea por número. El ritmo recomendado (el que rige si nadie lo cambió) es:

| Regla | WhatsApp | Email |
|---|---|---|
| Espera entre mensajes | entre 25 y 60 segundos, al azar | sin espera |
| Máximo por minuto | 2 | 100 |
| Máximo por hora | 60 | sin tope |
| Máximo por día | 300 | sin tope |
| Horario | lunes a sábado, de 9 a 20 h (hora del negocio) | a cualquier hora |
| Pausa tras fallos seguidos | 5 | 10 |

Encima de eso:

- La espera es al azar a propósito: un intervalo fijo se nota.
- Un broadcast puede ir más lento que el número, nunca más rápido. Si algún valor es más rápido, se usa el del número.
- En WhatsApp, los topes cuentan todo lo que sale por el número: broadcasts, automatizaciones, el agente, lo que escribe el equipo, el celular y los grupos.
- Se reserva el 20 % del cupo por hora para los envíos urgentes de las automatizaciones. Los broadcasts usan como mucho el resto: con 60 por hora, 48.
- Un número recién conectado calienta: por defecto, la primera semana sus topes por hora y por día van a la mitad.
- Además rige el tope único de 200 mensajes automáticos por hora de cada número.
- Lo que sale en el momento (una respuesta de la bandeja, el agente, un aviso) no espera la cola, pero corre el próximo turno de la cola para que el broadcast no mande pegado a ese mensaje.
- Si un envío falla, se reintenta a 1, 5 y 15 minutos y después queda fallido. Si fallan varios seguidos (5 en WhatsApp), el canal se pausa y avisa a Owner y Admin.
- Un mensaje que quedó a mitad de envío (el proceso se cortó) pasa a fallido y no se reintenta: mandar dos veces es peor que no mandar.
- Un contacto recibe un broadcast una sola vez.

### Las automatizaciones por la cola

Los pasos de WhatsApp de las automatizaciones tienen «Cómo sale por WhatsApp»: «Según el disparador» (lo normal), «Por la cola del número» o «Al instante». Con «Según el disparador», si la automatización arranca porque el contacto escribió o por su agenda, sale al instante; si arranca por otra cosa (una etiqueta, un alta de contacto, una fecha, un webhook), va por la cola. Lo que va en cola se ve en «Automatizaciones» → «Cola».

### Secuencias: pausa al responder y colisión

- Cuando el contacto responde, sus secuencias activas en ESE canal se pausan solas («el contacto respondió»). Una respuesta por Instagram no frena un seguimiento que corre por WhatsApp. Se reanudan a mano.
- También se pausan por «no contactar», por marcar al contacto como conocido o cliente, por la baja de emails, si se pausó la secuencia o si no hay una conversación abierta por donde escribir. Las de «no contactar» no se reanudan.
- Un paso que falla se reintenta a los 5, 15 y 45 minutos. Después de 3 intentos se saltea y la secuencia sigue.
- Colisión: si un contacto queda en más de una secuencia viva por el mismo canal, al inscribirlo a mano aparece «Un contacto está en más de una secuencia por el mismo canal» con cuatro opciones: «Dejar las dos», «Pausar la otra», «Sacarlo de la otra» o «Sacarlo de esta». Desde una automatización se inscribe igual (no puede frenarse a preguntar), queda marcada la colisión y llega un aviso para decidir después.
- Ver secuencias pide su permiso de ver; armarlas, inscribir y reanudar, el de editar (Owner y Admin tienen los dos).

### Los cinco estados de email de un contacto

| Estado | Qué recibe |
|---|---|
| «Suscripto» | Todo |
| «Sin suscribir» | Solo transaccionales |
| «Dado de baja» | Solo transaccionales |
| «Rebota» | Nada, ni transaccionales |
| «Marcó spam» | Solo transaccionales |

- El estado es de la dirección, no solo del contacto: si la misma dirección está en varios contactos (también en uno borrado), vale el peor. Borrar un contacto o pasarle el email a otro no borra una baja.
- «La baja gana»: un proceso automático (una importación, un rebote, una queja) solo empeora el estado y nunca vuelve a suscribir a nadie.
- La propia persona, desde la página de baja, puede darse de baja y volver a suscribirse, pero no puede salir de «Rebota» ni de «Marcó spam».
- Alguien del equipo con permiso de editar contactos puede cambiar cualquier estado desde la ficha, pero sacar un «Rebota» o un «Marcó spam» exige escribir un motivo.
<!-- @plantilla-desde(formularios) -->
- «Sin suscribir» lo pone un formulario cuando la persona deja sin marcar la casilla de marketing y el contacto es nuevo. Marcarla después solo saca de «Sin suscribir»: nunca levanta una baja, un rebote ni una queja.
<!-- @plantilla-hasta(formularios) -->
- Solo un rebote permanente (la dirección no existe o no recibe) deja «Rebota». Un rebote pasajero no cambia nada.
- Cada cambio queda en el historial del contacto, con su origen.
- Al importar contactos con una planilla se puede traer su estado de suscripción de otro sistema. Las filas con el mismo email se juntan y gana lo más grave. «Revisar antes de importar» muestra qué pasaría sin escribir nada.

### La baja

- Todo email de marketing lleva al pie «Darme de baja» y las cabeceras que usan Gmail y otros para mostrar su propio botón de baja.
- El link de baja abre una página que pregunta «¿Querés dejar de recibir estos emails?»: abrirla no da de baja, el botón sí. Ahí mismo está «Me equivoqué, volver a suscribirme».
- El botón de baja del cliente de correo da de baja en un clic.
- La baja queda atribuida al email desde el que se pidió, y se ve en sus resultados.
- Al darse de baja, rebotar o marcar spam, se pausan en el momento las secuencias por email del contacto que tienen pasos de marketing pendientes. No se reanudan solas, y no se pueden reanudar mientras la dirección no pueda recibir marketing.

### Marketing o transaccional

- Marketing: promociones, novedades, seguimientos. Respeta la baja y lleva el link para darse de baja.
- Transaccional: lo que la persona pidió (por ejemplo una confirmación de agenda). Le llega aunque se haya dado de baja; solo lo frena un rebote. No lleva link de baja.
<!-- @plantilla-desde(formularios,ventas) -->
- También son transaccionales los contratos y los avisos de una compra.
<!-- @plantilla-hasta(formularios,ventas) -->
- Un broadcast por email es siempre marketing.
- El paso «Enviar email» de una automatización elige «Tipo de email». Si no se elige, es transaccional en las automatizaciones de la agenda y del sistema (y en cualquiera que arrancó por una reunión) y marketing en las que arma una persona.
<!-- @plantilla-desde(formularios) -->
- Las automatizaciones que nacen de un formulario también son transaccionales si no se elige otra cosa.
<!-- @plantilla-hasta(formularios) -->
- En las secuencias, cada paso de email elige; si no, es marketing.
- Lo que el agente de IA responde por email es transaccional.
- Las respuestas desde la bandeja son transaccionales, pero si la persona se dio de baja el sistema pregunta antes.
- Un email que no sale por estas reglas no es un error: queda anotado como salteado y nunca frena una automatización ni una secuencia.
- Si al enviar no se puede comprobar el estado de la dirección, el marketing no sale (prefiere no mandar a mandarle a alguien dado de baja) y el transaccional sí.

### La guardia de entrega de email

Todo email de marketing (broadcasts, automatizaciones y secuencias) pasa por la misma guardia:

- **Tope del día**: el más bajo entre «Máximo de emails de marketing por día» (100 si nadie lo cargó) y el escalón del calentamiento. Se cuenta en el día del negocio. Los transaccionales no cuentan ni esperan.
- **Calentamiento**: arranca prendido si el negocio mandó menos de 500 emails de marketing en su vida. Escalones de 100, 200, 400 y 800 por día; sube uno el primer envío de un día nuevo, si el día anterior salió algo y el freno no saltó. Después de 800 termina y rige el máximo. Por eso, con el calentamiento prendido, conviene un máximo alto: si el máximo es 100, el calentamiento no cambia nada.
- **Cuota del plan de Resend**: si está cargada, también limita, y ahí cuentan todos los emails.
- **Lo que pasa del tope no se pierde**: queda pendiente y sale al día siguiente, en orden. El broadcast lo muestra («esperan el máximo de emails de marketing del día»). No es un fallo.
- **Primero los más activos**: en un broadcast salen primero los contactos con actividad más reciente (último mensaje o último toque; si no hay, el alta más nueva). Si el día no alcanza, lo usan los que más probablemente abren.
- **El freno**: con al menos 50 emails de marketing en 24 horas, si los rebotes pasan su límite (2 % por defecto) o las quejas el suyo (0,05 % por defecto), se pausa todo el marketing del negocio y avisa. Los límites se cambian en «Entrega de marketing» (rebotes entre 0,5 y 10 %, quejas entre 0,01 y 1 %). Los transaccionales siguen saliendo. Se reanuda solo a mano. Ojo: con 0,05 % y menos de 2.000 envíos en 24 horas, una sola queja ya pausa todo.
- **Si la base no responde**, el marketing espera 15 minutos y vuelve a intentar: nunca sale a ciegas.
- **Sin webhook de Resend**, o con el webhook sin rebotes o quejas, el freno no tiene con qué decidir. La tarjeta de Resend, el editor del broadcast y el paso «Enviar email» lo avisan en rojo, pero no bloquean.

## Preguntas frecuentes

**¿Por qué el broadcast dice que le llega a muchos menos de los que filtré?**
Debajo del canal está el detalle de por qué queda afuera cada grupo. En WhatsApp lo más común es que muchos nunca escribieron a ese número: se suman con la casilla de los que solo tienen teléfono. En email, los que no tienen email o se dieron de baja.

**Programé un broadcast de WhatsApp y va lentísimo, ¿está roto?**
No: sale de a uno, con 25 a 60 segundos entre mensajes y como mucho 48 por hora y 300 por día (la mitad si el número es nuevo), solo en el horario del número. La pantalla muestra cuándo termina. El ritmo se cambia en el número, con cuidado.

**¿Puedo mandar una imagen o un audio en un broadcast?**
Todavía no: los broadcasts mandan solo texto.

**Un contacto se sumó a la etiqueta después de programar el broadcast, ¿le llega?**
No. La lista se congela al poner en cola. Para eso conviene programarlo lo más cerca posible de la fecha, o usar una automatización.

**¿Por qué un email de marketing quedó «pendiente» y no salió hoy?**
Porque se llegó al tope del día (por el máximo o por el calentamiento) o porque el freno pausó el marketing. Sale al día siguiente o cuando se reanude.

**Un cliente se dio de baja por error, ¿lo puedo volver a suscribir?**
Sí. Él mismo puede hacerlo desde la página de baja («Me equivoqué, volver a suscribirme»), o alguien del equipo desde su ficha. Si su estado es «Rebota» o «Marcó spam», hace falta escribir un motivo.

**¿Por qué una secuencia se frenó sola?**
Lo más común es que el contacto respondió por ese canal. La pantalla de la secuencia dice el motivo de cada pausa y permite reanudar.

**¿Le llegan las confirmaciones de agenda a quien se dio de baja?**
Sí, son transaccionales. Solo no le llegan si su dirección rebota.

**¿Puedo eliminar un broadcast que ya mandó algunos mensajes?**
No. Solo se elimina lo que nunca mandó nada. Se puede cancelar lo que falta y ocultarlo con el filtro por estado.

## Qué no hace

- No manda broadcasts por Instagram.
- No manda imágenes, audios, videos ni recursos con archivo en un broadcast de WhatsApp: solo texto.
- No suma a una audiencia ya puesta en cola a quien entra después a los filtros.
- No elimina un broadcast que ya mandó algún mensaje.
- No va más rápido que el ritmo del número, aunque el broadcast lo pida.
- No garantiza que WhatsApp no bloquee un número: los topes bajan el riesgo, no lo eliminan.
- No vuelve a suscribir a nadie de forma automática, ni reanuda sola una secuencia pausada por la baja.
- No reanuda solo el marketing pausado por el freno.
- Las aperturas son aproximadas: dependen de que la persona cargue las imágenes del email.
