---
titulo: Afiliados
resumen: Cómo funcionan los links de afiliado de cada producto, cómo se asigna un contacto a un afiliado, cómo pasa a la venta y a las comisiones, y qué ve cada uno en «Mis links».
pantallas:
  - /dashboard/afiliados
modulo_plantilla: ventas
cubre:
  - lib/affiliates/affiliate-assign.cases.json
  - lib/affiliates/affiliate-settings.cases.json
  - lib/affiliates/product-links.cases.json
  - lib/affiliates/sale-inherit.ts
  - lib/affiliates/url.ts
huella: 643745dd7c9c1625
---
# Afiliados

Un afiliado es alguien que trae clientes con su propio link: una persona del equipo o un contacto externo (por ejemplo un cliente que recomienda). Cada afiliado tiene un código, y cada producto tiene sus links públicos. Cuando alguien entra por el link con el código, el sistema le asigna ese contacto al afiliado; si después compra, la venta queda con ese afiliado y puede generarle una comisión.

## Para qué sirve

- Darle a cada persona del equipo, y a afiliados externos, links propios de cada producto para compartir.
- Saber qué afiliado trajo o influyó en cada contacto y en cada venta.
- Pagar comisiones a afiliados con las mismas reglas de comisión del resto del equipo.
- Ver un resumen por afiliado y por producto: referidos, ventas y lo vendido.

## Cómo se usa

### Cargar los links de un producto

1. Entrá a «Ajustes» → «Productos», abrí el producto y buscá la tarjeta «Links».
2. Agregá sus links públicos: «Página de producto», «Landing», «Formulario de registro», «Agenda», «Checkout» u «Otro».
3. Dos son los principales: uno «Para conocer» (página de producto o landing) y uno «Para convertir» (agenda o checkout). Guardá con «Guardar links».
4. Cada link tiene una clave propia que no cambia aunque le cambies el nombre, así los links que ya circulan siguen funcionando.

### Dar de alta afiliados

- Las personas del equipo con el permiso de usar sus links tienen su código; se crea la primera vez («Crear su código»).
- Para un afiliado externo, en «Afiliados» tocá «Agregar afiliado» y elegí el contacto. Queda con su código.

### Compartir

Cada persona entra a «Mis links» desde su menú de usuario. Ahí ve «Links para compartir» de cada producto, con «Copiar con mi código» o «Copiar sin código», y «Tus números» y «Tus referidos». El link que se comparte es corto, del estilo https://app.tunegocio.com/r/ana1234/lk_abc123: lleva a la página del producto con el código adentro.

### La pantalla «Afiliados»

- Pestaña «Resumen»: ventas y referidos por afiliado y por producto.
- Pestaña «Afiliados»: la lista de afiliados con código.
- El engranaje abre «Reglas de afiliados».

### Asignar o cambiar a mano

En la ficha del contacto, el recuadro «Afiliado» permite asignar, cambiar o quitar el afiliado, con motivo. En la ficha de la venta, el afiliado se cambia desde «Editar», también con motivo.

### Las reglas

En «Reglas de afiliados» se decide:

- Cuánto dura «Lo trajo»: de 1 a 120 meses, o de por vida. Por defecto, 12 meses.
- Cuánto dura «Influyó»: de 1 a 3650 días. Por defecto, 90 días, y un clic nuevo del mismo afiliado corre la fecha.
- Qué pasa si entra otro afiliado sobre uno vigente, por separado para «Lo trajo» y para «Influyó»: «Se queda el que estaba» (por defecto), «Gana el último» o «Gana el último, salvo que ya haya comprado».
- Si cuenta solo la primera compra.
- Cómo ve el afiliado los nombres de sus referidos: «Nombre e inicial (Ana P.)», «Nombre completo» o «No mostrar el nombre».

## Cómo decide por dentro

### El link corto

Cuando alguien abre el link corto, el sistema busca el producto con esa clave en el negocio donde existe ese código y redirige al link del producto agregándole el código y los parámetros de campaña del afiliado (fuente «afiliado», medio «referral», la campaña con el nombre del producto y el contenido con la clave del link). Si el link original ya traía alguno de esos parámetros, no lo pisa. El link tiene que estar activo y vigente, y el producto activo. Si no se puede saber con certeza a qué negocio pertenece, no adivina: lleva a la app, nunca a un negocio equivocado.

El link corto solo redirige. La asignación la hace la página de destino, cuando registra la visita del contacto con el código.

