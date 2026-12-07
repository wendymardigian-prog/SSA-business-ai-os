/**
 * Avisos de entrega y lectura de los mensajes que mandamos (00558).
 *
 * WhatsApp (Evolution 2.3.7) manda `MESSAGES_UPDATE` con el estado de cada
 * mensaje: `SERVER_ACK` (salio), `DELIVERY_ACK` (le llego), `READ` (lo leyo) y
 * `PLAYED` (escucho la nota de voz). Instagram (Zernio) manda `message.read`.
 *
 * Modulo PURO: lo usan los dos receptores. Un aviso no es un mensaje: nunca
 * entra por el camino de los mensajes, no dispara automatizaciones ni el agente.
 */

export type ReceiptKind = "delivered" | "read";

export interface ParsedReceipt {
  /** El id del mensaje en WhatsApp (`key.id`): es nuestro `platform_message_id`. */
  platformMessageId: string;
  kind: ReceiptKind;
}

/** Estados de Baileys como texto (2.3.7) o como numero (versiones viejas). */
const STATUS_KIND: Record<string, ReceiptKind | undefined> = {
  DELIVERY_ACK: "delivered",
  READ: "read",
  PLAYED: "read",
  "3": "delivered",
  "4": "read",
  "5": "read",
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function str(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

/** Un chat de una persona: los grupos, los estados, las difusiones y los canales quedan afuera. */
function isPrivateChat(remoteJid: string | null): boolean {
  if (!remoteJid) return true; // Sin chat no se puede descartar; el id del mensaje decide.
  return !(
    remoteJid.endsWith("@g.us") ||
    remoteJid === "status@broadcast" ||
    remoteJid.endsWith("@broadcast") ||
    remoteJid.endsWith("@newsletter")
  );
}

function parseOne(item: unknown): ParsedReceipt | null {
  if (!isRecord(item)) return null;
  const key = isRecord(item.key) ? item.key : null;
  // 2.3.7 manda `keyId`; otras versiones, el `key` entero. `messageId` es el id de la base de Evolution, no sirve.
  const id = str(item.keyId) ?? str(key?.id);
  if (!id) return null;
  const fromMe = item.fromMe ?? key?.fromMe;
  // Solo los avisos de lo que mandamos nosotros: los de un mensaje del contacto son nuestras propias lecturas.
  if (fromMe === false) return null;
  const remoteJid = str(item.remoteJid) ?? str(key?.remoteJid);
  if (!isPrivateChat(remoteJid)) return null;
  const rawStatus = isRecord(item.update) ? item.update.status : item.status;
  const kind = STATUS_KIND[String(rawStatus ?? "").toUpperCase()];
  if (!kind) return null;
  return { platformMessageId: id, kind };
}

/** Lee el `data` de un `MESSAGES_UPDATE` (un objeto o una lista). Lo que no se entiende se ignora. */
export function parseEvolutionReceipts(data: unknown): ParsedReceipt[] {
  const items = Array.isArray(data) ? data : [data];
  const out: ParsedReceipt[] = [];
  for (const item of items) {
    const parsed = parseOne(item);
    if (parsed) out.push(parsed);
  }
  return out;
}

/** Agrupa los ids por tipo de aviso: una llamada a la base por tipo. */
export function groupReceipts(receipts: ParsedReceipt[]): Partial<Record<ReceiptKind, string[]>> {
  const out: Partial<Record<ReceiptKind, string[]>> = {};
  for (const r of receipts) {
    const list = out[r.kind] ?? [];
    if (!list.includes(r.platformMessageId)) list.push(r.platformMessageId);
    out[r.kind] = list;
  }
  return out;
}

/** El aviso de Zernio: `message.read` o `message.delivered`. */
export function zernioReceiptKind(event: string | undefined): ReceiptKind | null {
  if (event === "message.read") return "read";
  if (event === "message.delivered") return "delivered";
  return null;
}

/** Una fecha del proveedor que se pueda usar; si no, null (la base pone la hora de ahora). */
export function receiptTime(value: unknown): string | null {
  if (typeof value === "number" && Number.isFinite(value)) {
    const ms = value < 1e12 ? value * 1000 : value;
    const d = new Date(ms);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  }
  if (typeof value !== "string" || !value.trim()) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}
