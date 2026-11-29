---
titulo: Contactos
resumen: Cómo nace y se reconoce cada contacto, la ficha, la tabla y el Kanban, asignación, estados, calificación, marcas, unir contactos, importar y la Papelera.
pantallas:
  - /dashboard/contacts
cubre:
  - lib/contacts/identity.cases.json
  - lib/contacts/qualification.cases.json
  - lib/contacts/anonymous.ts
  - lib/contacts/statuses.ts
  - lib/custom-fields.ts
huella: d62337a3af1cab3a
---
# Contactos

El contacto es la entidad central del sistema: cada persona que escribe, comenta, agenda o se importa es un contacto, y todo lo demás (conversaciones, agendas, toques de atribución, tareas, ventas) cuelga de él. La pantalla «Contactos» (menú → Ventas) muestra la lista en tabla o en Kanban, con los mismos filtros, y cada contacto tiene su ficha.

La regla más importante: **una persona es un solo contacto**, aunque llegue por varios canales. El sistema la reconoce por sus datos fuertes (teléfono, email, usuarios de redes), nunca por el nombre.

## Para qué sirve

- Tener a cada persona en un solo lugar, con todo lo que pasó con ella.
- Repartir el trabajo: cada lead tiene un **setter** (quien contacta) y un **vendedor** (quien cierra), y cada Member ve lo que le toca.
- Seguir el avance con los **estados de setter y de vendedor**, la **calificación** del 1 al 5 y la temperatura.
- Filtrar y segmentar con muchos criterios, y desde ahí etiquetar en lote o mandar un broadcast.
- Proteger a las personas: la marca «no contactar» y las marcas «Conocido» y «Cliente».

## Cómo se usa

### La lista

1. Arriba elegís la vista «Tabla» o «Kanban». Al lado se ve cuántos contactos hay y, si corresponde, cuántos «sin datos» están ocultos.
2. El buscador encuentra por nombre, email, teléfono (también escrito con espacios o guiones) o usuario de Instagram, TikTok o X, con o sin la arroba.
3. «Filtros» abre un panel con buscador, agrupado en: «Asignación» (setter, vendedor, referido por), «Pipeline» (último estado, estado de setter, estado de vendedor, calificación, producto de interés), «Datos» (temperatura, país, creado, última interacción, próximo seguimiento, contactos sin datos), «Marcas» (cliente, conocido, no contactar), «Email» (estado de email), «Etiquetas», «Canales», los tres de «Atribución», «Agenda», «Conversaciones», «Secuencias» y «Campos personalizados». Elegir varias opciones de un mismo filtro es «cualquiera de». Las fechas aceptan atajos (hoy, últimos 7 días, vencido, sin fecha) o un rango. Cada filtro puesto queda como un chip con su X.
<!-- @plantilla-desde(ventas,formularios,tareas,llamadas) -->
   Según los módulos del negocio, también hay «Ventas y pagos», «Formularios», «Tareas» y «Llamadas» (por ejemplo «Tiene venta», «Respondió el formulario», «Tiene tareas abiertas», «Tiene llamada»).
<!-- @plantilla-hasta(ventas,formularios,tareas,llamadas) -->
4. En la tabla, el menú de columnas prende, apaga y ordena columnas (la de nombre queda fija). Las columnas nuevas nacen ocultas. Lo que elegís se guarda en tu navegador.
5. «Ordenar por»: «Última interacción» (por defecto), «Más nuevos primero», «Más antiguos primero» o «Nombre (A-Z)».
6. Seleccioná filas con la casilla para ponerles una etiqueta a todas juntas («Etiqueta para los seleccionados»).
7. Con algún filtro puesto aparece «Mandar un broadcast a estos contactos»: arranca un broadcast con exactamente esa audiencia.
8. «Nuevo contacto» crea uno a mano; «Importar CSV» abre la importación.

### El Kanban

