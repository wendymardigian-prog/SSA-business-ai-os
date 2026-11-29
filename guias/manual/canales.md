---
titulo: Canales: WhatsApp, Instagram y email
resumen: Cómo se conectan y cómo se comportan los tres canales de mensajes: WhatsApp por código QR, Instagram por Zernio y email por Resend.
pantallas:
cubre:
  - lib/channels/whatsapp-limits.ts
  - lib/channels/media.ts
  - lib/whatsapp-sender.ts
  - lib/auth/whatsapp-group-access.cases.json
  - lib/email/resend-events.ts
huella: fdbaef7ce44e40bf
---
# Canales: WhatsApp, Instagram y email

Un canal es una cuenta conectada por la que entran y salen mensajes. El sistema trabaja con tres: números de WhatsApp (conectados por código QR, a través de Evolution API), cuentas de Instagram (a través de Zernio) y un canal de email por negocio (a través de Resend). Todo lo que entra por cualquiera de ellos termina en la misma bandeja.

Todo se configura en «Ajustes» → «Integraciones». Cada proveedor es una tarjeta con sus pestañas «Credenciales», «Cuentas» y «Actividad». Conectar y desconectar canales pide el permiso de administrar canales (Owner y Admin lo tienen).

## Para qué sirve

- Recibir en un solo lugar los mensajes de varios números de WhatsApp, varias cuentas de Instagram y el email del negocio.
- Responder desde el mismo número o la misma cuenta por la que escribió la persona.
- Traer el historial que ya existía antes de conectar.
- Usar grupos y comunidades de WhatsApp desde la bandeja.
- Medir cuánto sale por cada número, para no ponerlo en riesgo.

## Cómo se usa

### Conectar un número de WhatsApp

1. Entrá a «Ajustes» → «Integraciones» → «Evolution API (WhatsApp)» → pestaña «Cuentas».
2. Tocá «Conectar WhatsApp» (o «Conectar otro número» si ya hay uno).
3. Escaneá el código QR con el teléfono que va a atender los mensajes (en WhatsApp: «Dispositivos vinculados»). Si el código vence, aparece «El código venció» y se genera otro.
4. Al vincularse dice «WhatsApp conectado» y el canal pasa a llamarse con su número.

Se pueden conectar hasta 10 números por negocio. Cada número es su propio canal. Si un número se desconecta, su tarjeta muestra «Desconectado» con «Reconectar» o «Ver QR». La tarjeta también tiene «Copiar link de DM» y un interruptor para activar o desactivar el canal.

Debajo de cada número conectado hay cuatro secciones:

- «Llamadas»: rechazar las llamadas automáticamente y el mensaje que se manda al rechazar.
- «Historial»: el gráfico diario del número y la revisión e importación del historial.
- «Grupos»: los grupos y comunidades del número.
- «Ritmo de envíos masivos»: la espera entre mensajes y los topes que usan los envíos en cola (se explica en el capítulo de envíos).

### Revisar e importar el historial de WhatsApp

1. En la sección «Historial» del número, tocá «Revisar historial». Dice cuántas conversaciones con personas hay guardadas, cuántas faltan en la bandeja, cuántos mensajes y desde cuándo. No escribe nada.
2. Si querés traerlas, tocá «Importar» y confirmá.

La importación corre en segundo plano y por partes. Todo lo que trae entra como historia (ver «Cómo decide por dentro»).

### Grupos y comunidades de WhatsApp

- En la sección «Grupos» aparecen los grupos del número, ordenados por comunidad («Comunidad · nombre») y al final los «Grupos sueltos». Dice «Admin» donde el número es administrador.
- Todos los grupos del número entran solos a la bandeja. Lo único que se elige por grupo es «Guardar como contacto a quien se une». Con eso prendido aparece «Importar miembros», que trae como contactos a los que ya estaban.
- Desde acá se puede «Crear un grupo» (WhatsApp pide al menos una persona).
- Desde el chat del grupo en la bandeja, el botón «Configurar» deja cambiar nombre, descripción y foto, decidir si solo los admins envían o editan, ver y renovar el link de invitación, ver los miembros, agregar o sacar personas, hacer o quitar admins y salir del grupo. WhatsApp exige que el número sea admin para casi todo.

### Conectar Instagram

1. Conectá la cuenta de Instagram en Zernio.
2. En «Ajustes» → «Integraciones» → «Zernio», cargá la clave de Zernio en «Credenciales» con «Probar y guardar».
3. En la pestaña «Cuentas» aparecen las cuentas conectadas. Si una no aparece, tocá «Sincronizar».

