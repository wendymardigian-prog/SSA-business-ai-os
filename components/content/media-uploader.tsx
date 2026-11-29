"use client";

import { useRef, useState, type DragEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2, Trash2, Upload } from "lucide-react";
import { attachMedia, removeMedia, requestMediaUpload } from "@/lib/actions/content-media";
import { RESUMABLE_THRESHOLD_BYTES, liveMedia, type MediaEntry } from "@/lib/content/media";
import { describeFile, idOf } from "@/lib/content/media-library";
import { probeMediaFile } from "@/lib/content/media-probe";
import { cn } from "@/lib/utils";
import { Tip } from "@/components/ui/tooltip";
import { UploadDialog } from "@/components/content/upload-dialog";
import {
  CONTENT_UPLOAD_ACCEPT,
  currentUpload,
  hasDraggedFiles,
  queueAllOk,
  queueFinished,
  queueFromFiles,
  updateItem,
  type UploadItem,
} from "@/lib/content/upload-queue";

/**
 * La biblioteca de archivos de una pieza (F92) y la subida (F18).
 *
 * Cada archivo se sube UNA vez y se muestra con su nombre, tipo, peso y
 * proporcion, y con **que redes lo usan** (o "Sin usar", en naranja). Cada red
 * elige despues cuales publica; aca solo se sube y se saca.
 *
 * Quitar un archivo que alguna red usa avisa antes y lo saca tambien de esas
 * redes: el servidor lo hace siempre, esto solo se lo dice a la persona.
 *
 * El archivo va DIRECTO del navegador a Storage. El servidor solo mira los
 * primeros bytes, decide si se puede y devuelve a donde: un video de 1 GB no
 * entra en una Server Action.
 *
 * Dos caminos segun el tamaño:
 *   - Chico (≤ 6 MB): una subida simple con URL firmada.
 *   - Grande: TUS, que sube por partes y retoma si se corta. Un video de 800
 *     MB por una conexion de casa NO termina de una sola vez.
 *
 * `tus-js-client` se carga solo cuando hace falta (import dinamico): la
 * mayoria de las subidas son imagenes y no tienen por que pagar ese peso.
 *
 * «Subir archivos» abre una ventana (`UploadDialog`) con una zona para
 * arrastrar; tambien se puede soltar directo sobre la biblioteca. Los archivos
 * entran a una cola (`lib/content/upload-queue.ts`) y se suben de a uno, en
 * orden; uno que falla no frena a los demas. Si todos salen bien, la ventana se
 * cierra sola; si no, queda abierta con el motivo de cada uno.
 */

const PLATFORM_NAMES: Record<string, string> = {
  instagram: "Instagram",
  tiktok: "TikTok",
  youtube: "YouTube",
  linkedin: "LinkedIn",
  threads: "Threads",
};

/** Los archivos que armó un diseño del Diseñador IA, agrupados en la biblioteca (DS8, F65). */
export interface UploaderDesignGroup {
  designId: string;
  /** «Del diseño X · 5 archivos · vinculado». */
  heading: string;
  /** A dónde lleva «Abrir el diseño»; null = no se ofrece. */
  openHref: string | null;
  entries: MediaEntry[];
}

