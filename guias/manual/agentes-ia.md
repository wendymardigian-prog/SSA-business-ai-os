---
titulo: Agentes IA
resumen: El agente que responde a los leads, el copywriter, las tareas de IA del sistema, el asistente del equipo, Conocimiento, los topes de gasto y cómo aprende de lo que se rechaza.
pantallas:
  - /dashboard/agents
cubre:
  - lib/agent/availability.ts
  - lib/ai/spend.ts
  - lib/ai-tasks/limits.ts
  - lib/ai-learning/rule-due.cases.json
  - lib/ai-learning/reject-reasons.ts
huella: b49053e3a3180b33
---
# Agentes IA

En «Agentes IA» vive todo lo que usa inteligencia artificial en el negocio: los agentes (el que conversa con los leads, el copywriter de contenido y otros) y las tareas de IA que el sistema corre solo (resumir conversaciones, transcribir audios, describir imágenes, clasificar mensajes). Desde ahí se configuran, se ven sus corridas (cada vez que la IA trabajó) y lo que gastaron.

La IA usa las claves propias de cada negocio: cada negocio conecta su cuenta de Anthropic, OpenAI o Google y paga directamente a ese proveedor. Sin ninguna IA conectada, la pantalla solo invita a conectar la primera.

## Para qué sirve

- Que ningún lead quede sin respuesta: el agente de conversación contesta por Instagram, WhatsApp u otros canales, con las instrucciones y los límites del negocio.
- Trabajar con red de seguridad: el agente puede dejar borradores para que una persona los apruebe antes de que salgan.
- Ordenar el CRM sin trabajo manual: etiquetar, cambiar la temperatura o la calificación del lead, programar un seguimiento, asignar la conversación.
- Escribir el guion y los captions de las piezas de contenido (el copywriter).
- Resumir cada conversación al cerrarla, para que el próximo que la atienda sepa todo.
- Controlar cuánto se gasta en IA, con topes diarios y mensuales.
- Responder con información del negocio cargada en Conocimiento.

## Cómo se usa

### Conectar la IA

En «Ajustes» → «Integraciones», conectá al menos un proveedor de IA de texto (Anthropic, OpenAI o Google) con tu clave. El sistema prueba la clave antes de guardarla. Al conectar la primera, los agentes nacen configurados: el agente de chat se crea apagado, sin canales y con unas instrucciones de base, y el copywriter recibe sus instrucciones iniciales. Nada se prende solo.

### La pantalla

En el menú, «Agentes IA». Arriba están los agentes y debajo las tareas de IA. También están «Corridas» (todas las llamadas a la IA del negocio), «Aprobaciones», «Calidad de la IA» y la tarjeta «Topes y avisos». El botón «Conocimiento» de arriba abre la base de conocimiento (lo ve quien tiene «Ver la base de conocimiento»).

### El agente de conversación

Al abrirlo tiene estas pestañas:

- **Configuración**: «Identidad», el «System prompt» (las instrucciones, con historial de versiones; hasta 32.000 caracteres), «Modelo», «Tiempos de respuesta», «Formato de salida», «Guardarraíles», «Cierre de la conversación y memoria» y «Aprobación y aprendizaje».
- **Herramientas**: qué puede hacer además de contestar, cada una con su interruptor y sus límites.
- **Conocimiento**: si puede buscar en la base de conocimiento y qué carpetas o etiquetas lee.
- **Canales**: en qué canales atiende y, por cada uno, si «Envía directo» o «Deja borradores para aprobar», más las «Reglas de respuesta».
- **Runs**: cada turno del agente, con sus pasos, lo que leyó de Conocimiento, el error si hubo, los tokens y el costo.
- **Acciones**: todo lo que hizo en el CRM, con el antes y el después, y el botón para revertirlo.
- **Costos**: el gasto del período, por fuente, agente y modelo.
- **Etiquetas**: qué etiquetas apagan el agente o asignan la conversación a una persona.

Para que empiece a responder: elegí proveedor y modelo, escribí las instrucciones, prendé el agente y prendé los canales que tiene que atender. En cada conversación de la bandeja podés además forzarlo prendido o apagado; por defecto hereda lo del canal.

### Borradores y «Sugerir respuesta»

