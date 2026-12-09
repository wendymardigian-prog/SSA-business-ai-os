---
titulo: Automatizaciones
resumen: Cómo se arma una automatización en el lienzo, qué la dispara, qué pasos tiene, cómo se publica y cómo se revisa lo que hizo.
pantallas:
  - /dashboard/flows
cubre:
  - lib/flow-engine/publish-rules.ts
  - lib/flow-engine/do-not-contact.ts
  - lib/flow-engine/once-per-contact.ts
  - lib/flow-engine/send-window.ts
  - lib/flows/runs.ts
huella: 4c0825d58d6540cb
---
# Automatizaciones

Una automatización es una receta que el sistema sigue solo: «cuando pasa tal cosa, hacé estos pasos». Por ejemplo, cuando alguien escribe una palabra clave por Instagram, mandarle un mensaje, ponerle una etiqueta y avisar al equipo. Se arma en un lienzo, con un disparador arriba y los pasos conectados debajo.

Cada automatización tiene una versión publicada (la que corre de verdad) y, si alguien la está cambiando, un borrador. Todo lo que hace queda anotado en su historial de ejecuciones, paso por paso.

## Para qué sirve

- Responder sola a mensajes y comentarios: una palabra clave, el primer mensaje de alguien, el clic en un botón.
- Recordar reuniones, confirmarlas o hacer el seguimiento después.
- Ordenar el CRM: poner o sacar etiquetas, cambiar un campo, calificar al lead, inscribirlo en una secuencia, derivar la conversación a una persona.
- Avisarle al equipo: en la campana, por email, por WhatsApp a un número o por Slack.
- Mandar algo en una fecha y hora fija o repetida, por ejemplo una encuesta a un grupo de WhatsApp todos los lunes.
- Reaccionar a lo que pasa en otros módulos del sistema.

<!-- @plantilla-desde(formularios) -->
- Reaccionar a formularios, encuestas y contratos firmados.
<!-- @plantilla-hasta(formularios) -->
<!-- @plantilla-desde(ventas) -->
- Reaccionar a ventas y pagos, por ejemplo para la cobranza.
<!-- @plantilla-hasta(ventas) -->
<!-- @plantilla-desde(tareas) -->
- Reaccionar a tareas completadas o vencidas, y crear o completar tareas.
<!-- @plantilla-hasta(tareas) -->
<!-- @plantilla-desde(llamadas) -->
- Reaccionar a llamadas grabadas y analizadas.
<!-- @plantilla-hasta(llamadas) -->
<!-- @plantilla-desde(webhooks) -->
- Recibir datos de una herramienta de afuera (un formulario externo, por ejemplo) por webhook.
<!-- @plantilla-hasta(webhooks) -->
<!-- @plantilla-desde(servicios) -->
- Acompañar el servicio de cada cliente: fases, pasos, clases, entregas, accesos al portal.
<!-- @plantilla-hasta(servicios) -->
<!-- @plantilla-desde(disenador) -->
- Generar un certificado u otra pieza desde una plantilla del Diseñador IA.
<!-- @plantilla-hasta(disenador) -->

## Cómo se usa

### La lista

En el menú, «Automatizaciones». Arriba tenés el buscador, los filtros «Categoría», «Estado» (Borrador, Publicada, Archivada) y «Origen» («Creadas acá», «De la Agenda», «Del sistema»), el botón «Plantillas» para arrancar desde un modelo, «Importar» (para traer una automatización exportada de otro negocio), la «Cola» de mensajes de WhatsApp y «Nueva automatización». Cada tarjeta dice cómo arranca, cuántos pasos tiene, si hay «Cambios sin publicar» y de quién son, y tiene el link a «Ejecuciones». Con el menú «Más acciones» de cada tarjeta podés duplicarla (queda como borrador), exportarla a un archivo para llevarla a otro negocio, editar sus categorías o eliminarla.

