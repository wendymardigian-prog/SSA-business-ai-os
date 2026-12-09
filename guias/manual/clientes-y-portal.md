---
titulo: Clientes y portal
resumen: Cómo nace y avanza el servicio de cada cliente después de la venta (camino, semáforo, responsables, reuniones) y cómo se configura desde el panel el portal del cliente (programa, evaluaciones, calendario, comunidad, tutor y puntos).
pantallas:
  - /dashboard/clientes
  - /dashboard/portal
modulo_plantilla: servicios
cubre:
  - lib/services/light.cases.json
  - lib/services/auto-creation.cases.json
  - lib/services/lock.cases.json
  - lib/services/owner-pick.cases.json
  - lib/program/unlock.cases.json
huella: 33b6b1b5bc52ce4c
---
# Clientes y portal

Ventas registra lo que se vendió. Clientes sigue lo que pasa después: cada venta puede abrir un servicio, que es lo que el cliente compró (un programa, una mentoría, un acompañamiento), con su camino de fases y pasos, su responsable en el equipo, su semáforo y sus accesos al portal. El portal es el espacio donde el cliente ve sus clases, entrega actividades, rinde evaluaciones, entra a las clases en vivo, participa de la comunidad y le pregunta a su tutor con IA. Todo lo del portal se configura y se sigue desde el panel, en «Portal».

Es un módulo que se prende por negocio y nace apagado. Lo prende quien administra la instalación (no hay un botón en la app). Apagado, el menú no muestra «Clientes» ni «Portal» y Productos, Ventas, las fichas y las automatizaciones se ven como siempre.

## Para qué sirve

- Que cada venta abra sola su servicio, con su responsable y su camino, sin cargar nada a mano.
- Saber de un vistazo qué cliente está bien (verde), cuál se está demorando (amarillo) y cuál necesita atención (rojo).
- Ordenar el trabajo del equipo: pasos con plazo, pasos que se completan solos, tareas, comentarios con menciones y reuniones unidas a su servicio.
- Darle al cliente un portal con exactamente lo que compró y abrirle cada parte en el momento justo.

## Cómo se usa

### Configurar el servicio de una variante

En «Ajustes» → «Productos», abrí la variante y su sección de servicio:

1. Elegí si la variante crea un servicio nuevo, extiende uno que el cliente ya tiene, o no crea nada.
2. Cuándo se crea: con cualquier pago, con un pago que no sea solo la reserva, al cobrar un porcentaje del total o al cobrar un monto.
3. Si nace «Por confirmar» (alguien del equipo lo confirma) o activo, y cuándo empieza: la fecha del pago, la de la venta o a mano.
4. El responsable: una persona fija, un reparto equitativo, por condiciones o el responsable del servicio anterior, con una persona de respaldo.
5. Qué pasa si el cliente vuelve a comprar: un servicio nuevo enlazado, extender el que tiene o preguntar.
6. El camino del cliente: fases y pasos. Cada paso tiene un tipo (formulario, encuesta, contrato, actividad, evaluación, reunión, clase o módulo del programa, certificado, sección del portal, tarea del equipo, tarea del cliente o casilla), un plazo opcional, si lo ve el cliente y si muestra un botón en el portal.
7. El portal: qué secciones abre la variante y cuándo.
8. En «Reparto de clientes» se pone el tope de servicios que puede tener a cargo cada persona.

### Clientes

«Clientes» tiene dos vistas, «Tabla» y «Tablero», y la pestaña «Servicios» con cada servicio por separado. Se filtra por semáforo, fase, producto y responsable, y se guardan vistas. «+ Servicio» crea uno a mano (si el contacto no existe, se puede crear ahí mismo) e «Importar servicios» los carga desde un archivo CSV.

### La ficha del cliente y la del servicio

Tocá un cliente o un servicio y se abre su ficha encima de la lista. En la del servicio están el «Camino del cliente» (tildar pasos, ver plazos, evidencia y tareas), los «Accesos al portal» («Qué tiene abierto y hasta cuándo»), las reuniones, el avance en el programa, las cifras, los comentarios y el historial. Desde «Más acciones del servicio»: «Pausar» y «Reanudar», «Extender», «Editar fechas y plazo», «Completar el servicio», «Cancelar el servicio», cambiar el responsable o de fase, «Agendar llamada», «Invitar al portal» y «Ver como estudiante».

### Comentarios con menciones