### La asignación

La asignación sale solo de dos lugares: del código que trae la visita, o de alguien del equipo con permiso que la carga a mano con motivo. Cuando llega una visita con un código, el sistema decide así:

1. Si el código no existe, o es el código del mismo contacto, no hace nada: nadie es su propio afiliado.
2. Si el contacto ya es cliente, no hace nada.
3. El tipo: «Lo trajo» si es el primer contacto de esa persona con el negocio y entró por el link; si ya conocía al negocio, «Influyó».
4. Si no tiene un afiliado vigente, se asigna. Vence a los meses de «Lo trajo» (o nunca, si es de por vida) o a los días de «Influyó».
5. Si ya tiene vigente al mismo afiliado: con «Influyó» y la renovación prendida, se corre el vencimiento; si no, solo se anota la visita.
6. Si tiene vigente a otro afiliado, manda la regla del tipo que está vigente: se queda el que estaba, gana el nuevo (como «Influyó») o gana el nuevo salvo que el contacto ya tenga una venta.

Las asignaciones vencidas se cierran solas todos los días. Registrar el afiliado nunca hace fallar la visita: si algo sale mal, la visita queda guardada igual.

### La venta

Al cargar una venta, el asistente precarga el afiliado vigente del contacto con su tipo. Si la regla cuenta solo la primera compra y el contacto ya tiene una venta con afiliado, no lo precarga. Si algo falla al copiar el afiliado, la venta se guarda igual, sin afiliado, y se puede asignar a mano.

### Las comisiones

El rol de comisión «Afiliado» paga al afiliado de la venta, sea del equipo o un contacto externo. Las reglas pueden filtrar por tipo de afiliado («Lo trajo» o «Influyó»). Las comisiones se generan por cada pago cobrado, como todas.

Lo ya generado no cambia: si cambiás las reglas de afiliados, valen para los pagos que se cobren desde ahora; si una asignación vence o se cambia, las comisiones ya generadas se quedan como estaban. Una comisión editada a mano no la pisa ningún recálculo.

### Automatizaciones

Hay tres disparadores: «Un afiliado trajo un lead», «Venta de un afiliado» y «Venció la asignación de un afiliado».

### Quién ve qué

- Owner y Admin ven el resumen, la lista, las reglas y asignan a mano.
- «Usar mis links de afiliado» deja ver «Mis links» con el propio código y los propios referidos. Lo tiene también el Member.
- Asignar a mano, dar de alta afiliados externos, ver el resumen y cambiar las reglas son permisos aparte. Un Member no los tiene.

## Preguntas frecuentes

**Un contacto entró por el link de un afiliado pero no quedó asignado. ¿Por qué?**
Puede ser que ya fuera cliente, que ya tuviera otro afiliado vigente y la regla diga «Se queda el que estaba», que el código fuera el suyo propio, o que la página de destino no registre la visita con el código.

**¿Qué diferencia hay entre «Lo trajo» e «Influyó»?**
«Lo trajo» es cuando la persona conoció al negocio por ese link. «Influyó» es cuando ya lo conocía y después entró por el link de un afiliado.

**Cambié las reglas de afiliados. ¿Se recalculan las comisiones?**
No. Las reglas nuevas valen para lo que pase desde ahora; lo ya generado no cambia.

**¿Puedo cambiar el código de un afiliado?**
No. El código no cambia nunca, así los links que ya compartió siguen funcionando.

**Le cambié el nombre a un link del producto. ¿Se rompen los links compartidos?**
No. El link se identifica por su clave, que no cambia con el nombre.

**¿Un cliente puede ser afiliado?**
Sí, como afiliado externo. Pero no puede ser su propio afiliado: entrar con su propio código no hace nada.

**¿Por qué una venta nueva no trae al afiliado del contacto?**
Porque la asignación venció, o la regla cuenta solo la primera compra y el contacto ya tenía una venta con afiliado. Se puede asignar a mano con motivo.

## Qué no hace

- No asigna un afiliado por adivinar: solo por el código de la visita o a mano.
- No le asigna afiliado a quien ya es cliente.
- No paga comisiones fuera de las reglas de comisión: sin una regla para el rol «Afiliado», no se genera nada.
- No cambia comisiones ya generadas cuando cambian las reglas, vence una asignación o se cambia el afiliado.
- No mezcla el afiliado con el «Referido» de la asignación de Ventas: son dos cosas distintas que conviven.
- No cuenta visitas a páginas que no registran el código.
