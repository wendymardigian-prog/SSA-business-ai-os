---
titulo: Ventas y pagos
resumen: Cómo se cargan productos y ventas, cómo se arma el plan de pagos, cómo se cobra y cómo el sistema decide el estado de cada venta y cada pago.
pantallas:
  - /dashboard/ventas
modulo_plantilla: ventas
cubre:
  - lib/sales/sale-status.cases.json
  - lib/sales/payments-rules.ts
  - lib/sales/payment-plan.ts
  - lib/sales/fees.ts
  - lib/assignment/resolve.ts
  - lib/catalog/variant-labels.ts
huella: 7175e1566e6552ba
---
# Ventas y pagos

Ventas es donde queda registrado lo que el negocio vendió y lo que cobró. Una venta siempre nace de un contacto, congela el producto, el precio y la atribución de ese momento, y trae su plan de pagos. Cada pago se cobra, se reprograma o se reembolsa desde la ficha de la venta, y cada cambio de estado puede disparar automatizaciones.

Toda la plata se cuenta en dólares y se calcula en centavos enteros, así nunca aparece un centavo de más o de menos por redondeos.

## Para qué sirve

- Tener un catálogo de productos con sus variantes y su precio, que es lo que se ofrece al cargar una venta.
- Asignar solo a cada lead su setter (quien lo contacta), su vendedor (quien cierra) y su referido, según reglas.
- Cargar una venta en tres pasos, con descuento, financiación y plan de pagos que cuadra solo.
- Saber en todo momento cuánto se cobró, cuánto falta, qué está vencido y cuál es el próximo pago de cada venta.
- Pasar a moroso los pagos vencidos sin que nadie tenga que acordarse, y avisar o cobrar con flujos de cobranza.
- Saber de dónde vino cada venta (canal, pieza de contenido, anuncio o referido) y guardar la comisión del procesador de cada cobro.

## Cómo se usa

### Productos y variantes

1. Entrá a «Ajustes» → «Productos» y creá un producto. Elegí su tipo: «Programa», «Mentoría / Consultoría / Asesoría», «Curso», «Evento», «Servicio» o «Producto».
2. Agregale una o más variantes. El precio vive en la variante, no en el producto. Una variante con precio cero no se puede vender.
3. Según el tipo, la variante pide cosas distintas: un programa, una mentoría, un curso o un servicio piden una duración (empieza el día en que compra cada cliente, o puede ser de por vida); un evento pide una fecha fija y su duración; un producto no pide duración.
4. Solo los productos activos aparecen al cargar una venta. Un producto se puede pasar a inactivo o discontinuado en vez de borrarlo.
5. Si querés ver juntas las métricas de varias variantes (por ejemplo, todas las de «Alto ticket»), poneles una etiqueta en el campo «Etiquetas» de cada variante. Escribís una nueva o elegís una que ya usa otra variante, y una variante puede tener varias.

### Asignación automática de leads

En «Ajustes» → «Asignación» configurás, por separado, cómo se elige el setter, el vendedor y el referido de cada contacto. Cada uno tiene tres modos:

- «Manual»: el sistema no asigna nada. Así arrancan todos.
- «Reparto equitativo»: por turnos entre las personas que elijas (no sirve para el referido).
- «Por condiciones»: una lista de reglas con prioridad; gana la primera que se cumple. Cada regla dice a quién asignar (una persona, un reparto entre varias o, solo para el referido, un contacto) y si puede reemplazar a alguien que ya estaba.

### Cargar una venta

1. En «Ventas», tocá «Nueva venta» (también se puede desde la ficha del contacto).
2. Paso «Contacto»: buscá al contacto, revisá setter, vendedor, afiliado y la atribución, y la fecha de la venta.
3. Paso «Producto y precio»: elegí producto y variante; si corresponde, cargá un descuento en monto o en porcentaje.
4. Paso «Financiamiento»: elegí el tipo («Pago completo», «Reserva + saldo», «Cuotas», «Reserva + cuotas» o «Suscripción»), el primer pago (si ya se cobró, con su método) y la frecuencia de las cuotas. El «Plan de pagos» se arma solo y «Qué va a pasar» te resume lo que se va a crear, incluido si algún pago ya nace vencido y qué automatizaciones de «Venta creada» van a correr (las que dependen de la atribución o de un «Solo si…» salen con «si se cumplen sus condiciones»).
5. Si el contacto ya tiene una venta activa del mismo producto, el sistema te avisa; si es otra compra de verdad, elegí «Es otra venta, quiero cargarla igual».

