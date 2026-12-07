/**
 * Las tildes de un mensaje nuestro (00558): ✓ salio, ✓✓ le llego, ✓✓ azul lo leyo.
 *
 * Modulo PURO: lo usan la burbuja del hilo y la fila de la lista. Qué canal
 * muestra tildes lo decide `channelShowsReceipts` (rama explicita por
 * proveedor; uno desconocido, sin tildes).
 */

export type ReceiptState = "sent" | "delivered" | "read";

/** WhatsApp (Evolution) e Instagram (Zernio) avisan; el email no tiene tildes. */
export function channelShowsReceipts(provider: string | null | undefined): boolean {
  switch (provider) {
    case "evolution":
      return true;
    case "zernio":
      return true;
    case "resend":
      return false;
    default:
      return false;
  }
}

export interface ReceiptMessage {
  direction: string;
  status?: string | null;
  delivered_at?: string | null;
  read_at?: string | null;
  deleted_for_everyone_at?: string | null;
  email_subject?: string | null;
}

/** null = no se dibuja nada (entrante, fallido, en vuelo, borrado, email o canal sin avisos). */
export function receiptState(message: ReceiptMessage, provider: string | null | undefined): ReceiptState | null {
  if (!channelShowsReceipts(provider)) return null;
  if (message.direction !== "outbound") return null;
  if (message.email_subject) return null;
  if (message.deleted_for_everyone_at) return null;
  const status = message.status ?? "sent";
  if (status === "failed" || status === "pending" || status === "deleted") return null;
  // El hilo de Instagram lo manda Zernio: su `deliveryStatus` tambien cuenta.
  if (message.read_at || status === "read") return "read";
  if (message.delivered_at || status === "delivered") return "delivered";
  return "sent";
}

/** La lista sabe la red de la conversacion, no el proveedor: WhatsApp e Instagram llevan tildes. */
export function platformShowsReceipts(platform: string | null | undefined): boolean {
  return platform === "whatsapp" || platform === "instagram";
}

/** Las tildes de la fila de la lista: solo si el ultimo mensaje es nuestro. */
export function listReceiptState(row: {
  platform?: string | null;
  last_message_direction?: string | null;
  last_message_receipt?: string | null;
}): ReceiptState | null {
  if (!platformShowsReceipts(row.platform)) return null;
  if (row.last_message_direction !== "outbound") return null;
  if (row.last_message_receipt === "read") return "read";
  if (row.last_message_receipt === "delivered") return "delivered";
  return "sent";
}

export const RECEIPT_LABELS: Record<ReceiptState, string> = {
  sent: "Enviado",
  delivered: "Entregado",
  read: "Leído",
};

/**
 * El texto al pasar el mouse: «Entregado a las 08:31 · Leído a las 08:35».
 * `formatTime` pone la hora en la zona de quien mira.
 */
export function receiptTitle(
  state: ReceiptState,
  message: Pick<ReceiptMessage, "delivered_at" | "read_at">,
  formatTime: (iso: string) => string,
): string {
  if (state === "sent") return "Enviado. Todavía no avisó que le llegó.";
  const parts: string[] = [];
  if (message.delivered_at) parts.push(`Entregado a las ${formatTime(message.delivered_at)}`);
  else if (state === "delivered") parts.push("Entregado");
  if (message.read_at) parts.push(`Leído a las ${formatTime(message.read_at)}`);
  else if (state === "read") parts.push("Leído");
  return parts.join(" · ");
}
