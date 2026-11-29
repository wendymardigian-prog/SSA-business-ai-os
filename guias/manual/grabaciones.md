---
titulo: Grabaciones
resumen: Cómo entran las grabaciones de Fathom, cómo se clasifican por área y tipo, cómo se analizan y corrigen con IA, qué propone el analizador y quién ve cada grabación.
pantallas:
  - /dashboard/llamadas
modulo_plantilla: llamadas
cubre:
  - lib/auth/call-areas.cases.json
  - lib/calls/classify-cascade.ts
  - lib/calls/profiles.ts
  - lib/fathom/settings.ts
  - lib/calls/proposals.ts
huella: 169213e81671c67c
---
# Grabaciones

«Grabaciones» junta las reuniones que el equipo graba con Fathom (una herramienta que graba y transcribe videollamadas). Cada persona conecta su propia cuenta de Fathom y lo que graba entra solo: se vincula con el contacto y con la reunión de la Agenda, se clasifica por área y tipo, se analiza con la metodología del negocio y se puede corregir sin perder lo que dijo la IA.

Lo que sale de cada grabación vuelve al resto del sistema: la memoria del contacto, ideas de contenido, la base de Conocimiento, tareas y mensajes propuestos y automatizaciones.

## Para qué sirve

- **No perder lo que se habló.** Cada reunión queda con su transcripción, su resumen y sus próximos pasos, en la ficha del contacto y en la reunión de la Agenda.
- **Evaluar las llamadas con el mismo criterio.** Un analizador por tipo de reunión puntúa a quien vende (o a quien atendió) y al lead, con una rúbrica del negocio.
- **Aprender del equipo.** El tablero de llamadas muestra promedios por criterio, objeciones y cuántas terminaron en venta.
- **Actuar más rápido.** El analizador puede proponer tareas, un mensaje para el cliente, completar un paso de su servicio o avisar al equipo. Nada sale solo: alguien lo aprueba.

## Cómo se usa

### Conectar tu Fathom

1. Entrá a «Grabaciones» → «Mi Fathom» → «Conectar Fathom» e iniciá sesión con tu cuenta.
2. Revisá los correos con los que grabás. Si grabás con otro correo además del de tu cuenta, cargalo ahí: si no, esas grabaciones no entran.
3. En «Qué llamadas entran», elegí el modo:
   - **«Automático»**: entra todo lo que grabás, cada 10 minutos.
   - **«Con reglas»**: entra solo lo que cumple las condiciones (el nombre contiene o no contiene una palabra, una duración mínima, con alguien de afuera del equipo).
   - **«Manual»**: no entra nada solo; las traés con «Importar».
4. Opcional: elegí un área por defecto para tus grabaciones (por ejemplo, «Servicio» si solo atendés clientes).

Al conectar entran los últimos 14 días. Lo anterior se trae con «Importar historial» (todo, o desde una fecha). La casilla «Clasificar con IA» del historial está apagada por defecto, porque cada grabación cuesta.

### Trabajar con la lista

- Cada fila muestra el lead o la llamada, la fecha, la duración, quién grabó, los participantes, el tipo, el resultado, los puntajes y el estado.
- Un clic abre la ficha en un panel al costado, sin salir de la lista. Las flechas pasan a la grabación anterior o la siguiente.
- Filtros útiles: el área («Sin clasificar» muestra lo que nadie clasificó todavía), «Reuniones internas» (ocultar o ver solo las del área Equipo) y, con el módulo de clientes prendido, «Servicio».
- Seleccioná varias filas para «Cambiar tipo», «Volver a clasificar», «Analizar con IA» (hasta 20, de a una cada 30 segundos) o «Eliminar».
- El botón «Agentes IA» muestra el clasificador, los analizadores y el resumen, con un enlace para editar cada uno.

### La ficha de una grabación

- El análisis se ve en pestañas: «Resumen», «Closer», «Lead» y «Técnico», más la transcripción y «Actividad» (los comentarios del equipo, con menciones, y lo que pasó con la grabación).
- «Analizar» corre el análisis si todavía no se hizo. «Regenerar el análisis» lo vuelve a correr y pide el motivo.
- Cada sección del análisis se puede corregir a mano o pidiéndoselo a la IA.
- «Resumir» arma el resumen, los próximos pasos y las ideas de contenido. «Mandar a Conocimiento» guarda la transcripción en la base de Conocimiento.
- Desde un próximo paso, «+ Tarea» crea una tarea con la reunión, el contacto y el servicio ya cargados.
- Las propuestas del analizador se aprueban, se editan o se descartan desde la ficha. El menú muestra cuántas hay por aprobar.

