import { describe, expect, it } from "vitest";
import {
  CONTENT_UPLOAD_ACCEPT,
  NOT_ACCEPTED_MESSAGE,
  currentUpload,
  hasDraggedFiles,
  isAcceptedUpload,
  queueAllOk,
  queueFinished,
  queueFromFiles,
  updateItem,
} from "./upload-queue";

const keys = (i: number) => `k${i}`;

describe("upload-queue", () => {
  it("acepta lo mismo que el selector de siempre", () => {
    expect(CONTENT_UPLOAD_ACCEPT).toBe(".jpg,.jpeg,.png,.webp,.gif,.mp4,.mov,.pdf");
    for (const name of ["a.jpg", "a.JPEG", "b.png", "c.webp", "d.gif", "e.MP4", "f.mov", "g.pdf"]) {
      expect(isAcceptedUpload(name)).toBe(true);
    }
  });

  it("rechaza lo que no se puede subir, sin extensión o con un punto al final", () => {
    for (const name of ["informe.docx", "audio.mp3", "sin-extension", "raro.", "pdf", ".gitignore"]) {
      expect(isAcceptedUpload(name)).toBe(false);
    }
  });

  it("arma la cola: lo aceptado espera, lo demás nace con su error", () => {
    const items = queueFromFiles(["foto.jpg", "notas.docx"], keys);
    expect(items).toEqual([
      { key: "k0", name: "foto.jpg", status: "waiting", progress: null, error: null },
      { key: "k1", name: "notas.docx", status: "error", progress: null, error: NOT_ACCEPTED_MESSAGE },
    ]);
  });

  it("actualiza solo el ítem pedido", () => {
    const items = queueFromFiles(["a.jpg", "b.jpg"], keys);
    const next = updateItem(items, "k1", { status: "uploading", progress: 40 });
    expect(next[0]).toEqual(items[0]);
    expect(next[1]).toMatchObject({ status: "uploading", progress: 40 });
    expect(currentUpload(next)?.name).toBe("b.jpg");
  });

  it("terminada y todo bien: se cierra sola; con un error, no", () => {
    expect(queueFinished([])).toBe(false);
    expect(queueAllOk([])).toBe(false);

    const ok = queueFromFiles(["a.jpg", "b.png"], keys).map((i) => ({ ...i, status: "done" as const }));
    expect(queueFinished(ok)).toBe(true);
    expect(queueAllOk(ok)).toBe(true);

    const mixed = updateItem(ok, "k1", { status: "error", error: "no" });
    expect(queueFinished(mixed)).toBe(true);
    expect(queueAllOk(mixed)).toBe(false);

    const running = updateItem(ok, "k0", { status: "uploading" });
    expect(queueFinished(running)).toBe(false);
  });

  it("solo un arrastre de archivos cuenta", () => {
    expect(hasDraggedFiles(["Files"])).toBe(true);
    expect(hasDraggedFiles(["text/plain"])).toBe(false);
    expect(hasDraggedFiles([])).toBe(false);
    expect(hasDraggedFiles(null)).toBe(false);
  });
});