En la ficha se dejan comentarios internos (no los ve el cliente). Escribí @ y el nombre para mencionar a alguien del equipo: le llega un aviso. Un comentario puede llevar hasta 5 archivos (imágenes, PDF u Office) de hasta 25 MB cada uno.

### Portal

«Portal» tiene «Programas» (una tarjeta por programa, con números de los últimos 7 o 30 días) y «Por revisar» (entregas y comentarios que esperan respuesta). Al abrir un programa aparecen sus pestañas: «Contenido» (módulos y clases), «Calendario» (clases en vivo y asistencia), «Comunidad», «Asistente IA» (el tutor), «Puntos» y «Afiliados». El engranaje abre los ajustes del programa (secciones y términos) y, en la pantalla principal, los «Ajustes del portal» (dirección, remitente y email de invitación).

### Invitar a un cliente

En la ficha, «Invitar al portal» le manda un email con un link que vence en 7 días. Se puede reenviar una vez por minuto y hasta cinco veces por día. «Ver como estudiante» abre su portal en solo lectura durante 30 minutos.

## Cómo decide por dentro

### Cuándo nace un servicio

Cada vez que se cobra un pago, el sistema mira la regla de la variante:

- «Cualquier pago»: con al menos un cobro que no sea reembolso.
- «Que no sea solo la reserva»: una reserva sola no alcanza; hace falta un cobro de saldo o de cuota.
- «Un porcentaje»: lo cobrado neto (descontando reembolsos) tiene que llegar a ese porcentaje del total. Con 40 % pedido y 50 % cobrado, se crea.
- «Un monto»: lo cobrado neto tiene que llegar a ese monto; un reembolso lo baja.

Dos pagos a la vez crean un solo servicio, y una venta tiene un solo servicio. Un producto sin configurar se vende igual que siempre. Crear uno a mano fuera de la regla exige motivo y su permiso.

Si el cliente ya tenía un servicio del mismo producto: si terminó hace más de 60 días, es una recuperación (un servicio nuevo); si sigue corriendo y la regla es enlazar, el nuevo empieza el día siguiente al fin del anterior; si la regla es extender o preguntar, hace eso. Un servicio cancelado o por confirmar no cuenta.

### El camino

El camino de la variante se copia al servicio cuando nace: cambiar la plantilla después no toca los servicios que ya existen. Un paso se completa a mano (tildándolo), solo (un formulario enviado, un contrato firmado, una reunión agendada o a la que asistió, una tarea del equipo cerrada, una evaluación aprobada, una clase o un módulo vistos, un certificado emitido) o con una automatización.

- El plazo de un paso se cuenta en días desde la creación del servicio, su inicio, el inicio de la fase o desde que se completó otro paso. Si el ancla todavía no ocurrió, el paso no tiene fecha.
- La fase avanza sola cuando se completan todos sus pasos obligatorios, o todos los pasos si así se configuró, o nunca si es manual.
- Un paso de una fase ya cerrada se puede tildar a mano, pero no destildar.
- Pasos que se repiten: un paso puede repetirse cada día, cada semana o cada N semanas (en los días elegidos), cada mes o cada N días, hasta el fin de la fase, del servicio o una cantidad de vueltas cumplidas. Cada vuelta es un paso propio.

### Pasos bloqueados, evidencia y checklist

- «Se puede completar desde»: un paso puede quedar bloqueado hasta N días después de la creación, del inicio del servicio o del inicio de la fase, o hasta que se complete un paso anterior. Ejemplo: tres días desde el inicio de la fase, con la fase empezada el día 10, el paso se puede completar desde el día 13. Si la fase o el servicio no empezaron, queda bloqueado sin fecha. Mientras está bloqueado, el equipo no lo puede tildar y el sistema dice desde cuándo se puede. Lo que hace el cliente (un formulario, una reunión, una clase) lo completa igual.
- «Pide evidencia» (en tareas y casillas): una captura o un PDF de hasta 10 MB, un link seguro o una nota. Sin la evidencia, el paso no se completa.
- El checklist (hasta 20 puntos) viaja a la tarea del paso y no impide completarlo.

### El semáforo

Se calcula con cuatro fuentes y gana la peor:

1. Los días que lleva el servicio en la fase actual, contra los días de amarillo y de rojo de esa fase.
2. Los pagos vencidos de la venta: amarillo apenas hay uno; rojo si el más viejo tiene más días que el límite de la variante (15 por defecto).
3. Las entregas atrasadas de la fase, si están contadas.
4. Los pasos vencidos con su propia regla de color.

