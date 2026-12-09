---
titulo: Dashboards
resumen: Qué muestra cada dashboard (General, Chat, Contenido orgánico, Agenda, Meta Ads, Unificado y Llamadas), cómo se lee cada número, el selector de fechas y quién ve qué.
pantallas:
  - /dashboard/dashboards
cubre:
  - lib/dashboards/available.ts
  - lib/dashboards/default.ts
  - lib/dashboards/period.ts
  - lib/dashboards/agenda.ts
  - lib/messages/reply-time.cases.json
  - lib/messages/closure.cases.json
huella: 5295dfa380128414
---
# Dashboards

Los dashboards juntan en una sola pantalla los números de cada parte del negocio: cuánto y qué tan rápido responde el equipo en el chat, cómo rinde lo que se publica, cuántas reuniones se agendan, cuánto se gasta en anuncios y cómo le va al equipo en las llamadas. Se entra desde «Dashboards» en el menú, y se cambia de uno a otro con el selector de la barra de arriba.

Hay una regla que vale para todos: el sistema nunca inventa un cero. Si una red no dio un dato, o un día no hay información, se muestra una raya («—») o un hueco en el gráfico, nunca un 0. Un cero dice «no pasó nada», que es distinto de «no sabemos».

## Para qué sirve

<!-- @plantilla-desde(ventas) -->
- Ver el negocio de punta a punta en una sola pantalla: contactos nuevos, agendas, asistencia, cierres, facturación y lo que falta cobrar (dashboard «General»).
<!-- @plantilla-hasta(ventas) -->
- Saber si a los leads se les responde, cuánto se tarda y quién responde (dashboard «Chat»).
- Ver cómo crecen las cuentas y qué publicaciones rinden mejor (dashboard «Contenido organico»).
- Contar las reuniones agendadas, de dónde vienen y cómo terminan (dashboard «Agenda»).
- Mirar el gasto, los clics y los leads de los anuncios de Meta, con su costo por lead (dashboard «Meta Ads»).
- Comparar lo orgánico con lo pago del mismo período, lado a lado (dashboard «Unificado»).
<!-- @plantilla-desde(llamadas) -->
- Ver cómo le va a cada persona del equipo en las llamadas grabadas y analizadas (dashboard «Llamadas»).
<!-- @plantilla-hasta(llamadas) -->

Cada dashboard tiene su permiso. Si a alguien no le aparece uno en el selector, es porque su rol no tiene ese permiso.

## Cómo se usa

### Entrar y cambiar de dashboard

1. Hacé clic en «Dashboards» en el menú lateral.
2. Si fijaste un dashboard como favorito, abre ese.
<!-- @plantilla-desde(ventas) -->
   Si no, abre el «General», si tu rol lo puede ver.
<!-- @plantilla-hasta(ventas) -->
   Si no, abre «Meta Ads» si el negocio tiene una cuenta publicitaria sincronizando y vos podés verlo. Si no, abre «Chat». Si tampoco podés ver Chat, abre el primero que tu rol permita.
3. Para ir a otro, usá el selector de la barra de arriba: muestra solo los que podés abrir.

### Elegir el período

Todos los dashboards usan el mismo selector de fechas.

1. Hacé clic en el período (arriba a la derecha).
2. Elegí un atajo: «Hoy», «Esta semana», «Semana pasada», «Este mes», «Mes pasado», «Últimos 7 días», «Últimos 30 días», «Últimos 60 días», «Últimos 90 días», «Este año» o «Histórico». Si no elegís nada, se usan los últimos 30 días.
3. O marcá un rango a medida en el calendario de dos meses y tocá «Aplicar». Un rango a medida le gana al atajo.

El período queda en la dirección de la página: si copiás el link y se lo pasás a alguien del equipo, ve lo mismo que vos (con los datos que su rol le deja ver).

<!-- @plantilla-desde(ventas) -->
### Dashboard «General»

Es el resumen de todo el negocio. Si no elegís otro período, muestra «Este mes».

