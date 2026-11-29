---
titulo: Finanzas
resumen: Cómo se cargan y pagan los gastos, cómo funcionan los recurrentes y los gastos automáticos, y qué muestra el Resumen de ingresos, gastos y resultado.
pantallas:
  - /dashboard/finanzas
modulo_plantilla: finanzas
cubre:
  - lib/finance/auto-expenses.cases.json
  - lib/finance/expense-status.ts
  - lib/finance/recurrence.ts
  - lib/finance/generate-recurring.ts
  - lib/finance/metrics.ts
huella: 5560e51c103d4a00
---
# Finanzas

Finanzas junta lo que sale del negocio: los gastos cargados a mano, los que se repiten (alquiler, herramientas, sueldos), los que el sistema calcula solo (la comisión de cada procesador de pagos y la pauta de Meta) y la liquidación de las comisiones del equipo. El «Resumen» los cruza con lo cobrado en Ventas y muestra cuánto entró, cuánto salió y cuánto quedó.

Todo es en dólares, en centavos exactos, y las fechas son días del calendario en la zona horaria del negocio.

## Para qué sirve

- Registrar cada gasto con su proveedor, su categoría, su fecha y su comprobante.
- Armar plantillas de gastos que se repiten para que el sistema los cree solos en cada fecha.
- No tener que cargar a mano la comisión que se queda cada procesador de pagos ni lo que se gastó en anuncios de Meta.
- Ver en una pantalla ingresos, gastos, resultado, margen, costo de adquisición y lo que hay que pagar en los próximos 30 días.

## Cómo se usa

### Las pestañas

«Finanzas» tiene las pestañas «Resumen», «Gastos», «Recurrentes», «Proveedores» y «Comisiones» (para quien solo ve sus propias comisiones, esa pestaña se llama «Mis comisiones» y es la única que ve). Las categorías y los gastos automáticos se configuran en «Ajustes» → «General» → «Finanzas».

### Cargar y pagar un gasto

1. En «Gastos», tocá «Nuevo gasto». Cargá concepto, monto, proveedor, categoría y fecha. Si ya se pagó, poné la fecha de pago; si no, la fecha en que se va a pagar.
2. Abrí el gasto para ver su ficha. Según su estado, las acciones son: «Confirmar monto», «Editar fecha», «Reprogramar», «Pagar», «Anular» o «Revertir pago».
3. Podés adjuntar el comprobante y exportar la lista con «Exportar CSV».

### Gastos que se repiten

1. En «Recurrentes», tocá «Nueva plantilla».
2. Elegí la frecuencia: cada semana (o cada N semanas, en un día de la semana), quincenal (el 15 y el último día de cada mes), mensual (un día del mes) o anual (un día de un mes). Poné desde cuándo y, si querés, hasta cuándo.
3. Elegí si el monto es fijo o variable y cómo se cobra: «Débito automático» (se descuenta solo) o a mano. Con «Crear con anticipación» el gasto aparece unos días antes de su fecha.
4. Una plantilla se puede pausar y reactivar.

### Proveedores

En «Proveedores» se dan de alta con «Nuevo proveedor» y se ve cuánto se les pagó. Un proveedor que ya no se usa se archiva.

### Gastos automáticos

En «Ajustes» → «General» → «Finanzas», sección «Gastos automáticos»:

1. «Comisiones de procesadores»: una fila por cada método de pago del negocio. Prendé los que quieras, elegí categoría, proveedor y «Cómo se cobra» («Se descuenta solo» o «Se paga a mano»).
2. «Pauta de Meta»: una fila por cuenta publicitaria conectada, con las mismas opciones. Si no aparece ninguna, primero hay que conectar Meta en «Integraciones».
3. «Cierre del mes»: «Cerrar automáticamente a los» N «días de terminado el mes».
4. Guardá. El cálculo lo hace el trabajo diario; si no querés esperar, usá «Calcular ahora».

### Categorías