<!-- @plantilla-desde(formularios) -->
El filtro «Origen» también tiene «De Formularios»: las automatizaciones que se arman desde cada formulario.
<!-- @plantilla-hasta(formularios) -->
<!-- @plantilla-desde(ventas) -->
«Del sistema» son las de Ventas y cobranza que el sistema crea solo, en borrador.
<!-- @plantilla-hasta(ventas) -->

### Armar una automatización

1. Tocá «Nueva automatización». Nace con el nombre «Automatización sin nombre» y con el disparador sin elegir.
2. Tocá el disparador y elegí cómo arranca. Hay un buscador y los disparadores están agrupados por familia (ver abajo). Completá lo que pide: las palabras clave, la cuenta, la reunión, la fecha y hora, etc.
3. Agregá pasos debajo y conectalos. Los pasos se buscan por nombre en la paleta.
4. Poné nombre, descripción y categorías con «Nombre, descripción y categorías». Las categorías son etiquetas libres (hasta diez por automatización) que sirven para filtrar la lista; el sistema te sugiere las que ya usan otras.
5. «Guardar borrador» guarda sin que nada corra. «Publicar» la pone a funcionar. Si algo falta, el sistema dice qué («El disparador no tiene ningún paso conectado», «Cargá al menos una palabra clave en el disparador»…) y no publica.
6. «Probar» abre un simulador para recorrer los caminos sin mandar nada. Usa datos de ejemplo, no los de un contacto real.

### Los disparadores, por familia

- **Mensajes**: «Palabra clave», «Primer mensaje», «Respuesta por defecto» (cuando ningún otro coincide), «Clic en un botón» y «Respuesta rápida» (Instagram), «Inactividad» (pasan X horas o días sin respuesta) y «Email recibido».
- **Comentarios**: «Palabra clave en un comentario», eligiendo la cuenta y las publicaciones (sin elegir, todas).
- **Contactos y CRM**: «Contacto nuevo» y «Evento del CRM» (una etiqueta, un campo, el estado del setter o del vendedor, la asignación, la calificación del lead).
- **Agenda**: se agendó, se cambió la fecha, se canceló, se editó, terminó, cambió el estado de una reunión, y los relativos «Antes de una reunión», «Después de una reunión» y «Después de agendar».
- **Grupos de WhatsApp**: «Se unió a un grupo de WhatsApp», «Reaccionó a un mensaje de un grupo» y «Votó en una encuesta de un grupo».
- **Fecha y hora**: «En una fecha y hora», una vez, todos los días, ciertos días de la semana o un día del mes.

<!-- @plantilla-desde(formularios) -->
- **Formularios**: «Se envió un formulario», «Se respondió una encuesta», «Se firmó un contrato» y «Formulario sin terminar» (alguien dejó su email o teléfono y no lo envió). En el grupo Equipo, «Se envió un reporte de fin de día».
<!-- @plantilla-hasta(formularios) -->
<!-- @plantilla-desde(ventas) -->
- **Ventas y pagos**: venta creada, cambió el estado de la venta, pago creado, cambió el estado del pago, antes de un vencimiento y después de un vencimiento impago, además de los de afiliados. Hay atajos como «Pago cobrado» o «Venta cancelada» que eligen el disparador y el filtro por vos.
<!-- @plantilla-hasta(ventas) -->
<!-- @plantilla-desde(tareas) -->
- **Tareas**: «Se completó una tarea» y «Una tarea quedó vencida». Funcionan con y sin contacto.
<!-- @plantilla-hasta(tareas) -->
<!-- @plantilla-desde(llamadas) -->
- **Llamadas**: «Se analizó una llamada» y «Se vinculó una llamada».
<!-- @plantilla-hasta(llamadas) -->
<!-- @plantilla-desde(webhooks) -->
- **Webhooks**: «Webhook recibido», para cuando un formulario externo o una herramienta de afuera manda datos a tu dirección. Arranca sin contacto.
<!-- @plantilla-hasta(webhooks) -->
<!-- @plantilla-desde(servicios) -->
- **Servicios y portal**: el servicio se creó, empezó, está por terminar, cambió de estado, fases y pasos del camino, clases, evaluaciones, entregas, certificados, accesos y más.
<!-- @plantilla-hasta(servicios) -->

