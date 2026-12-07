import { describe, expect, it } from "vitest";
import { attendanceRef, attendanceRequestNote, isAttendanceRequestRef, notificationLinks, openLabel, parseAttendanceRef } from "./row-actions";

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

  it("un post de la comunidad abre el programa en su espacio y baja hasta el post", () => {
    const meta = { product_id: SESSION, community_key: "principal", space_key: "general", program_item_id: null };
    const [open] = notificationLinks({ entityType: "community_post", entityId: ID, metadata: meta }, undefined);
    expect(open.label).toBe("Abrir post");
    expect(open.href).toBe(`/dashboard/portal/${SESSION}?tab=comunidad&comunidad=principal&espacio=general&post=${ID}`);

    const lesson = notificationLinks(
      { entityType: "community_post", entityId: ID, metadata: { ...meta, space_key: "clases", program_item_id: CONTACT } },
      { contactId: CONTACT },
    );
    expect(lesson[0].href).toBe(`/dashboard/portal/${SESSION}?tab=comunidad&comunidad=principal&clase=${CONTACT}&post=${ID}`);
    expect(lesson[1].label).toBe("Abrir contacto");

    const broken = notificationLinks({ entityType: "community_post", entityId: ID, metadata: { product_id: "x" } }, undefined);
    expect(broken[0].href).toBe("/dashboard/portal");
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

describe("pedidos de asistencia en el panel de la clase", () => {
  it("la referencia va y vuelve", () => {
    const ref = attendanceRef(SESSION, "2026-11-27");
    expect(ref).toBe(`portal_att:${SESSION}:2026-11-27`);
    expect(parseAttendanceRef(ref)).toEqual({ sessionId: SESSION, occursOn: "2026-11-27" });
  });

  it("reconoce un pedido aunque su referencia esté rota, y nada más", () => {
    expect(isAttendanceRequestRef(attendanceRef(SESSION, "2026-11-27"))).toBe(true);
    expect(isAttendanceRequestRef("portal_att:roto")).toBe(true);
    expect(isAttendanceRequestRef("svc_item:" + SESSION)).toBe(false);
    expect(isAttendanceRequestRef(null)).toBe(false);
  });

  it("saca el mensaje del alumno de la descripción que arma el portal", () => {
    const con = "Pidió desde el portal que le marquen la asistencia a «Clase» del 27/11/2026.\n\nSu mensaje: Estuve, se me cortó la luz.\nGracias\n\nSi corresponde, marcá la asistencia en la clase y completá esta tarea.";
    expect(attendanceRequestNote(con)).toBe("Estuve, se me cortó la luz.\nGracias");
    const sin = "Pidió desde el portal que le marquen la asistencia a «Clase» del 27/11/2026.\n\nSi corresponde, marcá la asistencia en la clase y completá esta tarea.";
    expect(attendanceRequestNote(sin)).toBeNull();
    expect(attendanceRequestNote("Su mensaje:   ")).toBeNull();
    expect(attendanceRequestNote(null)).toBeNull();
  });
});