Vienen 12 categorías precargadas, cada una en un grupo: «Adquisición» (lo que cuesta conseguir clientes), «Entrega» (lo que cuesta cumplir lo vendido), «Operación» (lo que cuesta tener el negocio andando) u «Otro» (impuestos y lo demás). Las precargadas se renombran, se recolorean y se cambian de grupo, pero no se archivan. Las que crees vos se archivan cuando no las uses más.

## Cómo decide por dentro

### Los estados de un gasto

- «Por revisar»: falta el monto (lo dejó una plantilla variable).
- «Programado»: tiene fecha de pago y todavía no llegó, o es hoy.
- «Vencido»: la fecha ya pasó y no se pagó.
- «Pagado»: tiene fecha de pago efectiva.
- «Anulado»: final, no se edita más.

Lo que se puede hacer depende del estado: por revisar admite confirmar el monto, pagar o anular; programado, editar la fecha, pagar o anular; vencido, reprogramar, pagar o anular; pagado, solo revertir el pago. Un gasto pagado no se anula directo: primero se revierte y después se anula, así queda en el historial que se pagó y se deshizo. Todos los días el sistema pasa a vencido lo programado cuya fecha ya pasó.

Un gasto cargado a mano o un ajuste se pueden eliminar (van a la «Papelera», con 30 días para restaurarlos). Los automáticos no se eliminan, se anulan, porque el sistema los volvería a crear.

### Los recurrentes

- Mensual: el día elegido o, si el mes no lo tiene, el último día (un 31 cae el 30 o el 28 según el mes). Anual: igual, y un 29 de febrero cae el 28 en los años que no son bisiestos.
- Semanal: la primera fecha es el primer día elegido a partir del inicio; desde ahí, cada N semanas, sin correrse.
- La fecha de fin se compara contra la fecha de pago.
- Cómo nace cada gasto: una plantilla variable lo crea «Por revisar» con monto cero; una fija con débito automático lo crea «Pagado» en su fecha; una fija a mano lo crea programado (o vencido, si su fecha ya pasó).
- El gasto copia los datos de la plantilla en ese momento. Editar la plantilla después no cambia los gastos que ya nacieron.
- Si cambiás la frecuencia o la anticipación, o reactivás una plantilla pausada, la cuenta vuelve a empezar desde hoy: no se crean de golpe las fechas que quedaron atrás (la pantalla te avisa cuáles se saltearon).
- El trabajo diario se pone al día con lo que faltó, mirando hasta unos dos meses atrás. Repetirlo no duplica nada.

### Los gastos automáticos

Hay un solo gasto por método de pago (o por cuenta de Meta) y por mes. Cada día se recalcula entero para el mes actual y los dos anteriores; nunca se le «suma lo nuevo». La comisión del mes es la suma de las comisiones congeladas en los cobros de ese método, en el mes del negocio (un reembolso no devuelve la comisión). La pauta suma solo el gasto a nivel de cuenta (nunca campañas, que duplicarían el número) y solo de cuentas en dólares.

Con cada recálculo el sistema decide:

1. Si no existe y el total es mayor que cero, lo crea con fecha el último día del mes. Nace programado; si se paga a mano y el mes ya terminó, nace vencido.
2. Si no existe y el total es cero, no crea nada.
3. Si existe sin pagar y el total cambió, actualiza el monto. Si no cambió, no hace nada.
4. Si existe sin pagar y el total quedó en cero, lo anula solo. Si después vuelve a haber total, lo reactiva.
5. Si lo anuló una persona, no lo toca más.
6. Si ya está pagado y el total cambió, no toca el monto: marca la diferencia y te avisa. Vos elegís «Crear ajuste» (un gasto extra, positivo o negativo, por la diferencia) o «Ignorar» (con motivo). Una diferencia ignorada no se desanda sola y una ya marcada no se vuelve a avisar.

Si se cobra solo, el gasto se marca pagado solo cuando el mes terminó hace los días de «Cierre del mes» (3 por defecto). Con 0, se cierra el día siguiente al último del mes. Apagar un automático no borra su configuración ni los gastos que ya creó.

