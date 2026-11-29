---
titulo: Comisiones
resumen: Cómo se arman los roles y las reglas de comisión, cómo se genera una comisión por cada pago cobrado, qué pasa con reversiones y reembolsos, y cómo se liquidan en Finanzas.
pantallas:
modulo_plantilla: comisiones
cubre:
  - lib/commissions/rules.cases.json
  - lib/commissions/content-owner.cases.json
  - lib/commissions/when-also-seller.cases.json
  - lib/commissions/status.ts
  - lib/commissions/roles.ts
huella: 82d521f258160b03
---
# Comisiones

Las comisiones responden a una pregunta: por cada pago que entra, ¿quién se lleva cuánto? El negocio define roles (por ejemplo vendedor, setter, contenido, pauta o afiliado) y, para cada rol, reglas con condiciones y montos. Cada vez que un pago queda cobrado, el sistema genera solo las comisiones que corresponden, con una foto de la regla y del cálculo de ese momento. Después se liquidan como un gasto en Finanzas.

Se ven en «Finanzas» → «Comisiones» (o «Mis comisiones» para quien solo ve las suyas).

## Para qué sirve

- Que nadie tenga que calcular a mano cuánto le toca a cada persona por cada cobro.
- Pagar distinto según el producto, la forma de pago, el canal por el que llegó el cliente, la pieza de contenido, la campaña o el anuncio, el número de cuota o el monto de la venta.
- Pagarle al responsable de la pieza de contenido que trajo la venta, o al afiliado que la refirió.
- Juntar varias comisiones en un solo gasto para pagarlas, y saber cuáles ya se pagaron.

## Cómo se usa

### Roles de comisión

1. En «Comisiones», entrá a «Reglas de comisión» y abrí «Roles».
2. Vienen cuatro precargados: «Vendedor», «Setter», «Contenido» y «Pauta». Se pueden renombrar y desactivar, pero no borrar.
3. Creá los tuyos (por ejemplo «Marketing»). Cada rol dice «A quién se le paga»: «El vendedor de la venta», «El setter de la venta», «El responsable de la pieza», «El afiliado de la venta» o «Una persona fija».
4. Guardá con «Guardar roles».

### Reglas

1. En «Reglas de comisión», elegí el rol y tocá «Nueva regla».
2. «Cuándo aplica»: las condiciones. Producto y variante, financiamiento, método de pago, tipo de pago, número de pago (por ejemplo «desde 2» para que no pague la primera cuota), canal, red, pieza puntual, campaña o anuncio de Meta, los parámetros de campaña (fuente, medio, campaña, contenido, término, con «es igual a» o «contiene»), vendedor, setter, tipo de afiliado, monto de la venta y vigencia («Vale desde» y «Vale hasta», mirando la fecha del cobro).
3. «Cuánto se paga»: «Un porcentaje» (hasta 3 decimales) o «Un monto fijo» por pago. Elegí la base: «Cobrado» (lo que pagó el cliente) o «Neto del procesador» (lo cobrado menos lo que se queda el procesador de pagos).
4. «Quién cobra»: la persona del rol o, si lo cambiás, otra persona del equipo.
5. «Retención y vigencia»: «Días de retención» deja la comisión retenida esos días antes de poder pagarse.
6. Ordená las reglas arrastrándolas: el orden importa.
7. Antes de confiar en una regla, usá «Probar con una venta»: elegís una venta real y ves qué regla gana y, si no gana ninguna, qué condición la dejó afuera.

### Ver y corregir comisiones

- La lista muestra cada comisión con su estado, filtros por fechas de cobro, persona, producto y canal, y «Exportar CSV». Tocá una fila para ver la ficha con la regla usada, de dónde vino la venta y su historial.
- «Editar la comisión»: cambiar el monto, la persona o el rol de una comisión pendiente que todavía no está en un gasto, o anularla, siempre con motivo.
- «Asignar persona»: para una comisión «Sin persona».
- «Nuevo ajuste»: una comisión manual, positiva o negativa, con motivo, atada o no a una venta.
- En la ficha de un pago reembolsado, «Ajustar comisiones de este reembolso» abre los ajustes con una sugerencia por persona, que podés editar antes de guardar.