- **El embudo del período**, contado en personas: «Contactos» → «Agendas» → «Confirmadas» → «Asistidas» → «Cierres», con cuántos agendaron, cuántos confirmaron o cancelaron, el «Show rate» (cuántos de los confirmados asistieron) y el «Closing rate» (cuántos de los que asistieron compraron).
- **La plata**: «Cierres», «Facturación total» y «Revenue generado».
- **Lo pendiente**: «Morosos», «Por cobrar» y «Seguimientos» (contactos con fecha de próximo seguimiento en el período, y los que ya se vencieron).
- **El comparador**: elegís una métrica en barras y otra en línea para verlas juntas en el tiempo.
- **Cuatro tendencias** («Tendencia de contactos», «de citas», «de ventas» y «de facturación»), cada una con «Segmentar por» para partirla: por fuente o canal, por closer, por producto, por método de pago o por tipo de financiamiento, según la tendencia. En la de citas podés ver todas, solo las confirmadas o solo las asistidas.
- **«Embudo por fuente»**: el mismo embudo, una fila por cada fuente de los contactos.
- Con «Granularidad» cambiás los gráficos entre día (el período elegido, hasta 92 días), semana (las últimas 13) y mes (los últimos 6). Cambiarla no vuelve a cargar la página.
- **Cada número se puede tocar**: abre un panel con la lista de personas, reuniones, ventas o pagos que lo forman, cómo se calcula, y el botón para verlo en la tabla de Contactos, Agenda, Ventas o Pagos ya filtrada.
- Si un bloque no se pudo leer, avisa y los demás siguen andando.
<!-- @plantilla-hasta(ventas) -->

### Dashboard «Chat»

- Arriba hay cinco tarjetas: «Conversaciones nuevas», «Mensajes recibidos», «Mensajes enviados», «Tiempo de respuesta» y «Esperando respuesta ahora».
- «Esperando respuesta ahora» tiene el link «Ver en Inbox», que abre la bandeja con exactamente esas conversaciones. Debajo puede aparecer «+ N con la ventana vencida» (otro link) y «N no necesitan respuesta».
- Con los filtros «Canal» y «Respondido por» (Agente IA, Alguien del equipo, Automatizaciones o Fuera del sistema) se acota todo el dashboard.
- En «Quién responde», tocá una fila para filtrar todo el dashboard por esa persona.
- En «Patrones», los mensajes se agrupan por lo que significan. Tocá una categoría para ver «Qué le responden». Con «Mover a…» podés pasar un texto a otra categoría.
- Si un bloque no carga, muestra el error y el botón «Reintentar»; los demás siguen andando. «Actualizar» vuelve a pedir todo.

### Dashboard «Contenido organico»

- Elegí la red arriba («Todas las redes» o una) y el período.
- Arriba ves «Datos al …» por red: cuándo se leyó cada una por última vez. Si la última lectura falló, se muestra el último dato bueno con el aviso.
- Las cinco cifras son «Seguidores», «Alcance y vistas», «Publicaciones», «Engagement promedio» y «Follows organicos», cada una con su variación contra el período anterior.
- Después vienen «Crecimiento de seguidores» (por día, semana o mes), «Actividad de publicacion», «Engagement en el tiempo», «Rendimiento por formato», el explorador de tendencias, «Engagement a 7 dias, por semana de publicacion» y la tabla «Tus posts». Tocá una fila de la tabla para abrir el análisis de esa publicación.
- En «Agrupar el rendimiento por» elegís Pieza, Producto, Pilar, Etapa del embudo, Red o Formato. Con «Filtros de contenido» acotás todo el dashboard a un producto, un pilar, una etapa, un formato o una pieza. Tocar un grupo de la tabla filtra por él.
- «Actualizar ahora» vuelve a leer las métricas de las redes.

### Dashboard «Agenda»

