---
titulo: Diseñador IA
resumen: Diseños y plantillas con IA o a mano, generaciones para cada persona, publicar con link, verificar certificados, exportar, automatizar y usar en Contenido.
pantallas:
  - /dashboard/disenos
modulo_plantilla: disenador
cubre:
  - lib/designer/verification.cases.json
  - lib/designer/variables/missing.cases.json
  - lib/designer/content-sync.ts
  - lib/designer/automation/node-config.ts
  - lib/designer/screens/export-menu.ts
huella: f1015cd8d34228f8
---
# Diseñador IA

El Diseñador IA arma piezas visuales: carruseles, historias, presentaciones, documentos en PDF, certificados y páginas web. Se pueden hacer con la IA (le contás qué querés), desde una imagen base, cargando un archivo HTML o en blanco. Cada diseño se publica con un link propio o se descarga como PDF o imagen.

Además hay **plantillas**: un diseño con variables (el nombre de la persona, el curso, la fecha) que genera una pieza distinta para cada contacto, a mano, para muchos a la vez o desde una automatización. Cada pieza generada es una **generación**: una copia congelada con su código y, si la plantilla lo permite, un link para verificarla.

## Para qué sirve

- Hacer piezas para redes con la marca del negocio sin salir del sistema.
- Emitir certificados, constancias o diplomas para cada cliente, con un código que cualquiera puede verificar.
- Generar documentos personalizados (una bienvenida, una propuesta) solos, cuando pasa algo (un formulario enviado, un pago).
- Publicar una página web simple o una presentación con un link para compartir.
- Mandar un diseño a Contenido para programarlo en las redes, y que la pieza se actualice sola si cambiás el diseño.

## Cómo se usa

### La lista

En el menú, «Diseñador IA». La pantalla «Diseños y plantillas» tiene el buscador y los filtros «Mostrar» (activos o archivados), «Formato» y «Origen». Cada tarjeta muestra la primera página dibujada en vivo y sus marcas: si es plantilla, cuántas variables tiene, si se verifica, cuántas generaciones lleva, o si la revisión automática encontró algo para mirar. Arriba están «Ajustes» (estilos propios y fuentes) y «Nuevo».

### Crear

1. Tocá «Nuevo».
2. En «Qué querés crear», elegí **Diseño** (una pieza final que se publica con link y, si querés, se descarga) o **Plantilla** (con variables, para generar piezas para cada persona; no tiene link público propio).
3. En «Cómo empezás», elegí una de cuatro: «Con IA» (le contás qué querés y le subís tus fotos, tu logo o referencias), «Desde una imagen» (subís tu diseño base, por ejemplo un certificado hecho en otra herramienta, y le ponés textos y variables encima), «Cargar un archivo HTML» (una landing o presentación que ya tenés; el formato sale del archivo) o «En blanco».
4. Elegí el formato (documento carta o A4, vertical u horizontal; cuadrado; vertical 4:5; historia 9:16; presentación 16:9; página web), el estilo y si es una página o varias.

### Editar

El editor tiene el lienzo, las capas, las páginas, las variables y la configuración. Se agregan y mueven textos, imágenes y formas. La conversación con la IA está a un costado: le pedís cambios en palabras («hacé la portada más llamativa», «más espacio para nombres largos») y la IA los aplica sobre el diseño. Cada guardado queda en el historial de versiones.

### Editar los textos de un HTML cargado

En un diseño que viene de un archivo HTML, un clic sobre un texto lo elige y un doble clic deja escribirlo en un campo encima. Se guarda al salir. En «Capas», debajo de «Página cargada (HTML)», están los mismos textos para editarlos desde la lista. En una plantilla, mientras escribís aparece «Insertar variable». Las imágenes y los estilos de adentro de ese HTML no se editan.

### Publicar y el link

En «Publicar» el diseño queda con un link propio, con el dominio del negocio, por ejemplo https://app.tunegocio.com/d/ABC123. Las opciones son «Permitir descargar» (que quien abre el link pueda bajar el archivo) y, en una página web, «Permitir que aparezca en buscadores». «Despublicar» corta el link enseguida; si lo volvés a publicar conserva el mismo código. Guardar cambios no cambia lo que ve el público: el editor avisa «Hay cambios sin publicar» hasta que publicás de nuevo.

### Exportar

«Exportar» baja el diseño como PDF (todas las páginas), como imágenes PNG (una por página, en un ZIP) o solo la página actual en PNG. En una plantilla el botón es «Exportar prueba»: usa datos de ejemplo y no crea ninguna generación ni link. Una página web no se exporta: se comparte con su link.

