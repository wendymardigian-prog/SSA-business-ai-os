---
titulo: Formularios
resumen: Cómo se arman, publican y miden los formularios, encuestas, contratos y reportes de fin de día, cómo cada respuesta crea o encuentra el contacto y qué automatizaciones dispara.
pantallas:
  - /dashboard/formularios
  - /dashboard/eod
modulo_plantilla: formularios
cubre:
  - lib/forms/contract/render-match.cases.json
  - lib/forms/contact-config.ts
  - lib/forms/contract/config.ts
  - lib/forms/limits.ts
  - lib/eod/metrics.ts
  - lib/forms/steps.ts
  - lib/forms/partial.ts
  - lib/forms/question-funnel.ts
huella: d4b35c230a3615b6
---
# Formularios

«Formularios» sirve para armar formularios de cualquier tipo, encuestas con puntaje, contratos que se firman y el reporte de fin de día del equipo. Cada formulario se arma en un editor, se publica con un link, se puede poner dentro de cualquier web y se mide.

Cada respuesta puede crear o encontrar el contacto correcto, guarda de dónde vino la persona (campaña, anuncio, página) y puede disparar automatizaciones. Un contrato firmado queda atado al texto exacto que se firmó, con su PDF y la copia por email.

## Para qué sirve

- **Juntar datos sin perder leads**: aplicaciones, registros a una clase, pedidos de contacto. Cada respuesta llega al contacto con su origen.
- **Medir la satisfacción** con encuestas de estrellas o de NPS (la escala de 0 a 10 que separa promotores, pasivos y detractores).
- **Firmar contratos** online, con firma dibujada, PDF, certificado de firma y copia por email.
- **Saber qué hizo el equipo cada día** con el reporte de fin de día, que los setters pueden usar como contador durante la jornada.
- **Disparar automatizaciones**: avisarte, mandar un mensaje de gracias, ponerle una etiqueta, mandar un email distinto según lo que respondió.

## Cómo se usa

### Crear un formulario

1. En «Formularios», tocá «+ Nuevo formulario» y elegí el tipo: «Personalizado», «Encuesta», «Contrato» o «Reporte de fin de día».
2. Se abre el editor. Arriba están las pestañas: «Diseño», «Contacto», «Flows», «Publicar» y «Respuestas» (una encuesta suma «Encuesta», con su panel de NPS). Al costado, «Métricas», «Vista previa» y «Publicar».
3. En «Diseño» ves el formulario como lo va a ver quien responde. Agregás preguntas con «+ Agregar pregunta», las arrastrás para ordenarlas, las duplicás o las borrás, y a la derecha configurás la pregunta elegida o «Después de enviar» (el mensaje de gracias o a dónde lleva).
4. Tipos de pregunta: «Texto corto», «Texto largo», «Email», «Teléfono» (con selector de país), «Número», «Selección única», «Selección múltiple», «Fecha», «Estrellas (1 a 5)», «NPS (0 a 10)», «Archivo», «Casilla de consentimiento», «Campo oculto», «Usuario de red social» y «Link» (tiene que empezar con https).
5. Lo que escribís se guarda solo como borrador. Lo que ve el público cambia recién al tocar «Publicar» (o «Publicar cambios»).

### Vincular las respuestas con contactos

En la pestaña «Contacto»:

- El interruptor «Vincular las respuestas con contactos» decide si una respuesta toca contactos.
- «Si la persona no está en tus contactos»: «Crear el contacto» o «No crear: dejar la respuesta sin contacto».
- «Si la persona ya está en tus contactos»: «Completar solo lo que le falta» o «Actualizar con lo que respondió».
- La tabla dice qué pregunta va a qué dato del contacto. Es lo mismo que «Se guarda en el contacto» en el panel de cada pregunta. Al agregar una pregunta de email, teléfono, red social o un texto corto llamado «nombre», se vincula sola.

### Publicar y compartir

