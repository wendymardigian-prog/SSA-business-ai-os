"use client";

import { useEffect, useRef, useState } from "react";
import { AlertTriangle, ImageIcon, Loader2, Play } from "lucide-react";
import { signPieceMediaPreview } from "@/lib/actions/content-media";
import type { MediaEntry } from "@/lib/content/media";
import { describeFile, idOf } from "@/lib/content/media-library";
import {
  allowsCoverImage,
  clampOffset,
  coverCandidates,
  coverFrameVideo,
  coverImageMissing,
  formatOffset,
} from "@/lib/content/reel-cover";
import { cn } from "@/lib/utils";

/**
 * La portada del Reel de Instagram o del video de TikTok.
 *
 * Dos formas (`lib/content/reel-cover.ts`): un momento del video, con un
 * deslizador y la vista previa del cuadro, o (solo el Reel) una imagen JPG o
 * PNG de la biblioteca de la pieza. Sin elegir nada, sale el primer cuadro.
 *
 * El video se pide recien cuando la persona abre la vista previa: el link es
 * firmado y la tarjeta se dibuja muchas veces sin que nadie mire la portada.
 */
export function CoverPicker({
  postId,
  platform,
  format,
  options,
  networkMedia,
  networkFileIds,
  library,
  disabled,
  onPatch,
}: {
  postId: string;
  platform: string;
  format: string | null;
  options: Record<string, unknown>;
  /** Los archivos que publica la red, en orden: de ahi sale el video. */
  networkMedia: MediaEntry[];
  /** Los ids de esos archivos, para avisar si la portada tambien se publica. */
  networkFileIds: string[];
  library: MediaEntry[];
  disabled: boolean;
  /** Cambia varias opciones juntas (elegir imagen o momento cambia dos claves). */
  onPatch: (patch: Record<string, unknown>) => void;
}) {
  const imageAllowed = allowsCoverImage(platform, format);
  const coverImageId = typeof options.coverImageId === "string" ? options.coverImageId : null;
  const offset = typeof options.coverOffsetMs === "number" ? options.coverOffsetMs : null;
  const candidates = coverCandidates(library);
  // Una imagen que ya no esta no se publica (sale el momento del video): la tarjeta muestra lo mismo que va a salir.
  const missing = imageAllowed && coverImageMissing(options, library);
  const mode: "frame" | "image" = imageAllowed && coverImageId && !missing ? "image" : "frame";
  const video = coverFrameVideo(networkMedia);

  const setMode = (next: "frame" | "image") => {
    if (next === mode) return;
    if (next === "frame") onPatch({ coverImageId: undefined });
    else if (candidates[0]) onPatch({ coverImageId: idOf(candidates[0]) });
  };

  return (
    <fieldset className="space-y-2 border-t border-border pt-3" disabled={disabled}>
      <legend className="text-xs font-medium">Portada</legend>

      {imageAllowed && (
        <div role="radiogroup" aria-label="Cómo se elige la portada" className="flex flex-wrap gap-2">
          <ModeButton active={mode === "frame"} onClick={() => setMode("frame")}>
            Un momento del video
          </ModeButton>
          <ModeButton
            active={mode === "image"}
            onClick={() => setMode("image")}
            disabled={candidates.length === 0 && !coverImageId}
          >
            Una imagen
          </ModeButton>
        </div>
      )}

      {missing && (
        <p className="flex items-start gap-1.5 text-[11px] text-amber-700 dark:text-amber-400">
          <AlertTriangle className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden />
          <span>
            La imagen elegida como portada ya no está en los archivos: sale el momento del video.{" "}
            <button
              type="button"
              onClick={() => onPatch({ coverImageId: undefined })}
              className="text-primary-ink underline underline-offset-2"
            >
              Quitar el aviso
            </button>
          </span>
        </p>
      )}

      {mode === "frame" ? (
        <FramePicker
          key={video ? idOf(video) : "sin-video"}
          postId={postId}
          video={video}
          offset={offset}
          disabled={disabled}
          onCommit={(ms) => onPatch({ coverOffsetMs: ms })}
          onReset={() => onPatch({ coverOffsetMs: undefined })}
        />
      ) : (
        <ImagePicker
          candidates={candidates}
          selected={coverImageId}
          alsoPublished={Boolean(coverImageId && networkFileIds.includes(coverImageId))}
          onPick={(id) => onPatch({ coverImageId: id })}
        />
      )}

      {imageAllowed && candidates.length === 0 && mode === "frame" && (
        <p className="text-[11px] text-muted-foreground">
          Para usar una imagen propia, subí una JPG o PNG en los archivos de la pieza.
        </p>
      )}
    </fieldset>
  );
}

function ModeButton({
  active,
  disabled,
  onClick,
  children,
}: {
  active: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={active}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "rounded-lg border px-3 py-1.5 text-xs transition-colors disabled:cursor-not-allowed disabled:opacity-50",
        active ? "border-primary-edge bg-primary/10 font-medium text-primary-ink" : "border-border hover:bg-accent",
      )}
    >
      {children}
    </button>
  );
}

