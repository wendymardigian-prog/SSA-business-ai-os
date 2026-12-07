---
titulo: Agenda
resumen: Cómo funcionan los eventos y sus links públicos, los horarios, Google Calendar, agendar a mano, reagendar, cancelar, los estados y las automatizaciones de cada reunión.
pantallas:
  - /dashboard/agenda
cubre:
  - lib/scheduling/booking-status.ts
  - lib/scheduling/meet-availability.ts
  - lib/scheduling/host-change.ts
  - lib/scheduling/automation/triggers.ts
  - lib/google-calendar/inbound.ts
huella: 39727d25e35597cf
---
# Agenda

La Agenda es donde viven todas las reuniones del negocio. Un lead entra por un link público, elige un horario que existe de verdad y la reunión queda guardada en el sistema y, si quien atiende conectó su cuenta, también en su Google Calendar. El equipo también puede agendar a mano, en un solo paso.

Alrededor de eso hay tres cosas: quién puede recibir reuniones y con qué horarios, qué pasa cuando alguien cambia la fecha o cancela, y qué mensajes salen solos antes y después de cada reunión.

## Para qué sirve

- **Recibir reuniones sin ida y vuelta de mensajes.** Cada «evento» (por ejemplo, «Llamada de diagnóstico de 30 minutos») tiene su link público. La persona ve los horarios libres en su propia zona horaria, completa sus datos y listo.
- **No pisar compromisos.** Los horarios que se ofrecen tienen en cuenta el horario de atención de quien atiende, sus otras reuniones del sistema y lo que tiene ocupado en su Google Calendar.
- **Tener todas las reuniones en un lugar**, en «Lista», «Kanban» o «Calendario», con su estado (agendada, confirmada, no se presentó, venta, cancelada y otros) y de dónde vino cada lead.
- **Automatizar los avisos**: confirmación, recordatorios, mensajes después de la reunión, avisos al equipo.
- **Repartir las reuniones entre el equipo** con un evento rotatorio: un solo link del negocio que le da cada reserva a una persona distinta, según las reglas que elijas.
- **Medir**: cada reunión guarda su atribución (de qué campaña, anuncio o publicación vino) y su «Último click».

## Cómo se usa

### Configurar la agenda

Desde la pantalla «Agenda», el engranaje abre la «Configuración», con estas secciones:

- **«Eventos»**: los tipos de reunión que ofrecés. «+ Nuevo evento» crea uno.
- **«Reuniones sin evento»**: los mensajes automáticos de las reuniones que se agendan a mano con título libre.
- **«Disponibilidad»**: tus horarios de atención. «+ Nuevo horario» arma otro (por ejemplo, uno solo para los martes).
- **«Calendarios de Google»**: «+ Conectar cuenta de Google», y qué calendarios se revisan para no pisar compromisos.
- **«Categorías»**: las áreas y los tipos de reunión.
- **«Ajustes»**: tu perfil de agenda (tu nombre, tu foto, el formato de hora) y, para Owner y Admin, opciones de todo el negocio.

### Crear y activar un evento

1. «Eventos» → «+ Nuevo evento».
2. El editor tiene siete secciones: «Detalles» (nombre, descripción, duración, link, ubicación, anfitrión; la descripción admite negrita, cursiva, listas y links, y así se ve en la página de reserva), «Disponibilidad y calendarios», «Formulario» (las preguntas que se le hacen a quien agenda), «Límites y buffers» (aviso mínimo, tiempo libre antes y después, máximo por día o por semana, hasta cuántos días adelante se puede agendar), «Si no se puede agendar», «Flujos» (los mensajes automáticos de ese evento) y «Compartir y embed».
3. El chequeo «Listo para activar» te dice qué falta. Cuando está todo, lo activás y el link empieza a ofrecer horarios.

### Crear un evento rotatorio

Un evento rotatorio es del negocio, no de una persona: reparte cada reserva entre varias personas del equipo. Lo crea quien tiene el permiso «Crear eventos rotatorios» (Owner y Admin lo tienen).