- Con el botón de columnas elegís agrupar por «Estado setter», «Estado vendedor» o «Calificación». La primera columna es «Sin estado».
- Arrastrá una tarjeta a otra columna para cambiarle el estado o el nivel. Cada tarjeta tiene también «Mover a…», que anda con el teclado y en el celular.
- No se puede mover a un estado archivado, y hace falta el permiso «Editar contactos». Si el sistema rechaza el cambio, la tarjeta vuelve y se muestra el motivo.

### La ficha

Entrá a un contacto desde la lista. La ficha tiene, entre otras, estas secciones: notas, «Datos de contacto», «Estado», «Calificación», «Producto de interés», «Asignación», «Conocido o cliente», «Seguimiento», «Tags», «Campos personalizados», «Canales vinculados», «Conversaciones», «Atribución» e historial.
- Los datos se editan en el lugar: tocá el dato o el lápiz.
- «Asignación»: elegís setter y vendedor (pide «Reasignar contactos»).
- «Seguimiento»: la fecha del próximo seguimiento.
- «Canales vinculados»: las conversaciones de la persona por cada canal; el @ de Instagram es un link al perfil, y el id de WhatsApp se ve de solo lectura.
- El historial muestra lo automático (automatizaciones, secuencias, emails, cambios de estado) y quién cambió cada dato; los mensajes del chat están en la «Bandeja».
- Arriba están «Marcar como no contactar», «Unir con otro contacto» y «Eliminar», según tus permisos.
<!-- @plantilla-desde(ventas) -->
- Desde la ficha, «Nueva venta» arranca con el producto de interés del contacto.
<!-- @plantilla-hasta(ventas) -->

### Estados, calificación y producto de interés

- **Estados**: en «Ajustes» → «Estados» se editan las dos listas, la de setter y la de vendedor (nombre, color, orden). Un estado no se borra: se archiva, y el contacto que ya lo tenía lo conserva («archivado»). Por defecto, setter: Nuevo, Contactado, En conversación, Calificado, Agendado, No calificado, Perdido; vendedor: Llamada agendada, No se presentó, En seguimiento, Propuesta enviada, Ganado, Perdido.
- **Calificación**: en «Ajustes» → «Estados» → «Calificación del lead» se editan el nombre y la descripción de cada uno de los 5 niveles (por defecto: No califica, Bajo, Medio, Bueno, Ideal). Los cinco niveles son fijos. Se cambia en la ficha, en la bandeja y en el Kanban.
- **Producto de interés**: el producto (y la variante, si querés) que le interesa. Solo se ofrecen los activos; uno archivado que ya tenía se conserva.

### Campos personalizados y etiquetas

- En «Ajustes» → «Campos personalizados» se crean los campos de la ficha. Hay 6 tipos: «Texto», «Numero», «Si / No», «Fecha», «URL» y «Email».
- Se pueden sumar como columna de la lista y filtrar por uno («mayor que», «está vacío», «tiene un valor»).
- Las etiquetas se ponen en la ficha («Tags») o en lote desde la lista. Una etiqueta puede tener un efecto (apagar el agente en esa conversación o asignarla a una persona); eso se configura en la pestaña de etiquetas de un agente, en «Agentes IA», y esas etiquetas aparecen como «Acciones rápidas» en la ficha.

### Unir dos contactos

1. En la ficha, «Unir con otro contacto» (pide «Fusionar contactos»; por defecto, Owner y Admin).
2. Buscá el otro por nombre, teléfono, email o @usuario.
3. Elegí cuál «Queda como principal». El sistema propone el que tiene más datos fuertes. Mirá «Así queda» y confirmá.
4. Al terminar vas a la ficha del principal, con un resumen de lo que se unió («Se unificaron 2 conversaciones, 1 agenda…»).

Cuando el sistema sospecha que dos contactos son la misma persona por un dato que no alcanza para unirlos solo (por ejemplo, un usuario de otra red), muestra una sugerencia arriba de la ficha. Cualquiera la puede descartar; unir es de quien tiene el permiso.

### Importar un CSV

