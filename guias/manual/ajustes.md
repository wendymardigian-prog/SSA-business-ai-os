---
titulo: Ajustes, equipo y permisos
resumen: Las pestañas de Ajustes, la marca y el dominio del negocio, los roles y permisos, las invitaciones, Mi cuenta y los avisos, varios negocios en una instalación, las integraciones y sus claves, y la Papelera.
pantallas:
  - /dashboard/settings
cubre:
  - lib/team/grant.cases.json
  - lib/auth/channel-permissions.cases.json
  - lib/team/invite-state.ts
  - lib/settings/tabs.ts
  - lib/integrations/sections.ts
huella: 8e9e589ce3fe3033
---
# Ajustes, equipo y permisos

«Ajustes» es donde se configura el negocio: su nombre, su marca, su zona horaria, el dominio de sus links, quién forma parte del equipo y qué puede hacer cada persona, las conexiones con otros servicios y la Papelera. Cada pestaña pide su propio permiso, así que cada persona ve solo las pestañas que su rol le deja tocar.

Aparte está «Mi cuenta», que es de cada persona y no del negocio: su perfil y por dónde le llegan los avisos.

## Para qué sirve

- Dejar el negocio con su nombre, su logo, su color y su manera de escribir, para que todo lo que ve un lead tenga su marca.
- Elegir la zona horaria del negocio y el dominio con el que salen los links públicos.
- Sumar personas al equipo, darles un rol y decidir qué ve y qué puede hacer cada una.
- Conectar canales, cuentas de IA, email, anuncios y publicación, con las claves guardadas de forma segura.
- Recuperar algo que se eliminó por error, durante 30 días.

## Cómo se usa

### Las pestañas de Ajustes

Entrá a «Ajustes» desde el menú. Vas a ver, según tu rol:
- «General»: datos del negocio y opciones generales (abajo, el detalle).
- «Equipo y roles»: las personas, las invitaciones y los roles. El permiso «Crear eventos rotatorios» deja crear y editar los eventos de la agenda que reparten las reservas entre el equipo; Owner y Admin lo tienen y se puede dar en un rol personalizado.
- «Campos personalizados»: los campos extra de la ficha del contacto. Hay seis tipos: texto, número, sí/no, fecha, link y email.
- «Estados»: las listas de estados de setter y de vendedor del pipeline, y los nombres y descripciones de los niveles de calificación del 1 al 5. Un estado no se borra: se archiva, y los contactos que ya lo tienen lo conservan.
- «Recursos»: la banca de textos, audios, videos, imágenes, archivos y enlaces que usa el equipo en la bandeja. La ve cualquiera; crearlos y editarlos pide permiso.
- «Productos»: el catálogo de productos con sus precios.
- «Asignación»: las reglas de quién queda a cargo de cada conversación nueva y de cada lead nuevo.
- «Integraciones»: las conexiones con otros servicios.
- «Papelera»: lo eliminado en los últimos 30 días.

Si al tocar «Ajustes» un Member entra directo a «Recursos», es normal: es la única pestaña que su rol ve.

### General

Dentro de «General» hay secciones, con un índice al costado:
- **Workspace**: el nombre del negocio (se guarda con «Guardar cambios», junto con las palabras clave globales), la «Zona horaria», la «Marca», el «Dominio de tus links» y los «Avisos al equipo por WhatsApp». Salvo el nombre y las palabras clave, todo se guarda solo.
- **Conversaciones**: las «Frases de "no contactar"» (con «Probar un mensaje» para ver si una frase lo marcaría) y las «Palabras clave globales».
- **Archivos**: cuánto tiempo se conservan las fotos, videos y audios del chat («Conservar los archivos», con la opción «No borrar nunca»).
<!-- @plantilla-desde(ventas,finanzas) -->
- **Ventas y cobranza** y **Finanzas**: métodos de pago, tope de descuento, días de gracia, flujos de cobranza, categorías de gasto y gastos automáticos. Cada una pide su propio permiso.
<!-- @plantilla-hasta(ventas,finanzas) -->
- **Actividad**: el link «Ver la actividad», con quién hizo qué y cuándo en todo el negocio (pide el permiso «Ver la actividad»).
- **IA**: un link a «Agentes IA», donde se configuran los topes de gasto de IA.
- **Atribución**: «Crear contactos desde comentarios» (Instagram viene apagado y TikTok prendido) y los valores iniciales de los links de los mensajes (agregar parámetros de atribución y registrar el clic).