1. En «Eventos», tocá «Nuevo evento» y elegí «Rotatorio».
2. Si es el primero, elegí el usuario de agenda del negocio: va en el link («…/calendario/tu-negocio/ventas»). No puede ser igual al usuario de una persona. Después se cambia en «Ajustes» de la Agenda.
3. Elegí cómo se reparte y quiénes participan.
4. En el editor, la sección «Reparto» muestra a quién le tocaría una reserva hecha ahora, la lista de participantes (prioridad, topes propios, pausar o quitar) y las reglas.

Los rotatorios aparecen arriba de la lista, en «Del negocio». Quien participa pero no tiene el permiso ve el reparto sin poder cambiarlo.

### Compartir el link o ponerlo en tu web

En «Compartir y embed» copiás el link (del estilo https://app.tunegocio.com/calendario/tu-usuario/diagnostico) o el código para tu web, en tres formas: «Dentro de la página», «Popup al hacer clic» o «Botón flotante». Al pegar el link en WhatsApp o en una red se ve una tarjeta con el nombre del evento, quien atiende y una imagen con la marca del negocio. No hay nada que configurar: sale del logo, el nombre y el color de «Ajustes» → «General» → «Marca».

### Agendar a mano

El botón «Agendar» abre un solo cuadro, como en Google Calendar:

1. Un título escrito o un evento elegido de la lista (los activos arriba, los inactivos abajo).
2. El invitado: un contacto que ya existe o uno nuevo con nombre y email.
3. Día, hora, duración, ubicación y notas. Si elegiste un evento, el cuadro sugiere los próximos horarios libres de quien atiende; podés tocar uno o escribir otro.
4. Sin evento, elegís además quién atiende y el área (por defecto «Otros»).
5. En «Ubicación» podés escribir un texto libre (una dirección, un link de otra herramienta) o tocar «Google Meet», si aparece.

El cuadro te avisa qué le va a llegar al invitado: la invitación de Google, el email de confirmación o nada.

<!-- @plantilla-desde(servicios) -->
El mismo cuadro se abre desde las fichas de un cliente o de un servicio, con el botón «Agendar llamada»: el contacto ya viene elegido y el área es «Servicio».
<!-- @plantilla-hasta(servicios) -->

### Trabajar con las reuniones

- Arriba elegís la vista: «Lista», «Kanban» o «Calendario». Las pastillas «Próximas», «Sin resultado», «Con resultado» y «Canceladas» filtran rápido.
- En «Kanban», arrastrar una tarjeta a otra columna cambia su estado.
- En «Calendario», arrastrar una reunión la mueve de horario (siempre con confirmación) y arrastrar sobre un hueco vacío ofrece crear una reunión o un evento de Google.
- Un clic en una reunión abre su panel al costado. Ahí cambiás el estado, corregís la categoría, copiás el link para que el invitado reagende («Copiar link de reagendar»), copiás el Meet, liberás el espacio, reasignás el anfitrión y ves la atribución y el historial.

### Cambiar el anfitrión de un evento

En el editor del evento, «Detalles» → «Anfitrión». Esto cambia con quién se agendan las reuniones **nuevas**. Las que ya estaban agendadas se quedan con quien las tenía; cada una se puede reasignar desde su panel con «Reasignar el anfitrión».

## Cómo decide por dentro

### Los horarios salen de una sola regla

La página pública, los horarios sugeridos al agendar a mano y el agente de IA usan exactamente la misma regla para calcular los horarios libres. Así nunca uno ofrece un horario que los otros no muestran. Esa regla mira, en este orden de importancia:

- el horario de atención de quien atiende, en su zona horaria;
- sus otras reuniones activas del sistema y lo que tiene ocupado en sus calendarios de Google marcados para revisar conflictos;
- el aviso mínimo, el tiempo libre antes y después, los máximos por día y por semana y hasta cuántos días adelante se puede agendar.

Los horarios arrancan alineados: con un intervalo de 30 minutos, un hueco que empieza 10:45 ofrece 11:00, no 10:45.

Antes de guardar una reunión, el sistema vuelve a preguntarle a Google si el horario sigue libre, sin usar lo que tenía guardado. Y aunque dos personas toquen el mismo horario en el mismo segundo, la base de datos solo deja pasar una: quien atiende nunca queda con dos reuniones activas a la misma hora.

Al agendar a mano, el horario es libre: no se limita a los turnos del evento ni al aviso mínimo. Lo único que se sigue cuidando es que quien atiende no tenga otra reunión a esa hora; si pasa, el sistema avisa y no la crea.

### Cómo reparte un evento rotatorio

- Cada persona ofrece sus horarios con su propio horario de atención y su Google Calendar, y la reunión se crea en el calendario de quien la recibe.
- **«Por igual»**: nadie puede llevar más reuniones que la «ventaja máxima» (3 por defecto) sobre quien menos tiene, contando solo a quienes tienen horarios libres en la semana. Le toca a quien menos lleva; si empatan, a la prioridad más alta; si siguen empatados, a quien lleva más tiempo sin recibir una; y si no, al primero de la lista.
- **«Por prioridad»**: siempre le toca a la persona de mayor prioridad (1 es la más alta) que esté libre en ese horario, sin tope.
- Las reuniones se cuentan en el día en que se agendaron, dentro del período que elijas (semana, 7 días, mes o 30 días). Las canceladas no cuentan.
- Quien se suma o vuelve de una pausa arranca con el número de quien menos tiene, así no se lleva todas las reservas siguientes.
- Los topes por día y por semana son por persona; cada una puede tener los suyos.
- Si el contacto ya tiene vendedor (o setter, según elijas) y participa, la reunión puede ir a esa persona si está libre, o mostrar solo sus horarios.
- Cuando el lead reagenda, la reunión sigue con la misma persona; si esa persona no tiene horarios en la semana, se reparte de nuevo. También se puede elegir que siempre se vuelva a repartir.
- Cada reunión guarda por qué le tocó a esa persona: se ve en el panel de la reunión y en la columna «Por qué le tocó» de la lista.
- Al agendar a mano un evento rotatorio, podés dejar que decida el reparto o elegir quién atiende.
- Si dos personas reservan el mismo horario a la vez, cada una queda con alguien distinto; cuando ya no queda nadie libre, la siguiente ve los horarios que quedan.

### Tres zonas horarias

- **La de quien atiende** define su disponibilidad. Es «hora de pared»: «martes de 9 a 17» sigue siendo de 9 a 17 cuando cambia el horario de verano.
- **La del invitado**: la página pública toma la de su navegador. Los emails que recibe salen en su zona.
- **La de quien mira la Agenda**: cada persona del equipo ve todo en la zona de su perfil («Mi cuenta»). Cambiarla (por ejemplo, de viaje) no mueve su disponibilidad.

Al agendar a mano, el día y la hora se escriben en tu zona, y la «Zona del invitado» es en la que le llegan los emails. Arranca con la que tiene guardada el contacto, si no la que se deduce de su teléfono, si no la tuya. Si elegís otra a propósito, queda guardada en el contacto. El agente de IA hace lo mismo: deduce la zona del teléfono y, si solo sabe la del negocio, pregunta antes de proponer horarios.

### Google Calendar

- **La conexión es por persona.** Cada quien conecta su propia cuenta; nadie puede conectar, desconectar ni cambiar los calendarios de la cuenta de otra persona (Google exige que inicie sesión cada uno).
- **Un evento puede funcionar «Solo en el sistema»**, sin calendario: ofrece horarios según el horario de atención y las reuniones del sistema, pero no crea el evento en Google ni mira sus compromisos. Lo único que exige calendario es Google Meet, porque el link lo crea Google.
- **Al conectar Google por primera vez**, los eventos que no tenían calendario pasan a usar el de tu perfil y te llega un aviso. Al desconectar una cuenta, los eventos que la usaban vuelven a «Solo en el sistema».
- **Una conexión rota corta los horarios.** Si Google dejó de aceptar la conexión, ese evento no ofrece horarios hasta reconectar: prometió mirar tu calendario y no puede. El aviso le llega a la persona dueña de la cuenta.
- **El botón «Google Meet» aparece solo si quien atiende puede crearlo**: tiene un calendario de Google donde escribir y su cuenta conectada con permiso para crear eventos. Si no, el cuadro lo dice y queda la ubicación de texto. El servidor lo vuelve a comprobar al guardar.
- **La confirmación espera el link de Meet** hasta 3 minutos. Si Google tarda más, el email sale igual, con la ubicación «A confirmar».
- **De ida y vuelta.** Si quien atiende mueve o borra en su Google Calendar una reunión del sistema, acá se reagenda o se cancela. Solo para reuniones que terminaron hace menos de 24 horas; se ignoran los cambios a eventos de todo el día o de más de 8 horas, y si el sistema tiene un cambio propio pendiente de mandar a Google, gana el del sistema.
- **La Agenda muestra también tus eventos de Google** (en gris claro), que podés mover, editar o «Pasar al sistema» como reunión. Esos eventos con detalle los ve solo su dueño. Quien ve las agendas de todos ve de los demás solo el «Ocupado», sin título ni invitados.

### Los estados de una reunión

Hay once estados en cuatro grupos:

- **Activas**: «Agendada», «Confirmada», «Reagenda». Solo las activas ocupan el horario.
- **No-show**: «No-show».
- **Con resultado**: «Seguimiento tibio», «Seguimiento frío», «Venta», «No califica».
- **Canceladas**: «Cancelada – no califica», «Cancelada – no contesta», «Cancelada – otro».

Las reglas para cambiar de estado:

- De una activa se puede pasar a otra activa o a cancelada en cualquier momento.
- A «No-show» o a un resultado, recién después de la hora de inicio.
- Entre «No-show» y los resultados se puede corregir sin límite, y también volver a «Confirmada» o cancelar.
- **Cancelar es definitivo.** Una cancelada no se reabre: para volver a verse se agenda de nuevo. Así el historial no tiene ambigüedades.

Una reunión activa cuyo fin ya pasó aparece en «Sin resultado» hasta que alguien carga qué pasó.

### Liberar espacio

«Liberar espacio» deja la reunión activa, con su lead y su Meet, pero su horario deja de contar como ocupado, para poder ofrecérselo a otra persona (por ejemplo, mientras esperás saber si el primero califica). En Google el evento pasa a «Disponible» y el invitado no se entera. La reunión se ve punteada con «Espacio liberado». «Volver a ocupar el espacio» lo revierte, salvo que otra reunión ya haya tomado ese horario. Dentro del rango liberado se ofrece el horario aunque Google lo siga mostrando ocupado.

### Cambiar el anfitrión de un evento o de una reunión

- **De un evento** (las reuniones nuevas): lo puede hacer quien tiene permiso para gestionar la agenda de otros (Owner y Admin siempre). En un evento activo, el cambio se frena si la persona nueva no configuró su agenda, la tiene desactivada, tiene Google desconectado con calendarios en uso, no tiene horario por defecto, o el evento usa Meet y ella no tiene dónde crearlo. Así el link no deja de ofrecer horarios sin que nadie se entere. Si la persona ya tiene un evento con ese mismo link, hay que cambiarle el link a uno de los dos. **El link anterior sigue funcionando** y abre el evento con su anfitrión nuevo.
- **De una reunión ya agendada** («Reasignar el anfitrión»): solo quien ve todas las agendas (Owner y Admin, o un rol con ese alcance), sobre una reunión activa, a alguien con agenda configurada. Hay dos modos: «Mantener la misma reunión» (el invitado no se entera, sigue el mismo Meet y la persona nueva aparece confirmada en su calendario) o crear una nueva en el calendario de la persona nueva (Meet nuevo; Google le manda al invitado la cancelación de la anterior y la invitación nueva). El segundo modo solo se ofrece si la persona nueva tiene Google conectado. Con la casilla correspondiente, el setter o el closer del contacto pasan a la persona nueva solo si eran quien atendía antes.
- Reagendar una reunión siempre muestra los horarios de quien la atiende hoy, no del link original.

### Áreas y tipos

Las reuniones se clasifican en áreas y tipos. Vienen cuatro áreas de sistema: **Ventas** (Triaje, Cierre, Seguimiento), **Servicio** (Onboarding, Uno a uno), **Equipo** (Reunión interna, Uno a uno, Entrevista) y **Otros** (General). Se pueden renombrar y sumar tipos, pero esas cuatro no se archivan. Cada reunión **congela** el nombre del área y del tipo que tenía al agendarse: renombrar después no cambia el significado de los informes viejos. Se corrige a mano desde el panel («Corregir la categoría») y queda en el historial.

### Atribución y «Último click»

Cada reunión guarda de dónde vino el lead (las etiquetas de campaña de la dirección, el anuncio de Meta, la publicación). La lista suma columnas para eso desde «Columnas» y el panel muestra el detalle, con el vínculo con la campaña, el conjunto y el anuncio, que se puede corregir ahí mismo.

«Último click» muestra los últimos 3 toques del contacto (un anuncio, una publicación, un mensaje, un formulario, un link) que pasaron hasta el momento de agendar, de cualquier canal. Si hay un anuncio vinculado se ve el anuncio; si hay una publicación, la publicación. Los nombres y las miniaturas de los anuncios solo los ve quien tiene permiso para ver el tablero de anuncios. Si algo no se puede leer, se ve «—».

### Automatizaciones de la agenda

Hay nueve disparadores: «Se agendó una reunión», «Cambiaron la fecha», «Se canceló», «Se editó la reunión», «Terminó la reunión», «Cambió el estado», y tres relativos a la hora: «Antes de la reunión», «Después de la reunión» y «Después de agendar».

- Cada uno se puede limitar por evento, área o tipo, anfitrión, origen (página pública, embed, a mano, agente) y, en «Cambió el estado», por estado. Un filtro vacío quiere decir «cualquiera».
- Los relativos se programan: si la reunión se mueve, los avisos viejos se anulan y se programan para la fecha nueva.
- Los flujos de un evento se configuran en «Eventos» → el evento → «Flujos». Los de las reuniones agendadas a mano sin evento, en «Reuniones sin evento»: cinco flujos (confirmación, recordatorios de 24 horas y de 1 hora, reagenda y cancelación), apagados hasta que alguien los prende. Un flujo de un evento y uno sin evento nunca corren para la misma reunión.
- Una reunión que se pasó desde Google no dispara «Se agendó una reunión» (el invitado ya tiene la invitación de Google); los recordatorios y lo de después sí.
- Los flujos de la agenda avisan aunque el contacto esté marcado «no contactar»: son mensajes de una reunión que la persona pidió.
- **Tope contra abusos**: una misma dirección de email puede recibir correos de hasta 3 reservas públicas por día en el mismo evento. A partir de la cuarta, la reunión se guarda igual, pero al invitado no le sale nada (ni la invitación de Google ni los emails de los flujos). Agendar a mano y el agente no cuentan.

### Quién ve qué reunión

- **Owner y Admin**: todas.
- **Quien atiende**: las suyas.
- **Un rol con permiso para ver todas las agendas**: todas.
- **El setter del contacto**: las reuniones de sus contactos, aunque las atienda otra persona. Si un setter agenda en el evento de un closer y el contacto no tenía setter, queda él como setter.
- Gestionar (cambiar estado, cancelar, liberar, editar) pide además el permiso de gestionar agendas. Los flujos de un evento los toca solo quien puede editar ese evento (su dueño o quien gestiona la agenda de otros). Los de «Reuniones sin evento», quien puede editar los ajustes generales.

## Preguntas frecuentes

### ¿Por qué mi link no muestra horarios?

Las causas más comunes: el evento no está activo; el horario de atención no tiene franjas en los próximos días; el aviso mínimo o los máximos por día ya se cubrieron; o tu conexión con Google se rompió (en ese caso el evento deja de ofrecer horarios hasta que reconectes desde «Calendarios de Google»).

### ¿Puedo volver a activar una reunión que cancelé por error?

No. Cancelar es definitivo. Agendá una reunión nueva en el mismo horario.

### ¿Por qué no me aparece el botón «Google Meet» al agendar a mano?

Porque quien atiende no tiene un calendario de Google donde crear el evento, o su cuenta no tiene permiso para crear eventos. El cuadro te dice el motivo. Podés poner la ubicación como texto o pedirle que conecte su Google.

### Moví una reunión en mi Google Calendar. ¿Se actualiza acá?

Sí, si es una reunión del sistema que no terminó hace más de 24 horas. Los cambios llegan en unos minutos. Si la borraste en Google, acá queda cancelada.

### ¿Le llega un aviso al invitado cuando reasigno la reunión?

Con «Mantener la misma reunión», no: sigue con el mismo link. Si elegís crear una nueva en el calendario de la otra persona, Google le manda la cancelación de la anterior y la invitación nueva, y los recordatorios usan el link nuevo.

### Cambié el anfitrión del evento. ¿Qué pasa con el link que ya compartí?

Sigue funcionando y abre el evento con la persona nueva. Las reuniones que ya estaban agendadas se quedan con quien las tenía.

### ¿Por qué un lead que agendó no recibió la confirmación?

Revisá que el flujo de confirmación esté prendido en «Flujos» del evento (o en «Reuniones sin evento» si se agendó a mano sin evento), que el invitado tenga email y que no haya superado el tope de 3 reservas públicas por día con la misma dirección.

### ¿Por qué cambió el nombre del contacto después de que agendó?

Una reserva desde la página pública o el embed reemplaza el nombre del contacto por el que escribió la persona, salvo que alguien del equipo lo haya editado a mano. Agendar a mano y el agente nunca lo cambian.

### Corregí la zona horaria de un contacto. ¿Se mueven sus reuniones?

No. Cada reunión guarda la zona con la que se agendó. La corrección vale para las próximas.

### Veo un horario «ocupado» en el calendario de otra persona pero no sé qué es.

Es a propósito: los eventos de Google de cada persona con su detalle los ve solo ella. Los demás ven el «Ocupado», sin título ni invitados.

## Qué no hace

- No reabre una reunión cancelada.
- No crea el evento en Google ni manda la invitación de Google en un evento «Solo en el sistema».
- No mueve un evento de Google de una cuenta a otra al reasignar en modo «Mantener la misma reunión»: el organizador en Google sigue siendo quien lo creó.
- No refleja cambios hechos en Google sobre reuniones que terminaron hace más de 24 horas, ni sobre eventos de todo el día o de más de 8 horas.
- No ofrece «este y los siguientes» al mover un evento de Google que se repite: solo «solo este» o «toda la serie».
- No responde invitaciones de Google ni importa eventos de Google de forma automática: pasar un evento al sistema es siempre a mano.
- No sugiere horarios al agendar a mano sin evento: sin evento no hay reglas de disponibilidad que mirar.
- No cambia el nombre del área ni del tipo de las reuniones viejas cuando renombrás una categoría.
- Al liberar el espacio de una reunión que ya fue reasignada, el «Disponible» se marca en el calendario de quien la creó originalmente, no en el de quien la atiende hoy: el horario igual queda libre en el sistema, pero el calendario de la persona actual puede seguir mostrándolo ocupado.

<!-- @plantilla-desde(tareas,servicios,llamadas) -->
- Las tareas con fecha y hora y las clases en vivo del portal que se pueden mostrar en el «Calendario» no cuentan por sí solas como horario ocupado: no impiden que alguien agende encima. Las clases se ven solo para leer (se mueven desde el portal). El panel de una reunión enlaza sus grabaciones con «Ver la llamada», pero la Agenda no graba ni analiza nada.
<!-- @plantilla-hasta(tareas,servicios,llamadas) -->