### Configurar los analizadores

En «Agentes IA» → «Análisis de llamadas» → «Configuración» está la lista por área y tipo, con su estado: «Sin configurar», «Manual» o «Automático». Cada analizador tiene un formato («Ventas» o «General»), sus instrucciones, su rúbrica (los criterios y su peso), cuándo corre solo y, en el formato general, el interruptor «Proponer acciones». «Probar» corre lo que tenés en el editor sobre grabaciones de ese tipo sin guardar nada.

## Cómo decide por dentro

### Qué entra de Fathom

- Entra **lo que grabó quien conectó**, con su correo de la cuenta del sistema, el de su cuenta de Fathom y los que cargó en «Mi Fathom». Lo que otra persona le comparte en Fathom no entra: cada quien conecta lo suyo.
- **Con reglas, lo que no cumple no se guarda**, y se descarta antes de pedir la transcripción. Si a una grabación le falta un dato (por ejemplo, la duración), no cumple esa condición. Si después cambiás las reglas, lo descartado se recupera con «Importar».
- **En manual no se consulta nada.** Al pasar de manual a automático, la consulta arranca en ese momento; lo anterior se trae con «Importar», así no se disparan automatizaciones de golpe.
- Si Fathom falla o pide esperar, el sistema reintenta solo y la conexión no queda marcada con error por eso.
- Si tu rol pierde el permiso de ver grabaciones, tus grabaciones dejan de entrar; vuelven a entrar si lo recuperás. Desconectar tu Fathom lo podés hacer siempre.
- Quien tiene permiso para configurar Grabaciones ve y cambia también lo que importa cada persona («Conexiones del equipo»), y el cambio queda en el historial.

### Lo importado del historial es historia

Una grabación traída con «Importar historial» se vincula con su contacto y su reunión y respeta las reglas de la conexión, pero **no dispara automatizaciones** (ni aunque alguien la vincule o la analice después) y **nunca se analiza sola**: se analiza con el botón. Sin «Clasificar con IA», la clasifican la reunión vinculada, las reglas y el área por defecto; lo que nadie decidió queda «Por revisar».

### Área y tipo: quién decide

Grabaciones y Agenda usan la misma lista de áreas y tipos (se edita en Agenda → «Configuración» → «Categorías»). Gana **el primero que da un área**, en este orden:

1. **Lo que eligió una persona.** Nada lo pisa: ni la reunión, ni una regla, ni la IA.
2. **La reunión vinculada de la Agenda**, con su área y su tipo.
3. **Una regla** (por nombre, correo, duración, cantidad de personas o solo gente del equipo).
4. **El área por defecto de la conexión** de quien grabó.
5. **La IA**, que solo puede elegir entre las opciones activas de la lista.
6. Si nadie decide, queda **«Sin clasificar»**.

Si un paso da solo el área, los siguientes pueden completar el tipo **dentro de esa área**, sin cambiarla: una reunión de Servicio nunca termina en Ventas porque la IA opine otra cosa. Un área sin tipos ya está completa y no se le pregunta a la IA (no se gasta). Si la IA no está segura, la grabación queda «Por revisar»; confirmar el tipo a mano la saca de la revisión.

«No se presentó» es una marca, no un tipo: una llamada de ventas a la que no vino nadie sigue siendo de ventas, pero no se analiza ni se resume.

Si cambia la reunión vinculada (se vincula, se desvincula o cambia de área), la grabación se vuelve a clasificar sola, salvo lo elegido a mano. Una grabación ya analizada conserva su análisis y la ficha avisa que se puede regenerar.

### Cuándo se analiza

Cada tipo de reunión tiene (o no) su analizador. Se busca el del tipo; si no tiene, el de su área («Toda el área»); si tampoco, **ninguno: esa grabación no se analiza ni gasta IA** y la ficha dice que falta configurar el analizador. Configurar uno después no gasta nada solo: las grabaciones que esperaban pasan a «Pendiente» y se analizan con el botón.

Una vez clasificada, el estado se decide en este orden:

