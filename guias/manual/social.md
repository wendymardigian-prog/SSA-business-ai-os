---
titulo: Social
resumen: La página Social: el perfil de cada red conectada, su grilla de publicaciones con métricas, lo próximo a salir, las cuentas de Zernio, YouTube y sus Shorts, y cada cuánto se leen los datos.
pantallas:
  - /dashboard/social
cubre:
  - lib/metrics/rules.ts
  - lib/social/profile-page.ts
  - lib/social/account-choice.ts
  - lib/metrics/adopt-manual.ts
huella: 24d15a446dd5b11b
---
# Social

«Social» muestra cómo se ve cada cuenta del negocio en las redes, sin abrir cinco aplicaciones: el perfil con sus cifras, la grilla de publicaciones como la ve la gente y, encima, lo que se va a publicar pronto. A diferencia de la red, al pasar el mouse por una publicación ves sus métricas, y con un clic abrís su análisis completo.

Todo lo que muestra sale de lo que el sistema ya leyó de las redes: abrir la página no le pide nada a ninguna red. Las cifras se leen una vez por noche y se pueden actualizar a pedido.

## Para qué sirve

- Ver de un vistazo el perfil de cada red: foto, usuario, biografía, link y sus cifras principales.
- Revisar la grilla de lo publicado, incluido lo que se subió a mano, con las métricas de cada publicación.
- Ver qué está programado y qué tiene fecha tentativa en esa red («Proximas»), y abrir la pieza desde ahí.
- Separar en YouTube los videos largos de los Shorts.
- Saber de quién es cada publicación (su responsable).

## Cómo se usa

1. Entrá a «Social» desde el menú.
2. Elegí la red arriba. Si una red tiene más de una cuenta conectada (por ejemplo, dos Instagram), el selector ofrece una opción por cuenta: el perfil, los seguidores, la grilla y lo próximo son de la cuenta elegida.
3. Mirá el perfil: arriba dice de dónde salen los datos y cuándo se leyeron. Si la última lectura falló, aparece un aviso y se siguen mostrando los últimos datos buenos.
4. Encima de la grilla están las «Proximas», con borde punteado: lo «Programada» y lo «Tentativa» de esa red. Tocá una para abrir la pieza en Contenido.
5. En «Publicadas» está la grilla. Pasá el mouse por una publicación para ver sus números; hacé clic para abrir su análisis. Podés filtrar por formato.
6. En YouTube, elegí la pestaña «Videos» o «Shorts».
7. «Analíticas» te lleva al dashboard de contenido orgánico ya filtrado por esa red.
8. «Actualizar» vuelve a leer las métricas de esa red.
9. Si una red no está conectada, la página te invita a conectarla con «Conectar en Integraciones».

### El responsable de una publicación

En el análisis de una publicación aparece su responsable:
- Si la publicación salió de una pieza de Contenido, es el responsable de esa pieza (solo lectura, con un link a la pieza).
- Si no tiene pieza (se publicó por fuera del sistema), tiene su propio «Responsable de la publicación», que puede cambiar quien tiene permiso para programar y publicar.

## Cómo decide por dentro

### Cada red con sus propias cifras

Cada red se muestra como la cuenta ella misma, con sus nombres y su forma:

| Red | Cifras del perfil | Forma de la grilla |
|---|---|---|
| Instagram | Publicaciones, Seguidores, Seguidos | Vertical (3:4) |
| TikTok | Siguiendo, Seguidores, Me gusta | Vertical (9:16) |
| YouTube | Suscriptores, Videos, Vistas | Apaisada para Videos, vertical para Shorts |
| Threads | Seguidores | Lista |
| LinkedIn | Seguidores | Lista |

Una cifra que la red no dio es una raya, nunca un cero.

### Cada cuánto se leen los datos

- Todas las noches, a las 3 de la mañana del negocio, el sistema lee las métricas. Cada cuenta se lee por separado, así una red lenta o caída no deja sin datos a las otras.
- La frecuencia depende de la edad de la publicación: hasta 30 días, todos los días; de 31 a 90 días, una vez por semana; después de los 90 días no se vuelve a leer (lo que tiene es lo que va a tener).
- Un día sin dato no tiene número: no se inventa un cero.
- Los dos últimos días de Instagram todavía pueden subir, porque la red sigue acomodando sus números.
- El engagement que se usa para comparar publicaciones se congela a los 7 días, así se comparan a la misma edad.
- Una red recién conectada se lee en el momento, sin esperar a la noche.
- «Actualizar» tiene un tope de 15 minutos por cuenta: apretarlo de nuevo antes no trae datos más nuevos. El tope es de cada cuenta, no del negocio: que Instagram se haya leído recién no frena a YouTube.

### Lo que se subió a mano