En un canal en modo borrador, el agente escribe la respuesta pero no la manda: queda arriba del campo de escritura de la conversación y en «Borradores», donde una persona elige enviar, editar y enviar, regenerar o descartar. Desde la bandeja también podés tocar «Sugerir respuesta» para que el agente redacte aunque el canal envíe directo: siempre deja un borrador, nunca manda solo.

### El copywriter de contenido

En «Agentes IA» → «Copywriter de contenido» se carga la voz de la marca, ejemplos de posts que funcionaron, frases prohibidas, el largo máximo del caption, qué etiquetas de Conocimiento puede leer y sus topes. Escribe el guion y los captions cuando lo pedís desde Contenido o, si prendés «producir el copy al aprobar una idea» (apagado por defecto), al aprobar una idea. No conversa, no publica y no cambia estados.

### Las tareas de IA

Cada tarea tiene las mismas cinco pestañas: «Cómo funciona», «Configuración», «Instrucciones», «Corridas» y «Costos». Son: «Clasificación de mensajes», «Resumen de conversación», «Clasificación al cierre», «Indexación de Conocimiento», «Transcripción de audio», «Descripción de imágenes», «Análisis de anuncios» y «Vincular anuncios». Algunas se prenden en la tarea; el resumen y la clasificación al cierre los decide cada agente; las de audio, imagen e indexación dependen de tener conectado el proveedor que corresponde; las de anuncios corren cuando alguien toca el botón en Anuncios. Las instrucciones editables tienen versiones; sin una versión activa, la tarea usa el texto del sistema.

<!-- @plantilla-desde(llamadas) -->
Con Grabaciones también están «Clasificación de llamadas», «Análisis de llamadas» y «Resumen de llamadas», y los analizadores de reuniones por área.
<!-- @plantilla-hasta(llamadas) -->

<!-- @plantilla-desde(servicios) -->
Con el módulo de Servicios aparece el «Tutor de programa», que responde a los estudiantes en el portal con lo que tienen abierto del programa.
<!-- @plantilla-hasta(servicios) -->

### Conocimiento

Desde «Conocimiento» subís documentos (PDF, Word, texto o Markdown, hasta 25 MB) o agregás un enlace a una página. Se ordenan en carpetas de un solo nivel, y una carpeta sirve para darle acceso a un agente. Un documento puede marcarse «Uso interno — no usar con leads». Para que se pueda buscar hay que tener conectado Voyage AI (el servicio que indexa); sin él, el documento queda pendiente y se indexa solo al conectarlo, o con «Indexar pendientes». «Reemplazar por una versión nueva» y «Volver a leer la página» actualizan lo que sabe el agente.

### Topes de gasto

En «Topes y avisos» ponés topes diarios y mensuales para todo el gasto de IA del negocio, con un aviso previo al llegar a un porcentaje. Cada agente tiene además sus propios topes y cada tarea de IA un «Tope mensual de gasto» en su configuración.

<!-- @plantilla-desde(disenador) -->
### El asistente del equipo

Es un chat para las personas del equipo, no para los leads. Se prende en «Agentes IA» → «Asistente del equipo» (nace apagado) y lo usa quien tiene el permiso «Usar el asistente». Se le pregunta en lenguaje común: «¿qué reuniones tengo mañana?», «¿de dónde vino este contacto?», «¿cómo funciona la atribución?». Consulta contactos, conversaciones, tareas, la agenda, Conocimiento, la atribución de un contacto y este manual del sistema (y dice de qué capítulo sale la respuesta). Solo ve lo que el rol de quien pregunta puede ver. Lo que escribe (crear una tarea, dejar una nota en un contacto) queda como propuesta que la persona aprueba o rechaza: nunca lo hace solo.
<!-- @plantilla-hasta(disenador) -->

## Cómo decide por dentro

### Si el agente puede responder

Un agente responde solo si está prendido, tiene proveedor y modelo, y ese proveedor está conectado. Si desconectás la IA, el agente no se apaga ni se borra: queda «Encendido, pero no responde», el sistema deja de agendarle turnos y Owner y Admin reciben un aviso. Al reconectar vuelve a funcionar como antes.

### Un solo respondedor