### Generar desde una plantilla

- **Para una persona**: «Generar para…», buscás el contacto por nombre, email, teléfono o @usuario, completás lo que falte y generás. Podés elegir «Publicar con link».
- **Para varios**: «Generar para varios…», con los mismos filtros de Contactos. El sistema cuenta a quiénes les toca (solo los contactos que vos podés ver) y los genera en tandas, hasta 500 por vez. Si la plantilla tiene un dato propio sin valor por defecto, no deja generar para varios: todas saldrían fallidas.
- En la lista de generaciones, cada una tiene «Copiar link», «Mandar por email», «Reintentar» (si falló), «Volver a generar» y «Anular».

### Verificar certificados

En una plantilla de formato impreso (carta o A4), en su configuración, prendé «Se puede verificar» y elegí el tipo de documento: Certificado, Constancia, Diploma u Otro (con «Otro» escribís el nombre, hasta 40 caracteres). Cada generación lleva entonces un código y un link de verificación que podés imprimir en la pieza con las variables «Código de verificación» y «Link de verificación». Quien abre ese link ve si el documento es válido o fue anulado.

### Automatizar

Desde una plantilla, «Automatizar» crea un borrador de automatización con «Generar desde plantilla» y «Enviar email». En el lienzo de Automatizaciones, el paso «Generar desde plantilla» elige la plantilla y con qué se llena cada variable: el valor de la plantilla, una variable del disparador o de pasos anteriores, un dato del contacto, la fecha de hoy, un texto fijo o «Combinar…» (por ejemplo, nombre y apellido juntos). «Enviar email» puede adjuntar el PDF de la pieza generada.

### Usar en Contenido

En el editor, «Usar en contenido» ofrece «Crear una pieza nueva» (nace en Borrador en el tablero de Contenido, con la opción de que el copywriter proponga el caption) o «Vincular a una pieza existente», eligiendo en qué red va. Desde una pieza de Contenido también se puede diseñar.

## Cómo decide por dentro

### Publicar es la única puerta

El link público muestra siempre la última versión publicada, nunca el borrador. Guardar a mano, un cambio de la IA o restaurar una versión no cambian lo que ve el público. El link nunca muestra datos del negocio ni de la persona más allá de lo que está en la pieza, y no lleva ninguna marca «Hecho con…». El link tiene un tope de visitas por minuto contra abusos y, salvo una web con «Permitir que aparezca en buscadores», los buscadores no lo indexan.

### Generaciones: copias congeladas

Una generación copia el diseño de la plantilla en ese momento: editar la plantilla después no cambia lo ya emitido. Una generación no se edita ni en el editor ni con la IA; si hace falta otra, se vuelve a generar. Su link solo se muestra cuando está lista (válida) o anulada (con el motivo); mientras tanto dice «Se está preparando». «Anular» no borra nada: el link sigue funcionando pero muestra «anulado» con el motivo (hasta 500 caracteres).

### Si la persona ya tiene una

En una plantilla que se verifica, si la persona ya tiene una pieza válida de esa plantilla, generar a mano avisa y ofrece «Reemplazar la anterior (se anula)». La anterior se anula recién cuando la nueva quedó armada, así nunca queda sin ninguna. Desde una automatización, si ya tiene una válida, el flujo sigue con esa.

### Cómo se completa cada variable

Primero lo que se pasa al generar, después los datos de la persona (el contacto) y por último el valor por defecto de la variable. Si igual falta un dato, decide lo que eligió quien armó la plantilla o el paso: «No generar y avisarme» (lo de siempre en automatizaciones; la generación queda fallida con «Falta: …» y avisa en la campana), «Usar el valor de la plantilla» o «Dejarlo vacío». La fecha de emisión sale en la zona horaria del negocio. Las variables del contacto y del negocio son las mismas que usan las automatizaciones (nombre, nombre para mostrar, email, teléfono, nombre del negocio).

### Verificación

Solo existe en plantillas de formato impreso. No aparece en diseños sueltos, redes, presentaciones ni páginas web. Arranca apagada. Si cambiás una plantilla verificable a un formato que no lo admite, la verificación se apaga sola y el editor avisa «Este formato no admite verificación».

### La IA

Lo que pedís viaja como dato, nunca reemplaza las reglas fijas. La IA sigue reglas de diseño: una idea y un título por página, letra mínima según el formato, todo dentro de los márgenes seguros, contraste suficiente para leer, nada de texto sobre caras, solo fuentes de la lista y, en carruseles, portada con gancho y cierre con llamado a la acción. No genera imágenes: usa las que subiste, colores, degradés y formas. Después de diseñar, una revisión automática mide el resultado y corrige; nunca hace más de dos pasadas. Sobre un HTML cargado solo cambia textos, nunca el diseño. Antes de llamar a la IA se revisa el tope de gasto: si se alcanzó, no se llama.