Al conectar, el sistema arranca solo la importación de las conversaciones que la cuenta ya tenía. La tarjeta muestra el avance y, si quedó incompleta, el motivo y un botón para reintentar.

### Conectar el email (Resend)

Todo vive en una sola tarjeta: «Ajustes» → «Integraciones» → «Resend». Arriba está «Estado», con una lista de lo que está listo y lo que falta, y el botón «Probar» (solo mira, no cambia nada ni manda emails). Después, cuatro secciones:

1. «Conexión»: la API key de Resend. Al guardarla se prueba contra Resend. Queda como «Conectada · acceso completo» o «Conectada · solo envío».
2. «Remitentes»: «Remitente de emails importantes» (obligatorio) y «Remitente de marketing (opcional)», cada uno con un usuario y un dominio verificado en Resend, más «Responder a».
3. «Webhook (rebotes, quejas y emails entrantes)»: con una key de acceso completo, el sistema lo crea solo; si no, «Conectar webhook automáticamente». «Actualizar webhook» suma los eventos que falten.
4. «Recepción de emails (opcional)»: elegís el dominio y la dirección principal. Los emails que te escriban a cualquier dirección de ese dominio entran a la bandeja como conversaciones.

Con una key de solo envío, el webhook se crea a mano en Resend («Crearlo a mano en Resend»): se pega la URL que muestra la tarjeta (con el final que identifica al negocio), se eligen los eventos y se pega el «Signing secret» en «Secreto del webhook».

## Cómo decide por dentro

### WhatsApp: quién es cada persona

- WhatsApp a veces no comparte el número de la persona y la identifica con un código interno. El sistema usa el teléfono cuando lo tiene y, si no, ese código. El contacto nace con el nombre del perfil de WhatsApp y se le responde a ese código sin problema.
- Si después la misma persona llega con su número, sigue siendo el mismo contacto y se le suma el teléfono.
- Estados, difusiones y canales de WhatsApp no son una persona y se ignoran.
- Ese identificador se ve, de solo lectura, en la ficha del contacto y en el panel de la bandeja, y el buscador lo encuentra.

### WhatsApp: el riesgo de bloqueo y el tope único

- Este WhatsApp no usa la API oficial: se conecta por código QR. WhatsApp puede restringir o bloquear un número si detecta automatizaciones, sobre todo muchos mensajes seguidos o a gente que no te conoce. La tarjeta lo advierte con «Riesgo de bloqueo del número». Los topes bajan el riesgo, pero no lo eliminan: no automatices desde un número que no puedas perder.
- Cada número tiene un tope único de 200 mensajes automáticos por hora de reloj. Cuentan ahí los flujos, las secuencias, el agente, los broadcasts, los pasos que mandan a un número o a un grupo y los avisos al equipo. Lo que llega al tope espera a la hora siguiente.
- Además, todo lo que sale por un número (también lo que escribe el equipo y lo que se manda desde el celular) cuenta para el ritmo de la cola de envíos del número. Lo que escribe una persona nunca se frena: la caja de texto avisa si el cupo de la hora o del día está gastado.

### El gráfico diario del número

En «Historial» se ven los últimos 30 días en tu zona horaria. Los enviados se apilan por origen: «Automatización» (flujos y secuencias), «Broadcast», «Agente IA directo», «Agente aprobado» (un borrador que aprobó una persona), «Escrito por una persona» y «Fuera del sistema» (el celular u otra herramienta). Lo programado para los próximos 7 días se ve como barra punteada: es una estimación según el ritmo del número. Los recibidos van en un gráfico aparte y solo cuentan chats privados. Un envío fallido no cuenta.

### El historial importado de WhatsApp

- Solo se lee lo que el servidor de WhatsApp del sistema guardó: lo que WhatsApp mandó al escanear el QR y lo recibido desde entonces. No se le pide nada a WhatsApp, así que no hay riesgo de bloqueo. Cuánto historial manda WhatsApp lo decide WhatsApp.
- Lo importado es historia: no suma no leídos, no dispara automatizaciones ni el agente, no asigna responsable y no cuenta como toque de atribución.
- Una conversación que ya estaba no cambia. Las nuevas sin movimiento hace más de 7 días entran cerradas.
- Volver a importar no duplica mensajes.
- Los archivos viejos no se traen: la burbuja dice qué tipo de adjunto era.
- Ojo: cada chat importado pasa a ser un contacto, también los personales, y puede entrar en un broadcast por WhatsApp. Por eso es un botón con confirmación.

