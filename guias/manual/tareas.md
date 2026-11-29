---
titulo: Tareas
resumen: Las tareas del equipo: responsable, seguidores, proyecto, fechas, dependencias, tabla y tablero, avisos y las tareas que se crean solas.
pantallas:
  - /dashboard/tareas
modulo_plantilla: tareas
cubre:
  - lib/tasks/date-rules.ts
  - lib/tasks/dependencies.ts
  - lib/tasks/due-view.ts
  - lib/tasks/notifications.ts
  - lib/tasks/types.ts
huella: c8c0f93c00c90462
---
# Tareas

Las tareas son el trabajo de las personas del equipo: «llamar a este lead», «preparar la propuesta», «revisar el contrato». Cada una tiene un responsable, puede tener seguidores, un proyecto, una fecha y otras tareas de las que depende. Se ven como tabla o como tablero, se editan en la misma celda o en un panel lateral, y avisan en la campana.

Muchas tareas se crean solas: desde una automatización, desde el agente de IA, desde el seguimiento de un contacto, desde la cobranza o desde una reunión. Una tarea no es un mensaje al lead: es algo que tiene que hacer una persona.

## Para qué sirve

- Que nada se olvide: cada cosa pendiente tiene dueño y fecha.
- Ver de un vistazo lo vencido, lo que vence hoy y lo de los próximos 7 días.
- Encadenar trabajo: si una tarea depende de otra, sus fechas se acomodan solas cuando la primera se termina tarde.
- Tener las tareas al lado del contacto, en su ficha y en la bandeja.
- Organizar por proyecto sin armar nada aparte.
- Disparar automatizaciones cuando una tarea se completa o vence.

## Cómo se usa

### La pantalla

En el menú, «Tareas». Arriba hay una sola barra: el buscador por título, el botón «Filtros» (con la cantidad de filtros puestos), «Mis tareas» y, en pantallas grandes, los contadores de vencidas, que vencen hoy y de los próximos 7 días. Podés elegir «Tabla» o «Tablero» y agrupar «Por estado», «Por proyecto» o «Por vencimiento» (vencidas, hoy, mañana, próximos 7 días, más adelante, sin fecha y completadas). En el celular la tabla se ve como una lista de tarjetas.

Los filtros son: estado, prioridad, responsable (o «Sin responsable»), seguidor, proyecto (o «Sin proyecto»), origen («Manual», «Flujo», «Agente», «Reunión»), vínculo («Con servicio», «Con reunión») y situación («Vencidas», «Bloqueadas»). Todo queda en la dirección de la página, así que se puede compartir el link con la vista armada.

### Crear y editar

1. Tocá «Nueva tarea» y escribí el título.
2. En la tabla, cambiá en la misma celda el estado («Pendiente», «En progreso», «Completada»), la prioridad («Baja», «Normal», «Alta», «Urgente»), el responsable, los seguidores, el proyecto y las fechas.
3. Un clic en el título abre el panel de la tarea: arriba, en una fila, la fecha de vencimiento, la duración, la prioridad, el responsable y el proyecto; debajo, la descripción. Los seguidores están en la campanita del encabezado y el historial detrás de su ícono. Los campos se guardan solos al salir de ellos o al cerrar; Esc vuelve al último valor guardado.
4. En el panel también se cargan las dependencias, el contacto o la conversación vinculada, una lista de puntos para tildar y comentarios con @menciones.

### Proyecto, hora y duración

El proyecto es texto libre: «Lanzamiento Q4» y «lanzamiento q4» son el mismo proyecto. No hay que crear proyectos antes. Una tarea es solo de fecha por defecto. Si hace falta, «Agregar hora» en el selector de fecha de la celda le pone una hora, y en el panel se elige la duración (de 15 minutos a 8 horas). Borrar la fecha borra también la hora.

### Tablero

En «Tablero» las tareas se arrastran entre columnas. En el teclado o el celular, el menú «Mover a…» hace lo mismo. Arrastrar a «Completada» pasa por la misma vista previa de fechas que completar desde la tabla.

### Desde el contacto y la bandeja

La ficha del contacto y el panel del contacto en la bandeja tienen una sección «Tareas» con las abiertas (ordenadas por vencimiento) y las últimas 5 completadas, y el botón «Agregar tarea», que la crea ya vinculada al contacto. En la bandeja, el encabezado de la conversación tiene «Crear tarea» con un título sugerido. En el campo «Próximo seguimiento» del contacto, cuando hay una fecha aparece «Crear tarea» para esa fecha.