Muchos disparadores tienen además «Solo si…»: condiciones extra sobre los datos del disparador y del contacto (por ejemplo, «solo si el contacto tiene la etiqueta cliente»). Se arman con el mismo editor que el paso «Condiciones». Los de mensajes, comentarios, email, inactividad y fecha y hora no lo tienen.

### Los pasos más usados

- **Mensajes**: «Enviar mensaje», «Respuesta con IA», «Responder por privado» (a un comentario de Instagram, con hasta tres botones con link), «Enviar recurso» (de la banca de recursos), «Enviar email», «Enviar WhatsApp a un número».

**Linkear un formulario, un contrato o una agenda.** En un email, seleccioná el texto, tocá Enlace y «Elegir del sistema». En un mensaje de WhatsApp, el botón «Link del sistema». Un formulario o contrato va con el **link personal** de cada persona: ya sabe quién es y, si la automatización arranca por un servicio o una venta, cuál es (un contrato abre con lo que compró, cuánto pagó y su plan de pagos). Una agenda va con su nombre y su email ya cargados (en WhatsApp, sin datos). No pegues el link público con el id del servicio al final: el sistema lo ignora. Si un enlace no lleva a ningún lado (por ejemplo, a una variable con el id del servicio, o a un formulario sin publicar), la automatización no se publica y te dice cuál arreglar.
- **Lógica**: «Condiciones» (varios caminos según un dato, más «Si no»), «Esperar» (un tiempo fijo o hasta una fecha), «Esperar respuesta», «A/B split», «Ir a otra automatización».
- **CRM**: «Agregar etiqueta», «Quitar etiqueta», «Definir campo», «Calificar lead», «Crear o actualizar contacto», «Inscribir en secuencia», «Suscribir» y «Desuscribir».
- **El agente y el equipo**: «Derivar a una persona», «Pausar agente IA», «Reanudar agente IA», «Avisar en la campana», «Enviar a Slack».
- **Grupos de WhatsApp**: «Enviar encuesta», «Enviar al grupo», «Invitar a un grupo».
- **Otros**: «Llamada HTTP» (llama a un servicio de afuera, con opción de firmar la llamada), «Enviar evento a Meta», y en la agenda «Cancelar la reunión» y «Cambiar estado de la reunión».

<!-- @plantilla-desde(tareas) -->
- **Tareas**: «Crear tarea» y «Completar tarea» (cierra las tareas abiertas con una clave, sin mover fechas).
<!-- @plantilla-hasta(tareas) -->
<!-- @plantilla-desde(ventas) -->
- **Cobranza**: «Marcar pago como cobrado», «Reprogramar pago» y «Cancelar la venta». Actúan sobre la venta o el pago que disparó la automatización.
<!-- @plantilla-hasta(ventas) -->
<!-- @plantilla-desde(servicios) -->
- **Servicio del cliente**: «Completar un paso del servicio», «Cambiar de fase», «Empezar la fase Reto», «Extender servicio», «Pausar servicio» y «Emitir certificado».
<!-- @plantilla-hasta(servicios) -->
<!-- @plantilla-desde(disenador) -->
- **Diseñador IA**: «Generar desde plantilla», que arma una pieza (por ejemplo un certificado) para el contacto y deja su link y su PDF para los pasos siguientes.
<!-- @plantilla-hasta(disenador) -->

### Variables

En los textos podés insertar datos con «Insertar variable»: se escriben entre dobles llaves, por ejemplo {{contact.first_name}}. Cada variable admite un respaldo para cuando el dato falta: {{contact.first_name|amigo}} dice «amigo» si no hay nombre. Un nombre de relleno (un id o un @usuario en lugar de un nombre) cuenta como vacío y usa el respaldo. Una variable sin respaldo que no se puede completar queda escrita tal cual.

