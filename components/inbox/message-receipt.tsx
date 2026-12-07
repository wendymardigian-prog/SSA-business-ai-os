import { Check, CheckCheck } from "lucide-react";
import { cn } from "@/lib/utils";
import { RECEIPT_LABELS, type ReceiptState } from "@/lib/inbox/receipt-state";

/**
 * Las tildes de un mensaje nuestro (00558), como en WhatsApp:
 * ✓ gris = salio, ✓✓ gris = le llego, ✓✓ azul = lo leyo.
 */
export function MessageReceipt({
  state,
  title,
  className,
}: {
  state: ReceiptState;
  /** El detalle al pasar el mouse (con la hora); si no, el nombre del estado. */
  title?: string;
  className?: string;
}) {
  const label = title || RECEIPT_LABELS[state];
  const Icon = state === "sent" ? Check : CheckCheck;
  return (
    <span
      role="img"
      aria-label={RECEIPT_LABELS[state]}
      title={label}
      className={cn(
        "inline-flex shrink-0 items-center",
        state === "read" ? "text-sky-600 dark:text-sky-400" : "text-muted-foreground",
        className,
      )}
    >
      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
    </span>
  );
}