/** El deslizador sobre el video, con el cuadro elegido a la vista. */
function FramePicker({
  postId,
  video,
  offset,
  disabled,
  onCommit,
  onReset,
}: {
  postId: string;
  video: MediaEntry | null;
  offset: number | null;
  disabled: boolean;
  onCommit: (ms: number) => void;
  onReset: () => void;
}) {
  const [url, setUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [duration, setDuration] = useState<number | null>(video?.duration_ms ?? null);
  const [draft, setDraft] = useState<number>(offset ?? 0);
  const ref = useRef<HTMLVideoElement>(null);

  // Lo guardado cambia por afuera (otra version, deshacer): el deslizador lo sigue. Se ajusta al dibujar, no en un
  // efecto, para no dibujar dos veces.
  const [seenOffset, setSeenOffset] = useState(offset);
  if (seenOffset !== offset) {
    setSeenOffset(offset);
    setDraft(offset ?? 0);
  }

  useEffect(() => {
    const el = ref.current;
    if (el && url && Number.isFinite(draft)) el.currentTime = draft / 1000;
  }, [draft, url]);

  if (!video) {
    return (
      <p className="text-[11px] text-muted-foreground">
        Elegí primero el video en los archivos de la red para elegir el momento de la portada.
      </p>
    );
  }

  const load = async () => {
    setLoading(true);
    setError(null);
    const result = await signPieceMediaPreview({ postId, fileId: idOf(video) });
    setLoading(false);
    if (result.ok) setUrl(result.data.url);
    else setError(result.error);
  };

  const max = duration ?? 0;
  const commit = () => {
    const ms = clampOffset(draft, duration);
    if (ms !== offset) onCommit(ms);
  };

  return (
    <div className="space-y-2">
      {!url ? (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span>
            {offset === null ? "Sale el primer cuadro del video." : `Portada en el segundo ${formatOffset(offset)}.`}
          </span>
          <button
            type="button"
            onClick={load}
            disabled={loading || disabled}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border px-2.5 py-1 hover:bg-accent disabled:opacity-50"
          >
            {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : <Play className="h-3.5 w-3.5" aria-hidden />}
            {offset === null ? "Elegir el momento" : "Cambiar"}
          </button>
          {offset !== null && (
            <button
              type="button"
              onClick={onReset}
              disabled={disabled}
              className="text-[11px] text-primary-ink underline-offset-2 hover:underline"
            >
              Volver al primer cuadro
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-2">
          <video
            ref={ref}
            src={url}
            preload="auto"
            muted
            playsInline
            onLoadedMetadata={(e) => {
              const seconds = e.currentTarget.duration;
              if (Number.isFinite(seconds) && seconds > 0) setDuration(Math.floor(seconds * 1000));
              e.currentTarget.currentTime = draft / 1000;
            }}
            className="mx-auto max-h-72 w-auto max-w-full rounded-lg bg-black"
          />
          <label className="block">
            <span className="flex items-center justify-between text-[11px]">
              <span>Momento de la portada</span>
              <span className="tabular-nums">{formatOffset(draft)}</span>
            </span>
            <input
              type="range"
              min={0}
              max={Math.max(max, 0)}
              step={100}
              value={Math.min(draft, max || draft)}
              disabled={disabled || !duration}
              aria-valuetext={`Segundo ${formatOffset(draft)}`}
              onChange={(e) => setDraft(Number(e.target.value))}
              onPointerUp={commit}
              onKeyUp={commit}
              onBlur={commit}
              className="mt-1 w-full accent-[var(--primary)]"
            />
          </label>
          <div className="flex flex-wrap items-center gap-3 text-[11px]">
            {offset !== null && (
              <span className="text-muted-foreground">Guardado: {formatOffset(offset)}</span>
            )}
            {offset !== null && (
              <button
                type="button"
                onClick={onReset}
                disabled={disabled}
                className="text-primary-ink underline-offset-2 hover:underline"
              >
                Volver al primer cuadro
              </button>
            )}
          </div>
        </div>
      )}
      {error && <p className="text-[11px] text-destructive">{error}</p>}
    </div>
  );
}

/** Las imagenes JPG o PNG de la pieza, para elegir una como portada. */
function ImagePicker({
  candidates,
  selected,
  alsoPublished,
  onPick,
}: {
  candidates: MediaEntry[];
  selected: string | null;
  alsoPublished: boolean;
  onPick: (id: string) => void;
}) {
  if (candidates.length === 0) {
    return (
      <p className="text-[11px] text-muted-foreground">
        No hay imágenes JPG o PNG en los archivos de la pieza. Subí una para usarla de portada.
      </p>
    );
  }

  return (
    <div className="space-y-2">
      <ul className="space-y-1" role="radiogroup" aria-label="Imagen de portada">
        {candidates.map((m, i) => {
          const id = idOf(m);
          const info = describeFile(m, i);
          return (
            <li key={id}>
              <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-border px-2.5 py-1.5 text-xs hover:bg-accent">
                <input
                  type="radio"
                  name="cover-image"
                  checked={selected === id}
                  onChange={() => onPick(id)}
                  className="h-4 w-4"
                />
                <ImageIcon className="h-3.5 w-3.5 shrink-0" aria-hidden />
                <span className="min-w-0 flex-1 truncate">{info.name}</span>
                <span className="shrink-0 text-[11px] text-muted-foreground">
                  {[info.ratio, info.size].filter(Boolean).join(" · ")}
                </span>
              </label>
            </li>
          );
        })}
      </ul>
      <p className="text-[11px] text-muted-foreground">
        La imagen va como portada y no se publica como parte del Reel.
      </p>
      {alsoPublished && (
        <p className="flex items-start gap-1.5 text-[11px] text-amber-700 dark:text-amber-400">
          <AlertTriangle className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden />
          Esta imagen también está marcada como archivo de la red, así que también se publica.
        </p>
      )}
    </div>
  );
}