### Borrador, publicar y versiones

Mientras la automatización nunca se publicó, guardar escribe directo. Una vez publicada, lo que guardás queda como borrador: lo que corre sigue siendo la versión publicada hasta que toques «Publicar cambios». Al entrar, una franja avisa si hay un borrador, de quién es y cuándo se guardó, con «Ver cambios» (lo nuevo en verde y lo cambiado en ámbar), «Publicar», «Descartar» y «Seguir editando». Publicar pide una nota opcional. En «Versiones» ves quién publicó cada versión y su nota, y «Restaurar» carga una anterior como borrador, sin publicar nada.

### Ejecuciones, métricas y reintentar

- «Ejecuciones» (en el editor y en la tarjeta) muestra quién pasó, cuándo, cómo terminó y qué pasó en cada paso: «Salió bien», «Falló», «Se salteó», «En espera» o «Quedó para más tarde», con el motivo. En el filtro «Estado» podés marcar varios a la vez (por ejemplo «Falló» y «Terminó con fallos») y ves las ejecuciones que están en cualquiera de ellos. Una recuperación de «Formulario sin terminar» que estaba esperando se cancela sola si la persona termina y envía el formulario.
- «Métricas» en la barra del editor, con período de 7, 30 o 90 días o desde siempre, pone en cada paso cuántas personas pasaron y cuántas fallaron. Un clic abre el detalle: mensajes enviados, cuántos respondieron en 24 horas, clics por botón, emails abiertos y por dónde siguieron.
- En una ejecución terminada, el último paso que falló muestra «Reintentar desde este paso».

## Cómo decide por dentro

### Un solo disparador, elegido

Una automatización tiene exactamente un disparador y tiene que estar elegido. No se publica sin disparador, con más de uno, sin el mínimo de su tipo (una palabra clave, la fecha y hora, el contenido del botón) o sin ningún paso conectado. «Responder por privado» solo se publica si la automatización arranca con «Palabra clave en un comentario». Una condición de «Solo si…» a medias tampoco deja publicar.

### Palabras clave

Se comparan sin tildes ni mayúsculas. «Contiene» exige que la palabra empiece en un borde de palabra (para que «hola» no coincida dentro de otra palabra). Si dos automatizaciones coinciden con el mismo mensaje, gana la publicada más reciente.

### Condiciones y caminos

El paso «Condiciones» va por el primer camino, en el orden en que están, cuyas condiciones se cumplen; si ninguno, por «Si no». Los de abajo ni se miran. Se compara por tipo: un número como número (12 es mayor que 9), una fecha como fecha. Un dato que no se puede leer, o una condición a medio armar, no se cumple: nunca deja pasar a alguien por error. En el historial queda por qué camino fue y qué dato miró, nunca el valor.

### Esperar y esperar hasta

«Esperar» por un tiempo pausa y sigue. «Esperar hasta» usa la hora del negocio (la zona horaria configurada en el sistema, no la de tu navegador). Si cuando la persona llega a ese paso la fecha ya pasó, el sistema saltea el paso siguiente y sigue con el que viene: así un recordatorio «del sábado» no sale el domingo. «Esperar respuesta» puede tener un tiempo máximo: al vencer sigue por la salida «No respondió»; sin tiempo máximo, vence a los 7 días.

### Una sola vez por contacto

En los disparadores de contacto podés prender «Una sola vez por contacto» (apagado por defecto). Si esa persona ya pasó por la automatización, o está pasando, no vuelve a entrar aunque el evento se repita. Lo que originó el evento se guarda igual y nadie ve un error. Una ejecución cancelada no cuenta. No está en los disparadores de mensaje, comentario, inactividad y email, ni en «Contacto nuevo», que ya dispara una sola vez.

### «No contactar»

