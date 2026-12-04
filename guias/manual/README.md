# Manual del sistema

Un capítulo por módulo, en lenguaje simple. Lo lee el «Asistente del equipo» (Agentes IA → Asistente del equipo) para contestar cómo funciona y cómo se usa el sistema, con la herramienta «Consultar el manual», y Claude (u otra IA) conectado por MCP, como centro de ayuda. También se puede leer directo.

Cada capítulo tiene las mismas cinco partes: para qué sirve, cómo se usa, cómo decide por dentro, preguntas frecuentes y qué no hace.

## Para empezar

- [Atribución](atribucion.md): de dónde llegó cada contacto, los toques y el canal.
- [Anuncios y campañas de Meta](anuncios.md): cómo cada lead, agenda y toque se vincula con su campaña, conjunto y anuncio.
- [Contactos](contactos.md): cómo nace y se reconoce cada contacto, la ficha, estados, calificación y marcas.
- [Bandeja](bandeja.md): las conversaciones, el responsable, la espera de respuesta y el agente dentro del chat.
- [Canales: WhatsApp, Instagram y email](canales.md): cómo se conecta y se comporta cada canal.
- [Agenda](agenda.md): eventos, horarios, Google Calendar y las reuniones.

## Comunicación y automatización

- [Broadcasts, secuencias y envíos](envios.md)
- [Automatizaciones](automatizaciones.md)
- [Agentes IA](agentes-ia.md)
- [Usar Claude con el sistema (MCP)](claude-y-otras-ias.md): conectar Claude u otra IA, usarlo como centro de ayuda, para que haga cosas o para que te las muestre en pantalla.

## Contenido y métricas

- [Contenido](contenido.md)
- [Social](social.md)
- [Dashboards](dashboards.md)

## Módulos que pueden no estar en tu instalación

- [Formularios](formularios.md) <!-- @plantilla-quitar(formularios) -->
- [Grabaciones](grabaciones.md) <!-- @plantilla-quitar(llamadas) -->
- [Ventas y pagos](ventas.md) <!-- @plantilla-quitar(ventas) -->
- [Afiliados](afiliados.md) <!-- @plantilla-quitar(ventas) -->
- [Finanzas](finanzas.md) <!-- @plantilla-quitar(finanzas) -->
- [Comisiones](comisiones.md) <!-- @plantilla-quitar(comisiones) -->
- [Clientes y portal](clientes-y-portal.md) <!-- @plantilla-quitar(servicios) -->
- [Tareas](tareas.md) <!-- @plantilla-quitar(tareas) -->
- [Diseñador IA](disenador.md) <!-- @plantilla-quitar(disenador) -->

## Configuración

- [Ajustes, equipo y permisos](ajustes.md)

## Para quien mantiene el sistema

Si cambia cómo funciona o cómo se usa un módulo, su capítulo se actualiza en el mismo cambio. Cada capítulo nombra los archivos del código con las reglas que explica y guarda su huella; una prueba automática avisa si una regla cambió y el capítulo no se revisó. Para revisarlas: node scripts/manual-huellas.mjs --revisar.