### En el calendario de la Agenda

En la Agenda, el interruptor «Tareas» (junto a Día, Semana y Mes) muestra tus tareas, o las de todos, en el calendario, con borde punteado para no confundirlas con reuniones. Las que no tienen hora van en una franja «Sin hora» arriba de cada día. En una computadora se arrastran a otro horario o día: el cambio se aplica al instante y el aviso trae «Deshacer».

## Cómo decide por dentro

### Dependencias

Una tarea puede estar bloqueada por varias otras, hasta 10, sin ciclos: el sistema no deja que A dependa de B si B ya depende de A, directa o indirectamente. Una tarea bloqueada no puede vencer antes que la que la bloquea (el mismo día sí). Al vincularlas, el sistema recuerda cuántos días había entre los dos vencimientos.

### La regla de fechas

Cuando completás una tarea que bloquea a otras, las que dependen de ella no pueden vencer antes de la fecha en que la completaste más los días de distancia que tenían. Por ejemplo: B vencía 3 días después de A; si A se completa 5 días tarde, B se corre esos días.

- Solo atrasa, nunca adelanta.
- Se propaga por toda la cadena (si C depende de B, también se acomoda).
- Solo mueve tareas abiertas y con fecha. La fecha de inicio, si existe, se corre los mismos días.
- Antes de confirmar ves «Mover fechas al completar» con la lista de lo que se va a correr. Podés elegir «Mover fechas y completar» o «Completar sin mover fechas».
- La regla es del sistema, no de lo que vos ves: se acomodan todas las dependientes, también las de otras personas. Las que no podés ver aparecen resumidas en una línea, sin título, y sus responsables reciben un aviso.
- Si algo cambió entre la vista previa y la confirmación (otra persona editó una de esas tareas), no se aplica nada y la vista previa se vuelve a armar.
- Las reglas de fechas son por día: la hora no cuenta.
- Completar una tarea desde una automatización no mueve fechas.

### Fechas en tu zona horaria

Una tarea sin hora es una fecha de calendario: «vence el martes» es martes para todos. Una tarea con hora es un momento exacto y cada persona la ve en su propia zona horaria: una tarea a las 23:00 del negocio puede caer al día siguiente para quien está en otro país. «Hoy», «Mañana» y «vencida» se calculan con el día de quien mira. Las reglas (la de fechas, el aviso de vencimiento, las variables de las automatizaciones) siguen la zona del negocio. Cerca de la medianoche, la campana y la pantalla pueden no coincidir para alguien que está en otra zona.

### Avisos

Hay siete avisos: te asignaron una tarea, te sumaron como seguidor, cambió una tarea tuya, quedó libre para empezar (se completó lo que la bloqueaba), se movió su fecha, vence hoy y está vencida.

- Siempre le llegan a una persona concreta y nunca a quien hizo el cambio.
- «Cambió» no se repite: como mucho uno sin leer por persona y tarea cada 10 minutos.
- El aviso de vencimiento sale una vez por tarea y por fecha: a partir de las 8 de la mañana del negocio, al responsable y a los seguidores. Si la tarea no tiene a ninguno de los dos, no avisa a nadie.
- Por defecto llegan a la campana. Cada persona puede elegir recibirlos también por email, WhatsApp o Slack (si el negocio conectó Slack) en «Mi cuenta» → «Notificaciones».
- Un aviso que no se pudo mandar nunca hace fallar la tarea.

### Tareas que se crean solas