Un contacto marcado «no contactar» no recibe nada de «Enviar mensaje», «Enviar recurso», «Respuesta con IA» ni «Enviar email», por ningún canal. La única excepción son las automatizaciones que arrancan por la agenda (una confirmación o un recordatorio de una reunión que la persona pidió). El paso se saltea con el motivo y la automatización sigue con lo que viene después (por ejemplo, avisar al equipo). Si el sistema no puede comprobar la marca, no manda.

### Horario de envío del WhatsApp

«Enviar WhatsApp a un número» tiene «Mandar solo en este horario», en la hora del negocio. Fuera de ese horario el paso no falla: queda para cuando abre y vuelve a correr ese mismo paso. La hora de inicio tiene que ser anterior a la de fin (no hay horarios que crucen la medianoche) y la hora de fin no se incluye: con «08:00 a 21:00», a las 21:00 en punto ya está cerrado. Un horario mal armado no deja publicar.

### Topes y la cola de WhatsApp

Cada canal de WhatsApp tiene un tope de mensajes automáticos por hora. Los pasos de WhatsApp de una automatización que arranca porque el contacto escribió, comentó o por su agenda salen al instante. Los que arrancan por otra cosa (una etiqueta puesta a muchos contactos, una fecha, un dato que llega de afuera) pasan por la «Cola de mensajes» del número, que los reparte con el ritmo del número para cuidarlo de un bloqueo. Cada paso puede elegir otra cosa a mano. Un mismo paso nunca manda dos veces al mismo número en la misma ejecución.

### Acciones bloqueadas sin su conexión

Un paso que necesita algo que no está conectado (un email configurado, un WhatsApp, una IA, el agente, la API de Conversiones de Meta) se ve bloqueado, con un candado y «Necesita: …». Se puede agregar y guardar en borrador, pero la automatización no se publica mientras ese paso se pueda alcanzar desde el disparador. Si ya estaba publicada y después se desconecta algo, no se despublica sola: la lista y el lienzo avisan qué pasos no se van a ejecutar.

### Flujos sin contacto

«En una fecha y hora» arranca sin contacto, igual que algunos otros. En esos casos el lienzo solo ofrece los pasos que sirven sin contacto (avisar en la campana, mandar un email a una dirección fija o a una variable, enviar WhatsApp a un número, enviar una encuesta a un grupo, esperar, condiciones, llamada HTTP). Publicar con un paso que necesita contacto se rechaza. Si de todas formas uno llega a correr sin contacto, se saltea y queda anotado.

<!-- @plantilla-desde(webhooks) -->
«Webhook recibido» también arranca sin contacto: los pasos que necesitan uno (mensaje, etiquetas, campos, secuencia, agente) solo pueden ir después de «Crear o actualizar contacto», en todos los caminos. Ese paso busca a la persona por teléfono, email, WhatsApp o usuario de una red, nunca por nombre, y si no hay ningún dato sale por «No se pudo» sin crear nada. Siempre escribe en el negocio dueño de la dirección del webhook, nunca en otro.
<!-- @plantilla-hasta(webhooks) -->
<!-- @plantilla-desde(formularios) -->
«Se envió un reporte de fin de día» corre sobre la persona del equipo que lo envió, sin contacto.
<!-- @plantilla-hasta(formularios) -->

### «En una fecha y hora»

La hora es siempre la del negocio: «lunes a las 9» sigue siendo a las 9 cuando cambia el horario de verano. El día 31 en un mes de 30 cae el último día. Una sola vez con la fecha ya pasada no se publica. Si el sistema estuvo caído y una vez llega más de dos horas tarde, esa vez se saltea y se agenda la siguiente. Nunca corre dos veces la misma vez ni una versión vieja.

### Ejecuciones y reintentos

