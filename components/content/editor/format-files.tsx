"use client";

import { ArrowDown, ArrowUp, X } from "lucide-react";
import { checkCarouselMix, checkFileAspect, type AspectCheck } from "@/lib/content/format-aspect";
import { liveMedia, type MediaEntry } from "@/lib/content/media";
import { describeFile, idOf } from "@/lib/content/media-library";
import {
  addAllFiles,
  changeFormat,
  checkFormatFiles,
  eligibleFiles,
  formatsFor,
  getFormat,
  moveFile,
  requirementText,
  toggleFile,
} from "@/lib/content/network-format";
import type { NetworkEntry } from "@/lib/content/redistribution";
import { cn } from "@/lib/utils";
import { FormatCards } from "./format-cards";

const PLATFORM_NAMES: Record<string, string> = {
  instagram: "Instagram",
  tiktok: "TikTok",
  youtube: "YouTube",
  linkedin: "LinkedIn",
  threads: "Threads",
};

/**
 * Formato y archivos de una red (F93).
 *
 * El formato se elige con tarjetas que dibujan su forma (format-cards.tsx). El
 * formato dice cuantos archivos pide y de que tipo; la lista ofrece con casillas
 * solo los de la biblioteca que sirven, los elegidos van numerados EN EL ORDEN
 * en que se publican y se reordenan con ↑ ↓ (sin arrastrar: funciona con
 * teclado y en el celular). Cada archivo dice si encaja con la proporcion del
 * formato (format-aspect.ts) y en que otras redes se usa. Una linea en verde o
 * rojo dice si esta lista.
 *
 * Una red sin formato sigue el modelo anterior (usa toda la biblioteca). Elegir
 * uno la pasa al modelo nuevo: se descartan los archivos que ya no sirven y se
 * propone uno valido si lo hay. Los archivos descartados quedan en la
 * biblioteca.
 */
export function FormatFiles({
  network,
  library,
  editable,
  filesRequired = true,
  usage = {},
  onChange,
}: {
  network: NetworkEntry;
  library: MediaEntry[];
  editable: boolean;
  /**
   * Si los archivos son obligatorios: solo cuando la red la publica el sistema.
   * Si la sube la persona, que falten no es un error (se ve en gris).
   */
  filesRequired?: boolean;
  /** Por archivo, las redes que lo usan (para "Se usa en TikTok"). */
  usage?: Record<string, string[]>;
  onChange: (patch: Partial<NetworkEntry>) => void;
}) {
  const def = getFormat(network.platform, network.format);
  const live = liveMedia(library);
  const byId = new Map(live.map((m, index) => [idOf(m), { entry: m, index }]));

  const legacyOwn = Array.isArray(network.media) ? network.media.length : 0;

  return (
    <div className="space-y-3">
      <div className="space-y-1.5">
        <span className="text-xs font-medium">Formato en {PLATFORM_NAMES[network.platform] ?? network.platform}</span>
        <FormatCards
          platform={network.platform}
          formats={formatsFor(network.platform)}
          value={network.format ?? null}
          disabled={!editable}
          onChange={(formatId) => {
            if (formatId === network.format) return;
            const next = changeFormat(network, formatId, library);
            onChange({ format: next.format, files: next.files, media: null });
          }}
        />
      </div>

      {!def ? (
        <div className="space-y-1.5 text-xs text-muted-foreground">
          <p>
            {legacyOwn > 0
              ? `Esta red usa ${legacyOwn} archivo${legacyOwn === 1 ? "" : "s"} propio${legacyOwn === 1 ? "" : "s"} del formato anterior.`
              : "Esta red usa todos los archivos de la biblioteca."}{" "}
            Elegí un formato para decidir cuáles publica y en qué orden.
          </p>
        </div>
      ) : (
        <FilesPicker
          network={network}
          def={def}
          byId={byId}
          live={live}
          editable={editable}
          filesRequired={filesRequired}
          usage={usage}
          onChange={onChange}
        />
      )}
    </div>
  );
}