### Cobrar y manejar pagos

En la ficha de la venta, la sección «Plan de pagos» lista cada pago. Desde cada uno podés:

- «Marcar cobrado»: monto que entró, fecha del cobro y método. Si entró menos de lo programado, el sistema te ofrece crear una cuota por la diferencia (no la crea solo).
- «Reprogramar»: fecha nueva y motivo.
- «Marcar incobrable»: solo para un pago moroso, con motivo.
- «Revertir el cobro»: deshace un cobro (o un incobrable), con motivo.
- «Corregir comisión»: si el procesador se quedó con un monto distinto del calculado.
- Subir el comprobante del pago (hasta 10 MB; se revisa el contenido del archivo, no su extensión).

Además, «Agregar un pago» suma una cuota nueva, «Registrar reembolso» devuelve plata y «Cancelar venta» la da de baja con motivo.

### Métodos de pago

En «Ajustes» → «General» → «Ventas y cobranza» se administran los métodos de pago del negocio, cada uno con su comisión del procesador (un porcentaje y un monto fijo). Ahí también están el «Tope de descuento (%)», los «Días de gracia antes de la mora» y «Crear flujos de cobranza». Un método no se borra: se desactiva, así los pagos viejos conservan el suyo.

### La lista y la pantalla de pagos

- «Ventas» muestra la lista con filtros, buscador por contacto, columnas configurables y totales al pie. Las columnas «Fecha», «Monto», «Cobrado», «Pendiente» y «Próximo pago» se ordenan con un clic en el título. Al pasar el mouse por el pendiente se ve el detalle de lo que falta, por fecha.
- La pestaña «Pagos» lista todos los pagos, con filtros por estado, método, fechas de vencimiento y de cobro, y los totales «Total cobrado», «Total programado» y «Total moroso».
- Las dos tienen el filtro «Etiqueta de variante» y el botón «Agrupar» → «Etiqueta». El agrupado muestra arriba de la tabla un resumen con una fila por etiqueta: en Ventas, cantidad, vendido, cobrado y pendiente; en Pagos, cobrado, por cobrar, en mora y comisión. Tocar una fila filtra la tabla por esa etiqueta.

## Cómo decide por dentro

### El estado de una venta

Hay cuatro estados que se ponen a propósito y siempre ganan: «Cancelada», «Reembolsada», «En disputa» y «Suscripción cancelada». Si la venta no tiene ninguno de esos, el estado se calcula solo, en este orden:

1. «Suscripción activa», si la venta es una suscripción.
2. «Con mora», si tiene al menos un pago moroso. Gana sobre todo lo demás.
3. «Pagada», si lo cobrado neto (cobros menos reembolsos) cubre el precio final.
4. «Reservada», si se cobró una reserva y todavía queda saldo.
5. «Con pago pendiente», en cualquier otro caso.

Un pago incobrable no baja el saldo: una venta con un incobrable nunca llega a «Pagada». Y si el primer pago cobrado es una cuota (no una reserva), la venta queda «Con pago pendiente», no «Reservada».

### Los estados de un pago

«Programado», «Cobrado», «Moroso», «Incobrable», «Reembolsado» y «Anulado». Las reglas:

- Solo se cobra un pago programado o moroso. La fecha del cobro no puede ser anterior a la venta ni futura, y el método tiene que estar habilitado.
- Solo se reprograma un pago programado o moroso. Un moroso vuelve a programado si la fecha nueva ya no está vencida.
- Solo un pago moroso se marca incobrable.
- Al revertir un cobro, el pago vuelve a moroso si su vencimiento ya pasó (contando los días de gracia) o a programado si no, y se borra todo lo del cobro: fecha, método y comisión.
- Un reembolso no puede superar lo cobrado neto de la venta. Se guarda como un pago nuevo, negativo y cobrado (no se toca el cobro original). Si devuelve todo lo cobrado, la venta pasa a «Reembolsada» y los pagos pendientes se anulan.
- Cancelar una venta anula los pagos programados y morosos; lo ya cobrado queda como estaba.
- Dar de baja una suscripción anula los cobros programados que faltaban. Los que ya estaban vencidos quedan, para decidir si se cobran o se marcan incobrables; lo cobrado queda como estaba.

