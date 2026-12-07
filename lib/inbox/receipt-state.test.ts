import { describe, expect, it } from "vitest";
import { channelShowsReceipts, listReceiptState, receiptState, receiptTitle } from "@/lib/inbox/receipt-state";

const out = { direction: "outbound", status: "sent" };

describe("receiptState", () => {
  it("✓ enviado, ✓✓ entregado, ✓✓ azul leido", () => {
    expect(receiptState(out, "evolution")).toBe("sent");
    expect(receiptState({ ...out, delivered_at: "2026-12-07T11:31:00Z" }, "evolution")).toBe("delivered");
    expect(receiptState({ ...out, delivered_at: "x", read_at: "2026-12-07T11:35:00Z" }, "evolution")).toBe("read");
  });

  it("leido sin entregado (Instagram) es leido", () => {
    expect(receiptState({ ...out, read_at: "x" }, "zernio")).toBe("read");
  });

  it("toma el deliveryStatus del hilo de Zernio", () => {
    expect(receiptState({ ...out, status: "read" }, "zernio")).toBe("read");
    expect(receiptState({ ...out, status: "delivered" }, "zernio")).toBe("delivered");
  });

  it("sin tildes: entrante, fallido, en vuelo, borrado, email y canal desconocido", () => {
    expect(receiptState({ direction: "inbound", status: "sent" }, "evolution")).toBeNull();
    expect(receiptState({ ...out, status: "failed" }, "evolution")).toBeNull();
    expect(receiptState({ ...out, status: "pending" }, "evolution")).toBeNull();
    expect(receiptState({ ...out, deleted_for_everyone_at: "x", read_at: "x" }, "evolution")).toBeNull();
    expect(receiptState({ ...out, email_subject: "Hola" }, "evolution")).toBeNull();
    expect(receiptState(out, "resend")).toBeNull();
    expect(receiptState(out, null)).toBeNull();
    expect(receiptState(out, "otro")).toBeNull();
  });
});

describe("channelShowsReceipts", () => {
  it("solo WhatsApp e Instagram", () => {
    expect(channelShowsReceipts("evolution")).toBe(true);
    expect(channelShowsReceipts("zernio")).toBe(true);
    expect(channelShowsReceipts("resend")).toBe(false);
    expect(channelShowsReceipts(undefined)).toBe(false);
  });
});

describe("listReceiptState", () => {
  it("solo si el ultimo mensaje es nuestro, en WhatsApp o Instagram", () => {
    expect(listReceiptState({ platform: "whatsapp", last_message_direction: "outbound", last_message_receipt: null })).toBe("sent");
    expect(listReceiptState({ platform: "whatsapp", last_message_direction: "outbound", last_message_receipt: "delivered" })).toBe("delivered");
    expect(listReceiptState({ platform: "instagram", last_message_direction: "outbound", last_message_receipt: "read" })).toBe("read");
    expect(listReceiptState({ platform: "whatsapp", last_message_direction: "inbound", last_message_receipt: null })).toBeNull();
    expect(listReceiptState({ platform: "email", last_message_direction: "outbound", last_message_receipt: null })).toBeNull();
  });
});

describe("receiptTitle", () => {
  const fmt = (iso: string) => iso.slice(11, 16);
  it("dice la hora de cada aviso", () => {
    expect(receiptTitle("read", { delivered_at: "2026-12-07T11:31:00Z", read_at: "2026-12-07T11:35:00Z" }, fmt)).toBe(
      "Entregado a las 11:31 · Leído a las 11:35",
    );
    expect(receiptTitle("read", { read_at: "2026-12-07T11:35:00Z" }, fmt)).toBe("Leído a las 11:35");
    expect(receiptTitle("delivered", { delivered_at: "2026-12-07T11:31:00Z" }, fmt)).toBe("Entregado a las 11:31");
    expect(receiptTitle("read", {}, fmt)).toBe("Leído");
    expect(receiptTitle("sent", {}, fmt)).toBe("Enviado. Todavía no avisó que le llegó.");
  });
});