- Tarjetas: «Agendas», «Contactos que agendaron», «Canceladas», «No asistieron», «Con resultado» y «Ventas» (reuniones que terminaron con el resultado venta).
- En «Contar las agendas por» elegís «Cuándo agendó» (el día en que la persona pidió la reunión, lo que sirve para medir de dónde vienen) o «Fecha de la reunión».
- En «Desglosar por» elegís Estado, Categoría, Responsable, Origen, UTM fuente, UTM medio o UTM campaña.

### Dashboard «Meta Ads»

Ocho cifras arriba, la evolución diaria, el embudo y el desglose por campaña, conjunto y anuncio. Cada fila abre su detalle. El botón para analizar con IA le pasa al modelo los números reales de la cuenta y le pide qué funciona y qué no. Todo lo de la tabla de anuncios (columnas, filtros, vínculos) está explicado en el capítulo de Anuncios.

### Dashboard «Unificado»

Muestra lo orgánico y lo pago del mismo período, uno al lado del otro, con el día a día.

<!-- @plantilla-desde(llamadas) -->
### Dashboard «Llamadas»

- Arriba, el resumen: «Llamadas analizadas», el «Puntaje del closer» y el «Puntaje del lead» (de 0 a 100), los «Leads calificados» y las llamadas «Con alertas abiertas».
- Filtrá por «Área y tipo de reunión» y por «Quien grabó».
- Después vienen el promedio por criterio (de 1 a 5), «Cada closer y en qué enfocarse», las «Objeciones principales», la matriz «Calificación del lead × resultado» y la «Evolución del puntaje del closer, por semana».
<!-- @plantilla-hasta(llamadas) -->

## Cómo decide por dentro

### Reglas que valen para todos los dashboards

- **Nunca un cero inventado.** Un dato que no existe es «—». Un día sin dato es un hueco en el gráfico. Una división por cero también es «—»: sin clics no hay costo por clic.
- **Las cifras se calculan sobre los totales del período**, no promediando los días. El costo por clic del mes es el gasto del mes dividido por los clics del mes.
- **Comparar con el período anterior**: el sistema toma un período del mismo largo, justo antes del elegido. Con «Histórico» no hay comparación.
- **Las fechas**: «Esta semana» y «Semana pasada» empiezan el lunes. El período se corta en tu zona horaria (la de tu perfil en «Mi cuenta»).
- **Nada se pierde al agrupar**: lo que no tiene valor en la dimensión elegida va a «Sin asignar» (o «Sin dato»), así la suma de las filas siempre es el total.

<!-- @plantilla-desde(ventas) -->
### General

- **Todo se cuenta en personas**, no en reuniones: alguien con dos reuniones en el período cuenta una vez.
- **Agendas**: personas con una reunión del área de ventas cuya fecha de reunión cae en el período (no el día en que agendaron).
- **Confirmadas**: la reunión no se canceló ni se reagendó. Si una persona tiene una reunión cancelada y otra confirmada, cuenta como confirmada. Las que no confirmaron se desglosan por el estado de su última reunión.
- **Asistidas**: la reunión tiene un resultado cargado (seguimiento, venta o no califica). «No se presentó» no es asistida. Si el equipo no carga el resultado, la reunión no cuenta como asistida y el show rate sale más bajo.
- **Cierres**: ventas con fecha de venta en el período que no están anuladas, reembolsadas ni esperando el primer pago (esas se muestran aparte). «Cierres de agendas» son las personas agendadas en el período que compraron desde el inicio del período hasta hoy.
- **Facturación total** son los pagos cobrados en el período; los reembolsos restan. **Revenue generado** es el total de las ventas cerradas en el período.
- **Morosos** son los pagos vencidos o programados con la fecha ya pasada. **Por cobrar** son los vencidos más los programados.
- **La fuente** es la primera fuente de cada contacto (Meta Ads, Instagram orgánico, WhatsApp, Importados, Web…). Las cinco con más contactos van con nombre y el resto se junta en «Otras fuentes».
- Cada número respeta lo que vos podés ver en el sistema.

<!-- @plantilla-hasta(ventas) -->
### Chat