### La marca del negocio

En «General», sección «Marca»:
1. «Subir logo»: PNG, JPG o WEBP, hasta 500 KB. Se ve mejor cuadrado.
2. «Nombre que ven los leads».
3. «Color principal». El texto que va encima del color se pone claro u oscuro solo, para que se lea.
4. «Cómo escribe la IA de este negocio», por ejemplo «español rioplatense (vos/tenés)».
5. «Dirección postal para el pie de los emails (opcional)».

La marca se ve en la agenda pública, en los emails, en la invitación al equipo y en el panel. Lo que dejes vacío usa la marca de la instalación.

### El dominio de tus links

En «Dominio de tus links» cargás un dominio propio, por ejemplo links.tunegocio.com, y tocás «Guardar». Desde ahí, los links que ve o recibe un lead (agenda, bajas de email, links medidos) salen con ese dominio. Vacío, salen con el dominio principal de la instalación.

### Equipo e invitaciones

En «Equipo y roles», pestaña «Miembros»:
1. En «Invitar a alguien», escribí el email, elegí el «Rol con el que entra» y elegí cómo mandarla: «Enviar invitación» (por email) o «Generar link» (no manda ningún correo; copiás el link y se lo pasás vos).
2. En las pendientes podés «Copiar link», «Reenviar email», «Renovar 7 días» o «Anular».
3. El historial muestra las aceptadas, las anuladas y las vencidas.
4. En la lista de personas, quien tiene permiso le cambia el rol a alguien. «Quitar del equipo» es solo del Owner.

### Roles

En «Equipo y roles», pestaña «Roles»:
1. «Nuevo rol» arranca desde una plantilla («En blanco», «Setter», «Closer», «Content Manager», «Líder de equipo») o con «Duplicar un rol existente…».
2. Tildá los permisos de cada grupo y elegí el alcance. Cada tilde se guarda sola; si un cambio falla, vuelve a su valor y aparece «Reintentar».
3. En la bandeja, elegí «Todas las cuentas» o «Elegir por cuenta», y para cada una qué conversaciones ve y si responde.
4. Los roles de sistema (Owner, Admin, Member) no se editan: con «Ver permisos» ves qué tienen.
5. Un rol con personas asignadas no se puede borrar.

### Mi cuenta

Se abre desde el menú de usuario, al pie del menú lateral: «Mi perfil» y «Notificaciones».
- **Perfil**: tu nombre, tu foto (JPG, PNG o WEBP), tu teléfono y tu WhatsApp, tu zona horaria, el tema (claro u oscuro), «Cambiar contraseña» (pide la actual), «Cerrar sesión en los otros dispositivos» y, si el negocio conectó Slack, «Tu ID de Slack». Tu email no se cambia desde acá.
- **Notificaciones**: una fila por tipo de aviso, con un interruptor por canal: «Campana», «Email», «WhatsApp» y, con Slack conectado, «Slack». Con «Mandarme un WhatsApp de prueba» confirmás que tu número está bien.
- Si olvidaste la contraseña, en la pantalla de entrada tocá «¿Olvidaste tu contraseña?», escribí tu email y seguí el link que te llega.

### Cambiar de negocio

Si manejás más de un negocio en la misma instalación, usá el selector de arriba a la izquierda para pasar de uno a otro. Cada negocio se ve con su logo.

### Integraciones

En «Integraciones» hay tres secciones: «Mis conexiones» (las cuentas propias de cada persona, como su Google Calendar), los canales (Instagram, WhatsApp, email) y las integraciones del negocio (IA, email, anuncios de Meta, publicación). Cada tarjeta dice su estado: sin conectar, conectada, requiere atención o con error. El filtro «Requiere atención» deja solo las que necesitan algo.

Para conectar una con clave: pegala y tocá «Probar y guardar».

### La Papelera

En «Papelera» ves lo eliminado en los últimos 30 días y lo restaurás tal como estaba.

## Cómo decide por dentro

### Los tres roles de sistema

