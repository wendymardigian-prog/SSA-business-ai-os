// @plantilla-quitar(servicios)
"use client";

import { useState } from "react";
import { AlertTriangle } from "lucide-react";
import { keyLabel, nameMatchesPreview, phaseGroups, sameNameKeys, staleKeyMessage, stepGroups, type PickerScope, type ServicePickerOptions } from "@/lib/services/service-picker";
import { parseNameTexts, type KeyFilter } from "@/lib/services/key-filter";
import { GroupedMultiPick } from "./multi-pick";

const inputClass = "w-full rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground focus:border-ring focus:outline-none focus:ring-1 focus:ring-ring";

/**
 * Elegir una fase o un paso del camino de una lista, con su nombre (F122). Se guarda la clave como siempre. Si la clave
 * guardada ya no existe en el camino, lo dice y queda elegida (para que se vea cual era) hasta que se elija otra.
 */
export function ServiceKeySelect({
  id,
  kind,
  options,
  scope,
  value,
  onChange,
  emptyLabel,
}: {
  id: string;
  kind: "phase" | "step";
  options: ServicePickerOptions | null | undefined;
  scope: PickerScope & { phaseKey?: string | null };
  value: string | null;
  onChange: (key: string | null) => void;
  /** La opcion vacia ("Cualquier paso"). Sin esto, elegir es obligatorio. */
  emptyLabel?: string;
}) {
  if (options === undefined) return <p className="text-xs text-muted-foreground">Cargando los caminos…</p>;
  if (options === null) return <p role="alert" className="text-xs text-destructive">No pude leer los caminos de tus productos. Cerrá el panel y volvé a abrirlo.</p>;
  const groups = kind === "phase" ? phaseGroups(options, scope) : stepGroups(options, scope);
  const stale = value ? staleKeyMessage(options, kind === "phase" ? { ...scope, phaseKey: value } : { ...scope, itemKey: value }) : null;
  const known = groups.some((g) => g.options.some((o) => o.key === value));
  return (
    <div className="space-y-1">
      <select id={id} value={value ?? ""} onChange={(e) => onChange(e.target.value || null)} className={inputClass} aria-invalid={!!stale}>
        <option value="">{emptyLabel ?? (kind === "phase" ? "Elegí la fase…" : "Elegí el paso…")}</option>
        {value && !known && <option value={value}>{keyLabel(options, value) ?? (kind === "phase" ? "(fase que ya no existe)" : "(paso que ya no existe)")}</option>}
        {groups.map((g) => (
          <optgroup key={g.label} label={g.label}>
            {g.options.map((o) => (
              <option key={`${g.label}-${o.key}`} value={o.key}>
                {o.label}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
      {groups.length === 0 && <p className="text-[11px] text-muted-foreground">Ningún producto con esa elección tiene camino todavía. Se arma en Ajustes › Productos › variante › Camino del cliente.</p>}
      {stale && (
        <p role="alert" className="flex items-start gap-1.5 text-[11px] text-destructive">
          <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" aria-hidden />
          {stale}
        </p>
      )}
    </div>
  );
}

/** El selector de variante de un producto (o "Cualquier variante de este producto"). */
export function ServiceVariantSelect({ id, options, productId, value, onChange }: { id: string; options: ServicePickerOptions | null | undefined; productId: string | null; value: string | null; onChange: (variantId: string | null) => void }) {
  const product = options?.products.find((p) => p.id === productId);
  return (
    <select id={id} value={value ?? ""} disabled={!product} onChange={(e) => onChange(e.target.value || null)} className={inputClass}>
      <option value="">{product ? "Cualquier variante de este producto" : "Elegí primero el producto"}</option>
      {product?.variants.map((v) => (
        <option key={v.id} value={v.id}>
          {v.name}
        </option>
      ))}
    </select>
  );
}

const PREVIEW_MAX = 12;

/**
 * «Qué paso» / «Qué fase» de los disparadores por evento, en dos modos (`lib/services/key-filter.ts`):
 *  - «Es cualquiera de»: varios pasos exactos de una o varias variantes, con «Sumar los que se llaman igual».
 *  - «Contiene»: parte del nombre; muestra con qué coincide hoy (una variante nueva con ese nombre entra sola).
 */
export function ServiceKeyFilterPick({
  id,
  kind,
  options,
  scope,
  value,
  onChange,
}: {
  id: string;
  kind: "phase" | "step";
  options: ServicePickerOptions | null | undefined;
  scope: PickerScope;
  value: KeyFilter;
  onChange: (next: KeyFilter) => void;
}) {
  const [raw, setRaw] = useState(value.texts.join(", "));
  const filterKind = kind === "phase" ? "phase" : "item";
  const noun = kind === "phase" ? "fase" : "paso";
  const label = kind === "phase" ? "Qué fase" : "Qué paso";
  if (options === undefined) return <p className="text-xs text-muted-foreground">Cargando los caminos…</p>;
  if (options === null) return <p role="alert" className="text-xs text-destructive">No pude leer los caminos de tus productos. Cerrá el panel y volvé a abrirlo.</p>;

  const groups = (kind === "phase" ? phaseGroups(options, scope) : stepGroups(options, scope)).map((g) => ({
    label: g.label,
    options: g.options.map((o) => ({ value: o.key, label: o.label })),
  }));
  const withSameName = value.mode === "any_of" && value.keys.length > 0 ? sameNameKeys(options, scope, filterKind, value.keys) : [];
  const canAddSame = withSameName.length > value.keys.length;
  const preview = value.mode === "contains" ? nameMatchesPreview(options, scope, filterKind, value.texts) : [];
  const modeClass = (on: boolean) =>
    on ? "rounded-md bg-card px-2.5 py-1 text-xs font-medium text-foreground shadow-sm" : "rounded-md px-2.5 py-1 text-xs text-muted-foreground hover:text-foreground";

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-foreground">{label}</span>
        <div role="radiogroup" aria-label={`Cómo se elige ${kind === "phase" ? "la fase" : "el paso"}`} className="inline-flex rounded-lg bg-muted p-0.5">
          <button type="button" role="radio" aria-checked={value.mode === "any_of"} onClick={() => onChange({ mode: "any_of", keys: value.keys, texts: [] })} className={modeClass(value.mode === "any_of")}>
            Es cualquiera de
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={value.mode === "contains"}
            onClick={() => onChange({ mode: "contains", keys: [], texts: parseNameTexts(raw) })}
            className={modeClass(value.mode === "contains")}
          >
            Contiene
          </button>
        </div>
      </div>

      {value.mode === "any_of" ? (
        <>
          <GroupedMultiPick
            label={kind === "phase" ? "Fases" : "Pasos"}
            value={value.keys}
            groups={groups}
            onChange={(keys) => onChange({ mode: "any_of", keys, texts: [] })}
            emptyText="Ningún producto con esa elección tiene camino todavía. Se arma en Ajustes › Productos › variante › Camino del cliente."
            hint={`Sin elegir nada, vale para cualquier ${noun}. Podés marcar ${kind === "phase" ? "fases" : "pasos"} de varias variantes.`}
          />
          {canAddSame && (
            <button type="button" onClick={() => onChange({ mode: "any_of", keys: withSameName, texts: [] })} className="text-xs font-medium text-primary-ink hover:underline">
              Sumar los que se llaman igual ({withSameName.length - value.keys.length} más)
            </button>
          )}
        </>
      ) : (
        <div>
          <label htmlFor={id} className="sr-only">
            Parte del nombre {kind === "phase" ? "de la fase" : "del paso"}
          </label>
          <input
            id={id}
            value={raw}
            onChange={(e) => {
              setRaw(e.target.value);
              onChange({ mode: "contains", keys: [], texts: parseNameTexts(e.target.value) });
            }}
            placeholder="Por ejemplo: onboarding"
            aria-invalid={value.texts.length === 0}
            className={inputClass}
          />
          <p className="mt-1 text-[11px] text-muted-foreground">
            Vale cualquier {noun} cuyo nombre lo contenga, sin importar mayúsculas ni tildes. Varios, separados por coma. Una variante nueva con ese nombre entra sola.
          </p>
          {value.texts.length === 0 ? (
            <p role="alert" className="mt-1 text-[11px] text-destructive">
              Escribí parte del nombre {kind === "phase" ? "de la fase" : "del paso"}.
            </p>
          ) : preview.length === 0 ? (
            <p className="mt-1 text-[11px] text-warn">Hoy no coincide con ningún{kind === "phase" ? "a fase" : " paso"}.</p>
          ) : (
            <div className="mt-1.5 rounded-lg border border-border bg-muted/40 p-2">
              <p className="text-[11px] font-medium text-foreground">Hoy coincide con:</p>
              <ul className="mt-0.5 space-y-0.5 text-[11px] text-muted-foreground">
                {preview.slice(0, PREVIEW_MAX).map((line) => (
                  <li key={line}>{line}</li>
                ))}
                {preview.length > PREVIEW_MAX && <li>y {preview.length - PREVIEW_MAX} más</li>}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
