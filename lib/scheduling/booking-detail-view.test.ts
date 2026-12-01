import { describe, expect, it } from "vitest";
import { answersOf, bookingDetailsPatch, contactChatsSummary, whatsappChatsByContact } from "./booking-detail-view";
import type { BookingField } from "./types";

const field = (over: Partial<BookingField> & Pick<BookingField, "identifier" | "type" | "label">): BookingField => ({
  id: over.identifier,
  system: false,
  visibility: "required",
  ...over,
});

describe("answersOf: las respuestas del formulario en el detalle", () => {
  const fields = [
    field({ identifier: "name", type: "name", label: "Nombre", system: true }),
    field({ identifier: "email", type: "email", label: "Email", system: true }),
    field({ identifier: "phone", type: "phone", label: "Teléfono", system: true }),
    field({ identifier: "whatsapp_otro", type: "phone", label: "Otro teléfono" }),
    field({ identifier: "rubro", type: "short_text", label: "¿A qué te dedicás?" }),
  ];

  it("marca el teléfono y el email por el TIPO de la pregunta, y dice si son los propios del invitado", () => {
    const out = answersOf({ name: "Ana", email: "a@x.com", phone: "+50686253206", whatsapp_otro: "+5491122334455", rubro: "Marketing" }, fields);
    expect(out).toEqual([
      { label: "Nombre", value: "Ana" },
      { label: "Email", value: "a@x.com", kind: "email", own: true },
      { label: "Teléfono", value: "+50686253206", kind: "phone", own: true },
      { label: "Otro teléfono", value: "+5491122334455", kind: "phone", own: false },
      { label: "¿A qué te dedicás?", value: "Marketing" },
    ]);
  });

  it("un texto que parece un teléfono pero es de otra pregunta no se marca", () => {
    const out = answersOf({ rubro: "+50686253206" }, fields);
    expect(out[0]).toEqual({ label: "¿A qué te dedicás?", value: "+50686253206" });
  });

  it("una clave que el evento ya no tiene se muestra tal cual, sin tipo", () => {
    expect(answersOf({ vieja: "dato" }, fields)).toEqual([{ label: "vieja", value: "dato" }]);
  });

  it("salta lo vacío y junta las listas", () => {
    expect(answersOf({ a: "", b: null, c: ["x", "y"] }, [])).toEqual([{ label: "c", value: "x, y" }]);
  });
});

describe("bookingDetailsPatch: solo lo que de verdad cambió", () => {
  const current = { location_text: "Oficina", internal_notes: "Llamar mañana" };

  it("lo que llega igual a lo guardado no cambia nada (el autoguardado repite el mismo texto)", () => {
    expect(bookingDetailsPatch(current, { locationText: "Oficina", internalNotes: "Llamar mañana" })).toEqual({});
  });
  it("ignora los espacios de los bordes, como hace el guardado", () => {
    expect(bookingDetailsPatch(current, { internalNotes: "  Llamar mañana \n" })).toEqual({});
  });
  it("manda solo el campo que cambió", () => {
    expect(bookingDetailsPatch(current, { locationText: "Oficina", internalNotes: "Ya confirmó" })).toEqual({ internal_notes: "Ya confirmó" });
  });
  it("vaciar un campo lo guarda como null; vaciar uno que ya estaba vacío no cambia nada", () => {
    expect(bookingDetailsPatch(current, { internalNotes: "   " })).toEqual({ internal_notes: null });
    expect(bookingDetailsPatch({ location_text: null, internal_notes: null }, { internalNotes: "" })).toEqual({});
  });
  it("un campo que no se manda no se toca", () => {
    expect(bookingDetailsPatch(current, {})).toEqual({});
  });
});

describe("contactChatsSummary", () => {
  it("el chat más reciente de cada canal y la suma de no leídos", () => {
    const summary = contactChatsSummary([
      { id: "c-wa-nuevo", platform: "whatsapp", unread_count: 2 },
      { id: "c-mail", platform: "email", unread_count: 1 },
      { id: "c-wa-viejo", platform: "whatsapp", unread_count: 3 },
    ]);
    expect(summary.whatsapp).toEqual({ conversationId: "c-wa-nuevo", unread: 5 });
    expect(summary.email).toEqual({ conversationId: "c-mail", unread: 1 });
  });

  it("sin chats: sin id y en cero (un null o un negativo no suman)", () => {
    expect(contactChatsSummary([])).toEqual({ whatsapp: { conversationId: null, unread: 0 }, email: { conversationId: null, unread: 0 } });
    expect(contactChatsSummary([{ id: "c-1", platform: "whatsapp", unread_count: null }, { id: "c-2", platform: "whatsapp", unread_count: -1 }]).whatsapp.unread).toBe(0);
  });
});

describe("whatsappChatsByContact", () => {
  it("el chat más reciente de cada contacto y la suma de sus no leídos", () => {
    const out = whatsappChatsByContact([
      { id: "conv-new", contact_id: "c-1", unread_count: 2 },
      { id: "conv-old", contact_id: "c-1", unread_count: 3 },
      { id: "conv-2", contact_id: "c-2", unread_count: null },
      { id: "conv-x", contact_id: null, unread_count: 9 },
    ]);
    expect(out).toEqual({ "c-1": { conversationId: "conv-new", unread: 5 }, "c-2": { conversationId: "conv-2", unread: 0 } });
  });
});
