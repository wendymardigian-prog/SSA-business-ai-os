---
titulo: Usar Claude con el sistema (MCP)
resumen: Cómo se conecta Claude u otra inteligencia artificial al sistema con el conector MCP, y cómo usarlo como centro de ayuda, para que haga cosas por vos o para que te muestre en pantalla dónde se hace cada una.
pantallas:
  - /dashboard/cuenta
cubre:
  - lib/mcp/server.ts
  - lib/mcp/help.ts
  - lib/mcp/tools/help.ts
  - app/api/mcp/route.ts
huella: 3dfe971259c80096
---
# Usar Claude con el sistema (MCP)

El conector MCP une Claude (u otra app de inteligencia artificial que acepte conectores MCP) con el sistema. Una vez conectado, le hablás a Claude como a una persona del equipo que conoce el sistema de memoria: le preguntás cómo funciona algo, le pedís que lo haga o que te muestre dónde se hace.

No hace falta instalar nada: alcanza con pegar una dirección en Claude. La única excepción es opcional: si querés ver a Claude hacer las cosas en la pantalla, necesitás la extensión Claude in Chrome en tu navegador.

## Para qué sirve

- **Centro de ayuda:** preguntar «¿cómo se asigna un chat?», «¿por qué este lead no tiene anuncio?» o «¿cómo conecto WhatsApp?» y recibir la respuesta del manual del sistema, con el capítulo de donde sale y el link a la pantalla.
- **Que lo haga por vos:** «agendale una reunión a Ana el martes a las 10», «¿cuántos leads entraron esta semana por anuncios?», «subí este PDF a Conocimiento». Claude lo hace con tus mismos permisos.
- **Que te arme números:** «¿cuántos contactos entraron por día este mes?», «ventas por semana de los últimos tres meses», «facturación por mes y por método de pago». Claude agrupa por hora, día, semana o mes.
- **Que te lo muestre:** «mostrame dónde se cambian los permisos de un rol». Claude te da el link directo y los pasos; con la extensión de Chrome, puede abrir la pantalla y hacerlo a la vista.

## Cómo se usa

### Conectarlo (una vez por persona)

1. En el sistema, abrí tu menú de usuario (abajo a la izquierda) → «Mi perfil» → pestaña «Conexiones» → tarjeta «Conectar Claude (MCP)» → «Copiar».
2. En Claude (web o escritorio): Configuración → Conectores → «Agregar conector personalizado». Pegá la dirección y tocá «Conectar». En Claude Code, la tarjeta muestra el comando para la terminal.
3. Se abre una página del sistema: entrá con tu usuario si hace falta, elegí el negocio y tocá «Permitir».