1. «Importar CSV» → «Elegí un archivo CSV» (hasta 10.000 filas y 10 MB).
2. «Mapeo de columnas»: a cada columna le elegís a qué dato va (o «No importar»). Hay columnas de datos, de campos personalizados, de atribución (fuente, medio, campaña, fecha del primer contacto), de calificación y de suscripción a emails («Suscripción a emails», «Fecha de baja», «Motivo de la baja», «Fecha de suscripción»).
3. «Para todos los importados»: un setter, un vendedor y etiquetas opcionales (si el contacto ya tiene setter o vendedor, no se le cambia).
4. «Revisar antes de importar» muestra exactamente lo que va a pasar sin escribir nada. Después, «Importar».

Pide el permiso «Importar contactos» (un Member no lo tiene).

### Eliminar y restaurar

- «Eliminar» en la ficha (pide «Borrar contactos»). El contacto y sus conversaciones dejan de aparecer en todas las listas.
- Durante 30 días se restaura desde «Ajustes» → «Papelera». Después se borra para siempre.

## Cómo decide por dentro

### La regla única: buscar o crear

Todo contacto nuevo nace por un solo camino, venga de un mensaje, un comentario, la agenda, un formulario, un CSV, un alta manual o un webhook. Ese camino:
1. **Normaliza los datos**: el teléfono queda con el signo más y solo dígitos (de 8 a 15; menos o más no cuenta como dato), también si llegó con espacios, guiones, paréntesis o el 00 internacional; el email en minúsculas y sin espacios; los usuarios sin arroba y en minúsculas; LinkedIn como la dirección de su perfil. En México, el mismo celular con y sin el 1 después del +52 cuenta como el mismo número.
2. **Busca en este orden**: el canal con el id de quien escribe, el teléfono (primero el teléfono y después el WhatsApp, cada uno contra los dos campos), el email (principal y después el secundario), Instagram, TikTok, X, LinkedIn y Facebook. Gana el primero que encuentra un contacto vivo (el más antiguo).
3. **Si encuentra**, usa ese contacto y completa solo lo que le faltaba. **Si no**, lo crea.
4. **Nunca por el nombre**: dos «Ana» son dos personas. Sin ningún dato fuerte no se crea nada, salvo el alta manual, que sí puede crear un contacto con el nombre solo.

Además:
- **Dos llegadas a la vez de la misma persona dan un solo contacto**: el sistema bloquea por cada dato antes de buscar.
- **Un dato que ya es de otro contacto no se escribe**: si un formulario, una agenda, un CSV o un mensaje traen un teléfono o un email que ya tiene otra persona, ese dato se saltea (el resto se completa) y queda anotado el conflicto. Nada se une solo. Un teléfono y un email principal pueden ser de un solo contacto vivo.
- **Cross-canal**: si la misma persona escribe por WhatsApp e Instagram y el sistema la reconoce, es un contacto con dos conversaciones, una por canal.
- Si un Member intenta crear a mano a alguien que ya existe pero no ve, el sistema le dice «Ya existe un contacto con ese dato. Pedile a un Admin que te lo asigne.», sin mostrar quién es.

### Quién ve qué (alcance de leads)

- **Owner y Admin** ven y editan todos los contactos.
- **Un Member** ve los contactos de los que es setter o vendedor, o cuya conversación tiene asignada. El alcance sale del rol: «solo lo asignado» (el Member de sistema), «lo asignado más lo que no tiene a nadie» o «todos». Un rol personalizado elige el suyo.
- **Ver un chat deja ver la ficha**: si tu rol ve todas las conversaciones de una cuenta, ves la ficha de esos contactos.
- Lo aplica la base, no solo la pantalla: un Member que pega un link a un contacto que no le toca no lo ve.

### Estados y su historial

- Cada contacto tiene un estado de setter y uno de vendedor. El **último estado** (el de la columna «Estado» y la cabecera de la ficha) es el que se cambió más recientemente; si se cambiaron a la vez, gana el del vendedor.
- Cada cambio queda en el historial, con quién lo hizo. Ese historial lo ve quien ve el contacto: el setter ve también los cambios del vendedor.
- El agente de IA solo puede mover el estado de setter, si se le prende esa herramienta, y solo a los estados permitidos.
- Un cambio de estado puede disparar una automatización («Cambió el estado del contacto»).