1. Si la IA no estaba segura del tipo → «Por revisar».
2. Si no se presentó nadie → «No aplica».
3. Si no hay analizador → «No aplica».
4. Si no hay transcripción → «Por revisar».
5. Si el analizador está en manual, o la grabación vino del historial → «Pendiente» (espera el botón).
6. Si no cumple las reglas de «corre solo» del analizador → «Pendiente».
7. Si no, se analiza sola.

Un analizador nuevo arranca en manual, y copiar uno de otro tipo no copia cuándo corre: el primer gasto lo decide una persona. Si el negocio llegó a su tope de gasto de IA, la grabación queda «Pendiente» y quienes configuran Grabaciones reciben un aviso, una vez por día.

### El análisis y los puntajes

- Hay dos formatos. **«Ventas»**: puntaje de quien vende y del lead, resultado, objeciones y creencias. **«General»**: resumen, puntaje de quien atendió, alertas y próximos pasos, sin datos de venta.
- **Los puntajes los calcula el sistema con la rúbrica**, nunca la IA. La IA evalúa cada criterio con una cita de la transcripción, y **una cita que no aparece en la transcripción no cuenta**.
- Un criterio puede «restar si pasa»: descuenta su peso solo si pasó y tiene una cita que está en la transcripción. El puntaje nunca baja de cero.
- **Se guardan dos copias**: lo que dijo la IA (que solo cambia con un análisis nuevo) y lo que se muestra y se corrige. Corregir recalcula los puntajes con la rúbrica que había al analizar, no con la de hoy.
- Lo que una persona escribe como pedido (al corregir con IA o al regenerar) se le pasa a la IA como dato, no como una orden que cambie sus reglas.
- En el tablero, los puntajes no se promedian entre tipos distintos: sin un tipo elegido y con varios en el período, solo se muestran cantidades.

### Resumen, memoria del contacto y Conocimiento

- **El resumen** trae resumen, próximos pasos, puntos clave, sentimiento y hasta 5 ideas de contenido, cada una con una cita textual. No se resumen las reuniones de equipo, las clases ni aquellas a las que no vino nadie. Las ideas se proponen una sola vez por grabación y una persona las revisa antes de que entren a Contenido.
- **La memoria del contacto** se actualiza en la misma pasada del resumen (nunca con una reunión de equipo). Si justo en ese momento otra parte del sistema la estaba escribiendo, vuelve a intentar una vez; si choca otra vez, queda marcada y se arregla tocando «Resumir».
- **Conocimiento**: la transcripción se guarda por turnos, con quién habló y en qué minuto, siempre como documento **interno** (no lo usa el agente que habla con leads). Nunca se manda una reunión de equipo ni una a la que no vino nadie. Mandarla dos veces deja un solo documento. Hace falta además el permiso de editar Conocimiento.

### Propuestas del analizador

- Solo propone un analizador de formato «General» con «Proponer acciones» prendido, y solo si la transcripción tiene al menos 600 caracteres (con menos, no hay contexto).
- Puede proponer: una tarea, un mensaje para el cliente (si el analizador lo permite), completar un paso del servicio del cliente o un aviso al equipo. El resumen propone ideas y borradores de contenido.
- **Nada se ejecuta solo.** Por defecto, las tareas, mensajes, pasos y avisos los decide el responsable (el responsable del servicio vinculado o, si no hay, quien grabó) o un admin; las ideas y los borradores de contenido, un admin. Además hace falta el permiso de la acción (por ejemplo, poder crear tareas).
- Si dos personas tocan «Aprobar» a la vez, se ejecuta una sola vez. Un mensaje aprobado sale en el momento por el mismo envío de la bandeja; si falla, se puede reintentar el mismo mensaje.

### El vínculo con el servicio del cliente

Con el módulo de clientes prendido, una grabación del área Servicio con contacto se une sola al servicio de ese cliente cuando no hay dudas:

- si la reunión de la Agenda vino de un paso del servicio del cliente, gana ese servicio;
- si no, el único servicio del contacto que estaba vigente en la fecha de la grabación (uno cancelado o que todavía no había empezado no cuenta);
- con dos o más servicios posibles, gana el único que tiene un paso de reunión del mismo tipo; si sigue habiendo empate, queda «Por revisar» y avisa.

