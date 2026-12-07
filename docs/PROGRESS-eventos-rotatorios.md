# Eventos rotatorios: avance

Requerimientos: «Requerimientos · Eventos rotatorios (SSA)» (artifact de claude.ai, 6/12/2026). Corrida one shot del 7/12/2026, rama `feat/eventos-rotatorios`.

- [x] **T1 · Base.** Test de caracterización de los eventos individuales; migración `00557_round_robin_events` (aplicada y registrada, versión `20261207055106`); gemelas de forma, conteo y elección con sus casos (45 casos, SQL = TS); permiso `scheduling.team_events` activo; `scripts/verify-round-robin.mjs` (82 controles en verde).
- [x] **T2 · Motor.** Link del negocio (`findPublicEvent`), horarios por participante dentro de `getPublicSlots`, reserva por `book_round_robin`, reagendar (RR-07), «Agendar a mano», links de formularios y piezas, y el agente.
- [x] **T3 · Configurar.** Lista de eventos con «Del negocio», «Nuevo evento» → Rotatorio, sección «Reparto» del editor (próxima reserva, participantes, reglas), disponibilidad por participante, lista «Listo para activar» propia, usuario de agenda del negocio en Ajustes.
- [x] **T4 · Usar y documentar.** Página pública con la marca del negocio, columna «Por qué le tocó» y línea en el panel, elegir quién atiende al agendar a mano, el agente dice con quién quedó, `docs/agendamiento.md` y `CLAUDE.md`.

Pendientes y fallas preexistentes: `docs/PENDIENTE-eventos-rotatorios.md`.