Si dos fuentes dan el mismo color, la razón que se muestra es la de la fase. Un servicio pausado, por confirmar, terminado, cancelado o sin empezar está en gris. El semáforo se recalcula con cada cambio y todos los días.

### El responsable

- Persona fija: esa, si sigue en el equipo.
- Reparto equitativo: la persona del reparto con menos servicios activos de ese producto; si empatan, la que hace más tiempo no recibe uno.
- Por condiciones: la persona de la primera condición que se cumple; si no, el reparto.
- Responsable anterior: el del servicio anterior del cliente.
- Si nadie sirve, va a la persona de respaldo.
- Topes de cartera: el reparto y las condiciones saltean a quien llegó a su tope (servicios activos, pausados o por confirmar de todos los productos). Si todos llegaron, va al respaldo y se avisa. Una persona fija no se frena por su tope, y asignar a mano tampoco: solo dice «Supera su tope».

### Pausar, extender y terminar

- Solo se pausa un servicio activo, con motivo. Por defecto se suspenden sus accesos al portal (se devuelven al reanudar). Se puede poner una fecha para que se reanude solo.
- Al reanudar, las fechas se corren los días que estuvo en pausa, redondeado para arriba.
- Solo se extiende un servicio activo, pausado o completado, y la fecha nueva tiene que ser posterior a hoy. Extender uno completado lo vuelve a activar.
- Cancelar es definitivo. Al cancelar, terminar o renovar un servicio, sus tareas abiertas del camino se cierran con un comentario; los pasos no cambian. Pausar no cierra nada.

### Reuniones unidas al servicio

Una grabación de reunión se une sola a su servicio:

1. Lo vinculado a mano no lo cambia nada.
2. Si la reunión viene de la agenda de un paso de un servicio de ese contacto, se une a ese.
3. Si es de área «Servicio» y el contacto tiene un solo servicio que cubre esa fecha, se une a ese.
4. Con dos o más candidatos, gana el único que tiene un paso de reunión de ese tipo; si no hay uno solo, queda «Por revisar» y se avisa.
5. Una reunión de otra área (por ejemplo Ventas), sin área ni tipo, o de tipo «Clase» no se une sola.

### Los comentarios

Un comentario lo ve quien puede ver la ficha. Una mención a alguien que no puede ver la ficha se descarta sin avisar. Nunca se menciona a quien escribe, y hay un tope de 20 menciones por comentario.

### El portal: accesos y desbloqueo

- Cada servicio recibe los accesos de su variante: programa, calendario, reto, certificado, asistente IA, comunidad y afiliados. Cada sección se abre al empezar el servicio, al completar un paso o una fase, al terminar un módulo, al empezar el reto o después de unos días, y dura hasta una fecha o un hecho.
- Si la variante tiene corte por mora, un pago vencido hace más de N días suspende el portal, y se repone solo cuando se paga (si así está configurado). A mano se puede dar un acceso extra, extenderlo, quitarlo o darlo ahora, siempre con motivo.
- Una clase o un módulo, para una persona: si está archivado o inactivo no se ve; si no está incluido en su variante no se ve; si está bloqueado se ve con candado, como «Próximamente» o no se ve; si no, está abierto. Un paso del camino o una automatización lo pueden abrir antes.
- Desde la ficha del servicio, cada módulo se puede «Abrir ya», cerrar, «Programar…» con una regla propia o volver a la regla del programa, solo para ese cliente. Cerrarlo así le gana a todo lo demás.

### Evaluaciones, calendario, comunidad, tutor y puntos

- Evaluaciones y actividades: la nota la calcula el sistema y las respuestas correctas nunca se muestran. Las entregas se revisan en «Por revisar».
- Calendario: las clases en vivo se calculan en la zona de la sesión. Una clase está en «Próximas» hasta que termina. La asistencia se mide sobre una base (todos con acceso, una fase o una variante); quien asiste fuera de la base queda anotado sin sumar ni restar. Cuando un alumno pide desde el portal que le marquen la asistencia de una clase que ya pasó, el pedido aparece arriba de la asistencia de esa clase, con su mensaje si dejó uno, y se confirma (le marca la asistencia) o se rechaza ahí mismo o desde Notificaciones. Si al alumno se le marca la asistencia desde la lista, su pedido se cierra solo.
- Comunidad: posts y comentarios de un nivel, reacciones y reportes. Un post del equipo lleva título y, con «Avisar por correo» prendido, se manda un email a cada persona con acceso (una sola vez por persona; editar no vuelve a mandar). Lo borrado se oculta y se purga a los 30 días.
- Tutor: un asistente con IA por programa. Para cada cliente busca solo en las clases que tiene abiertas; nunca en evaluaciones ni en documentos internos. Tiene un límite de gasto por mes que se ve como créditos. Además usa los artículos de la Ayuda del portal para las preguntas de cómo se usa el portal (entrar, dónde está algo, cómo entregar): se traen solos todos los días desde la dirección del portal, o al tocar «Actualizar la ayuda» en «Asistente IA» › «Base de conocimiento», y cada uno se puede sacar de un tutor con «Lo usa el tutor». Cuando el tutor usa un artículo, la cita lleva al cliente a esa página de la Ayuda.
- Puntos: nacen apagados por programa. Prendidos, suman por ver clases, completar pasos y fases, entregar y aprobar actividades, asistir, publicar y comentar (con tope por día) y por referidos, con niveles y ranking.