- **Owner**: todo. Es el único que puede quitar personas del equipo.
- **Admin**: todo, menos lo que es solo del Owner (quitar personas y transferir la propiedad, que todavía no se puede hacer desde la pantalla).
- **Member**: lo básico para atender sus leads. Ve la bandeja de todas las cuentas, pero solo las conversaciones asignadas a él, y responde ahí. Ve y edita sus contactos y los reasigna. Ve, edita y publica automatizaciones, y ve las secuencias. Ve el dashboard de chat y el agente. Crea y edita sus piezas de contenido. Tiene agenda propia y gestiona las reuniones donde es anfitrión. No importa ni borra contactos, no exporta, no manda broadcasts, no ve Social ni los otros dashboards, y en Ajustes solo ve «Recursos».
<!-- @plantilla-desde(llamadas,formularios,ventas,tareas,comisiones,servicios) -->
- Además, el Member ve sus grabaciones y las respuestas de formularios de sus contactos; carga y cobra sus ventas; crea y edita sus tareas; ve sus propias comisiones; ve los servicios donde es responsable, setter o vendedor, y tilda los pasos a su cargo.
<!-- @plantilla-hasta(llamadas,formularios,ventas,tareas,comisiones,servicios) -->
<!-- @plantilla-desde(disenador) -->
- En el Diseñador IA, el Member ve y edita diseños, pero no publica ni genera desde plantillas.
<!-- @plantilla-hasta(disenador) -->

Un **rol personalizado** es una lista de permisos elegida a mano. Quien tiene un rol personalizado es, para el sistema, un Member con ese rol.

Un permiso se controla en tres lugares a la vez: la pantalla, la acción y la base de datos. Aunque alguien se saltee la pantalla, la base no lo deja.

### Alcance: cuánto ve cada uno

Además de qué puede hacer, un rol dice cuánto ve:
- **Contactos (leads)**: «Solo los suyos» (donde es setter, vendedor o la persona a cargo), «Los suyos + los sin asignar» o «Todos los del negocio».
- **Agendas**: «Solo los suyos» (donde es anfitrión) o «Todos los del negocio».
<!-- @plantilla-desde(llamadas,ventas,tareas,comisiones,servicios) -->
- **Grabaciones, ventas, comisiones, tareas y servicios** tienen su propio alcance. Las grabaciones suman una tercera opción: «Los suyos + los de ciertas áreas».
<!-- @plantilla-hasta(llamadas,ventas,tareas,comisiones,servicios) -->

El alcance lo aplica la base de datos, no la pantalla: vale para las listas, los dashboards y las búsquedas. Un alcance que el sistema no reconoce se toma como el más angosto.

### La bandeja por cuenta

- Cada rol elige «Todas las cuentas» (incluye las que se conecten después) o «Elegir por cuenta» (una fila por cuenta).
- Por cuenta: «Solo asignadas», «Asignadas + sin asignar», «Todas» o «Sin acceso», y si responde. Responder exige poder ver.
- Con «Elegir por cuenta», una cuenta nueva no la ve nadie de ese rol hasta que se la den. Cuando se conecta, Owner y Admin reciben un aviso con el link a Roles.
- Ver un chat deja ver la ficha de ese contacto, aunque el alcance de contactos sea «Solo los suyos».
- Owner y Admin ven todas las cuentas. El Member de sistema ve todas las cuentas, solo lo asignado, y responde.

### «No podés dar lo que no tenés»

Quien invita, asigna un rol o arma un rol no puede darle a nadie más de lo que tiene:
- Un Owner o un Admin pueden dar cualquier permiso, salvo los que son solo del Owner o están reservados, que no entran en ningún rol.
- Cualquier otra persona solo puede dar los permisos y alcances que ya tiene. Si su alcance de leads es «Solo los suyos», no puede dar «Todos los del negocio».
- En la bandeja, solo puede dar las cuentas que ya ve, con un alcance y un «responder» que no superen los suyos. «Todas las cuentas» solo la da quien la tiene.
- El rol Admin lo dan solo un Owner o un Admin. El rol Owner no se da.
- Nadie se cambia su propio rol. Nadie edita el rol que tiene asignado (salvo Owner y Admin). Nadie toca al Owner.
- Al editar un rol, solo hay que poder dar lo que se agrega: sacar permisos siempre se puede.
- Si no tenés ningún rol que puedas dar, la pantalla de invitar lo dice: «Pedile a un Admin que invite».

### Invitaciones

- Una invitación vence a los 7 días de creada o renovada. «Vencida» no se guarda: se calcula por la fecha.
- Reenviar el email: como mucho una vez por minuto y cinco veces en total por invitación (el primer envío cuenta). Pasado eso, hay que mandar el link por otro medio.
- Anular no borra la invitación: queda en el historial como anulada, y el link deja de servir.
- Al aceptar, la persona entra con el rol de la invitación. Si ese rol personalizado ya no existe, entra como Member.
- Quien ya tiene cuenta y acepta una invitación de otro negocio de la misma instalación entra a ese negocio.
- No hay registro público: solo se entra por invitación.