- **Conversaciones nuevas**: una conversación que se reabre después de un tiempo sin actividad cuenta como nueva.
- **Tiempo de respuesta** es el promedio de todas las esperas del período, no solo la primera. Cada espera se cuenta desde el primer mensaje del contacto que quedó sin responder hasta la respuesta. Al pasar el mouse ves también la mediana.
- **Qué cuenta como respuesta de una persona**: lo que alguien del equipo responde desde el sistema, un borrador del agente que una persona aprobó (cuenta como respuesta de quien lo aprobó) y lo que se responde desde la app de la red. No cuentan el agente cuando manda solo, las automatizaciones (flujos, secuencias y broadcasts) ni las respuestas automáticas de otras herramientas: una respuesta que sale desde afuera del sistema en menos de 15 segundos se toma como automática.
- **Esperando respuesta ahora** no depende del período: es el estado de este momento. Cuenta las conversaciones abiertas donde el último mensaje es del contacto, pasó más de una hora y todavía se pueden responder desde el sistema. Quedan afuera las de contactos marcados «no contactar», las que tienen una etiqueta que apaga al agente y las que no necesitan respuesta.
- **Ventana vencida**: Instagram deja responder solo durante 24 horas desde el último mensaje del contacto. Pasado ese tiempo, esa conversación va a «+ N con la ventana vencida» y se responde desde la app de la red.
- **Cuándo un mensaje «no necesita respuesta»**: el sistema lo decide sin IA y es conservador. Cierra la charla un mensaje hecho solo de palabras de cierre («gracias», «ok», «genial», «un abrazo», «jajaja»), uno que es solo emojis, o un sticker o GIF. Pide respuesta si tiene un signo de pregunta, si alguna palabra no es de cierre («gracias, me interesa» pide respuesta), si es un audio, una foto o un video, o si lo último que respondimos fue una pregunta o una promesa («dame un momento», «ya te lo paso»). También lo pueden marcar el agente o una persona desde el menú «⋯» del chat. La marca se borra sola cuando el contacto vuelve a escribir.
- **Automatizaciones es una sola fila** en «Quién responde», y la «Primera respuesta» de cada persona se cuenta desde que le asignaron o le derivaron la conversación.
- **La sección «El agente»** aparece solo si el agente actuó alguna vez o hay uno encendido con canales. Si no, no se muestra.
- **Los números se guardan unos 90 segundos** para que el dashboard abra rápido. Si a alguien le cambian el alcance, puede ver totales del momento anterior durante ese rato. «Actualizar» los vuelve a pedir.

### Contenido orgánico

- **Los seguidores no se suman**: son un total acumulado. Una semana muestra el último día de la semana, no la suma de sus días. Si una red tiene varias cuentas, los seguidores de esas cuentas sí se suman día por día.
- **Ganados y perdidos**: casi ninguna red los separa. Cuando no lo hace, el sistema los saca de la diferencia entre días y lo llama «neto».
- **Una red que no da una métrica no aporta un cero**: por ejemplo, LinkedIn no da alcance, así que no baja el promedio; se excluye y se dice por qué.
- **Engagement a 7 días**: para comparar publicaciones de distinta edad, el engagement se congela a los siete días. La semana en curso se marca, porque sus publicaciones todavía no cumplieron siete días y su promedio va a subir.
- **El explorador de tendencias** no deja apilar porcentajes ni dibujar una serie que esa red no tiene: dice por qué en vez de mostrar una línea en cero.
- **La tabla de rendimiento**: toda publicación cae en un solo grupo y la suma es el total. Red y formato son los de cada publicación, no los de la pieza. Los filtros acotan también el período anterior contra el que se compara. Los seguidores no se filtran por pieza: son de la cuenta. La columna de leads solo existe para Instagram y TikTok (contactos cuyo primer contacto fue un comentario en esas publicaciones); en otra red es una raya.
- **El análisis de una publicación**: las redes dan totales acumulados por día; el gráfico muestra cuánto sumó cada día. Si falta un día, lo que sumó se reparte entre los días sin dato y se marca como estimado. Un acumulado que baja suma cero, nunca un negativo. La línea punteada es el promedio de las publicaciones del mismo formato y red a la misma edad.
- **Seguidores alrededor de la publicación**: es una señal, no una atribución. Ninguna red dice cuántos seguidores trajo un post. El sistema compara lo que creció la cuenta el día de la publicación y el siguiente contra lo normal (la mediana de los 28 días anteriores). Si el día siguiente no terminó, dice «parcial»; si la cuenta gana muy pocos seguidores por día, muestra solo el número sin comparación; si ese día salieron otras publicaciones en la misma red, las lista, porque el salto es de todas juntas.
- **Actualizar ahora** pide el permiso de administrar integraciones y tiene un tope de 15 minutos por cuenta: apretarlo de nuevo antes no trae datos más nuevos.

