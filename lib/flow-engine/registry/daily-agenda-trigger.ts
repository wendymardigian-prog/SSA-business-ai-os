/**
 * «Agenda del día de cada persona» en el registro: `daily_agenda`.
 *
 * Programado como «En una fecha y hora» (lo agenda la cola al publicar y lo corre el trabajo `flow_scheduled_run`, sin
 * `eventTypes`), pero sobre una PERSONA del equipo (`subject: "member"`): el trabajo corre el flujo una vez por cada
 * persona que tiene reuniones ese día, con `{{member.*}}` y `{{agenda.*}}`. Los pasos que necesitan un contacto no se
 * pueden agregar.
 *
 * Las reglas viven puras en `lib/scheduled-flows/daily-agenda.ts`; acá solo se declara.
 */
import { registerTrigger } from "./registry";
import { DAILY_AGENDA_TRIGGER_TYPE } from "@/lib/scheduled-flows/daily-agenda";

registerTrigger({
  type: DAILY_AGENDA_TRIGGER_TYPE,
  label: "Agenda del día de cada persona",
  scope: "scheduled",
  priority: 40,
  subject: "member",
  sourceType: "member",
  variableSchema: () => [
    { path: "member.name", label: "Nombre de la persona", type: "text", group: "Del disparador" },
    { path: "member.whatsapp", label: "WhatsApp de la persona", type: "text", group: "Del disparador" },
    { path: "member.email", label: "Email de la persona", type: "text", group: "Del disparador" },
    { path: "agenda.date", label: "Día de la agenda", type: "text", group: "Del disparador" },
    { path: "agenda.count", label: "Cantidad de reuniones", type: "number", group: "Del disparador" },
    { path: "agenda.list", label: "Lista de reuniones", type: "text", group: "Del disparador" },
    { path: "agenda.first_time", label: "Hora de la primera reunión", type: "text", group: "Del disparador" },
  ],
});
