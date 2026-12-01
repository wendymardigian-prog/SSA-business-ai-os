"use client";

import { useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Loader2, MessageCircle, X } from "lucide-react";
import { Tip } from "@/components/ui/tooltip";
import { startBookingWhatsappChat } from "@/lib/actions/scheduling/booking-whatsapp";

/** El boton cuadrado de iconos de las respuestas (WhatsApp, email). */
export const ICON_BUTTON = "inline-grid h-6 w-6 shrink-0 place-items-center rounded-md border border-border text-primary-ink hover:bg-accent";

/**
 * El teléfono del invitado sin chat de WhatsApp en el sistema: lo abre (Evolution comprueba que el número tiene
 * WhatsApp) y lleva a la bandeja con ese chat. Con más de un número del negocio, pregunta desde cuál.
 *
 * Lo usan el panel de la reunión y la columna «WhatsApp» de la tabla de Agenda (`icon` y `className` cambian cómo se
 * ve; lo que hace es lo mismo).
 */
export function StartWhatsappButton({ bookingId, icon, className = ICON_BUTTON }: { bookingId: string; icon?: ReactNode; className?: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [choices, setChoices] = useState<Array<{ id: string; label: string }> | null>(null);
  // El error se muestra al lado del botón: el cartel de errores del panel queda arriba, fuera de la vista.
  const [error, setError] = useState<string | null>(null);

  const open = (channelId?: string) => {
    setError(null);
    start(async () => {
      const result = await startBookingWhatsappChat({ bookingId, channelId: channelId ?? null });
      if (!result.ok) {
        setChoices(null);
        setError(result.error);
        return;
      }
      if ("pickChannel" in result) {
        setChoices(result.pickChannel);
        return;
      }
      setChoices(null);
      router.push(`/dashboard/inbox?c=${result.conversationId}`);
    });
  };

  return (
    <span className="relative inline-flex" onClick={(e) => e.stopPropagation()}>
      <Tip content="Todavía no hay un chat de WhatsApp con este contacto. Lo abre en la bandeja para que le escribas.">
        <button type="button" onClick={() => open()} disabled={pending} aria-label="Iniciar un chat de WhatsApp con este contacto" className={`${className} disabled:opacity-60`}>
          {pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : (icon ?? <MessageCircle className="h-3.5 w-3.5" aria-hidden />)}
        </button>
      </Tip>
      {error && (
        <span role="alert" className="absolute right-0 top-7 z-10 flex w-56 items-start gap-2 rounded-lg border border-destructive/40 bg-popover p-2 text-xs text-destructive shadow-lg">
          <span className="min-w-0 flex-1">{error}</span>
          <button type="button" onClick={() => setError(null)} aria-label="Cerrar" className="shrink-0 text-muted-foreground hover:text-foreground">
            <X className="h-3.5 w-3.5" aria-hidden />
          </button>
        </span>
      )}
      {choices && (
        <span role="menu" aria-label="¿Desde qué número?" className="absolute right-0 top-7 z-10 flex w-56 flex-col rounded-lg border border-border bg-popover p-1 text-sm text-popover-foreground shadow-lg">
          <span className="px-2 pb-0.5 pt-1.5 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">¿Desde qué número?</span>
          {choices.map((c) => (
            <button key={c.id} type="button" role="menuitem" disabled={pending} onClick={() => open(c.id)} className="truncate rounded-md px-2 py-1.5 text-left hover:bg-accent disabled:opacity-60">
              {c.label}
            </button>
          ))}
          <button type="button" onClick={() => setChoices(null)} className="rounded-md px-2 py-1.5 text-left text-xs text-muted-foreground hover:bg-accent">
            Cancelar
          </button>
        </span>
      )}
    </span>
  );
}