export function MediaUploader({
  postId,
  media,
  usage,
  canEdit,
  onRemoved,
  groups = [],
}: {
  postId: string;
  media: MediaEntry[];
  /** id de archivo -> redes que lo usan. Sin entrada = sin usar. */
  usage: Record<string, string[]>;
  canEdit: boolean;
  /** Se llama al quitar uno, con las redes de las que se saco tambien. */
  onRemoved?: (fileId: string, removedFrom: string[]) => void;
  /** Los archivos de un diseño van agrupados bajo su encabezado; los demás, como siempre. Sin grupos, nada cambia. */
  groups?: UploaderDesignGroup[];
}) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [items, setItems] = useState<UploadItem[]>([]);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [dropActive, setDropActive] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // La cola vive tambien en refs: la tanda se recorre en un bucle asincronico
  // y una tanda nueva puede sumarse mientras otra sube.
  const itemsRef = useRef<UploadItem[]>([]);
  const filesRef = useRef(new Map<string, File>());
  const runningRef = useRef(false);
  const keySeq = useRef(0);
  const [notice, setNotice] = useState<string | null>(null);

  const files = liveMedia(media);
  const grouped = new Set(groups.flatMap((g) => g.entries.map(idOf)));
  const loose = grouped.size === 0 ? files : files.filter((f) => !grouped.has(idOf(f)));

  function setQueue(update: (prev: UploadItem[]) => UploadItem[]) {
    itemsRef.current = update(itemsRef.current);
    setItems(itemsRef.current);
  }

  /** Suma una tanda a la cola, abre la ventana y arranca (si no estaba subiendo ya). */
  function enqueue(picked: File[]) {
    if (picked.length === 0) return;
    setError(null);
    setNotice(null);
    const batch = queueFromFiles(
      picked.map((f) => f.name),
      () => `u${++keySeq.current}`,
    );
    batch.forEach((item, i) => {
      if (item.status === "waiting") filesRef.current.set(item.key, picked[i]);
    });
    // Una cola ya terminada no se arrastra a la tanda nueva.
    setQueue((prev) => [...(queueFinished(prev) ? [] : prev), ...batch]);
    setDialogOpen(true);
    void drain();
  }

  async function drain() {
    if (runningRef.current) return;
    runningRef.current = true;
    let uploaded = false;
    try {
      for (;;) {
        const next = itemsRef.current.find((i) => i.status === "waiting");
        if (!next) break;
        const file = filesRef.current.get(next.key);
        filesRef.current.delete(next.key);
        if (!file) {
          setQueue((prev) => updateItem(prev, next.key, { status: "error", error: "No pude leer el archivo" }));
          continue;
        }
        setQueue((prev) => updateItem(prev, next.key, { status: "uploading", progress: null }));
        const result = await upload(file, (percent) =>
          setQueue((prev) => updateItem(prev, next.key, { progress: percent })),
        );
        if (result.ok) uploaded = true;
        setQueue((prev) =>
          updateItem(prev, next.key, result.ok ? { status: "done", progress: null } : { status: "error", progress: null, error: result.error }),
        );
      }
    } finally {
      runningRef.current = false;
    }
    if (uploaded) router.refresh();
    if (queueAllOk(itemsRef.current)) {
      setDialogOpen(false);
      setQueue(() => []);
    }
  }

  async function upload(file: File, onProgress: (percent: number) => void): Promise<{ ok: true } | { ok: false; error: string }> {
    try {
      // Los primeros bytes, que es con lo que el servidor decide el tipo.
      const head = new Uint8Array(await file.slice(0, 16).arrayBuffer());
      const ticket = await requestMediaUpload({
        postId,
        fileName: file.name,
        sizeBytes: file.size,
        headBase64: btoa(String.fromCharCode(...head)),
        declaredMime: file.type || undefined,
      });

      if (!ticket.ok) return { ok: false, error: ticket.error };

      // Mientras se sube se leen las dimensiones y la duracion: es lo que
      // permite mostrar la proporcion y avisar de un Reel demasiado largo.
      const [probed] = await Promise.all([
        probeMediaFile(file, ticket.data.mime),
        ticket.data.resumable
          ? uploadResumable(file, ticket.data.path, ticket.data.mime, onProgress)
          : uploadSimple(file, ticket.data.path, ticket.data.token!, ticket.data.mime),
      ]);

      const attached = await attachMedia({
        postId,
        path: ticket.data.path,
        mime: ticket.data.mime,
        kind: kindOf(ticket.data.mime),
        sizeBytes: file.size,
        name: file.name,
        width: probed.width,
        height: probed.height,
        durationMs: probed.durationMs,
      });

      if (!attached.ok) return { ok: false, error: attached.error };
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : "No pude subir el archivo" };
    }
  }

  function closeDialog() {
    setDialogOpen(false);
    // Lo que ya termino no se vuelve a mostrar; lo que sigue subiendo, si.
    if (queueFinished(itemsRef.current)) setQueue(() => []);
  }

  // Atajo: soltar archivos directo sobre la biblioteca, sin abrir la ventana.
  const dropHandlers = canEdit
    ? {
        onDragOver: (e: DragEvent<HTMLDivElement>) => {
          if (dialogOpen || !hasDraggedFiles(e.dataTransfer?.types)) return;
          e.preventDefault();
          setDropActive(true);
        },
        onDragLeave: (e: DragEvent<HTMLDivElement>) => {
          if (e.relatedTarget instanceof Node && e.currentTarget.contains(e.relatedTarget)) return;
          setDropActive(false);
        },
        onDrop: (e: DragEvent<HTMLDivElement>) => {
          if (dialogOpen || !hasDraggedFiles(e.dataTransfer?.types)) return;
          e.preventDefault();
          setDropActive(false);
          enqueue([...(e.dataTransfer.files ?? [])]);
        },
      }
    : {};

  const uploading = currentUpload(items);
  const busy = items.some((i) => i.status === "waiting" || i.status === "uploading");
  const failedWhileClosed = !dialogOpen && queueFinished(items) ? items.filter((i) => i.status === "error").length : 0;

  async function remove(item: MediaEntry, label: string) {
    const id = idOf(item);
    const usedBy = usage[id] ?? [];

    // Avisar antes: sacarlo de la biblioteca lo saca de esas redes tambien.
    const names = usedBy.map((p) => PLATFORM_NAMES[p] ?? p).join(" y ");
    const message =
      usedBy.length > 0
        ? `"${label}" lo usa ${names}. Si lo quitás, también se saca de ahí. ¿Seguís?`
        : `¿Quitar "${label}" de la pieza?`;
    if (!window.confirm(message)) return;

    setError(null);
    setNotice(null);
    const result = await removeMedia({ postId, fileId: id });
    if (!result.ok) {
      setError(result.error);
      return;
    }
    onRemoved?.(id, result.data.removedFrom);
    if (result.data.removedFrom.length > 0) {
      setNotice(
        `Se quitó también de ${result.data.removedFrom.map((p) => PLATFORM_NAMES[p] ?? p).join(" y ")}.`,
      );
    }
    router.refresh();
  }

  const renderCard = (item: MediaEntry, index: number, page?: number | null) => {
    const info = describeFile(item, index);
    const usedBy = usage[idOf(item)] ?? [];
    return (
      <li key={idOf(item)} className="rounded-lg border border-border p-3">
        <Tip asChild content={info.name}>
          <p className="truncate text-sm font-medium">
            {typeof page === "number" && (
              <span className="mr-1.5 inline-grid h-4 min-w-4 place-items-center rounded bg-muted px-1 text-[10px] font-semibold text-muted-foreground" aria-label={`Página ${page}`}>
                {page}
              </span>
            )}
            {info.name}
          </p>
        </Tip>
        <p className="mt-0.5 text-[11px] text-muted-foreground">
          {[info.kindLabel, info.size, info.ratio].filter(Boolean).join(" · ")}
        </p>

        <p
          className={cn(
            "mt-1.5 inline-block rounded px-1.5 py-0.5 text-[11px]",
            usedBy.length === 0
              ? "bg-amber-500/10 font-medium text-amber-700 dark:text-amber-300"
              : "bg-muted text-muted-foreground",
          )}
        >
          {usedBy.length === 0
            ? "Sin usar"
            : `Se usa en ${usedBy.map((p) => PLATFORM_NAMES[p] ?? p).join(", ")}`}
        </p>

        {canEdit && (
          <div className="mt-1.5">
            <button
              type="button"
              onClick={() => void remove(item, info.name)}
              className="inline-flex h-7 items-center gap-1 rounded-md px-1.5 text-xs text-muted-foreground hover:bg-accent"
            >
              <Trash2 className="h-3 w-3" aria-hidden />
              Quitar
            </button>
          </div>
        )}
      </li>
    );
  };

  return (
    <div className="relative" {...dropHandlers}>
      {dropActive && (
        <div
          className="pointer-events-none absolute -inset-1 z-10 flex items-center justify-center rounded-xl border-2 border-dashed border-primary-edge bg-background/85 text-sm font-medium"
          aria-hidden
        >
          <Upload className="mr-2 h-4 w-4" aria-hidden />
          Soltá para subir
        </div>
      )}
      {files.length === 0 && groups.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border p-4 text-xs text-muted-foreground">
          Todavía no hay archivos. Subilos una vez y después elegís cuáles publica cada red.
        </p>
      ) : (
        <>
          {groups.map((group) => (
            <section key={group.designId} aria-label={group.heading} className="mb-3 rounded-lg bg-muted/40 p-2.5">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                <p className="text-xs text-muted-foreground">{group.heading}</p>
                {group.openHref && (
                  <Link href={group.openHref} className="inline-flex h-7 items-center rounded-md border border-border bg-background px-2 text-xs font-medium hover:bg-accent">
                    Abrir el diseño
                  </Link>
                )}
              </div>
              <ul className="grid gap-2 sm:grid-cols-2" aria-label={`Archivos del diseño ${group.designId}`}>
                {group.entries.map((item, index) => renderCard(item, index, item.design_page))}
              </ul>
            </section>
          ))}
          {loose.length > 0 && (
            <ul className="grid gap-2 sm:grid-cols-2" aria-label="Archivos de la pieza">
              {loose.map((item, index) => renderCard(item, index))}
            </ul>
          )}
        </>
      )}

      {canEdit && (
        <>
          <input
            ref={inputRef}
            type="file"
            accept={CONTENT_UPLOAD_ACCEPT}
            multiple
            className="sr-only"
            aria-label="Elegir archivos para subir"
            onChange={(e) => {
              const picked = [...(e.target.files ?? [])];
              e.target.value = "";
              enqueue(picked);
            }}
          />
          <button
            type="button"
            onClick={() => setDialogOpen(true)}
            className="mt-3 inline-flex h-9 max-w-full items-center gap-2 rounded-lg border border-border px-3 text-sm hover:bg-accent"
          >
            {busy ? <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden /> : <Upload className="h-4 w-4 shrink-0" aria-hidden />}
            <span className="truncate">
              {busy
                ? `Subiendo ${uploading?.name ?? "archivos"}${uploading?.progress != null ? ` (${uploading.progress}%)` : ""}`
                : "Subir archivos"}
            </span>
          </button>
          {failedWhileClosed > 0 && (
            <p role="alert" className="mt-2 rounded-lg bg-red-500/10 p-2 text-xs text-red-600 dark:text-red-400">
              {failedWhileClosed === 1 ? "Un archivo no se subió." : `${failedWhileClosed} archivos no se subieron.`}{" "}
              <button type="button" onClick={() => setDialogOpen(true)} className="font-medium underline">
                Ver el motivo
              </button>
            </p>
          )}
          <UploadDialog
            open={dialogOpen}
            onClose={closeDialog}
            onPick={() => inputRef.current?.click()}
            onFiles={enqueue}
            items={items}
          />
        </>
      )}

      {notice && (
        <p role="status" className="mt-2 rounded-lg bg-muted p-2 text-xs text-muted-foreground">
          {notice}
        </p>
      )}
      {error && (
        <p role="alert" className="mt-2 rounded-lg bg-red-500/10 p-2 text-xs text-red-600 dark:text-red-400">
          {error}
        </p>
      )}
    </div>
  );
}