### La calificación del 1 al 5

- Se puede fijar (del 1 al 5), sumar o restar, o quitar («Sin calificar»).
- **Sumar y restar se recortan entre 1 y 5**: sumar 1 en 5 queda en 5; restar 4 desde 3 queda en 1. Desde «Sin calificar» se cuenta desde 0: sumar 1 da 1, sumar 3 da 3, y restar no hace nada.
- Cada cambio queda en el historial (persona, agente, automatización, importación o unión) y puede disparar «Cambió la calificación».
- El agente de IA solo puede subirla y no pisa lo que puso una persona, salvo que se le permita.
- Convive con la temperatura (Frío, Tibio, Caliente): son dos datos distintos.

### Campos personalizados

Cada valor se valida por su tipo, igual en la ficha, en una automatización, en la importación y en un webhook:
- **Número**: acepta coma o punto decimal («3,5» es 3,5; con los dos, el último es el decimal). Así «más de 3» compara números de verdad.
- **Sí / No**: acepta sí, si, yes, true, 1, verdadero, y no, false, 0, falso.
- **Fecha**: AAAA-MM-DD o DD/MM/AAAA (nunca el orden de Estados Unidos).
- **URL**: tiene que ser una dirección web completa, que empiece con «http» o «https» seguido de dos puntos y dos barras.
- **Email**: se guarda en minúsculas.

Un valor que no cumple se rechaza con un mensaje claro («tiene que ser un número»).

### No contactar, Conocido y Cliente

- **No contactar**: se marca a mano o sola, cuando un mensaje entrante contiene una de las frases de «Ajustes» → «General» (como palabras completas, sin distinguir mayúsculas ni acentos). Pausa las secuencias del contacto y frena los envíos de las automatizaciones (mensajes, recursos y respuestas con IA), salvo las que arrancan por la agenda, como los recordatorios de una reunión. Marcarla pide «Editar contactos»; **sacarla es de Owner y Admin** (pide «Borrar contactos»), para que la marca proteja de verdad.
- **Conocido**: alguien de confianza que no es un lead. Al marcarlo, sus chats pasan a la persona configurada para cada cuenta (si no hay nadie, al Owner), se apaga el agente en esas conversaciones y se pausan sus secuencias. Quien no lo marcó ni lo tiene a cargo ve un aviso antes de abrir su chat.
- **Cliente**: igual que Conocido, pero sin nadie configurado el responsable del chat no cambia.
<!-- @plantilla-desde(ventas) -->
  Además se marca solo cuando se cobra un pago de una venta del contacto.
<!-- @plantilla-hasta(ventas) -->
- Marcar pide «Editar contactos»; quitar la marca, haberla puesto o «Borrar contactos». Quitarla vuelve a prender el agente solo donde lo había apagado esa marca.

### Contactos sin identificar

Un contacto sin email, teléfono, WhatsApp ni usuario de Instagram es **anónimo** si su nombre está vacío o es un relleno de la plataforma («Instagram User», «Facebook User», «WhatsApp User», «Unknown commenter»), o si su nombre es un id de solo números y **nunca escribió**. Pasa, por ejemplo, cuando el negocio le escribe primero desde ManyChat y la persona todavía no respondió.
- No aparece en la lista (salvo con el filtro «Contactos sin datos»: «Incluidos» o «Solo esos») ni dispara «contacto nuevo» ni se asigna.
- Se guarda igual, con su atribución. Cuando aparece un dato o la persona escribe, deja de ser anónimo solo.
- Un id como nombre de alguien que sí escribió (como un id de WhatsApp sin número) sigue visible: ese canal nunca va a completar el dato.
- Un nombre de relleno, un id o un @usuario como nombre se reemplazan solos cuando llega el nombre real. Un nombre escrito por una persona nunca se pisa.

### Qué pasa al unir