### Archivos

Las imágenes se aceptan en PNG, JPG o WebP (una imagen base, hasta 20 MB) y se validan por su contenido real, no por la extensión; un SVG se rechaza. Un ZIP cargado no puede tener más de 300 archivos ni pasar de 50 MB descomprimido. Las imágenes exportadas salen al doble de resolución (salvo la web) y el PDF sale en calidad vectorial.

### Contenido y el diseño vinculado

Un diseño vinculado a una pieza de Contenido decide red por red, según el estado de cada una:

- Sin fecha o con fecha tentativa: los archivos se actualizan solos al guardar el diseño (unos segundos después, para juntar los cambios).
- Programada, o con la publicación fallida: no se toca. La pieza avisa «El diseño cambió» y la persona decide si envía los cambios.
- Publicada: nunca se toca.

«Desvincular» deja en la pieza los archivos que ya tiene y solo corta la actualización.

### El paso de automatizaciones

«Esperar el PDF antes de seguir» viene prendido: la pieza se arma en el momento. Si el servicio que arma los archivos falla de forma pasajera, el paso reintenta la misma generación a los 1, 5 y 15 minutos. Si sigue fallando, o si falta un dato con «No generar», ese camino termina y la ejecución queda con fallos, con el motivo. El paso nunca rompe el resto de la automatización. Después del paso quedan disponibles el link, el PDF, el código, el estado y el tipo de documento de la pieza. No se publica sin plantilla elegida, ni con un disparador de formulario sin el formulario elegido.

### Limpieza

Las versiones de más de 30 días se borran, salvo la actual y la última publicada. Las exportaciones sueltas se borran a los 7 días. Los archivos de una generación nunca se borran.

### Quién ve qué

Hay cinco permisos: «Ver diseños y plantillas», «Crear y editar diseños» (también exportar, usar la IA y mandar a Contenido), «Publicar diseños», «Generar desde plantillas» (emitir, reintentar, volver a generar y anular) y «Administrar el Diseñador IA» (estilos propios, fuentes y borrar definitivamente un borrador sin uso). El rol Member de sistema ve y edita, pero no publica, no genera, no anula ni toca los ajustes. Lo que tu rol no permite no aparece en la pantalla.

## Preguntas frecuentes

**Cambié el diseño y el link sigue mostrando lo de antes.**
Es a propósito: el link muestra la última versión publicada. Tocá «Publicar» de nuevo.

**Emití un certificado con el nombre mal escrito. ¿Lo borro?**
No se borra: anulalo con el motivo («nombre mal escrito») y volvé a generarlo. El link del anulado sigue diciendo que fue anulado.

**¿Por qué no aparece «Se puede verificar»?**
Solo está en plantillas de formato impreso (carta o A4). En redes, presentaciones o web no existe.

**Una generación quedó fallida con «Falta: …».**
Le faltó un dato a esa persona y la plantilla está en «No generar y avisarme». Completá el dato en el contacto o cargá un valor por defecto, y tocá «Reintentar».

**¿Puedo descargar una página web como PDF?**
No. Una página web se comparte con su link.

**Edité el diseño y la publicación ya programada en Contenido no cambió.**
Una red programada no se toca sola: la pieza muestra «El diseño cambió» y vos decidís si enviás los cambios. Lo ya publicado nunca cambia.

**¿Puedo generar para todos mis clientes de una vez?**
Sí, con «Generar para varios…» y los filtros de Contactos, hasta 500 por vez. Para más, generá en tandas con otro filtro.

**Dice «Falta conectar el servicio de render».**
El servicio que arma los PDF e imágenes no está configurado en esta instalación. Lo tiene que conectar quien administra el sistema.

## Qué no hace

- No genera imágenes con IA: usa las que subís.
- No edita imágenes ni estilos dentro de un HTML cargado: solo sus textos.
- No exporta páginas web a PDF ni a imagen.
- No cambia una generación ya emitida: se anula y se vuelve a generar.
- No muestra en el link público el borrador ni datos del negocio fuera de la pieza.
- No ofrece verificación fuera de los formatos impresos.
- No actualiza una publicación de Contenido ya programada sin que lo confirmes, ni una ya publicada nunca.
- No genera más de 500 piezas en una sola tanda.