### Agenda

- Una persona puede agendar dos veces: la columna «Contactos» cuenta personas distintas dentro de cada fila, por eso no suma al total. El total de contactos se cuenta aparte, una sola vez.
- La categoría de cada reunión queda congelada al agendar: si después se renombra un área, los informes viejos no cambian.
- Cada persona ve solo las reuniones que su alcance de agenda le permite.

### Meta Ads y Unificado

- El **CTR** se pinta de verde por encima de 3,5 % y de rojo por debajo de 2 %. Los leads en cero se marcan en rojo.
- El **alcance único** del período no es la suma de los días (la misma persona alcanzada el lunes y el martes cuenta una vez). Se le pide a Meta al abrir la pantalla y se guarda 15 minutos. Si esa consulta falla, solo esa tarjeta muestra el error.
- El análisis con IA respeta los topes de gasto de IA del negocio antes de llamar, y el costo queda registrado.
<!-- @plantilla-desde(ventas) -->
- Las agendas y ventas que se cruzan con cada anuncio salen del CRM y respetan lo que la persona puede ver.
<!-- @plantilla-hasta(ventas) -->
- En **Unificado no hay columna de total**: el alcance orgánico y el pago se superponen y Meta no dice cuánto, así que sumarlos daría más gente de la real. Si falta una de las dos fuentes, se muestra la otra con un aviso.

<!-- @plantilla-desde(llamadas) -->
### Llamadas

- Solo cuentan las llamadas ya analizadas. Sin llamadas analizadas en el período no hay promedios.
- Cada tipo de reunión se evalúa con su propia rúbrica, así que los puntajes no se promedian entre tipos: si en el período hay más de un tipo y no elegiste uno, se muestran solo cantidades.
- «En qué enfocarse» necesita al menos 3 llamadas; con menos dice «Pocas llamadas para decir».
- Una llamada sin objeción, sin resultado o sin calificación va a «Sin dato».
- Las semanas empiezan el lunes.
<!-- @plantilla-hasta(llamadas) -->

### Quién ve qué

| Dashboard | Permiso | Owner y Admin | Member |
|---|---|---|---|
<!-- @plantilla-desde(ventas) -->
| General | «Ver el dashboard General» (incluye los montos) | Sí | No, salvo con un rol que lo dé |
<!-- @plantilla-hasta(ventas) -->
| Chat | «Ver el dashboard de chat» | Sí, todo el negocio | Sí, solo las conversaciones que ve |
| Contenido orgánico | «Ver el dashboard de contenido» | Sí | No, salvo con un rol que lo dé |
| Agenda | «Ver el dashboard de agenda» | Sí | No, salvo con un rol que lo dé |
| Meta Ads | «Ver el dashboard de anuncios» (incluye los montos) | Sí | No, salvo con un rol que lo dé |
| Unificado | «Ver el dashboard unificado» | Sí | No, salvo con un rol que lo dé |

En Unificado, la parte paga solo la ve quien además puede ver el dashboard de anuncios; sin ese permiso se ve solo lo orgánico.