- Las publicaciones marcadas a mano en Contenido aparecen en la grilla, marcadas, porque la grilla tiene que parecerse a la real.
- Cuando el sistema lee la cuenta y encuentra ese post, lo une con lo que marcaste en vez de duplicarlo. Lo reconoce, en este orden: por el link que pegaste al marcarlo (el mismo post escrito con o sin «www.» o con parámetros de seguimiento sigue siendo el mismo), o, si no pegaste link, por ser la única publicación marcada a mano de esa red dentro de las 24 horas de la fecha real. Si hay dos posibles, no adivina ninguna.

### YouTube y los Shorts

- Un video es Short si YouTube lo dice. Si YouTube no lo dice, el sistema lo deduce: vertical (o cuadrado) y de hasta tres minutos, la misma regla que usa YouTube.
- Videos y Shorts van en pestañas separadas porque no se comparan entre sí. Un video de formato desconocido va en «Videos».

### Las cuentas de Zernio

- Instagram y TikTok se conectan por Zernio. Una cuenta social es lo que Zernio dice que está conectado: si se conecta o desconecta una cuenta allá, el sistema se entera solo y actualiza la lista.
- La lista también se actualiza al guardar la clave de Zernio, con «Sincronizar cuentas» o «Sincronizar canales» en «Integraciones», con «Actualizar» en Social y todas las noches.
- Se pueden tener varias cuentas de Instagram o de TikTok. YouTube, LinkedIn y Threads tienen una sola conexión por negocio.
- Una cuenta que Zernio deja de listar queda «no disponible»: no se borra. Sin clave de Zernio, sus cuentas también quedan no disponibles.
- Si una pieza no eligió desde qué cuenta sale, usa la cuenta por defecto de esa red: la más antigua que puede publicar. Si la cuenta elegida ya no está conectada, el sistema no la cambia por otra en silencio: avisa al guardar y al programar.
- Lo publicado antes de conectar una segunda cuenta de la misma red se muestra en la primera.

### LinkedIn

LinkedIn no entrega métricas de las publicaciones a quien no es socio oficial de LinkedIn. Por eso, en Social se ve como una lista de lo publicado desde el sistema, sin números, con el aviso. No es un error que se arregle reconectando.

### Comentarios

- Las publicaciones muestran cuántos comentarios tienen. Las automatizaciones que responden comentarios por palabra clave, y cómo les fue, se ven en «Comentarios», dentro de la Bandeja.
- Un comentario de Instagram crea un contacto solo si está prendido en «Ajustes», «General», sección «Atribución» (viene apagado). En TikTok viene prendido.
- Los comentarios de una publicación que todavía no estaba en el sistema se vinculan solos cuando la publicación aparece.

### Quién ve qué

- La página pide el permiso «Ver la página Social». Owner y Admin lo tienen siempre. Un Member no, salvo que su rol personalizado se lo dé.
- «Actualizar» y «Conectar en Integraciones» solo los ve quien puede administrar integraciones, porque cada actualización gasta llamadas contra cuotas diarias de las redes.
- Cambiar el responsable de una publicación sin pieza pide el permiso de programar y publicar.

## Preguntas frecuentes

**¿Por qué los números de Social no coinciden exactamente con los de la app de la red?**
Porque se leen una vez por noche (o cuando alguien aprieta «Actualizar»). La red puede haber sumado algo después. Arriba del perfil dice cuándo se leyeron.

**Una publicación vieja no actualiza sus métricas. ¿Está roto?**
No. Después de los 90 días el sistema deja de leerla, y entre los 31 y los 90 días la lee una vez por semana.

**Conecté una segunda cuenta de Instagram y no aparece. ¿Qué hago?**
El sistema se entera solo cuando Zernio avisa. Si no aparece, tocá «Actualizar» en Social o «Sincronizar cuentas» en «Integraciones».

**¿Por qué LinkedIn no muestra números?**
LinkedIn no da métricas de publicaciones con este tipo de conexión. Se ve la lista de lo publicado, sin métricas.

**Marqué un post como publicado a mano y ahora aparece dos veces. ¿Por qué?**
Pasa cuando el sistema no puede saber cuál es: por ejemplo, si marcaste dos publicaciones de la misma red cerca de la misma fecha y sin link. Para evitarlo, pegá el link del post al marcarlo.

**¿Por qué un video aparece en «Shorts» y no en «Videos»?**
Porque YouTube lo marcó como Short, o porque es vertical y dura tres minutos o menos.

**No veo el botón «Actualizar». ¿Por qué?**
Es solo para quien puede administrar integraciones. Pedíselo a un Owner o Admin.

**¿Por qué una cuenta dice «no disponible»?**
Porque Zernio ya no la lista como conectada, o porque el negocio no tiene cargada la clave de Zernio. Reconectala en Zernio y sincronizá.

## Qué no hace

- No publica ni edita nada: para eso está Contenido.
- No muestra métricas de LinkedIn.
- No muestra las historias de Instagram.
- No lee las métricas en vivo: usa lo que se leyó de noche o con «Actualizar».
- No vuelve a leer publicaciones de más de 90 días.
- No muestra la biografía cuando la red no la entrega.
- No responde comentarios: las respuestas automáticas a comentarios se arman como automatizaciones.