### El plan de pagos

- Las cuotas se reparten en centavos exactos: 1.250 en tres cuotas son 416,67 + 416,67 + 416,66. Si en vez de cantidad de cuotas ponés el monto por cuota, la última puede ser menor.
- Las fechas mensuales conservan el día de la primera: si arranca el 31, en febrero cae el último día del mes y en marzo vuelve al 31. También hay cuotas cada semana y cada 15 días.
- Una suscripción no tiene saldo ni cuadre: se carga el importe del ciclo.

### El precio y el descuento

El servidor vuelve a leer el catálogo al guardar. Si el precio de la variante cambió mientras alguien cargaba la venta, la rechaza y muestra el precio nuevo. El descuento no puede ser mayor que el precio. Si supera el tope de descuento del negocio, exige un motivo y que lo cargue alguien con alcance «todas las ventas».

### La mora

Todos los días, desde las 3 de la mañana en la zona del negocio, el sistema pasa a moroso cada pago programado cuyo vencimiento quedó atrás de los días de gracia. Con gracia 0, el que vence hoy todavía no es moroso y el de ayer sí; con gracia 3, el de hace tres días no y el de hace cuatro sí. Los pagos de ventas canceladas, reembolsadas, en disputa o con suscripción cancelada no se tocan. Los días de gracia van de 0 a 60 y arrancan en 0.

El atraso de un cobro se mide en días de calendario, en la zona del negocio, entre el vencimiento original y el día en que se cobró: «puntual», «+3 d» en ámbar, de 8 días en adelante en rojo, y en azul si se cobró antes.

### Las etiquetas de las variantes

- Una venta se agrupa con las etiquetas que su variante tiene hoy, no con las que tenía cuando se vendió. Si cambiás la etiqueta de una variante, sus ventas viejas pasan al grupo nuevo.
- Las etiquetas se comparan sin tildes ni mayúsculas: «Alto ticket» y «alto TICKET» son la misma.
- Una venta de una variante con dos etiquetas cuenta en las dos. Por eso la suma de las filas del resumen puede pasar el total, y la pantalla lo avisa. El total real es el del pie de la tabla.
- Lo que no tiene etiqueta, o una venta sin variante, va a «Sin etiqueta», al final del resumen.
- Filtrar por una etiqueta que ninguna variante tiene no muestra ninguna venta.

### El próximo pago

Es el pago abierto (moroso o programado) con la fecha más vieja, aunque ya esté vencido: es lo que el cliente debe primero. Si está vencido se ve en rojo.

### La comisión del procesador

Al cobrar, el pago guarda congelados el porcentaje, el fijo y el total que se quedó el procesador: el porcentaje sobre lo cobrado más el fijo, sin pasarse nunca del monto cobrado. Cambiar la comisión de un método después no toca los pagos ya cobrados. «Corregir comisión» cambia solo el total (con motivo y sin superar lo cobrado). La ficha muestra cobrado, comisión y neto.

### La asignación automática

Cuando nace un contacto o cambia su atribución (de dónde vino), el sistema revisa las reglas de setter, vendedor y referido. Para cada uno:

1. Si alguien asignó a mano el setter o el vendedor, lo automático ya no los toca nunca (el referido sí se puede seguir asignando).
2. Si el campo ya tiene a alguien y la regla no puede reemplazar, no se toca.
3. Si no, se asigna.

En el reparto equitativo, el turno sigue la lista: después del último asignado va el siguiente que siga activo en el equipo, dando la vuelta. Una regla cuyo destino ya no es válido (una persona que se fue, un contacto que no existe) se saltea. Una condición con un operador que el sistema no conoce no se cumple.

### La atribución de la venta

La venta guarda una copia congelada de un toque del contacto (por defecto, el último). Si el último toque fue directo (por ejemplo, un «hola, quiero comprar» sin origen) y antes hubo uno con origen (contenido orgánico, pauta o un referido), el sistema sugiere ese, explicando el motivo; vos decidís. También se puede cargar la atribución a mano o dejarla sin atribución.