- **Todo lo del contacto que se une pasa al principal**, en una sola operación: conversaciones, mensajes, agendas, toques, etiquetas, campos, notas, tareas, secuencias, historial y más.
- **Los datos del principal ganan**; los vacíos se completan con los del otro, nunca al revés. En un campo repetido gana el del principal.
- **Conversaciones del mismo canal** se juntan en una sola. **Secuencias**: si los dos estaban en la misma, la del que se une se cancela.
- **Estados**: se conservan los del principal; el que le falte se completa. **Calificación**: queda la más alta. **Producto de interés**: gana el del principal. **Marcas** Conocido y Cliente: pasan al principal.
- **La atribución se recalcula con todos los toques**: el primer toque puede pasar a ser el del otro contacto.
- El contacto unido queda borrado. **No se puede deshacer**: lo que se movió no vuelve solo.

### La importación

- Cada fila pasa por la regla única. Un contacto que ya existía **solo se completa donde estaba vacío**: una planilla vieja no pisa un teléfono corregido a mano. Un dato que ya es de otro contacto no se escribe y se cuenta en el reporte.
- Un contacto nuevo queda con un toque de origen «Importación»; uno que ya existía no recibe toque, solo una entrada en su historial.
- **Suscripción a emails**: varias filas con el mismo email se juntan antes de escribir y gana el estado más grave. La importación solo puede empeorar el estado de una dirección (por ejemplo, de «Suscripto» a «Dado de baja»), nunca volver a suscribir a alguien que se dio de baja. Sin esa columna mapeada, el estado no se toca.
- La importación **no dispara automatizaciones**.
- No es todo o nada: va por tandas, y si una falla, lo anterior queda escrito.

### Eliminar

- Es un borrado suave: el contacto queda 30 días en la Papelera y después se purga solo.
- Restaurar puede fallar si su teléfono o email ahora es de otro contacto; el sistema lo dice.
- Los contactos que se unieron a otro no aparecen en la Papelera: no son algo eliminado.

## Preguntas frecuentes

**¿Por qué tengo dos contactos de la misma persona?**
Porque llegaron con datos que no se cruzan (por ejemplo, uno por Instagram sin teléfono y otro por WhatsApp). Usá «Unir con otro contacto». El sistema nunca une por el nombre.

**¿Por qué no aparece un contacto que sé que existe?**
Puede ser anónimo (probá el filtro «Contactos sin datos»), estar eliminado (mirá la Papelera) o no estar a tu alcance como Member.

**Cargué un teléfono y me dice que ya es de otro contacto. ¿Qué hago?**
Ese teléfono pertenece a otra ficha. Revisá si son la misma persona y, si lo son, unilas.

**¿Puedo deshacer una unión?**
No. El contacto unido queda en la Papelera 30 días, pero lo que se movió al principal no vuelve solo: habría que reasignarlo a mano.

**¿Qué diferencia hay entre el estado y la calificación?**
El estado dice en qué paso del proceso está (contactado, agendado, propuesta enviada). La calificación dice qué tan buen lead es, del 1 al 5, según la rúbrica de tu negocio.

**Un Member no puede sacar la marca de no contactar. ¿Es un error?**
No: sacarla es de Owner y Admin, para que la marca proteja de verdad.

**Importé una planilla vieja: ¿me pisó los datos?**
No. En los contactos que ya existían solo se completó lo que estaba vacío.

**¿Cómo exporto mis contactos?**
La lista de contactos no tiene exportación a CSV. Para trabajar con un grupo, filtralo y etiquetalo, o mandale un broadcast.

## Qué no hace

- No une contactos solo: une por datos fuertes al llegar; cuando hay dudas, sugiere y decide una persona.
- No reconoce a una persona por el nombre.
- No exporta la lista de contactos a CSV.
- No deja deshacer una unión.
- No deja borrar un estado: se archiva.
- No deja más de 5 niveles de calificación ni cambiar su número: solo el nombre y la descripción.
- No hay campos personalizados de tipo lista: son seis tipos.
- La importación no vuelve a suscribir a nadie que se dio de baja ni dispara automatizaciones.
- Un contacto eliminado no se puede recuperar pasados los 30 días.