Cuando entra un mensaje, primero miran las automatizaciones: si una lo toma, el agente no contesta y lo deja anotado. Una automatización con «Respuesta por defecto» toma todos los mensajes, salvo que tenga marcado «Solo si el agente de IA está apagado». En cada conversación el agente sigue el canal, salvo que alguien lo fuerce prendido o apagado. Si una persona responde a mano o deriva la conversación, el agente queda apagado ahí hasta que alguien lo vuelva a prender desde la bandeja.

### Los tiempos

El agente espera a que el lead termine de escribir: cada mensaje nuevo reinicia una ventana de silencio (60 segundos por defecto), después agrega una pequeña demora y nunca espera más de un tope. Una ráfaga de mensajes se responde una sola vez. Lo que tiene más de unas horas se lee pero no se contesta.

### Los guardarraíles

Antes de llamar a la IA, el sistema revisa, en este orden: temas vedados, enojo, urgencia, el horario de atención (en la zona del negocio; fuera de horario puede no responder o mandar un aviso fijo), los turnos sin resolver y los topes de gasto. Los que derivan pasan la conversación a una persona. Si un mensaje no se puede interpretar todavía (una nota de voz sin transcribir, una imagen sin describir), espera un rato y, si no, deriva en vez de responder a ciegas. Después de generar, revisa el texto: links que no están en la lista permitida, palabras prohibidas, escasez inventada («quedan pocos cupos») y montos con signo de pesos o dólares que no están permitidos. En envío directo no sale nada si algo no pasa; en modo borrador el borrador queda marcado y no se puede aprobar sin editarlo. El lead nunca ve un error técnico.

### Las herramientas

Cada herramienta tiene sus límites: el agente solo pone etiquetas de una lista permitida y nunca una etiqueta que apague al agente; la temperatura y la calificación por defecto solo suben y no pisan lo que puso una persona; el seguimiento tiene un máximo de días; solo cambia el estado del setter, nunca el del vendedor. Siempre tiene «Derivar a una persona» y «No responder cuando no hace falta» (por ejemplo, ante un «gracias» que no pide nada; nunca si hay una pregunta, un audio o algo que prometimos). Toda acción queda en «Acciones» con el agente como autor y se puede revertir.

<!-- @plantilla-desde(tareas) -->
Con Tareas, el agente puede «Crear tarea» para una persona del equipo, con un máximo de tareas abiertas por conversación. Al derivar, puede además dejar una tarea si prendés esa opción en «Escalamiento» (apagada por defecto).
<!-- @plantilla-hasta(tareas) -->

### Borradores

Hay un solo borrador vivo por conversación. Si el lead vuelve a escribir antes de que alguien lo apruebe, ese borrador se reemplaza por uno nuevo. Si alguien responde a mano, el borrador se descarta. En Instagram, cuando pasan 24 horas desde el último mensaje del lead ya no se puede mandar y el borrador vence. Aprobar un borrador no apaga al agente: sale firmado por el agente y por quien lo aprobó. Con «Las acciones esperan aprobación» prendido (apagado por defecto), en modo borrador las acciones del agente quedan en «Aprobaciones» en vez de aplicarse; solo las puede aprobar quien podría hacer esa acción a mano.

### Cierre, resumen y memoria

Una conversación se cierra a mano o sola, tras un tiempo sin actividad, solo si el agente participó. Al cerrar, una sola llamada a la IA arma el resumen del contacto (integra lo nuevo y corrige lo que cambió) y, si está prendida, la clasificación al cierre (etiquetas, temperatura, seguimiento, con los mismos límites de las herramientas y los criterios que escribe el negocio). Si el lead no dijo nada que valga (nunca escribió, o solo «ok», «gracias»), no se gasta IA.

### Aprendizaje de los rechazos

Al rechazar una propuesta en «Aprobaciones» se elige un motivo de una lista cerrada: «Tono», «Dato incorrecto», «No corresponde a este cliente», «Demasiado largo», «Falta información» u «Otro (con nota)»; con «Otro» la nota es obligatoria. Al descartar un borrador el motivo es opcional, pero solo cuentan para aprender los descartes que lo tienen. Cuando un agente junta varios rechazos con el mismo motivo dentro de los últimos 30 días (3 por defecto, nunca menos de 2), el sistema propone una regla con un texto de base que la persona edita. Solo entra a las instrucciones si alguien la acepta, y queda en «Reglas aprendidas». Mientras haya una propuesta abierta de ese motivo no se propone otra, y aceptarla o descartarla vuelve a empezar la cuenta. Opcionalmente (apagado por defecto), el agente puede llevar como ejemplos los últimos borradores aprobados sin cambios y las correcciones más útiles. En «Calidad de la IA» se ve por semana cuánto se aprueba tal cual, cuánto se edita y por qué se rechaza.

