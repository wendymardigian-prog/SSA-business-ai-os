"use client";

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, Loader2, Mail, Phone } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { updateContact } from "@/lib/actions/contacts";
import type { ContactDetail } from "@/lib/messages/text-contacts";
import {
  DETAIL_FIELD_LABELS,
  defaultPhoneCountryFor,
  detailSaveOptions,
  type DetailField,
} from "@/lib/contacts/detail-target";
import { PhoneInput } from "@/components/ui/phone-input";
import { DEFAULT_PHONE_COUNTRY, PHONE_COUNTRIES, countryFromTimezone } from "@/lib/scheduling/phone-countries";
import { countryFromPhone } from "@/lib/phone-country";
import { joinPhone } from "@/lib/phone-input";
import { normalizePhone } from "@/lib/phone";
import { cn } from "@/lib/utils";

/**
 * Un email o teléfono que escribió el contacto en el chat, dibujado como botón: al tocarlo se abre una ventanita para
 * guardarlo en su ficha con un clic. Nunca guarda solo.
 *
 * El panel va al `<body>` (portal) con `position: fixed`: el botón vive adentro del `<p>` de la burbuja, donde un
 * `<div>` es HTML inválido, y la burbuja tiene un ancho máximo que lo recortaría.
 *
 * Guarda con `updateContact` (la misma acción que la ficha): chequea `contacts.edit`, la RLS de quien mira, valida,
 * deja el historial y avisa si el dato ya es de otro contacto.
 */

interface CurrentContact {
  email: string | null;
  secondary_email: string | null;
  phone: string | null;
  whatsapp_phone: string | null;
  country: string | null;
  timezone: string | null;
}

const PANEL_WIDTH = 288;
const MARGIN = 8;

function placePanel(rect: DOMRect): { left: number; top?: number; bottom?: number } {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const width = Math.min(PANEL_WIDTH, vw - MARGIN * 2);
  const left = Math.max(MARGIN, Math.min(rect.left, vw - MARGIN - width));
  const below = vh - rect.bottom;
  if (below >= 240 || below >= rect.top) return { left, top: rect.bottom + 4 };
  return { left, bottom: vh - rect.top + 4 };
}