### Liquidar

1. En la lista, tildá las comisiones a pagar (o «Elegir todas las de esta página»).
2. Tocá «Generar gasto de comisiones». Elegí si se arma un gasto por persona o uno solo, y la fecha programada (hoy o hasta 60 días atrás).
3. El gasto aparece en «Finanzas» → «Gastos» con origen «Liquidación de comisiones». Cuando se paga ese gasto, las comisiones quedan «Pagada».

## Cómo decide por dentro

### Cuándo nace una comisión

Cuando un pago entra a cobrado, el sistema revisa cada rol activo. Para cada uno toma la primera regla activa (en el orden de la lista) cuyas condiciones se cumplen y genera una comisión. Si ninguna regla se cumple, ese rol no genera nada en ese pago. Un reembolso nunca genera comisión.

Generar dos veces la misma no es posible: hay una sola comisión por pago y por rol. Repetir el proceso no duplica nada.

Los pagos cobrados antes de configurar las reglas no generan comisiones: el sistema no recalcula el pasado.

### Cómo se leen las condiciones

- Entre condiciones distintas vale «y»; dentro de una misma lista, «o». Ejemplo: producto A o B, y método de pago transferencia.
- Una condición vacía significa «cualquiera».
- Si una condición tiene valores y el dato no existe, no se cumple. Ejemplo: una regla que pide una campaña no aplica a una venta sin campaña.
- Sin toque de origen, el canal de la venta cuenta como «directo».
- Los parámetros de campaña se comparan sin mayúsculas ni espacios de más.
- No hay condiciones escondidas: si el rol «Contenido» tiene que pagar solo lo orgánico, la regla lo tiene que decir.

### A quién se le paga

- Vendedor o setter: la persona de la venta, salvo que la regla nombre a otra. Si la venta no tiene vendedor (o setter), no se genera nada.
- Responsable de la pieza: el responsable de la pieza de contenido que trajo la venta (o, si el toque es de una publicación sin pieza, el responsable de la publicación). Si la venta no vino de ninguna pieza ni publicación, no se genera nada. Si vino de una pieza sin responsable, se genera igual y queda «Sin persona», hasta que alguien la asigne.
- Afiliado: el afiliado de la venta, del equipo o un contacto externo. Sin afiliado, no se genera nada. Si el afiliado es también el vendedor o el setter, por defecto se le pagan las dos comisiones.
- Persona fija: la que dice la regla.
- Si la persona ya no está en el equipo cuando se cobra, por defecto la comisión se genera igual.

### Cómo se calcula el monto

- Porcentaje: base por porcentaje, en centavos exactos; el medio centavo redondea para arriba.
- Neto del procesador: lo cobrado menos la comisión que quedó congelada en ese cobro; nunca menos de cero.
- Ejemplo: una cuota de 500 cobrada con un procesador que cobra 2,9 % más 0,30 (comisión de 14,80). Vendedor al 8 % del neto da 38,82; setter al 5 % de lo cobrado da 25,00; contenido con 15 fijos da 15,00.
- La comisión guarda congelados la regla, la base, el monto y la atribución. Editar la regla después no cambia lo ya generado.

### Los estados de una comisión

Se calculan, en este orden (gana el primero que se cumple):

1. «Anulada».
2. «Sin persona»: no tiene a quién pagarle.
3. «Pagada»: su gasto está pagado.
4. «En gasto»: está en un gasto programado, vencido o por revisar.
5. «Retenida»: todavía no pasaron los días de retención.
6. «Pendiente»: lista para liquidar.

El estado de pago se lee siempre del gasto, nunca se copia.

### Reversiones, reembolsos y anulaciones