La dirección es la misma para todo el equipo (por ejemplo https://app.tunegocio.com/api/mcp). A cada persona la reconoce su usuario al conectar, no la dirección.

### Pedir ayuda

- Preguntá con tus palabras. Claude busca en el manual y en la guía de conexiones antes de responder, y te dice de qué capítulo sale.
- Si el manual no cubre lo que preguntaste, Claude te lo dice en vez de inventar una respuesta.
- Cada respuesta puede traer el link a la pantalla de la que habla: tocalo y vas directo.

### Que lo haga por vos

- Pedíselo como se lo pedirías a alguien del equipo. Claude primero lo intenta por el conector, que es más rápido y seguro que hacerlo en pantalla.
- Lo delicado (borrar, enviar mensajes, invitar personas, cambiar permisos, publicar) no se hace de una: Claude te muestra un resumen y espera tu «sí».
- Todo lo que hace queda en el historial a tu nombre, con la marca «MCP».

### Que te lo muestre en pantalla

- Pedile «mostrame dónde…» o «hacelo en la pantalla». Claude te da el link directo a la pantalla y los pasos, con el nombre de cada botón.
- Si usás Claude en Chrome con la extensión Claude in Chrome, Claude puede abrir ese link y hacerlo a la vista. Tenés que haber entrado al sistema en ese navegador: Claude nunca escribe tu contraseña. Antes de guardar, enviar o borrar algo en pantalla, te pregunta.

### Cambiar de negocio o desconectarlo

- Si estás en más de un negocio, en la misma tarjeta elegís con cuál trabaja cada app conectada (también se lo podés pedir a Claude).
- «Desconectar» le corta el acceso a esa app al instante.

## Cómo decide por dentro

- **Lo que puede hacer depende de tu rol.** El conector usa los mismos permisos que las pantallas: si algo no lo podés hacer con el mouse, tampoco por Claude.
- **Dos niveles de acceso.** Todo el equipo tiene el centro de ayuda (el manual, la guía de conexiones y el link a las pantallas que tu rol puede abrir). Ver datos del negocio y hacer cambios por el conector pide además el permiso «Usar el MCP», que Owner y Admin tienen siempre y que se le puede dar a otros roles en Ajustes → Equipo y roles. Sin ese permiso, el conector es «solo ayuda»: no lee ningún dato ni hace cambios.
- **El permiso se mira en cada pedido.** Si te dan o te sacan «Usar el MCP», cambia desde el próximo mensaje a Claude, sin volver a conectar.
- **Las pantallas que te ofrece son las tuyas.** La lista de pantallas y sus links sale de las mismas reglas que tu menú: nunca te manda a una que tu rol no ve.
- **La ayuda sale del manual del sistema**, el mismo que usa el Asistente del equipo, y de la guía de conexiones. Se actualizan con cada versión del sistema.
- **Sabe qué es cada dato.** Las tablas más consultadas (contactos, conversaciones, reuniones, ventas, pagos y otras) tienen una explicación en palabras de cada columna, y Claude la lee antes de consultar: así no confunde, por ejemplo, la fecha en que se agendó una reunión con la fecha de la reunión.
- **Los días se cortan en la zona horaria del negocio.** Cuando Claude agrupa por día, semana o mes, usa la zona horaria del negocio (la de Ajustes → General), no la del servidor. Si analiza muchísimas filas, te avisa que el resultado es parcial y te sugiere acotarlo.
- **Primero el conector, después la pantalla.** Si algo se puede hacer por el conector, Claude lo hace así; la pantalla queda para cuando no se puede o cuando vos querés verlo.

## Preguntas frecuentes

### ¿Tengo que instalar algo?
No. Para la ayuda y para que Claude haga cosas alcanza con pegar la dirección en Claude. Solo si querés que Claude haga las cosas en la pantalla a la vista, necesitás la extensión Claude in Chrome (de Anthropic) en tu navegador.

### ¿Hace falta instalar un «skill»?
No. Lo que Claude necesita saber del sistema viene con el conector.

### ¿Funciona con otras inteligencias artificiales?
Con las apps que aceptan conectores MCP con inicio de sesión. Las herramientas son las mismas; algunas apps no muestran los atajos (en Claude Code aparecen al escribir «/»).

### Claude me dice que mi conexión es «solo ayuda». ¿Qué hago?
Tu rol no tiene «Usar el MCP». Podés seguir preguntando cómo funciona todo; para que Claude vea datos o haga cambios por vos, pedile ese permiso a un Owner o Admin.

### Claude dice que no puede iniciar sesión.
La instalación tiene que tener prendido el inicio de sesión para apps (lo hace una vez el Owner, siguiendo la guía de conexiones, capítulo «Claude por MCP»). Si ya está, probá desconectar y volver a conectar.

### ¿Claude ve las conversaciones de otras personas?
Solo lo que tu rol te deja ver en el sistema. Y en modo «solo ayuda», ningún dato.

## Qué no hace

- No abre un navegador por sí solo: para eso hace falta la extensión Claude in Chrome. Sin ella, te da el link y los pasos.
- No escribe contraseñas ni inicia sesión por vos.
- No se salta ningún permiso ni la confirmación de lo delicado.
- No responde con reglas que no estén en el manual: si el manual no lo cubre, te lo dice.
- La extensión de Chrome es de computadora: desde el celular, Claude te da el link y los pasos.