### La zona horaria del negocio y la de cada persona

- La «Zona horaria» de «General» es la del negocio. Se usa para las reglas que no pueden depender de quién mira: el horario de atención del agente, los topes de gasto, la hora de las tareas programadas, el «Esperar hasta» de las automatizaciones y el tope diario de publicaciones.
- Cada persona ve las fechas y horas en su propia zona, la de «Mi cuenta». Se detecta del navegador la primera vez que entra y se puede cambiar.

### El dominio de los links

- Tiene que empezar con https, ser solo el dominio (sin nada después de la barra), no ser una dirección local ni el dominio provisorio del hosting.
- Antes de guardarlo, el sistema comprueba que ese dominio llegue a esta instalación. Si no llega, no lo guarda y te dice qué revisar: un dominio mal apuntado rompería todos los links del negocio.
- Lo que usa el equipo (invitaciones, «Olvidé mi contraseña», avisos al equipo, links al panel) sale siempre con el dominio principal de la instalación, no con el del negocio.
- Un link nunca se arma con el dominio por el que entró la persona: un email o una automatización salen sin nadie mirando.

### Avisos al equipo

- Por defecto: la campana está prendida en todo; el email, solo en lo crítico (un chat necesita una persona, una publicación no salió, el agente tuvo un problema, un canal se desconectó, una integración necesita atención, algo del sistema dejó de funcionar); el WhatsApp, apagado en todo; Slack, apagado salvo en los fallos del sistema. Lo que cambiás se guarda; lo que no tocaste sigue el valor por defecto.
- Cada persona ve solo las filas de avisos que le pueden llegar.
- La campana muestra lo dirigido a vos y los avisos generales del negocio, sin lo que silenciaste. El numerito llega hasta «9+». Los avisos de más de 60 días se borran.
- A una persona, por un mismo evento y una misma cosa, le llega como mucho un email y un WhatsApp cada 10 minutos. Un aviso de más de 24 horas ya no se manda por email ni WhatsApp.
- Los WhatsApp al equipo salen del número elegido en «Avisos al equipo por WhatsApp». Conviene un número que no usen los leads. Esos mensajes cuentan en el tope del número (200 por hora). Si el número llegó al tope, el WhatsApp se manda en la hora siguiente; la campana y el email salen igual.
- Si el proveedor de email o de WhatsApp falla, el sistema reintenta al minuto, a los 5 y a los 15.

### Varios negocios en una instalación

- Cada negocio tiene lo suyo: claves, canales, contactos, conversaciones, automatizaciones, contenido, equipo, roles, marca y dominio de sus links.
- Lo de la instalación es compartido: el dominio principal, la pantalla de entrada y la marca de respaldo.
- No hay una pantalla para crear un negocio nuevo: lo crea quien administra la instalación. Después se cambia con el selector y se configura su marca, sus integraciones y su equipo.
- No conectes la misma cuenta de Instagram ni el mismo número de WhatsApp en dos negocios: el sistema no sabría a cuál mandar los mensajes y se perderían.

### Integraciones y claves

- Las claves se guardan cifradas. De una clave guardada, la pantalla solo sabe que existe: el valor no vuelve a mostrarse nunca, ni con puntitos. Para cambiarla, se escribe una nueva encima.
- Ninguna persona puede leer una clave desde su sesión, ni siquiera el Owner. El sistema la usa del lado del servidor.
- Cada negocio tiene sus propias claves y no puede ver ni usar las de otro.
- «Probar y guardar» usa la clave contra el proveedor antes de guardarla. Si la clave no sirve, no se guarda. Con una clave de IA: si el proveedor dice que es inválida, no se guarda; si el proveedor está caído o lento, se guarda con un aviso. De paso, el sistema guarda la lista de modelos que ve esa cuenta.
- Las que se conectan iniciando sesión en el servicio (Google, LinkedIn, Threads) no tienen botón de probar: la prueba es conectar.
- Antes de desconectar, la pantalla cuenta cuántas publicaciones programadas dependen de esa integración. Desconectar borra las claves, no los datos ya leídos.
- Quién ve qué: «Mis conexiones» la ve todo el mundo. Los canales los toca quien puede administrar canales y los ve quien puede ver o administrar integraciones. Las integraciones del negocio las toca quien puede administrarlas y las ve quien puede verlas. Un Member de sistema ve solo «Mis conexiones».