### Disparadores

Hay disparadores de automatización para lo que pasa en un servicio (se creó, cambió de estado o de semáforo, se completó un paso, está por terminar, y más), incluidos «Días antes o después de…» (de la creación, el inicio, el fin, el inicio de una fase o un paso completado) y «Cada N días en una fase». Los relativos salen una vez por disparador, servicio y día; un servicio pausado no los emite, y no se recuperan días que ya pasaron. Todos se filtran por producto y variante.

### Si algo falla

Lo automático del módulo nunca hace fallar lo que lo origina: si no se puede crear un servicio o completar un paso, el cobro, la reunión o el formulario se guardan igual y la falla queda en el historial. La única excepción es a propósito: no se puede cerrar la tarea de un paso bloqueado o sin evidencia.

### Quién ve qué

- Owner y Admin ven y hacen todo.
- Un Member ve los servicios donde es responsable, o setter o vendedor del contacto; tilda los pasos a su cargo y puede «Ver como estudiante» a esos clientes. No crea, confirma, pausa ni cancela servicios.
- Cada acción (crear, confirmar, tildar, cambiar de fase, pausar, extender, completar, cancelar, cambiar responsable, accesos, configurar, y cada parte del portal) es un permiso separado que se puede dar en un rol personalizado.

## Preguntas frecuentes

**Cobré la reserva y no se creó el servicio. ¿Por qué?**
Probablemente la regla de la variante pide un pago que no sea solo la reserva, o un porcentaje o monto que todavía no se alcanzó.

**¿Por qué este cliente está en rojo?**
La ficha dice la razón: la fase se demora, hay un pago vencido hace más días que el límite, hay entregas atrasadas o un paso vencido.

**Cambié el camino de la variante. ¿Se actualizan los clientes actuales?**
No. El camino se copia al servicio cuando nace; los cambios valen para los servicios nuevos.

**No puedo tildar un paso. ¿Qué pasa?**
Puede estar bloqueado hasta una fecha o hasta que se complete otro paso, o pedir evidencia que todavía no se cargó.

**¿Por qué el servicio nuevo no fue a la persona que esperaba?**
Puede haber llegado a su tope de cartera, no estar más en el equipo o no cumplirse su condición. En ese caso va al siguiente del reparto o al respaldo.

**La grabación de una reunión no se unió al servicio. ¿Por qué?**
Puede tener otra área, ser de tipo «Clase», o el contacto tener más de un servicio posible: entonces queda «Por revisar» para que alguien la vincule.

**El cliente no ve un módulo. ¿Cómo se lo abro?**
Desde la ficha del servicio, en el avance del programa, el menú del módulo tiene «Abrir ya».

**El cliente dice que no le llegó la invitación.**
Reenviala desde la ficha (una vez por minuto, hasta cinco por día). El link vence a los 7 días.

**¿Pausar un servicio le corta el portal?**
Por defecto sí: los accesos quedan suspendidos (no quitados) hasta que se reanuda, salvo que al pausar elijas no cortarlos. El semáforo queda en gris y, al reanudar, las fechas se corren los días de pausa.

## Qué no hace

- No se prende desde la app: el módulo lo activa quien administra la instalación.
- No cambia los servicios existentes cuando se edita el camino de la variante.
- No une sola una reunión cuando hay dudas: la deja «Por revisar».
- No frena una asignación a mano por los topes de cartera.
- No recupera disparadores relativos de días que ya pasaron.
- No deja que el tutor responda con evaluaciones, documentos internos ni clases que el cliente todavía no tiene.
- No vuelve a mandar el email de un post de la comunidad al editarlo.
- No reactiva un servicio cancelado.