Una ejecución puede estar «En curso», «Esperando», «Terminó», «Terminó con fallos», «Falló» o «Cancelada». Cuando un proveedor tiene un problema pasajero (Instagram limitando, un servicio caído un momento), el paso reintenta solo a los 1, 5 y 15 minutos; después queda fallido con su motivo. «Reintentar desde este paso» solo se ofrece en el último paso fallido de una ejecución terminada, y nunca cuando reintentar no lo arregla: otra app ya respondió el comentario, Instagram gastó la respuesta privada al rechazar los botones, otra app maneja la conversación, pasaron más de 24 horas desde el último mensaje de la persona, la persona no recibe mensajes, hay que reconectar la cuenta, o pasaron más de 7 días desde el comentario. Reintentar pide permiso para editar automatizaciones y un doble clic reintenta una sola vez.

Los motivos se guardan sin emails, teléfonos ni direcciones completas. Los pasos de cada ejecución se borran a los 12 meses; la ejecución queda, porque «Una sola vez por contacto» la mira.

### Quién ve qué

Hay tres permisos: «Ver automatizaciones» (la lista y las ejecuciones), «Editar automatizaciones» (armar, guardar borradores y reintentar un paso) y «Publicar automatizaciones» (publicar y restaurar una versión). El rol Member de sistema tiene los tres. Owner y Admin ven todas las ejecuciones; una persona con otro rol ve solo las ejecuciones de contactos que puede ver. La «Cola de mensajes» la ve quien puede administrar canales.

## Preguntas frecuentes

**¿Por qué no me deja publicar?**
El sistema dice el motivo en el aviso. Lo más común: el disparador no está elegido o no tiene un paso conectado, falta la palabra clave, un paso está bloqueado porque falta una conexión, o una condición de «Solo si…» quedó a medias.

**Cambié la automatización y sigue haciendo lo de antes.**
Si ya estaba publicada, lo que guardaste quedó como borrador. Tocá «Publicar cambios». La franja de arriba y la lista («Cambios sin publicar») te lo recuerdan.

**¿Por qué un contacto no recibió el mensaje?**
Abrí «Ejecuciones» y buscalo: el paso dice si salió, falló o se salteó y por qué. Motivos frecuentes: está marcado «no contactar», pasaron más de 24 horas desde su último mensaje en Instagram, otra app respondió primero el comentario, o ya había pasado por la automatización con «Una sola vez por contacto» prendido.

**Dos personas editan la misma automatización a la vez, ¿se pisan?**
No. Si otra persona guardó en el medio, al guardar o publicar te avisa con su nombre y te ofrece «Recargar».

**¿Puedo volver a una versión anterior?**
Sí, desde «Versiones» con «Restaurar». Queda como borrador; para que corra hay que publicarla.

**Un recordatorio con «Esperar hasta» no salió.**
Si la persona entró a la automatización después de esa fecha, el sistema saltea el paso siguiente a propósito para no mandar un recordatorio viejo. Queda anotado en la ejecución.

**¿Por qué el WhatsApp de una automatización tardó en salir?**
Puede estar en la «Cola de mensajes» del número, que reparte los envíos masivos con un ritmo seguro, o fuera del horario de envío del paso. En los dos casos sale después, no se pierde.

**¿Qué pasa si desconecto el WhatsApp o la IA?**
La automatización no se despublica, pero los pasos que lo necesitan no se ejecutan y la lista avisa cuáles. Al reconectar vuelven a funcionar.

## Qué no hace

- No tiene más de un disparador por automatización: para dos formas de arrancar, hacé dos automatizaciones.
- «Probar» no usa datos reales de un contacto ni manda nada.
- No reintenta sola un error que no es pasajero, y no deja reintentar lo que Instagram ya no permite.
- Un evento que no llegó a arrancar la automatización (ya había pasado una vez, estaba sin publicar) no crea una ejecución, así que no aparece en «Ejecuciones».
- «Enviar mensaje» común no tiene horario de envío: el horario está en «Enviar WhatsApp a un número».
- No puede mandar dos respuestas privadas al mismo comentario de Instagram: Meta deja una sola.
- Despublicar no borra las ejecuciones ni cancela lo que ya salió.
