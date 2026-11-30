/**
 * La seccion «Portada» de la tarjeta de una red (29/11/2026). Se renderiza en el servidor: fija que se ofrece en cada
 * caso, sin pedir el video (eso pasa recien al tocar «Elegir el momento»).
 */

import { createElement } from "react";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { MediaEntry } from "@/lib/content/media";

const signPieceMediaPreview = vi.fn();
vi.mock("@/lib/actions/content-media", () => ({ signPieceMediaPreview }));

const { CoverPicker } = await import("./cover-picker");

const video: MediaEntry = { id: "v1", storage_path: "ws/p/v1.mp4", mime_type: "video/mp4", kind: "video", size_bytes: 10, duration_ms: 12_000 };
const jpg: MediaEntry = { id: "p1", name: "portada.jpg", storage_path: "ws/p/p1.jpg", mime_type: "image/jpeg", kind: "image", size_bytes: 5 };
const webp: MediaEntry = { id: "w1", name: "otra.webp", storage_path: "ws/p/w1.webp", mime_type: "image/webp", kind: "image", size_bytes: 5 };

const render = (props: Partial<Parameters<typeof CoverPicker>[0]>) =>
  renderToStaticMarkup(
    createElement(CoverPicker, {
      postId: "post-1",
      platform: "instagram",
      format: "reel",
      options: {},
      networkMedia: [video],
      networkFileIds: ["v1"],
      library: [video, jpg, webp],
      disabled: false,
      onPatch: () => undefined,
      ...props,
    }),
  );

describe("la portada en la tarjeta", () => {
  it("un Reel ofrece las dos formas, arranca en el primer cuadro y no pide el video", () => {
    const html = render({});
    expect(html).toContain("Un momento del video");
    expect(html).toContain("Una imagen");
    expect(html).toContain("Sale el primer cuadro del video.");
    expect(html).toContain("Elegir el momento");
    expect(signPieceMediaPreview).not.toHaveBeenCalled();
  });

  it("con un momento guardado lo muestra y deja volver al primer cuadro", () => {
    const html = render({ options: { coverOffsetMs: 7_500 } });
    expect(html).toContain("0:07,5");
    expect(html).toContain("Volver al primer cuadro");
  });

  it("con una imagen elegida lista solo las JPG o PNG y dice que no se publica", () => {
    const html = render({ options: { coverImageId: "p1" } });
    expect(html).toContain("portada.jpg");
    expect(html).not.toContain("otra.webp");
    expect(html).toContain("no se publica como parte del Reel");
    expect(html).not.toContain("también se publica");
  });

  it("si la imagen tambien esta en los archivos de la red, lo avisa", () => {
    const html = render({ options: { coverImageId: "p1" }, networkFileIds: ["v1", "p1"] });
    expect(html).toContain("también se publica");
  });

  it("una portada que ya no esta vuelve al momento del video y avisa", () => {
    const html = render({ options: { coverImageId: "borrada" } });
    expect(html).toContain("ya no está en los archivos");
    expect(html).toContain("Elegir el momento");
  });

  it("TikTok solo ofrece el momento del video", () => {
    const html = render({ platform: "tiktok", format: "video" });
    expect(html).not.toContain("Una imagen");
    expect(html).toContain("Elegir el momento");
  });

  it("sin video en la red lo explica", () => {
    const html = render({ networkMedia: [] });
    expect(html).toContain("Elegí primero el video");
  });
});