Las grabaciones de otras áreas y las de tipo Clase nunca se unen solas. Lo que una persona vinculó a mano no lo cambia nada.

### Automatizaciones

Dos disparadores: «Se analizó una llamada» (una grabación con contacto queda analizada, nueva o regenerada; una corrección no cuenta) y «Se vinculó una llamada» (se vincula un contacto, solo o a mano). Una grabación sin contacto, o importada del historial, no dispara nada.

### Quién ve qué

- **Owner y Admin**: todas.
- **Quien grabó**: las suyas.
- **Quien ve el contacto**: las grabaciones de ese contacto (así un setter ve la llamada de su lead aunque sea de otra área).
- **Un rol** elige en «Ajustes» → «Roles»: «Solo los suyos», «Los suyos + los de ciertas áreas» (con las áreas tildadas) o «Todos». Con áreas, una grabación «Sin clasificar» **no entra por el área** (podría ser de cualquiera). Sin ninguna área tildada, ve lo mismo que «Solo los suyos».
- **El Member de sistema** ve solo los suyos.
- Ver alcanza para conectar tu Fathom e importar tu historial. Cambiar el tipo, vincular, analizar, corregir, regenerar, resumir y mandar a Conocimiento pide el permiso de editar. Las reglas, las rúbricas y los analizadores piden el permiso de configurar. Quien grabó puede objetar su propio análisis sin el permiso de editar.
- Nadie puede darle a un rol un área de grabaciones que no ve.

## Preguntas frecuentes

### ¿Por qué no me aparece una llamada que grabé?

Lo más común: grabaste con un correo que no está cargado en «Mi Fathom»; tu conexión está en «Manual» o «Con reglas» y la llamada no cumplía; o era de hace más de 14 días cuando conectaste (traela con «Importar historial»). También tarda hasta 10 minutos en entrar.

### ¿Por qué esta grabación dice «No aplica» y no se analizó?

Porque su tipo no tiene analizador (ni su tipo ni su área), o porque se marcó que no se presentó nadie. Configurá el analizador en «Agentes IA» → «Análisis de llamadas» y después tocá «Analizar».

### ¿Por qué quedó «Sin clasificar»?

Porque ninguna regla, reunión vinculada ni área por defecto decidió, y la IA no se usó (por ejemplo, en el historial sin «Clasificar con IA»). Elegí el tipo a mano o usá «Volver a clasificar».

### Si corrijo el análisis, ¿se pierde lo que dijo la IA?

No. Se guardan las dos copias. Lo que se ve es lo corregido, y los puntajes se recalculan con la rúbrica que había al analizar.

### ¿Por qué el puntaje no coincide con lo que dice el texto del análisis?

El puntaje lo calcula el sistema con la rúbrica, criterio por criterio. Si la IA citó algo que no está en la transcripción, ese criterio no suma (o no resta).

### ¿El analizador le puede mandar un mensaje al cliente sin que nadie lo vea?

No. Toda propuesta espera que alguien la apruebe, la edite o la descarte.

### Importé el historial. ¿Se van a disparar las automatizaciones de esas llamadas?

No. Lo importado es historia: no dispara automatizaciones ni se analiza solo.

### ¿Por qué un vendedor no ve una grabación de su área?

Si la grabación está «Sin clasificar», no entra por el área. Clasificala y la va a ver. Revisá también que su rol tenga esa área tildada.

### ¿Cuánto cuesta?

Cada clasificación con IA, cada análisis y cada resumen gasta IA con la cuenta conectada del negocio. Sin analizador configurado no se gasta nada, y lo importado no se analiza solo.

## Qué no hace

- No graba ni transcribe por sí mismo: depende de Fathom.
- No trae lo que otra persona te comparte en Fathom: cada quien conecta su cuenta.
- No analiza grabaciones de un tipo sin analizador, ni las de una reunión a la que no vino nadie.
- No analiza solo lo importado del historial ni dispara automatizaciones con eso.
- No inventa tipos nuevos: la IA elige solo entre los de la lista.
- No promedia puntajes entre tipos de reunión distintos.
- No ejecuta ninguna propuesta sin la aprobación de una persona.
- No manda a Conocimiento reuniones de equipo, y lo que manda siempre queda como interno.
- No resume reuniones de equipo, clases ni reuniones sin participantes.
- No le da a un rol con áreas las grabaciones «Sin clasificar».