<!-- @plantilla-desde(llamadas) -->
El dashboard «Llamadas» pide el mismo permiso que ver las grabaciones, y cada persona ve las llamadas que su alcance le deja ver.
<!-- @plantilla-hasta(llamadas) -->

Para un Member, el dashboard de Chat muestra solo sus conversaciones (lo dice la etiqueta «Solo tus leads asignados»). Algunas cifras, como las derivaciones recibidas, pueden quedar cortas para él porque no ve las acciones de otras personas.

## Preguntas frecuentes

<!-- @plantilla-desde(ventas) -->
**¿Por qué en el General el show rate me da bajo si la gente vino?**
Porque una reunión cuenta como asistida solo si tiene el resultado cargado (seguimiento, venta o no califica). Cargá el resultado de cada reunión en la Agenda y el número se corrige solo.

**¿Por qué los cierres del General no coinciden con la cantidad de ventas?**
Porque el General cuenta personas y deja afuera las ventas anuladas, reembolsadas o que todavía esperan el primer pago. Tocá «Cierres» para ver la lista exacta y abrirla en Ventas.

<!-- @plantilla-hasta(ventas) -->
**¿Por qué una cifra aparece con «—» y no con 0?**
Porque el dato no existe: la red no lo da, todavía no se leyó o la cuenta da una división por cero. El sistema nunca pone un cero que no ocurrió.

**¿Por qué el «Tiempo de respuesta» no cambia cuando el agente responde rápido?**
Porque mide a las personas. El agente cuando manda solo, las automatizaciones y las respuestas automáticas de otras herramientas no cuentan. Si el agente deja un borrador y una persona lo aprueba, sí cuenta, como respuesta de quien lo aprobó.

**Tengo conversaciones sin responder pero no aparecen en «Esperando respuesta ahora». ¿Por qué?**
Puede ser que el último mensaje del contacto tenga menos de una hora, que solo cierre la charla (un «gracias» o un emoji), que el contacto esté marcado «no contactar», que tenga una etiqueta que apaga al agente o que la ventana de Instagram ya se haya cerrado (esas van a «con la ventana vencida»).

**¿Por qué no veo el dashboard de Contenido o el de Meta Ads?**
Tu rol no tiene ese permiso. Un Owner o Admin te lo puede dar con un rol personalizado en «Ajustes», pestaña «Equipo y roles».

**¿Por qué los seguidores de la semana no son la suma de los días?**
Porque los seguidores son un total. La semana muestra cuántos había el último día.

**¿Por qué el alcance del período es menor que la suma del alcance de cada día?**
Porque una persona alcanzada varios días cuenta una sola vez. Ese número se le pide a Meta directamente.

**Apreté «Actualizar ahora» y no cambió nada. ¿Está roto?**
Cada cuenta se puede actualizar a mano una vez cada 15 minutos. Además, las redes tardan en entregar algunos números: los de los últimos días todavía pueden subir.

**¿Por qué en Unificado no hay un total de alcance?**
Porque lo orgánico y lo pago se superponen y Meta no dice cuánto. Un total daría más gente de la que realmente vio algo.

**Si comparto el link de un dashboard, ¿la otra persona ve lo mismo?**
Ve el mismo período y los mismos filtros, pero con los datos que su rol le deja ver.

## Qué no hace

- No inventa datos: lo que una red no entrega queda vacío. LinkedIn, por ejemplo, no da métricas de las publicaciones con este tipo de conexión.
- No dice cuántos seguidores trajo una publicación: solo compara el crecimiento de la cuenta contra lo normal.
- No suma el alcance orgánico con el pago.
- No guarda vistas con nombre en los dashboards: para compartir una vista se copia el link.
- No muestra el gasto de IA: eso está en «Agentes IA», para quien tiene el permiso de ver los costos.
- No actualiza las métricas de las redes en tiempo real: se leen una vez por noche (y a pedido con «Actualizar ahora»).
- No mezcla puntajes de llamadas de distintos tipos de reunión.
