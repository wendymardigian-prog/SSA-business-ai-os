import { describe, expect, it } from "vitest";
import { notificationLinks, openLabel, parseAttendanceRef } from "./row-actions";

const SESSION = "94d4ffca-1111-4222-8333-444455556666";
const ID = "0b6f0a52-aaaa-4bbb-8ccc-ddddeeeeffff";
const CONTACT = "1c2d3e4f-aaaa-4bbb-8ccc-ddddeeeeffff";

describe("acciones de cada aviso", () => {
  it("el botón principal lleva al mismo lugar que el clic en la fila, con su nombre", () => {
    const links = notificationLinks({ entityType: "booking", entityId: ID, metadata: {} }, undefined);
    expect(links).toEqual([{ key: "open", label: "Abrir reunión", href: `/dashboard/agenda?agenda=${ID}` }]);
  });

  it("suma «Abrir contacto» cuando se conoce y no es lo mismo", () => {
    const links = notificationLinks({ entityType: "task", entityId: ID, metadata: {} }, { contactId: CONTACT });
    expect(links.map((l) => l.label)).toEqual(["Abrir tarea", "Abrir contacto"]);
    expect(links[1].href).toBe(`/dashboard/contacts/${CONTACT}`);

    const self = notificationLinks({ entityType: "contact", entityId: CONTACT, metadata: {} }, { contactId: CONTACT });
    expect(self.map((l) => l.label)).toEqual(["Abrir contacto"]);
  });

  it("sin destino no hay botones", () => {
    expect(notificationLinks({ entityType: null, entityId: null, metadata: null }, undefined)).toEqual([]);
  });

  it("una respuesta de formulario abre la respuesta", () => {
    const links = notificationLinks({ entityType: "form_submission", entityId: ID, metadata: { form_id: SESSION } }, { contactId: CONTACT });
    expect(links[0]).toEqual({ key: "open", label: "Abrir respuesta", href: `/dashboard/formularios/${SESSION}/respuestas/${ID}` });
    expect(links[1].label).toBe("Abrir contacto");
  });

  it("un tipo de entidad que no conoce dice «Abrir»", () => {
    expect(openLabel("otra_cosa")).toBe("Abrir");
    expect(openLabel(null)).toBe("Abrir");
  });

  it("reconoce el pedido de asistencia del portal y descarta uno roto", () => {
    expect(parseAttendanceRef(`portal_att:${SESSION}:2026-11-27`)).toEqual({ sessionId: SESSION, occursOn: "2026-11-27" });
    expect(parseAttendanceRef(`portal_att:${SESSION}:2026-02-30`)).toBeNull();
    expect(parseAttendanceRef(`portal_att:no-es-uuid:2026-11-27`)).toBeNull();
    expect(parseAttendanceRef(`portal_att:${SESSION}:2026-11-27:extra`)).toBeNull();
    expect(parseAttendanceRef(`svc_item:${SESSION}`)).toBeNull();
    expect(parseAttendanceRef(null)).toBeNull();
  });
});