function FilesPicker({
  network,
  def,
  byId,
  live,
  editable,
  filesRequired,
  usage,
  onChange,
}: {
  network: NetworkEntry;
  def: NonNullable<ReturnType<typeof getFormat>>;
  byId: Map<string, { entry: MediaEntry; index: number }>;
  live: MediaEntry[];
  editable: boolean;
  filesRequired: boolean;
  usage: Record<string, string[]>;
  onChange: (patch: Partial<NetworkEntry>) => void;
}) {
  const selectedIds = (network.files ?? []).filter((id) => byId.has(id));
  const selected = selectedIds.map((id) => byId.get(id)!);
  const eligible = eligibleFiles(def, live);
  const check = checkFormatFiles(def, selected.map((s) => s.entry));
  const mix = checkCarouselMix(network.platform, def.id, selected.map((s) => s.entry));
  // Faltan archivos y la sube la persona: no es un error, es un dato.
  const justMissing = !check.ok && !filesRequired && selected.length < def.min;
  const full = def.max > 1 && selectedIds.length >= def.max;
  const canAddAll = def.max > 1 && !full && eligible.some((m) => !selectedIds.includes(idOf(m)));

  const setFiles = (files: string[]) => onChange({ files });
  const otherNetworks = (id: string) =>
    (usage[id] ?? []).filter((p) => p !== network.platform).map((p) => PLATFORM_NAMES[p] ?? p);

  return (
    <div className="space-y-2">
      <p className="text-[11px] text-muted-foreground">Este formato pide {requirementText(def)}.</p>

      {def.max > 0 && (
        <>
          {selected.length > 0 && (
            <div className="space-y-1">
              <p className="text-[11px] font-medium text-muted-foreground">
                {def.max > 1 ? "Se publican, en este orden" : "Se publica"}
              </p>
              <ol className="space-y-1" aria-label={`Archivos que publica ${network.platform}, en orden`}>
                {selected.map(({ entry, index }, position) => {
                  const info = describeFile(entry, index);
                  const id = idOf(entry);
                  const aspect = checkFileAspect(network.platform, def.id, entry);
                  return (
                    <li key={id} className="rounded-lg border border-border px-2 py-1.5">
                      <div className="flex items-center gap-2">
                        <span
                          aria-hidden
                          className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary text-[11px] font-medium text-primary-foreground"
                        >
                          {position + 1}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-xs font-medium">{info.name}</span>
                          <span className="block text-[11px] text-muted-foreground">
                            {[info.kindLabel, info.size, info.ratio].filter(Boolean).join(" · ")}
                            <AspectMark check={aspect} />
                          </span>
                        </span>
                        {editable && (
                          <span className="flex shrink-0 items-center">
                            {def.max > 1 && (
                              <>
                                <IconButton
                                  label={`Subir ${info.name}`}
                                  disabled={position === 0}
                                  onClick={() => setFiles(moveFile(selectedIds, id, "up"))}
                                >
                                  <ArrowUp className="h-3.5 w-3.5" aria-hidden />
                                </IconButton>
                                <IconButton
                                  label={`Bajar ${info.name}`}
                                  disabled={position === selected.length - 1}
                                  onClick={() => setFiles(moveFile(selectedIds, id, "down"))}
                                >
                                  <ArrowDown className="h-3.5 w-3.5" aria-hidden />
                                </IconButton>
                              </>
                            )}
                            <IconButton
                              label={`Sacar ${info.name} de ${network.platform}`}
                              onClick={() => setFiles(toggleFile(selectedIds, id, def))}
                            >
                              <X className="h-3.5 w-3.5" aria-hidden />
                            </IconButton>
                          </span>
                        )}
                      </div>
                      {aspect.message && <AspectLine check={aspect} />}
                    </li>
                  );
                })}
              </ol>
            </div>
          )}

          {eligible.length > 0 && editable && (
            <fieldset className="space-y-1">
              <legend className="flex w-full flex-wrap items-center justify-between gap-2 text-[11px] font-medium text-muted-foreground">
                <span>Archivos de la pieza que sirven</span>
                {canAddAll && (
                  <button
                    type="button"
                    onClick={() => setFiles(addAllFiles(selectedIds, def, live))}
                    className="rounded-md px-1.5 py-0.5 text-[11px] font-medium text-primary-ink underline underline-offset-2 hover:bg-accent"
                  >
                    Agregar todas
                  </button>
                )}
              </legend>
              <ul className="divide-y divide-border rounded-lg border border-border">
                {eligible.map((entry) => {
                  const id = idOf(entry);
                  const index = byId.get(id)!.index;
                  const info = describeFile(entry, index);
                  const checked = selectedIds.includes(id);
                  const blocked = !checked && full;
                  const others = otherNetworks(id);
                  const aspect = checkFileAspect(network.platform, def.id, entry);
                  return (
                    <li key={id}>
                      <label
                        className={cn(
                          "flex cursor-pointer items-center gap-2 px-2 py-1.5 hover:bg-accent/40",
                          blocked && "cursor-not-allowed opacity-50",
                        )}
                        title={blocked ? `Ya llegaste al máximo: ${def.max}` : undefined}
                      >
                        <input
                          type={def.max === 1 ? "radio" : "checkbox"}
                          name={`files-${network.platform}`}
                          checked={checked}
                          disabled={blocked}
                          onChange={() => setFiles(toggleFile(selectedIds, id, def))}
                          className="h-4 w-4 shrink-0"
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-xs">{info.name}</span>
                          <span className="block text-[11px] text-muted-foreground">
                            {[info.kindLabel, info.size, info.ratio].filter(Boolean).join(" · ")}
                            <AspectMark check={aspect} />
                            {others.length > 0 && <> · Se usa en {others.join(", ")}</>}
                          </span>
                        </span>
                      </label>
                    </li>
                  );
                })}
              </ul>
            </fieldset>
          )}

          {eligible.length === 0 && selected.length === 0 && (
            <p className="text-xs text-muted-foreground">
              No hay archivos de la biblioteca que sirvan para este formato. Subí uno arriba, en &quot;Archivos de la pieza&quot;.
            </p>
          )}
        </>
      )}

      {/* La linea de verificacion: la misma regla que aplica el servidor. */}
      <p
        role="status"
        className={cn(
          "rounded-lg px-2.5 py-1.5 text-xs",
          check.ok
            ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
            : justMissing
              ? "bg-muted text-muted-foreground"
              : "bg-red-500/10 text-red-600 dark:text-red-400",
        )}
      >
        {justMissing
          ? "Sin archivos todavía. No hacen falta si la subís vos; sí si la publica el sistema."
          : `${check.ok ? "✓" : "✕"} ${check.message}`}
      </p>
      {mix.message && <AspectLine check={mix} />}
    </div>
  );
}

/** ✓ / ⚠ / ✕ al lado de la proporción del archivo. */
function AspectMark({ check }: { check: AspectCheck }) {
  if (check.level === "ok") {
    return (
      <span className="text-emerald-700 dark:text-emerald-400" title="Encaja con el formato">
        {" "}
        ✓
      </span>
    );
  }
  if (check.level === "warn") {
    return (
      <span className="text-amber-700 dark:text-amber-400" title={check.message}>
        {" "}
        ⚠
      </span>
    );
  }
  if (check.level === "error") {
    return (
      <span className="text-red-600 dark:text-red-400" title={check.message}>
        {" "}
        ✕
      </span>
    );
  }
  return null;
}

function AspectLine({ check }: { check: AspectCheck }) {
  return (
    <p
      className={cn(
        "mt-1 rounded-md px-2 py-1 text-[11px]",
        check.level === "error"
          ? "bg-red-500/10 text-red-600 dark:text-red-400"
          : "bg-amber-500/10 text-amber-700 dark:text-amber-300",
      )}
    >
      {check.level === "error" ? "✕ " : "⚠ "}
      {check.message}
    </p>
  );
}

function IconButton({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className="rounded-md p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-30"
    >
      {children}
    </button>
  );
}