### Grupos: quién ve y quién escribe

- Owner y Admin ven y escriben en todos los grupos.
- Un rol ve los grupos de un número si su bandeja tiene esa cuenta con alcance «Todas» o «Asignadas + sin asignar» (un grupo no tiene responsable, se trata como una conversación sin asignar). Escribe si además «responde» en esa cuenta.
- El Member de sistema (solo lo asignado) no ve los grupos.
- Si en un grupo solo escriben los admins y se sabe que el número no es admin, la bandeja no ofrece la caja de texto y lo explica.
- Un grupo no es una conversación con un lead: no pasa por el agente, ni por «Esperando respuesta», ni suma no leídos de la bandeja privada.
- Quien se une a un grupo que guarda contactos queda con un toque orgánico «Grupo de WhatsApp», una vez por persona y grupo. WhatsApp no dice por qué link de invitación entró cada uno: para medir campañas distintas, conviene un grupo por campaña.
- Una comunidad son tres cosas: la comunidad madre (no tiene mensajes, el sistema no la guarda), el grupo de avisos (mismo nombre que la comunidad) y sus grupos. Crear una comunidad o sumarle un grupo se hace desde el celular: WhatsApp no deja hacerlo desde acá.
- Los votos de una encuesta solo se leen si la encuesta salió de tu número.

### Instagram: la importación de conversaciones

- Al conectar una cuenta (o al tocar «Sincronizar») se traen todas las conversaciones que Zernio tenga, activas y archivadas, de a partes y sin tope. Se repite sola a las 24 horas y a los 7 días, porque Zernio sigue trayendo el historial viejo de Instagram un tiempo después de conectar.
- Si Zernio responde con un error pasajero, espera 1, 5 y 15 minutos y vuelve a intentar. Si sigue fallando, la importación queda incompleta con su motivo.
- El techo lo pone Meta: de antes de conectar se pueden traer hasta 500 conversaciones por cuenta.
- Lo importado no dispara automatizaciones ni el agente, y no pisa una conversación que ya existía.
- Una conversación que empieza el negocio (desde el celular o una automatización de comentarios) entra igual, aunque la persona todavía no haya contestado.
- Si alguien escribió y no se sabe quién es (Instagram no da nombre ni usuario hasta que la persona interactúa), el contacto se guarda pero queda oculto hasta que responde, comenta o alguien le carga un dato.
- El hilo de Instagram se lee en vivo de Zernio, así que en la bandeja también aparecen los mensajes mandados desde la app de Instagram.

### Instagram: ManyChat y otras apps dueñas del hilo

Si en la cuenta de Instagram otra app (por ejemplo ManyChat) está configurada como la app principal de los mensajes, Instagram no deja que el sistema responda en esas conversaciones: el envío falla con el motivo «esta conversación la está manejando otra app conectada a la cuenta». Hay que contestar desde esa app o desde Instagram, o cambiar la app principal en la configuración de Meta. Esas conversaciones a veces ni siquiera le llegan a Zernio.

Cuando ManyChat respondió hace poco en un chat, el agente de IA puede esperar un rato antes de contestar (se configura en el agente) y, si nadie más respondió, deja su respuesta.

### Instagram: la ventana de 24 horas

Instagram solo deja escribirle a alguien dentro de las 24 horas posteriores a su último mensaje. Pasado ese tiempo, la bandeja marca la conversación como de ventana vencida y hay que responder desde la app de Instagram. WhatsApp no tiene esa ventana.

### Instagram: comentarios y respuesta privada

- Las automatizaciones de comentarios se arman en «Automatizaciones», con el disparador «Palabra clave en un comentario». La pestaña «Comentarios» de la bandeja es solo lectura: muestra las automatizaciones de comentarios, cuántos coincidieron, cuántos mensajes privados salieron y la actividad reciente.
- Instagram deja una sola respuesta privada por comentario. Si otra app (por ejemplo ManyChat) contesta primero, el sistema ya no puede: la palabra clave tiene que atenderse en una sola app.
- La respuesta privada admite hasta tres botones con link, pero Instagram puede rechazar los botones si la persona no sigue la cuenta, y ese intento gasta la única respuesta.
- La respuesta pública al comentario sale después y solo si la privada salió.
- Que un comentario cree un contacto se elige en «Ajustes» → «General» → «Atribución» → «Crear contactos desde comentarios». Viene apagado para Instagram y prendido para TikTok.