### Automatizaciones

Hay disparadores para «Venta creada», «Cambió el estado de la venta», «Pago creado», «Cambió el estado del pago» y recordatorios «X días antes de un vencimiento» o «X días después de un vencimiento impago», con atajos como «Pago cobrado», «Pago vencido (moroso)», «Venta saldada» o «Reembolso registrado». Se pueden filtrar por producto, variante y estado de pago de la venta. Un mismo cambio dispara cada automatización una sola vez, aunque coincida con dos de sus disparadores. Mover un vencimiento vuelve a habilitar el recordatorio de ese pago.

Los cuatro flujos de cobranza que trae el sistema («Recordatorio 3 días antes», «Vence hoy», «Pago vencido hace 3 días» y «Gracias por completar el pago») se crean en borrador y apagados: se revisan y se publican a mano.

### Quién ve qué

- Owner y Admin ven y manejan todas las ventas y todos los pagos.
- Un Member carga y cobra solo las ventas donde es setter o vendedor. Si carga una venta, tiene que quedar como setter o vendedor (si no, después no la vería). No administra productos ni reglas de asignación.
- Un rol personalizado puede ver todas las ventas o solo las propias, y por separado puede gestionar pagos, eliminar ventas o pagos y configurar ventas y cobranza.
- Eliminar una venta o un pago (por ejemplo, uno duplicado) lo manda a la «Papelera», donde se puede restaurar durante 30 días. No se puede eliminar si tiene un contrato firmado o una comisión que ya está en un gasto.

## Preguntas frecuentes

**¿Por qué una venta quedó «Con pago pendiente» si ya cobré la primera cuota?**
Porque «Reservada» es solo para cuando lo cobrado es una reserva. Si el primer pago es una cuota y queda saldo, la venta está con pago pendiente.

**¿Por qué una venta no pasa a «Pagada» si ya cobré casi todo?**
Revisá si tiene un pago incobrable: ese monto sigue contando como deuda. También puede tener un reembolso que bajó lo cobrado neto.

**¿Por qué un pago que venció hoy todavía no figura como moroso?**
El barrido corre una vez por día y solo marca los pagos vencidos antes de hoy (menos los días de gracia del negocio).

**Cambié el precio de una variante. ¿Cambian las ventas viejas?**
No. Cada venta guarda la foto del producto y del precio de cuando se cargó. El cambio de precio queda en el historial.

**Cambié la etiqueta de una variante. ¿Cambian las ventas viejas?**
Sí, a diferencia del precio. La etiqueta no se guarda en la venta: el agrupado usa la que tiene la variante hoy, así que las ventas viejas se reagrupan solas.

**Cambié la comisión de un método de pago. ¿Se recalculan los cobros viejos?**
No. Cada cobro congela su comisión. Si un cobro puntual quedó mal, usá «Corregir comisión» en ese pago.

**El cliente pagó menos de lo programado. ¿Qué hago?**
Marcalo cobrado con el monto real. El sistema te ofrece una cuota por la diferencia, a 30 días; la creás si querés.

**Asigné a mano el vendedor y ahora las reglas no lo cambian. ¿Es normal?**
Sí. Una asignación a mano bloquea setter y vendedor para siempre frente a las reglas automáticas.

**¿Por qué no puedo cargar un descuento grande?**
Superaste el tope de descuento del negocio. Lo tiene que cargar alguien con alcance sobre todas las ventas y con un motivo.

**¿Cancelar una venta devuelve la plata?**
No. Cancelar anula lo que faltaba cobrar. Para devolver plata hay que «Registrar reembolso».

## Qué no hace

- No cobra solo ni se conecta con una pasarela de pago: cada cobro lo registra una persona (o una automatización con el paso de cobrar).
- No maneja otras monedas: todo es en dólares.
- No crea la cuota por la diferencia de un cobro parcial sin que alguien la acepte.
- No reemplaza un setter o vendedor asignado a mano, aunque cambien las reglas.
- No borra productos ni métodos de pago: se desactivan.
- No publica sola los flujos de cobranza: nacen en borrador.
- No recalcula comisiones de procesador de cobros que ya se hicieron.
