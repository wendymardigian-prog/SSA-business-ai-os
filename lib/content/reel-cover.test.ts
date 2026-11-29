import { describe, expect, it } from "vitest";
import type { MediaEntry } from "./media";
import {
  allowsCoverImage,
  clampOffset,
  coverCandidates,
  coverFrameVideo,
  coverImageMissing,
  formatOffset,
  hasVideoCover,
  resolveCoverImage,
} from "./reel-cover";

const entry = (over: Partial<MediaEntry> & { storage_path: string }): MediaEntry => ({
  mime_type: "image/jpeg",
  kind: "image",
  size_bytes: 1024,
  ...over,
});

const JPG = entry({ storage_path: "ws/post/aaaa.jpg" });
const PNG = entry({ storage_path: "ws/post/bbbb.png", mime_type: "image/png" });
const WEBP = entry({ storage_path: "ws/post/cccc.webp", mime_type: "image/webp" });
const VIDEO = entry({ storage_path: "ws/post/dddd.mp4", mime_type: "video/mp4", kind: "video", duration_ms: 12_000 });
const BORRADA = entry({ storage_path: "ws/post/eeee.jpg", deleted_at: "2026-11-01T00:00:00Z" });
const library = [JPG, PNG, WEBP, VIDEO, BORRADA];

describe("que formatos tienen portada", () => {
  it("el Reel de Instagram y el video de TikTok eligen un momento", () => {
    expect(hasVideoCover("instagram", "reel")).toBe(true);
    expect(hasVideoCover("tiktok", "video")).toBe(true);
    expect(hasVideoCover("instagram", "story")).toBe(false);
    expect(hasVideoCover("instagram", "carousel")).toBe(false);
    expect(hasVideoCover("tiktok", "photos")).toBe(false);
    expect(hasVideoCover("youtube", "video")).toBe(false);
    expect(hasVideoCover("instagram", null)).toBe(false);
  });

  it("solo el Reel acepta una imagen propia", () => {
    expect(allowsCoverImage("instagram", "reel")).toBe(true);
    expect(allowsCoverImage("tiktok", "video")).toBe(false);
    expect(allowsCoverImage("instagram", "image")).toBe(false);
  });
});

describe("la imagen de portada", () => {
  it("sirven las imagenes vivas JPG o PNG", () => {
    expect(coverCandidates(library)).toEqual([JPG, PNG]);
  });

  it("resuelve el id elegido", () => {
    expect(resolveCoverImage({ coverImageId: "bbbb" }, library)).toBe(PNG);
  });

  it("un id que no existe, borrado o que no es JPG/PNG es null y se avisa", () => {
    for (const id of ["zzzz", "eeee", "cccc"]) {
      expect(resolveCoverImage({ coverImageId: id }, library)).toBeNull();
      expect(coverImageMissing({ coverImageId: id }, library)).toBe(true);
    }
  });

  it("sin portada elegida no hay nada que avisar", () => {
    expect(resolveCoverImage({}, library)).toBeNull();
    expect(coverImageMissing({}, library)).toBe(false);
    expect(coverImageMissing(undefined, library)).toBe(false);
  });
});

describe("el momento del video", () => {
  it("el video es el primero de los archivos de la red", () => {
    expect(coverFrameVideo([JPG, VIDEO])).toBe(VIDEO);
    expect(coverFrameVideo([JPG])).toBeNull();
  });

  it("se recorta a la duracion y nunca es negativo", () => {
    expect(clampOffset(15_000, 12_000)).toBe(12_000);
    expect(clampOffset(-5, 12_000)).toBe(0);
    expect(clampOffset(3_450.6, null)).toBe(3_451);
    expect(clampOffset(Number.NaN, 12_000)).toBe(0);
  });

  it("se muestra en minutos, segundos y decimas", () => {
    expect(formatOffset(0)).toBe("0:00,0");
    expect(formatOffset(7_500)).toBe("0:07,5");
    expect(formatOffset(65_040)).toBe("1:05,0");
  });
});
