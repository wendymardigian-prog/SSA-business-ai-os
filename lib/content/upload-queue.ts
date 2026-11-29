/**
 * La cola de la ventana «Subir archivos» de una pieza de contenido.
 *
 * Puro: lo usa `MediaUploader` para saber qué mostrar de cada archivo y si la
 * ventana se cierra sola. La subida en sí (ticket, Storage, anotar) no vive acá.
 *
 * `isAcceptedUpload` es solo un filtro previo para lo que se ARRASTRA: el
 * `accept` del selector no aplica al arrastre. Quien decide de verdad es el
 * servidor, por los primeros bytes (`requestMediaUpload`).
 */

/** Lo que Contenido acepta subir; el mismo `accept` de siempre del selector. */
export const CONTENT_UPLOAD_ACCEPT = ".jpg,.jpeg,.png,.webp,.gif,.mp4,.mov,.pdf";

const ACCEPTED_EXTENSIONS = new Set(CONTENT_UPLOAD_ACCEPT.split(",").map((e) => e.slice(1)));

export const NOT_ACCEPTED_MESSAGE = "Este tipo de archivo no se puede subir";

export type UploadStatus = "waiting" | "uploading" | "done" | "error";

export interface UploadItem {
  key: string;
  name: string;
  status: UploadStatus;
  /** 0 a 100 cuando el proveedor lo informa (subida por partes); null si no. */
  progress: number | null;
  error: string | null;
}

/** ¿La extensión del nombre está entre las que se aceptan? Sin distinguir mayúsculas. */
export function isAcceptedUpload(name: string): boolean {
  const dot = name.lastIndexOf(".");
  if (dot < 0 || dot === name.length - 1) return false;
  return ACCEPTED_EXTENSIONS.has(name.slice(dot + 1).toLowerCase());
}

/** Arma los ítems de una tanda; lo que no se acepta nace con su error y no se sube. */
export function queueFromFiles(names: string[], makeKey: (index: number) => string): UploadItem[] {
  return names.map((name, index) => {
    const accepted = isAcceptedUpload(name);
    return {
      key: makeKey(index),
      name,
      status: accepted ? "waiting" : "error",
      progress: null,
      error: accepted ? null : NOT_ACCEPTED_MESSAGE,
    };
  });
}

export function updateItem(items: UploadItem[], key: string, patch: Partial<Omit<UploadItem, "key">>): UploadItem[] {
  return items.map((item) => (item.key === key ? { ...item, ...patch } : item));
}

/** No queda nada esperando ni subiendo. Una cola vacía no está "terminada": no pasó nada. */
export function queueFinished(items: UploadItem[]): boolean {
  return items.length > 0 && items.every((i) => i.status === "done" || i.status === "error");
}

/** Terminó y todo salió bien: la ventana se puede cerrar sola. */
export function queueAllOk(items: UploadItem[]): boolean {
  return queueFinished(items) && items.every((i) => i.status === "done");
}

/** El ítem que se está subiendo, para mostrarlo en el botón. */
export function currentUpload(items: UploadItem[]): UploadItem | null {
  return items.find((i) => i.status === "uploading") ?? null;
}

/** Solo un arrastre de archivos del sistema; una tarjeta o un texto no. */
export function hasDraggedFiles(types: ArrayLike<string> | null | undefined): boolean {
  if (!types) return false;
  return Array.from(types).includes("Files");
}