- Si se revierte un cobro, sus comisiones libres se anulan solas. Las que ya estaban en un gasto no se tocan: el sistema avisa a Owner y Admin para que decidan un ajuste.
- Un reembolso no cambia nada solo. La salida es un ajuste: si se devuelve la mitad de un pago, para una comisión de 38,82 el sistema sugiere menos 19,41.
- Si se anula el gasto de una liquidación, sus comisiones vuelven a «Pendiente». Si eso no se pudiera hacer, la anulación del gasto falla: nunca quedan comisiones pegadas a un gasto anulado.
- Una comisión no cambia de monto, pago, regla ni tipo: se anula y se genera de nuevo, o se edita a mano. Una editada a mano queda así: ningún recálculo la pisa.

### La liquidación

Al generar el gasto, el sistema deja afuera (y te dice por qué) las anuladas, las que ya están en un gasto, las «Sin persona» y las retenidas. Un grupo cuyo total da cero o menos no genera gasto. Si dos personas liquidan lo mismo a la vez, queda un solo gasto por persona.

### Roles

Un rol no se borra, no cambia su clave ni a quién se le paga, y un precargado sigue siendo precargado. No se puede crear una regla para un rol que no existe o está desactivado.

### Avisos

- La persona recibe un aviso cuando se le genera una comisión (agrupado cada 10 minutos) y cuando se paga su gasto.
- Owner y Admin reciben el aviso cuando hay que revisar una comisión por un cobro revertido.

### Quién ve qué

- Owner y Admin ven todas las comisiones y administran roles, reglas y liquidaciones.
- Ver comisiones es un permiso con alcance: «todas» o solo las que la persona tiene a su nombre. Administrar (roles, reglas, liquidar, asignar, ajustes), editar a mano y eliminar son permisos aparte.
- Un Member ve solo sus propias comisiones, en «Mis comisiones». No ve los gastos ni administra nada.
- Eliminar una comisión que todavía no está en un gasto la manda a la «Papelera» por 30 días.

## Preguntas frecuentes

**¿Por qué este cobro no generó comisión para el vendedor?**
Puede ser que ninguna regla del rol se cumpla (probalo con «Probar con una venta»), que la venta no tenga vendedor o que el rol esté desactivado.

**¿Por qué la comisión de contenido dice «Sin persona»?**
La venta vino de una pieza que no tiene responsable. Asignale una persona a la comisión con «Asignar persona», o cargale un responsable a la pieza para las próximas.

**Cambié el porcentaje de una regla. ¿Se actualizan las comisiones viejas?**
No. Cada comisión guarda la foto de cuando se generó. El cambio vale para los cobros que vengan.

**¿Por qué una comisión dice «Retenida»?**
La regla tiene días de retención y todavía no pasaron desde el cobro. Cuando pasen, queda «Pendiente».

**Reembolsé una venta. ¿Por qué las comisiones siguen igual?**
Porque un reembolso no cambia nada solo. Desde la ficha del pago reembolsado usá «Ajustar comisiones de este reembolso».

**Anulé el gasto de una liquidación. ¿Qué pasa con las comisiones?**
Vuelven a «Pendiente» y se pueden liquidar de nuevo.

**¿Por qué mis reglas no pagan los cobros del mes pasado?**
Las comisiones nacen cuando un pago entra a cobrado. Lo cobrado antes de armar las reglas no se recalcula.

**¿Un Member puede ver cuánto ganan los demás?**
No. Con el permiso de sistema ve solo las comisiones a su nombre.

## Qué no hace

- No paga nada: genera un gasto que alguien paga en Finanzas.
- No recalcula pagos cobrados antes de existir la regla.
- No corrige solo las comisiones por un reembolso ni las que ya estaban en un gasto cuando se revirtió un cobro.
- No une varias reglas de un mismo rol: en cada pago gana una sola.
- La pantalla de reglas no permite hoy elegir «pagar solo la mayor» cuando el afiliado también es vendedor, ni qué hacer si la persona dejó el equipo: se usa el comportamiento por defecto (se pagan las dos y la comisión se genera igual).
- No borra roles: se desactivan.