En «Publicar» tenés el link (del estilo https://app.tunegocio.com/f/tu-formulario), el código para insertarlo en tu web (dentro de la página o como botón flotante) y el armador de links con datos cargados para un contacto. A la derecha, el «Estado» («Pausar», «Reanudar», «Archivar», «Restaurar») y las «Versiones». Al pegar el link en WhatsApp o una red se ve una tarjeta con el título y una imagen con la marca del negocio.

### Una pregunta por pantalla

En «Diseño», con el formulario elegido (sin ninguna pregunta seleccionada), «Formato» deja elegir entre «Todo en una página» (como siempre) y «Una pregunta por pantalla». En la segunda:

- Hay una pantalla de inicio con el título, la introducción, una imagen opcional y un botón para empezar («Empezar» si no escribís otro). Se puede apagar y el formulario arranca en la primera pregunta.
- Aparece una pregunta por vez, con una barra de avance y los botones «Anterior» y «Siguiente». Enter pasa a la siguiente. Al elegir una opción, unas estrellas o un puntaje de 0 a 10, pasa sola.
- «Siguiente» no deja avanzar si la pregunta es obligatoria y está vacía o mal escrita. Las preguntas que una condición oculta se saltean.
- En un contrato, la última pantalla es el texto para firmar.

### Ver y exportar respuestas

En «Respuestas» la barra tiene el buscador, el botón de fecha (arranca en el histórico completo), «Filtros», «Agrupar por», «Columnas» y «Exportar CSV». Podés filtrar y agrupar por país (sale del prefijo del teléfono), fuente, medio, campaña o contenido. Un clic en una respuesta abre su detalle, con la atribución y el vínculo con el anuncio, que se puede corregir.

En «Filtros» → «Estado» → «Incompletas (sin enviar)» ves lo que la gente fue completando sin enviar: qué respondió, hasta qué pregunta llegó, de dónde vino y su contacto si se creó. Las incompletas se guardan siempre.

En «Métricas», «Por pregunta» muestra cuántas personas vieron cada pregunta, cuántas la completaron y cuántas se perdieron contra la pregunta anterior. Cuenta desde que existe esta medición.

### Un contrato

1. Creá un formulario de tipo «Contrato» y en «Diseño» elegí el modo: «Aceptación de términos» (un texto igual para todos, después las preguntas, la casilla y la firma) o «Contrato» (primero los datos de la persona, después el contrato armado con esos datos, la casilla y la firma).
2. El texto se escribe con formato (títulos, negrita, cursiva, listas, links). En modo «Contrato» podés usar variables: respuestas, datos del contacto, datos de la venta, el nombre del negocio y la fecha.
3. Con «Firma de ambas partes» (solo en modo «Contrato»), el negocio firma una vez (dibujada o subida, con nombre y cargo) y esa firma va al lado de la de la persona.
4. Configurá las copias: a quién firmó siempre, hasta 3 direcciones más y, con «Mandarme una copia firmada» (prendido por defecto), al Owner. En «Correo de la copia» podés escribir el asunto y el texto del email que recibe quien firma. Para mandarlo a su próximo paso, seleccioná un texto, tocá Enlace y «Elegir del sistema»: un formulario va con el link personal de quien firmó (con su servicio y su venta) y una agenda, con su nombre y su email ya cargados.
5. En «Después de enviar», «Mostrar el botón «Descargar contrato»» le deja a la persona bajar su copia en el momento.

### El reporte de fin de día

1. «+ Nuevo formulario» → «Reporte de fin de día» → en «¿Para qué rol?» elegí «Setters (con canales)» (Instagram, WhatsApp, LinkedIn y otros, cada uno con sus preguntas) u «Otro rol» (solo preguntas propias, sin canales). Esto no se cambia después.
2. En «Configuración» elegís quién lo completa (todo el equipo, ciertas personas o ciertos roles), cuántos días hacia atrás se puede cargar (de 0 a 31; por defecto 7), si se puede corregir después de enviar y el recordatorio.
3. Cada persona lo completa con su sesión iniciada en «Mi reporte del día» (aparece en el menú solo si está en la audiencia de algún reporte publicado). Los números tienen botones de menos y más.
4. Los resultados están en la pestaña «Reportes» del formulario: una fila por persona y día, totales por canal y en total, y «Pendientes de hoy».

## Cómo decide por dentro

### Publicar y versiones

- Cada publicación crea una **versión que no se puede cambiar nunca**, ni siquiera desde el servidor. Cada respuesta apunta a la versión con la que se respondió y guarda los nombres de las preguntas de ese momento: renombrar una pregunta después no cambia las respuestas viejas.
- Un formulario en borrador, pausado, archivado o que no existe se ve igual para el público: «no disponible». Así nadie puede adivinar qué formularios hay.
- La página pública nunca recibe el valor de un campo oculto fijo, el mapeo al contacto, las etiquetas ni los avisos al equipo.
- Si se republica mientras alguien completaba y lo que mandó ya no vale, se le pide que revise. Un envío desde la web propia del negocio puede llegar sin decir de qué versión es: entonces se usa la publicada en ese momento.

### El envío, paso a paso

1. **Tope por dirección de internet**: 60 envíos por hora en total y 30 por hora en el mismo formulario. Son holgados a propósito: una oficina o un evento comparten la misma conexión.
2. Que el formulario esté disponible.
3. **No se duplica**: si el mismo envío llega dos veces (doble clic, mala conexión), queda una sola respuesta.
4. **Anti-spam**: un campo trampa invisible. Si viene lleno, se responde «éxito» sin guardar nada. No hay captcha: publicar no depende de ninguna configuración externa.
5. **Validación completa en el servidor**, con las mismas reglas que en la página (lo que una condición oculta se descarta).
6. Los archivos se revisan por su contenido real, no por el nombre.
7. Se guardan en una sola operación el contacto, la respuesta, la firma si es un contrato y el evento para las automatizaciones.
8. Después, el toque de atribución, el aviso al equipo y la limpieza. Si alguno falla, la respuesta igual queda guardada.

### Lo que se guarda mientras completan

- En todos los formularios, cada respuesta se guarda apenas la persona sale del campo o pasa a la siguiente pregunta, y también al cerrar la pestaña. Solo se guarda lo que está bien escrito; los archivos y la firma, recién al enviar. Junto con las respuestas va la dirección completa por la que entró, con todos sus parámetros.
- Si la persona cierra y vuelve a abrir el link en el mismo navegador, sigue donde quedó (durante 30 días), con un botón «Empezar de nuevo».
- Pasado el tiempo de «sin terminar» sin actividad, si dejó un dato que la identifica (email, teléfono, WhatsApp o un usuario de red) y el formulario vincula contactos, se crea o se encuentra su contacto con la misma regla de siempre, se anota de dónde vino y arranca «Formulario sin terminar». Un contacto creado así queda «Sin suscribir»: no recibe emails de marketing hasta que acepte.
- Para «Por pregunta», cada visita anota qué preguntas vio (en «Una pregunta por pantalla», cuando se le muestra; en «Todo en una página», cuando aparece en pantalla al bajar) y cuáles completó. Una visita que solo miró no aparece en «Incompletas».

### Cómo se encuentra o se crea el contacto

- Con el interruptor apagado, **la base no crea, no vincula ni actualiza ningún contacto**, aunque llegue un link personal. La respuesta queda «Sin contacto», no dispara automatizaciones y una encuesta no puede limitarse a «una vez por contacto». Apagarlo no borra el mapeo.
- Con el interruptor prendido, se busca por **teléfono** (también contra el WhatsApp guardado del contacto), después por **email**, después por los usuarios de **Instagram**, **TikTok**, **X** y **LinkedIn**. **Nunca por nombre.** Facebook y YouTube se guardan, pero no sirven para identificar a nadie.
- Gana el primero que encuentra un contacto (si hay varios, el más antiguo). Si otro dato apunta a un contacto distinto, queda anotado como conflicto y el detalle de la respuesta lo dice («El @ de Instagram coincide con otro contacto»).
- Los usuarios de redes se guardan sin la arroba y en minúsculas (LinkedIn, como la dirección del perfil). Uno con formato inválido es un error de la pregunta.
- **El @ de Instagram de un contacto que ya tiene la conversación de Instagram vinculada nunca se pisa**, ni con «Actualizar con lo que respondió». Un teléfono o un email que ya es de otro contacto tampoco se escribe.
- «Actualizar con lo que respondió» nunca borra un dato con una respuesta vacía.
- Dos respuestas al mismo tiempo con el mismo dato nuevo dejan un solo contacto.
- El país se entiende por código o por nombre (en español o inglés); si no se reconoce, no se guarda en el contacto y el detalle lo avisa.

### De dónde vino: la atribución

- Cada respuesta guarda las etiquetas de campaña de la dirección, los identificadores de clic de cada plataforma, los del anuncio y las cookies de los anuncios. Si la dirección trae un dato nuevo, gana; si no, vale el último guardado. **La primera visita nunca se pisa.**
- Se guarda también la **dirección de entrada completa**, sin los datos que identifican a la persona (claves, códigos de acceso).
- «De dónde vino» suele ser solo un dominio (por ejemplo, instagram.com): los navegadores no dejan ver la página exacta anterior.
- Para el contacto, la respuesta es un toque: si es nuevo, es su primer y último toque; si ya existía, pasa a ser el último y el primero no cambia.

### La web propia del negocio

Una web externa (otro dominio) puede mandar sus formularios directo al sistema. En «Ajustes» → «Integraciones» → «Tu sitio web» se cargan los dominios permitidos, exactos y con https. Un envío desde un dominio que no está en la lista se rechaza y no se guarda. Un envío con archivos o firma puede pesar hasta 35 MB; uno solo de texto, hasta 64 KB.

Una pregunta de consentimiento vinculada a «Suscripción a emails de marketing» decide la suscripción: sin marcar y con un contacto nuevo, queda «Sin suscribir»; marcada, solo saca de «Sin suscribir» (nunca deshace una baja, un rebote ni una queja).

### Encuestas

- El puntaje (estrellas o NPS) es obligatorio y se valida al publicar.
- NPS: 9 y 10 son promotores, 7 y 8 pasivos, de 0 a 6 detractores.
- «Una vez por contacto»: si el contacto ya respondió, no vale una segunda. Una respuesta marcada como spam no cuenta. Con un link personal, la página dice «Ya respondiste» antes de mostrar el formulario.
- El panel de «Encuesta» calcula el NPS, la distribución y la evolución con las respuestas que vos podés ver.

### Contratos: la huella y la firma

- Al publicar, el texto del contrato se congela en esa versión con su **huella** (un código único calculado sobre el texto exacto). Al firmar se vuelve a calcular; si no coincide, la firma no se guarda.
- **En modo «Contrato», el texto que se firma lo arma el servidor** con la plantilla publicada y las respuestas ya validadas. Nada de lo que manda el navegador entra. La base comprueba que sea la plantilla con **solo los huecos de las variables completados**: si cambió cualquier otra palabra, se rechaza. Ese texto firmado tiene su propia huella.
- La firma guarda la versión, las huellas, quién firmó, la hora del servidor, la imagen de la firma y los datos legales del momento. **Nada de eso se puede cambiar después**, ni desde el servidor.
- Publicar una versión nueva no toca las firmas de la anterior. Cambiar la firma del negocio tampoco: cada firma guarda la imagen que se usó.
- En modo «Aceptación de términos» el texto no puede tener variables: no deja publicar. En modo «Contrato», una variable que no existe tampoco deja publicar. Los datos de la venta (incluido el plan de pagos, cada pago con monto, estado y fecha) solo se completan cuando la persona entra con un link personal de esa venta.
- **El PDF** se genera unos segundos después de firmar, con la versión y la huella al pie de cada página. En modo «Contrato» suma una hoja de «Certificado de firma». Si el negocio tiene logo y el formulario lo muestra, va arriba de la primera hoja.
- **Las copias por email** se reintentan solas si el proveedor de email falla. Después quedan visibles como «No se pudo generar» o «No enviado», con «Regenerar PDF» y «Reenviar copia». **La firma queda guardada igual.**
- **Tope contra abusos**: más de 3 copias automáticas por día a la misma dirección desde el mismo formulario y la copia no sale (queda «No enviado» con el motivo). Un reintento o un «Reenviar copia» no cuentan.
- «Descargar contrato» da un link que dura 24 horas. Ver el PDF desde el panel es un link de un minuto, solo para quien puede ver esa respuesta.
- El editor te avisa si la copia no va a poder salir (por ejemplo, el proveedor de email sin conectar o sin remitente).

### Automatizaciones

- Hay un disparador por tipo: «Se envió un formulario», «Se respondió una encuesta» y «Se firmó un contrato». Cada respuesta genera un solo evento.
- Desde la pestaña «Flows» del formulario podés crear una automatización o usar una plantilla de un clic (avisarme por email, mensaje de gracias, ponerle una etiqueta, alerta por detractor, email distinto según una respuesta). Las plantillas nacen apagadas.
- En el editor de pasos, el disparador es fijo. «Solo si…» decide si la automatización arranca. «Condiciones» reparte en caminos: va por el primero que se cumple y, si ninguno, por «Si no». Las condiciones comparan el valor real de la respuesta, no su texto.
- «Probar condiciones» muestra por qué camino iría una respuesta real o datos cargados a mano, sin mandar ni guardar nada.
- Una condición sobre una pregunta que ya no existe no se cumple.
- Sin contacto vinculado, una respuesta no dispara automatizaciones.
- «Si alguien no termina» (en la misma pestaña): elegís cuánto tiempo sin actividad cuenta como «sin terminar» (de 15 minutos a 24 horas; 30 minutos si no elegís) y «Crear la recuperación» arma una automatización con el disparador «Formulario sin terminar». Si la persona vuelve y envía, la recuperación que estaba esperando se cancela sola.

### El reporte de fin de día

- **La persona que reporta es siempre la de la sesión**, nunca alguien elegido de una lista. No tiene link público ni se puede insertar en una web.
- **El día es el de la zona horaria de cada persona**. Nunca se carga una fecha futura, y hacia atrás solo los días que permite la configuración. A medianoche el reporte no cambia de fecha solo: pregunta si lo enviás o empezás el de hoy.
- **El borrador no se pierde**: se guarda en el navegador en cada cambio y en el servidor a los pocos segundos, también al cerrar la pestaña, con reintentos si no hay conexión.
- **Dos pestañas o dos dispositivos**: los números se suman por diferencia (si tenías 10 y sumaste 3 en la compu y 2 en el celular, quedan 15). En los textos gana el último.
- Un reporte por persona, formulario y día: un doble clic deja uno solo.
- **Las métricas**: cada pregunta numérica dice qué mide (conversaciones nuevas, seguimientos, respuestas, links enviados, llamadas agendadas, horas, rendimiento o una propia). La misma métrica en canales distintos se suma en el total. Un valor vacío no suma: nunca se inventa un cero. Lo de un canal que la persona no eligió ese día no se guarda ni suma.
- Si el reporte se puede corregir, mientras se corrige lo enviado no cambia: los demás siguen viendo la versión enviada hasta que se envía la corrección, que queda en el historial.
- Sus automatizaciones son sobre la persona, sin contacto: «Se envió un reporte de fin de día», solo el primer envío del día o también cada corrección. Pueden mandar un email, avisar en la campana, esperar o repartir con «Condiciones», pero no mandar mensajes a un contacto.
- El recordatorio llega a la campana a la hora elegida, en la zona de cada persona, una vez por día, solo a quien no envió el de hoy.

### Quién ve qué

- **Owner y Admin**: todos los formularios y todas las respuestas, también las que no tienen contacto.
- **Otras personas con permiso para ver formularios**: las respuestas de los contactos que ven (la misma regla que la lista de contactos). Una respuesta sin contacto no la ven.
- **Armar, publicar y cambiar formularios** pide el permiso de administrar formularios.
- **Reportes de fin de día**: cada persona ve los suyos (enviados y borradores). Owner, Admin y quien tiene permiso para ver los de todos ven los enviados de todo el equipo. Los borradores ajenos no los ve nadie.
- Los totales de las métricas de un formulario son del formulario entero.

## Preguntas frecuentes

### ¿Se guarda lo que alguien escribió aunque no envíe el formulario?

Sí, siempre. Está en «Respuestas» → «Incompletas». Si dejó su email o teléfono, pasado el tiempo de «sin terminar» tiene su contacto y podés escribirle con una automatización.

### ¿Por qué una respuesta aparece «Sin contacto»?

Porque el interruptor de contactos está apagado, porque el formulario está en «No crear: dejar la respuesta sin contacto» y la persona no existía, o porque no respondió ninguna pregunta que la identifique (teléfono, email o un usuario de red).

### Cambié una pregunta y no se ve en el link. ¿Por qué?

Porque los cambios quedan en borrador hasta que tocás «Publicar cambios».

### ¿Se puede editar un contrato que ya firmaron?

Podés publicar una versión nueva del texto para las firmas que vengan. Las firmas ya hechas quedan atadas al texto que se firmó y no cambian.

### La persona firmó pero no le llegó la copia. ¿Qué hago?

Mirá el estado de la copia en la respuesta. Si dice «No enviado», el motivo está ahí (por ejemplo, el tope de 3 copias por día a esa dirección, o el proveedor de email sin conectar). Podés tocar «Reenviar copia».

### ¿Por qué esta respuesta se vinculó con otro contacto?

Porque coincidió primero por un dato con más prioridad (teléfono antes que email, email antes que redes). Si otro dato apuntaba a un contacto distinto, el detalle lo muestra como conflicto y podés revisarlo.

### ¿Por qué no hay captcha?

La protección es el campo trampa invisible, el tope de envíos por conexión y que un mismo envío no se guarde dos veces. Así publicar no depende de configurar un servicio externo.

### ¿Puedo poner el formulario en mi propia web?

Sí: con el código de «Publicar» (el formulario se ve dentro de tu página) o, si tu web manda los datos por su cuenta, cargando tu dominio en «Ajustes» → «Integraciones» → «Tu sitio web».

### Un setter cargó su reporte en dos dispositivos. ¿Se duplicaron los números?

No. Los números se suman por diferencia y queda un solo reporte por persona y día.

### ¿Por qué un vendedor no ve algunas respuestas?

Solo ve las respuestas de los contactos que puede ver, y no ve las que no tienen contacto.

## Qué no hace

- No tiene captcha.
- No busca ni une contactos por nombre.
- No cambia una versión publicada ni las respuestas o firmas que ya existen.
- No toca contactos con el interruptor de contactos apagado, aunque la persona llegue con un link personal.
- No usa los datos de una venta en un contrato si la persona no entró con el link personal de esa venta.
- No incluye emojis en el PDF de un contrato (el editor lo avisa).
- No le muestra a otras personas las respuestas sin contacto: solo a Owner y Admin.
- No ofrece link público, embed ni contacto para el reporte de fin de día, ni deja que alguien cargue el reporte de otra persona.
- No convierte la dirección de la página anterior en una dirección completa cuando el navegador solo da el dominio.