### La Papelera

- Lo eliminado desaparece de todas las pantallas y números, queda 30 días en la Papelera y después se borra solo y para siempre.
- Para eliminar y para restaurar hace falta el permiso de eliminar ese tipo de registro y poder ver el registro. Owner y Admin los tienen todos; el Member, ninguno.
- La Papelera muestra solo los tipos que podés eliminar. Hoy entran, entre otros, agendas, ideas y piezas de contenido, conversaciones y contactos.
<!-- @plantilla-desde(ventas,llamadas,formularios,finanzas,comisiones,tareas,servicios) -->
- También ventas, pagos, productos, servicios, grabaciones, formularios y sus respuestas, reportes de fin de día, gastos, comisiones y tareas.
- No se elimina lo que tiene un contrato firmado ni una comisión que ya está en un gasto. Un gasto automático se anula en vez de eliminarse, porque el sistema lo volvería a crear. Un producto vendido se archiva. Una grabación eliminada no vuelve a entrar al sincronizar.
<!-- @plantilla-hasta(ventas,llamadas,formularios,finanzas,comisiones,tareas,servicios) -->
- Una pieza programada primero se desprograma. Una agenda futura se saca del calendario de Google sin avisarle al invitado (para avisarle está «Cancelar»). Restaurarla no vuelve a crear el evento en Google.
- Antes de confirmar, la ventana muestra lo que se va con el registro y, si no se puede eliminar, por qué.
- Si al restaurar falta algo de lo que dependía (por ejemplo, el registro padre), no restaura y dice qué restaurar primero.
- Eliminar no reemplaza a «Cancelar», «Anular» ni «Archivar»: es para lo que no tendría que existir, como pruebas o duplicados.

## Preguntas frecuentes

**Invité a alguien y no le llegó el email. ¿Qué hago?**
Desde las invitaciones pendientes, «Copiar link» y mandáselo por otro medio. También podés «Reenviar email» (una vez por minuto, hasta cinco veces).

**La invitación dice «Vencida». ¿Hay que crear otra?**
No hace falta: tocá «Renovar 7 días» y el mismo link vuelve a servir.

**¿Un Admin puede sacar a alguien del equipo?**
No. Quitar personas es solo del Owner. Un Admin sí puede cambiarles el rol.

**Armé un rol y no me deja darle cierto permiso. ¿Por qué?**
Porque no podés dar lo que vos no tenés. Pedile a un Owner o Admin que arme ese rol.

**Un vendedor no ve las conversaciones de una cuenta nueva de Instagram. ¿Por qué?**
Su rol está en «Elegir por cuenta» y la cuenta nueva no está en su lista. Agregala en «Equipo y roles», pestaña «Roles».

**Cargué mi dominio y me dice que no puede abrirlo. ¿Qué pasa?**
El dominio todavía no apunta a esta instalación. Revisá que esté agregado en el hosting y que el DNS esté bien. Un cambio de DNS puede tardar hasta una hora.

**¿Puedo ver una clave que guardé?**
No. El sistema nunca la vuelve a mostrar. Si no sabés cuál es, generá una nueva en el proveedor y pegala encima.

**¿Por qué no me llegan los avisos por WhatsApp?**
Fijate que tengas tu WhatsApp cargado en «Mi cuenta», que hayas prendido esa columna en «Notificaciones» y que el negocio haya elegido un número en «Avisos al equipo por WhatsApp». Con «Mandarme un WhatsApp de prueba» lo comprobás.

**Eliminé algo por error. ¿Lo puedo recuperar?**
Sí, durante 30 días desde «Ajustes», pestaña «Papelera».

**Tengo dos negocios. ¿Las claves de uno sirven en el otro?**
No. Cada negocio carga las suyas en su propia pestaña de «Integraciones».

## Qué no hace

- No tiene registro público: nadie entra sin una invitación.
- No permite editar los roles Owner, Admin y Member, ni dar el rol Owner.
- No transfiere la propiedad del negocio desde la pantalla.
- No muestra una clave guardada, a nadie.
- No crea un negocio nuevo desde la pantalla.
- No cambia el email de una persona desde «Mi cuenta».
- No restaura nada después de los 30 días de la Papelera.
- No le avisa al invitado cuando se elimina una agenda: para eso está «Cancelar».
- No usa el dominio propio del negocio para lo que usa el equipo (entrar, invitaciones, recuperar la contraseña).