### Topes de gasto

Los topes se revisan antes de cada llamada, en la zona horaria del negocio: después ya no protegen. Un tope diario frena hasta la medianoche y al día siguiente todo sigue solo. Un tope mensual apaga al agente y hay que volver a prenderlo a mano. Cada tope del agente puede elegir cortar o solo avisar; los del negocio cortan por defecto. Si el sistema no puede leer el gasto, corta del lado seguro. El tope mensual de una tarea avisa al 80 % (o el porcentaje del negocio) y al llegar frena esa tarea hasta el mes siguiente. Un tope vacío significa «Sin tope». El costo de cada corrida se congela con el precio del modelo vigente en ese momento.

### Conocimiento

El agente busca en Conocimiento solo si tiene esa herramienta prendida, y solo en lo que se le dio acceso. Un documento interno no lo usa nunca con leads y solo lo ven quienes pueden editar Conocimiento (Owner y Admin siempre). Si una búsqueda no encuentra nada, el agente decide qué hacer; no deriva solo por eso.

### Quién ve qué

Configurar agentes pide «Editar el agente». Ver los costos pide «Ver los costos de IA» y cambiar topes y precios, «Administrar topes y precios de IA». El rol Member de sistema entra a «Agentes IA» solo para ver «Runs» y «Acciones» de las conversaciones que le tocan, sin costos.

## Preguntas frecuentes

**El agente está prendido pero no contesta. ¿Por qué?**
Fijate el estado en su tarjeta. «Encendido, pero no responde» quiere decir que falta el modelo o que se desconectó la IA. Si dice «Encendido», revisá que el canal esté prendido en «Canales», que la conversación no esté forzada apagada, que ninguna automatización haya tomado el mensaje y el horario de atención. En «Runs» cada turno dice por qué no respondió.

**¿Cómo pruebo el agente sin riesgo?**
Poné el canal en «Deja borradores para aprobar». El agente escribe, pero nada sale hasta que alguien lo aprueba.

**¿El agente puede ofrecerle algo a un amigo o a un cliente?**
Para eso están las etiquetas con efecto (pestaña «Etiquetas») y las marcas «Conocido» y «Cliente» del contacto: apagan el agente en sus conversaciones.

**¿Puedo deshacer lo que hizo el agente?**
Sí. En «Acciones» cada acción tiene su botón de revertir. Un mensaje ya enviado no se puede deshacer.

**¿Cuánto estoy gastando?**
En «Costos» de cada agente y en la pestaña «Costos» de cada tarea. En «Topes y avisos» ponés límites para no pasarte.

**Subí un documento y el agente no lo usa.**
Revisá que esté indexado (hace falta Voyage AI conectado), que el agente tenga prendida la búsqueda en Conocimiento y acceso a esa carpeta, y que el documento no esté marcado de uso interno.

**Desconecté la IA. ¿Pierdo la configuración?**
No. Los agentes conservan todo. Al reconectar vuelven a funcionar.

<!-- @plantilla-desde(disenador) -->
**¿El asistente del equipo puede cambiar datos solo?**
No. Lo que quiera crear o cambiar queda propuesto y la persona lo aprueba o lo rechaza.
<!-- @plantilla-hasta(disenador) -->

## Qué no hace

- No usa una clave de IA compartida: cada negocio conecta y paga la suya.
- No contesta en una conversación que tomó una persona hasta que alguien lo vuelva a prender.
- No reemplaza a una persona en lo que derivó: una conversación derivada espera a alguien del equipo.
- No da precios ni inventa escasez si los guardarraíles están prendidos.
- No crea etiquetas nuevas ni pone etiquetas que lo apaguen.
- No agrega una regla aprendida a sus instrucciones sin que una persona la acepte.
- El copywriter no publica ni cambia el estado de una pieza.
- No sigue gastando cuando llegó a un tope que corta.