- **Automatizaciones**: el paso «Crear tarea» arma la tarea con título, descripción y proyecto (con variables), un responsable fijo, el vendedor de la venta, la persona asignada al contacto, el responsable del servicio o nadie, y un vencimiento fijo o «hoy más N días». La misma ejecución no crea dos tareas abiertas iguales. Si la persona elegida ya no está en el equipo, la tarea queda sin responsable y se avisa a Owner y Admin. El paso «Completar tarea» cierra las tareas abiertas que tienen una misma clave.
- **El agente de IA**: con la herramienta «Crear tarea» prendida, la tarea queda a cargo de quien tiene la conversación, si no del setter, si no del vendedor. Tiene un tope de tareas abiertas por conversación. Al derivar a una persona, el agente puede además dejar una tarea si se prende esa opción en «Escalamiento» (apagada por defecto).
- **Seguimiento**: «Crear tarea» en «Próximo seguimiento» crea una sola tarea por contacto y fecha, aunque dos personas toquen el botón a la vez. Cambiar o quitar la fecha del seguimiento no toca la tarea que ya existe.
- **Cobranza**: el interruptor «Crear una tarea cuando un pago vence» (en «Ajustes» → «General» → Ventas) crea y publica dos automatizaciones: una crea la tarea cuando un pago vence y la otra la cierra cuando se cobra. Apagarlo las pasa a borrador; las tareas que ya existen quedan.
- **Reuniones y servicios**: una tarea puede quedar vinculada a una reunión grabada o al servicio de un cliente. La tarea de un paso del camino del cliente trae su lista de puntos y no se puede completar mientras ese paso esté bloqueado o le falte la evidencia que pide.

### Disparadores

«Se completó una tarea» y «Una tarea quedó vencida» arrancan automatizaciones, con filtros opcionales por proyecto y por origen. Si la tarea tiene contacto, la automatización corre sobre el contacto. Si no, corre sobre la persona a cargo (el responsable, si no quien la creó, si no quien hizo el cambio), y los pasos que necesitan un contacto se saltean. «Una tarea quedó vencida» sale una vez por vencimiento.

### Quién ve qué

Hay tres permisos: «Ver las tareas», «Crear y editar tareas» y «Borrar tareas», con alcance propio o de todo el negocio. Una persona ve una tarea si es Owner o Admin, si la creó, si es la responsable, si la sigue, o si su rol ve las tareas de todos. El rol Member de sistema ve y edita las suyas (las que creó, tiene a cargo o sigue) y no borra. Borrar no elimina la tarea de verdad: la marca como borrada. Cada cambio queda en el historial de la tarea, que ve quien ve la tarea.

## Preguntas frecuentes

**Completé una tarea y se movieron las fechas de otras. ¿Por qué?**
Porque dependían de ella y la terminaste más tarde de lo previsto. El sistema mantiene los días de distancia entre las dos. Si no querías que se movieran, elegí «Completar sin mover fechas».

**¿Por qué no puedo poner que esta tarea dependa de aquella?**
Porque cerraría un ciclo (aquella ya depende de esta, directa o indirectamente), porque ya tiene 10 tareas que la bloquean, o porque esta vencería antes que la que la bloquea.

**Un compañero no ve una tarea que creé.**
Sumalo como responsable o como seguidor. Si su rol solo ve lo propio, no ve las tareas de otros.

**¿Por qué me llegó el aviso de una tarea que no veo?**
Porque se le movió la fecha al completarse otra de la que dependía, o te la asignaron. Los avisos dirigidos a vos llegan aunque tu rol no vea esa tarea en la lista.

**¿Por qué una tarea aparece en otro día que el que cargué?**
Porque tiene hora y la estás viendo desde otra zona horaria. Las tareas sin hora no cambian de día.

**¿Puedo borrar una tarea?**
Si tu rol tiene «Borrar tareas». El rol Member de sistema no borra.

**El agente creó una tarea sin responsable.**
Pasa cuando la conversación no tiene a nadie asignado, ni setter ni vendedor. En ese caso se avisa a Owner y Admin para que alguien la tome.

**Cambié la fecha del seguimiento, ¿se movió la tarea?**
No. La tarea vieja queda como estaba y para la fecha nueva vuelve a aparecer «Crear tarea».

## Qué no hace

- No es un gestor de proyectos completo: el proyecto es una etiqueta de texto, sin tablero ni presupuesto propio.
- No adelanta fechas solo: la regla de dependencias únicamente atrasa.
- No mira la hora para las reglas de fechas: todo es por día.
- No avisa al que hizo el cambio, ni avisa por email, WhatsApp o Slack si la persona no lo eligió.
- No tiene campo de hora en el panel de la tarea: la hora se agrega desde la celda de la fecha o arrastrando en el calendario.
- Una tarea no le manda nada al lead: para escribirle está el seguimiento y las automatizaciones.
- No muestra más de 5.000 tareas en la pantalla a la vez.