### El Resumen

- El período por defecto es «Este mes», en la zona del negocio.
- «Ingresos cobrados» son los pagos cobrados de Ventas; los reembolsos restan solos.
- «Gastos pagados» son los gastos en estado pagado, por su fecha de pago. Un ajuste negativo resta. Los anulados y por revisar nunca suman.
- «Resultado» es ingresos menos gastos. «Margen» es el resultado sobre los ingresos; sin ingresos (o con ingresos negativos por reembolsos) se ve «—», nunca 0 %.
- «Costo de adquisición» es lo pagado en categorías del grupo «Adquisición» dividido por las ventas nuevas del período; sin ventas nuevas, «—».
- La variación contra el período anterior se ve «—» si el anterior fue cero.
- Además: reparto «Por categoría» y «Por grupo» (los porcentajes suman exactamente 100), «Top proveedores», «Tendencia de 6 meses» y «Por pagar en los próximos 30 días», por semana.
- Cambiar el grupo de una categoría cambia también cómo se ve su historia en el Resumen, porque el grupo se lee de la categoría.

### Quién ve qué

- Owner y Admin ven y administran todo.
- Ver Finanzas (los gastos, recurrentes, proveedores, el Resumen y exportar) es un permiso; administrar gastos (crear, pagar, anular, plantillas, proveedores, categorías y automáticos) es otro; eliminar gastos, otro.
- Un Member no ve los gastos ni el Resumen: entra a Finanzas solo para ver sus propias comisiones.

### Si algo falla

El trabajo diario hace sus pasos por separado (crear recurrentes, recalcular automáticos y cerrar meses viejos, vencer lo programado, avisar). Si uno falla, los demás igual corren y el trabajo se reintenta después. Si no se pueden leer las cuentas de Meta, la pantalla lo avisa y no cambia nada.

## Preguntas frecuentes

**¿Por qué la comisión del procesador de este mes cambió de un día para otro?**
Porque se recalcula entera cada día con los cobros del mes. Si entró un cobro nuevo o se revirtió uno, el número cambia mientras el gasto no esté pagado.

**Ya pagué el gasto de comisiones y el sistema me avisa una diferencia. ¿Qué hago?**
Un cobro del mes cambió después de que lo pagaste. Elegí «Crear ajuste» si querés que la diferencia quede registrada, o «Ignorar» con el motivo.

**Edité una plantilla recurrente y los gastos ya creados no cambiaron. ¿Por qué?**
Cada gasto copia los datos de la plantilla al nacer. Lo que edites vale para los próximos.

**¿Por qué el margen aparece con una raya?**
Porque no hubo ingresos en el período (o los reembolsos dejaron el ingreso en negativo): no hay margen para calcular.

**¿Por qué un gasto variable aparece «Por revisar» con monto cero?**
Porque la plantilla es variable: el sistema crea el gasto en su fecha y vos confirmás el monto real con «Confirmar monto».

**No me aparece la pauta de Meta en los automáticos.**
Hay que tener Meta conectado en «Integraciones» con al menos una cuenta publicitaria. Solo se suman cuentas en dólares.

**¿Puedo anular un gasto pagado?**
Primero «Revertir pago» y después «Anular».

**¿Por qué una categoría precargada no se puede archivar?**
Porque la usan los gastos automáticos. Podés renombrarla o cambiarle el grupo.

## Qué no hace

- No paga nada: registra pagos que hizo una persona (o que el banco descuenta solo).
- No se conecta con el banco ni importa extractos.
- No maneja otras monedas: todo es en dólares, y la pauta de cuentas en otra moneda no se suma.
- No crea de golpe las fechas viejas de una plantilla cuando se reactiva o se cambia su frecuencia.
- No corrige solo un automático ya pagado: la diferencia la resuelve una persona.
- No suma a los ingresos nada que no sea un pago cobrado en Ventas.
