# Eventos rotatorios: lo que quedó pendiente

Corrida del 7/12/2026 (rama `feat/eventos-rotatorios`, migración `00557`).

## Para probar en vivo

- **Un rotatorio con Google Meet real.** Las pruebas usan Google simulado y los verify-* no conectan Google. Hay que crear un rotatorio con dos personas que tengan Google conectado, reservar desde la página pública y mirar que la reunión y el Meet se creen en el calendario de quien la recibe.
- **La sección «Reparto» del editor y la página pública de un rotatorio con datos.** En la revisión visual se miraron la lista de eventos, el diálogo «Nuevo evento → Rotatorio», Ajustes y la Agenda (sin errores), pero no había ningún rotatorio en la base y no se creó uno en producción sin pedirlo. La lógica que dibujan está cubierta por las pruebas de punta a punta.
- **Reagendar con cambio de persona en Google.** Usa el job `rehost` que ya existía (reasignar con reunión nueva); conviene mirar una vez que el evento se mueva de un calendario al otro.

## Decisiones tomadas en la corrida

- **Quitar a alguien con reuniones futuras (RR-09)** pide confirmar en pantalla (con cuántas tiene) y queda en el historial, en lugar de un aviso en la campana: quien lo quita es quien administra el evento. Si se quiere además el aviso, hace falta un tipo de notificación nuevo (catálogo de Notificaciones).
- **«Agendar a mano»**: con un rotatorio se elige «Le toca a quien diga el reparto» o una persona (con `scheduling.manage_others` o `scheduling.team_events`). No muestra el nombre de a quién le toca cada horario antes de agendar; lo dice el resultado y el panel.
- **El responsable del contacto en la página pública (RR-08)** se busca por el email o el teléfono del formulario (`findContact`). «Solo sus horarios» aplica solo cuando el contacto se conoce antes (agendar a mano, el agente).
- **Pasar un evento de Google a un rotatorio** no está soportado: el importador exige un evento propio.

## Fallas que ya estaban antes (no son de este cambio)

- `verify-scheduling`: 2 fallas en conexiones de Google del negocio (`oauth_connections`), por el cambio a varias cuentas por negocio (00374). El test quedó viejo.
- `verify-rls`: «un Member LEE la base de conocimiento» falla desde la auditoría de seguridad (00314: lo interno de Conocimiento solo con `knowledge.edit`).
- `lib/ui/no-native-title.test.ts`: `components/content/editor/format-files.tsx` (del último cambio de Contenido) usa `title=`.
- La huella de `find_or_create_contact` en `scripts/protected-functions.mjs` está desactualizada (ya anotado en la auditoría del 19/11).