function kindOf(mime: string): MediaEntry["kind"] {
  if (mime.startsWith("image/")) return "image";
  if (mime.startsWith("video/")) return "video";
  return "document";
}

/** Subida simple, con la URL firmada que dio el servidor. */
async function uploadSimple(file: File, path: string, token: string, mime: string) {
  const { createClient } = await import("@/lib/supabase/client");
  const supabase = createClient();
  const { error } = await supabase.storage
    .from("content-media")
    .uploadToSignedUrl(path, token, file, { contentType: mime });
  if (error) throw new Error(error.message);
}

/**
 * Subida por partes con TUS.
 *
 * Usa el token de la sesion: la policy del bucket decide si esa persona puede
 * escribir en esa carpeta (migracion 00083). El tamaño de parte de 6 MB es el
 * que pide Supabase.
 */
async function uploadResumable(
  file: File,
  path: string,
  mime: string,
  onProgress: (percent: number) => void,
) {
  const [{ Upload }, { createClient }] = await Promise.all([
    import("tus-js-client"),
    import("@/lib/supabase/client"),
  ]);

  const supabase = createClient();
  const { data } = await supabase.auth.getSession();
  const accessToken = data.session?.access_token;
  if (!accessToken) throw new Error("Se cerro la sesion: volve a entrar y proba de nuevo");

  const projectUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;

  await new Promise<void>((resolve, reject) => {
    const upload = new Upload(file, {
      endpoint: `${projectUrl}/storage/v1/upload/resumable`,
      retryDelays: [0, 3000, 5000, 10000, 20000],
      headers: {
        authorization: `Bearer ${accessToken}`,
        "x-upsert": "false",
      },
      uploadDataDuringCreation: true,
      removeFingerprintOnSuccess: true,
      metadata: {
        bucketName: "content-media",
        objectName: path,
        contentType: mime,
      },
      chunkSize: RESUMABLE_THRESHOLD_BYTES,
      onError: (err) => reject(err),
      onProgress: (sent, total) => onProgress(Math.round((sent / total) * 100)),
      onSuccess: () => resolve(),
    });

    // Si quedo una subida a medias del mismo archivo, se retoma en vez de
    // empezar de cero: es todo el sentido de TUS.
    void upload.findPreviousUploads().then((previous) => {
      if (previous.length > 0) upload.resumeFromPreviousUpload(previous[0]);
      upload.start();
    });
  });
}
