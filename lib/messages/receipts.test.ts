import { describe, expect, it } from "vitest";
import { groupReceipts, parseEvolutionReceipts, receiptTime, zernioReceiptKind } from "@/lib/messages/receipts";

const JID = "5491122223333@s.whatsapp.net";

describe("parseEvolutionReceipts (MESSAGES_UPDATE de Evolution 2.3.7)", () => {
  it("lee entregado, leido y escuchado por `keyId`", () => {
    expect(
      parseEvolutionReceipts([
        { keyId: "a", remoteJid: JID, fromMe: true, status: "DELIVERY_ACK", messageId: "id-de-evolution" },
        { keyId: "b", remoteJid: JID, fromMe: true, status: "READ" },
        { keyId: "c", remoteJid: JID, fromMe: true, status: "PLAYED" },
      ]),
    ).toEqual([
      { platformMessageId: "a", kind: "delivered" },
      { platformMessageId: "b", kind: "read" },
      { platformMessageId: "c", kind: "read" },
    ]);
  });

  it("acepta la forma con `key` y `update.status` numerico (versiones viejas)", () => {
    expect(parseEvolutionReceipts({ key: { id: "x", remoteJid: JID, fromMe: true }, update: { status: 4 } })).toEqual([
      { platformMessageId: "x", kind: "read" },
    ]);
  });

  it("ignora lo que no es entrega ni lectura", () => {
    expect(parseEvolutionReceipts({ keyId: "a", remoteJid: JID, fromMe: true, status: "SERVER_ACK" })).toEqual([]);
    expect(parseEvolutionReceipts({ keyId: "a", remoteJid: JID, fromMe: true, status: "DELETED" })).toEqual([]);
    expect(parseEvolutionReceipts({ keyId: "a", remoteJid: JID, fromMe: true })).toEqual([]);
  });

  it("ignora los avisos de mensajes del contacto (son nuestras lecturas)", () => {
    expect(parseEvolutionReceipts({ keyId: "a", remoteJid: JID, fromMe: false, status: "READ" })).toEqual([]);
  });

  it("ignora grupos, estados y canales", () => {
    for (const remoteJid of ["123-456@g.us", "status@broadcast", "123@newsletter"]) {
      expect(parseEvolutionReceipts({ keyId: "a", remoteJid, fromMe: true, status: "READ" })).toEqual([]);
    }
  });

  it("un @lid sigue siendo una persona", () => {
    expect(parseEvolutionReceipts({ keyId: "a", remoteJid: "999@lid", fromMe: true, status: "READ" })).toHaveLength(1);
  });

  it("sin id no hay nada que marcar; lo ilegible no rompe", () => {
    expect(parseEvolutionReceipts({ remoteJid: JID, fromMe: true, status: "READ", messageId: "solo-el-de-evolution" })).toEqual([]);
    expect(parseEvolutionReceipts(null)).toEqual([]);
    expect(parseEvolutionReceipts("texto")).toEqual([]);
  });
});

describe("groupReceipts", () => {
  it("junta los ids por tipo, sin repetir", () => {
    expect(
      groupReceipts([
        { platformMessageId: "a", kind: "read" },
        { platformMessageId: "a", kind: "read" },
        { platformMessageId: "b", kind: "delivered" },
      ]),
    ).toEqual({ read: ["a"], delivered: ["b"] });
  });
});

describe("zernioReceiptKind y receiptTime", () => {
  it("traduce los eventos de Zernio", () => {
    expect(zernioReceiptKind("message.read")).toBe("read");
    expect(zernioReceiptKind("message.delivered")).toBe("delivered");
    expect(zernioReceiptKind("message.sent")).toBeNull();
    expect(zernioReceiptKind(undefined)).toBeNull();
  });

  it("lee fechas ISO y segundos; lo demas es null", () => {
    expect(receiptTime("2026-12-07T11:35:00.000Z")).toBe("2026-12-07T11:35:00.000Z");
    expect(receiptTime(1_796_643_300)).toBe(new Date(1_796_643_300_000).toISOString());
    expect(receiptTime("no es fecha")).toBeNull();
    expect(receiptTime(undefined)).toBeNull();
  });
});