export function SaveContactDetail({
  detail,
  contactId,
  onSaved,
}: {
  detail: ContactDetail;
  contactId: string;
  onSaved?: () => void;
}) {
  const panelId = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<{ left: number; top?: number; bottom?: number } | null>(null);
  const [contact, setContact] = useState<CurrentContact | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [phone, setPhone] = useState("");
  const [saving, setSaving] = useState<DetailField | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [savedField, setSavedField] = useState<DetailField | null>(null);

  const close = useCallback((returnFocus: boolean) => {
    setOpen(false);
    if (returnFocus) buttonRef.current?.focus();
  }, []);

  useLayoutEffect(() => {
    if (!open || !buttonRef.current) return;
    setPosition(placePanel(buttonRef.current.getBoundingClientRect()));
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close(true);
    };
    const onPointer = (event: PointerEvent) => {
      const target = event.target as Node;
      if (panelRef.current?.contains(target) || buttonRef.current?.contains(target)) return;
      close(false);
    };
    // Al desplazar el hilo el panel quedaría flotando lejos del dato: se cierra (salvo que el scroll sea adentro suyo).
    const onScroll = (event: Event) => {
      if (panelRef.current?.contains(event.target as Node)) return;
      close(false);
    };
    const onResize = () => close(false);
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onResize);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onResize);
    };
  }, [open, close]);

  // Lo que el contacto tiene hoy se lee al abrir (con la sesión: la RLS decide), así las opciones no quedan viejas.
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoadError(null);
    setError(null);
    setSavedField(null);
    const supabase = createClient();
    supabase
      .from("contacts")
      .select("email, secondary_email, phone, whatsapp_phone, country, timezone")
      .eq("id", contactId)
      .maybeSingle()
      .then(({ data, error: readError }) => {
        if (cancelled) return;
        if (readError || !data) {
          setLoadError("No pude leer los datos del contacto. Probá de nuevo.");
          return;
        }
        const row = data as CurrentContact;
        setContact(row);
        if (detail.type === "phone" && detail.needsCountry) {
          const country = defaultPhoneCountryFor(row, {
            countryOfPhone: (value) => countryFromPhone(value)?.code ?? null,
            countries: PHONE_COUNTRIES,
            countryFromTimezone,
          });
          setPhone((current) => current || joinPhone(country ?? DEFAULT_PHONE_COUNTRY, detail.value));
        }
      });
    return () => {
      cancelled = true;
    };
  }, [open, contactId, detail]);

  const value =
    detail.type === "email" ? detail.normalized : detail.needsCountry ? normalizePhone(phone) : detail.normalized;
  const plan = contact && value ? detailSaveOptions(detail.type, value, contact) : null;

  async function save(field: DetailField) {
    if (!value) return;
    setSaving(field);
    setError(null);
    try {
      const result = await updateContact(contactId, { [field]: value });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setSavedField(field);
      setContact((current) => (current ? { ...current, [field]: value } : current));
      onSaved?.();
    } catch {
      setError("No se pudo guardar. Revisá la conexión y probá de nuevo.");
    } finally {
      setSaving(null);
    }
  }

  const Icon = detail.type === "email" ? Mail : Phone;
  const kindLabel = detail.type === "email" ? "el email" : "el teléfono";

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-label={`Guardar ${kindLabel} ${detail.value} en el contacto`}
        className="inline cursor-pointer break-all rounded-sm text-left underline decoration-dotted decoration-1 underline-offset-2 hover:decoration-solid focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {detail.value}
      </button>
      {open &&
        position &&
        createPortal(
          <div
            ref={panelRef}
            id={panelId}
            role="dialog"
            aria-label={`Guardar ${kindLabel} en el contacto`}
            style={{ position: "fixed", left: position.left, top: position.top, bottom: position.bottom, width: PANEL_WIDTH, maxWidth: `calc(100vw - ${MARGIN * 2}px)` }}
            className="z-50 rounded-xl border border-border bg-popover p-3 text-sm text-popover-foreground shadow-lg"
          >
            <div className="mb-2 flex items-start gap-2">
              <Icon className="mt-0.5 h-4 w-4 flex-shrink-0 text-muted-foreground" aria-hidden />
              <p className="min-w-0 break-all font-medium">{detail.type === "email" ? detail.normalized : detail.value}</p>
            </div>

            {detail.type === "phone" && detail.needsCountry && (
              <div className="mb-2">
                <p className="mb-1 text-xs text-muted-foreground">Vino sin código de país. Elegí de qué país es:</p>
                <PhoneInput value={phone} onChange={setPhone} size="sm" label="Teléfono a guardar" />
              </div>
            )}

            {loadError ? (
              <p role="alert" className="text-xs text-destructive">{loadError}</p>
            ) : !contact ? (
              <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> Cargando…
              </p>
            ) : savedField ? (
              <p role="status" className="flex items-center gap-1.5 text-xs text-emerald-700 dark:text-emerald-400">
                <Check className="h-3.5 w-3.5" aria-hidden /> Guardado como {DETAIL_FIELD_LABELS[savedField]}
              </p>
            ) : !value ? (
              <p className="text-xs text-muted-foreground">Revisá el número: así no es un teléfono válido.</p>
            ) : plan?.kind === "already_saved" ? (
              <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Check className="h-3.5 w-3.5" aria-hidden /> Ya está guardado como {DETAIL_FIELD_LABELS[plan.field]}
              </p>
            ) : plan ? (
              <div className="flex flex-col gap-1.5">
                {plan.options.map((option, index) => (
                  <button
                    key={option.field}
                    type="button"
                    disabled={saving !== null}
                    onClick={() => save(option.field)}
                    className={cn(
                      "inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium disabled:opacity-60",
                      index === 0
                        ? "bg-primary text-primary-foreground hover:bg-primary/90"
                        : "border border-border hover:bg-accent",
                    )}
                  >
                    {saving === option.field && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />}
                    {option.label}
                  </button>
                ))}
                {plan.options.length > 1 && contact[detail.type === "email" ? "email" : "phone"] && (
                  <p className="text-[11px] text-muted-foreground">
                    Ahora tiene: {contact[detail.type === "email" ? "email" : "phone"]}
                  </p>
                )}
              </div>
            ) : null}

            {error && (
              <p role="alert" className="mt-2 text-xs text-destructive">{error}</p>
            )}
          </div>,
          document.body,
        )}
    </>
  );
}
