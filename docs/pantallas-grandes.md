# Pantallas grandes: la app crece y usa el ancho en monitores de 1920 y 2560 px

Traído de RER-BAIOS (PRs #204 a #207, 30/11/2026), sin migración. En una notebook (1440-1470 px) no cambia nada.

## Qué cambió

- **Escala automática** (`app/globals.css`, «La escala de los monitores grandes»): desde 1800 px de pantalla la letra base de
  `html` pasa de 16 a 17,6 px (+10 %) y desde 2400 px a 19,2 px (+20 %). Todo lo que está en rem crece con ella (letras de
  Tailwind, rellenos, `w-80`, `max-w-3xl`, el menú lateral).
- **Variante `3xl:`** (`--breakpoint-3xl: 120rem`, 1920 px de pantalla) para sumar columnas y ensanchar paneles.
- **`rem()`** (`lib/ui/rem.ts`): una medida de diseño en px pasada a rem, para estilos en línea (`style={{ height: rem(220) }}`).
  La usan las alturas de los gráficos de recharts en los dashboards.
- **Bandeja**: la conversación pasa de `max-w-2xl` a `max-w-4xl` (`3xl:max-w-5xl`); la lista y el panel del contacto `3xl:w-96`.
- **Tableros**: columnas `min-w-72 flex-1 basis-0` (se reparten todo el ancho) en Contenido, Contactos y Agenda.
- **Paneles laterales en `3xl:`**: tarea `w-[50rem]`, `Sheet` `max-w-lg`, pieza de contenido `w-[68rem]`, idea `w-[42rem]`.
- **Dashboards** (Chat, Anuncios, Agenda, Llamadas, Contenido, Social, Unificado): sin tope de ancho, medidas en px de las
  clases pasadas a rem, gráficos con alto en rem, Contenido con «Crecimiento» y «Actividad» lado a lado desde `xl:`.
- **Pantallas de datos sin tope** (Formularios, Encuesta y Métricas, progreso de un broadcast, Calidad y detalle de los agentes,
  ejecuciones de una tarea de IA, Diseños y Generaciones, Ventas, Gastos, Portal, Integraciones, Webhooks) y **más columnas**
  en Secuencias, Plantillas, Canales, Social, eventos de Agenda, Integraciones y tarjetas de servicio de los productos.
- **Formularios centrados y algo más anchos en `3xl:`**: inicio de Ajustes, Tu sitio web, Productos, Estados, Mis links,
  Mi cuenta, EOD, editor de una secuencia, Toques de un contacto, ajustes del Diseñador, del Portal y de un programa,
  Ajustes y Calendarios de Agenda (`ConfigShell narrow`) y el editor de un evento.
- **El editor de pasos** (`step-tree-editor.tsx`): el scroll ocupa todo el ancho y el contenido queda en una columna centrada.
- **Teléfono**: `px-8`/`p-8` fijos pasan a `px-4 md:px-8` en Secuencias, Plantillas, Canales, el detalle de un contacto y
  Conocimiento; la tabla de Campos personalizados se corre de costado dentro de su caja; las reservas públicas pasan a 3
  columnas recién desde `lg` (1024 px).

## Lo que no se puede romper

- **La escala es la letra base de `html`.** Nunca `zoom` en `html` ni en un contenedor: Chrome devuelve las posiciones ya
  escaladas y los menús, tooltips y arrastres que se ubican midiendo un botón quedan corridos (y `100dvh` mide de más).
- **Medidas en rem, no en px**, para que crezcan con la escala: `text-xs` o `text-[0.6875rem]`, no `text-[11px]`. En un estilo
  en línea, `rem(107)`, no `height: 107`. Bordes de 1-2 px pueden quedar en px. Los media queries siguen en px de pantalla.
- **Pantallas de datos sin `max-w` de página**: las grillas suman columnas con `xl:`/`2xl:`/`3xl:`.
- **Formularios y textos largos**: ancho cómodo y centrado (`mx-auto max-w-3xl 3xl:max-w-4xl`), nunca pegados a la izquierda.
- **Tableros**: columnas `min-w-72 flex-1 basis-0`, sin ancho máximo.
- **Paneles laterales**: un ancho mayor en `3xl:`.

## Lo que no se trajo

- Las pantallas que solo existen en RER: Inicio de RER, panel del líder, panel de CSM, Compensaciones, GHL, UpHex, duplicados
  de empresas, Reuniones, tickets, el tablero de Clientes de RER y el bloque `.dash-canvas` de `globals.css`.
- El detalle de una tarea en página completa: en SSA la tarea solo se abre como panel lateral (no tenía tope que sacar).
- Las pantallas propias de SSA que RER no tocó (Servicios, Grabaciones y otras) crecen con la escala, pero conservan sus
  topes de ancho. Se ajustan, si hace falta, en otro cambio.
- Lo escrito en px (`text-[11px]`, ~1.800 usos) no crece; se pasa a rem pantalla por pantalla cuando se toca cada una.
