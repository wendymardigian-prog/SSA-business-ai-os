import { describe, expect, it } from "vitest";
import type { MediaEntry } from "./media";
import { aspectIssues, checkCarouselMix, checkFileAspect, FORMAT_SHAPES, formatShape } from "./format-aspect";
import { NETWORK_FORMATS } from "./network-format";
import { validateNetwork } from "./validation";

const media = (kind: MediaEntry["kind"], width?: number, height?: number, id = "f"): MediaEntry => ({
  id,
  storage_path: `ws/p/${id}.${kind === "video" ? "mp4" : "jpg"}`,
  mime_type: kind === "video" ? "video/mp4" : "image/jpeg",
  kind,
  size_bytes: 1024,
  width: width ?? null,
  height: height ?? null,
  duration_ms: kind === "video" ? 20_000 : null,
});

describe("FORMAT_SHAPES", () => {
  it("todo formato del catálogo tiene su forma", () => {
    for (const [platform, defs] of Object.entries(NETWORK_FORMATS)) {
      for (const def of defs) {
        expect(formatShape(platform, def.id), `${platform}/${def.id}`).not.toBeNull();
      }
    }
  });

  it("no hay formas de formatos que no existen", () => {
    for (const [platform, shapes] of Object.entries(FORMAT_SHAPES)) {
      const ids = (NETWORK_FORMATS[platform] ?? []).map((d) => d.id);
      for (const id of Object.keys(shapes)) expect(ids, `${platform}/${id}`).toContain(id);
    }
  });
});

describe("checkFileAspect", () => {
  it("un video 9:16 en un Reel encaja", () => {
    expect(checkFileAspect("instagram", "reel", media("video", 1080, 1920)).level).toBe("ok");
  });

  it("un video 3:4 en un Reel es un aviso (bandas), no un error", () => {
    const check = checkFileAspect("instagram", "reel", media("video", 1080, 1440));
    expect(check.level).toBe("warn");
    expect(check.message).toContain("bandas");
    expect(check.message).toContain("3:4");
  });

  it("un video más alto que 9:16 avisa que se recorta", () => {
    expect(checkFileAspect("instagram", "story", media("video", 900, 2000)).message).toContain("recorta");
  });

  it("una imagen 9:16 como publicación de Instagram es un error", () => {
    const check = checkFileAspect("instagram", "image", media("image", 1080, 1920));
    expect(check.level).toBe("error");
    expect(check.message).toContain("4:5");
  });

  it("4:5, 1:1 y 1.91:1 entran en la publicación de Instagram (con margen en los bordes)", () => {
    expect(checkFileAspect("instagram", "image", media("image", 1080, 1350)).level).toBe("ok");
    expect(checkFileAspect("instagram", "image", media("image", 1080, 1352)).level).toBe("ok");
    expect(checkFileAspect("instagram", "carousel", media("image", 1080, 1080)).level).toBe("ok");
    expect(checkFileAspect("instagram", "image", media("image", 1910, 1000)).level).toBe("ok");
    expect(checkFileAspect("instagram", "image", media("image", 2100, 1000)).level).toBe("error");
  });

  it("sin medidas no se revisa", () => {
    expect(checkFileAspect("instagram", "image", media("image")).level).toBe("unknown");
  });

  it("sin formato no se revisa", () => {
    expect(checkFileAspect("instagram", null, media("image", 1080, 1920)).level).toBe("unknown");
  });

  it("el Short de YouTube solo pide que sea vertical", () => {
    expect(checkFileAspect("youtube", "short", media("video", 1080, 1350)).level).toBe("ok");
    expect(checkFileAspect("youtube", "short", media("video", 1920, 1080)).message).toBe(
      "El video no es vertical: YouTube no lo va a tratar como Short.",
    );
  });

  it("las redes sin regla solo dibujan la forma", () => {
    expect(checkFileAspect("linkedin", "image", media("image", 1080, 1920)).level).toBe("ok");
    expect(checkFileAspect("youtube", "video", media("video", 1080, 1920)).level).toBe("ok");
  });
});

describe("checkCarouselMix", () => {
  it("avisa si las imágenes del carrusel tienen distinta proporción", () => {
    const check = checkCarouselMix("instagram", "carousel", [
      media("image", 1080, 1350, "a"),
      media("image", 1080, 1080, "b"),
    ]);
    expect(check.level).toBe("warn");
    expect(check.message).toContain("4:5");
  });

  it("todas iguales: ok", () => {
    expect(
      checkCarouselMix("instagram", "carousel", [media("image", 1080, 1350, "a"), media("image", 1080, 1350, "b")]).level,
    ).toBe("ok");
  });

  it("TikTok no recorta así: no avisa", () => {
    expect(
      checkCarouselMix("tiktok", "photos", [media("image", 1080, 1350, "a"), media("image", 1080, 1080, "b")]).level,
    ).toBe("unknown");
  });
});

describe("aspectIssues y validateNetwork", () => {
  it("no repite el mismo mensaje por cada archivo", () => {
    const issues = aspectIssues("instagram", "carousel", [
      media("image", 1080, 1920, "a"),
      media("image", 1080, 1920, "b"),
    ]);
    expect(issues.errors).toHaveLength(1);
  });

  it("el servidor no deja programar una imagen que Instagram rechaza", () => {
    const result = validateNetwork({
      platform: "instagram",
      text: "hola",
      format: "image",
      media: [media("image", 1080, 1920)],
    });
    expect(result.ok).toBe(false);
  });

  it("un Reel 3:4 se puede programar, con aviso", () => {
    const result = validateNetwork({
      platform: "instagram",
      text: "hola",
      format: "reel",
      media: [media("video", 1080, 1440)],
    });
    expect(result.ok).toBe(true);
    expect(result.warnings.some((w) => w.includes("bandas"))).toBe(true);
  });
});