### Email: cómo entra y cómo sale

- El canal de email es uno por negocio. Su dirección principal (por defecto una que empieza con «hola») es la que se usa para escribir primero.
- Un email que llega a cualquier dirección del dominio de recepción entra a ese canal. Se responde desde la misma dirección a la que escribió la persona, si es de ese dominio; si no, desde la principal.
- Las respuestas armadas en la bandeja quedan dentro del mismo hilo del email. Lo citado de correos anteriores se guarda aparte y se muestra cerrado.
- El webhook de Resend avisa tres cosas imprescindibles: emails que te escriben, rebotes y quejas de spam. Si falta alguno, el webhook se marca en rojo. Además puede avisar entregas, aperturas (aproximadas) y clics, que son los resultados de cada envío; si faltan, solo se sugiere sumarlos.
- Los rebotes y las quejas funcionan aunque la recepción de emails esté apagada.
- El sistema solo administra su propio webhook en Resend: nunca toca ni borra webhooks de otros sistemas o de otro negocio.

### Qué se puede mandar por cada canal

| Canal | Texto y enlaces | Imagen y video | Audio | Archivo | Stickers |
|---|---|---|---|---|---|
| WhatsApp | Sí | Sí | Sí | Sí | Sí |
| Instagram | Sí | Sí | Según el formato | No | No |
| Email | Sí | No | No | No | No |

Instagram rechaza audios en algunos formatos (ogg, opus, webm y mp3): el sistema lo avisa antes de subir nada. Por WhatsApp sale cualquier formato.

## Preguntas frecuentes

**¿Puedo conectar el mismo número de WhatsApp que uso en el celular?**
Sí: se vincula como un dispositivo más. El celular sigue funcionando y lo que mandes desde ahí también se ve en la bandeja, como «Fuera del sistema».

**Importé el historial de WhatsApp y no aparecen los chats en la bandeja, ¿por qué?**
Las conversaciones sin movimiento hace más de 7 días entran cerradas. Cambiá el filtro «Estado» a «Todas» o «Cerradas».

**¿Por qué hay contactos que solo tienen un número largo como nombre?**
Son personas de las que WhatsApp o Instagram no dieron el nombre. Se completan solos cuando la persona escribe, comenta o alguien carga un dato.

**¿Por qué no puedo responderle a alguien por Instagram?**
Puede que hayan pasado más de 24 horas desde su último mensaje, o que otra app (como ManyChat) sea la dueña de esa conversación.

**Una automatización de comentarios no mandó el mensaje privado, ¿qué pasó?**
Lo más común es que otra app ya haya respondido ese comentario (Instagram deja una sola respuesta privada), o que Instagram haya rechazado los botones porque la persona no sigue la cuenta. El motivo queda en el historial de ejecuciones de la automatización.

**¿Cuántos mensajes puedo mandar por WhatsApp sin que me bloqueen?**
No hay un número seguro: WhatsApp no lo publica. El sistema pone un tope de 200 automáticos por hora y un ritmo para los envíos en cola, pero lo más importante es no escribirle en frío a mucha gente y no automatizar desde un número que no puedas perder.

**El webhook de Resend aparece en rojo, ¿qué hago?**
Tocá «Actualizar webhook» en la tarjeta de Resend. Si en Resend está desactivado, activalo allá primero. Sin webhook no entran los emails, ni los rebotes, ni las quejas, y el freno automático de marketing no puede funcionar.

**¿Puedo atender las llamadas de WhatsApp desde el sistema?**
No. Solo quedan registradas en el chat y una perdida avisa al responsable.

## Qué no hace

- No usa la API oficial de WhatsApp: la conexión es por código QR y siempre hay riesgo de bloqueo.
- No hace ni atiende llamadas de WhatsApp.
- No crea comunidades de WhatsApp ni vincula grupos a una comunidad: eso se hace desde el celular.
- No ve grupos de WhatsApp en los que el número no está.
- No fija mensajes en un grupo, ni manda audios o stickers a grupos.
- No trae archivos del historial importado de WhatsApp, ni más historial del que WhatsApp mandó al vincular.
- No trae de Instagram más de 500 conversaciones de antes de conectar, ni conversaciones que maneja otra app como dueña del hilo.
- No escribe por Instagram fuera de la ventana de 24 horas.
- No manda archivos, imágenes ni audios por email.
- No conecta TikTok, YouTube ni LinkedIn como canales de mensajes directos.
