/**
 * La imagen de portada del Reel al programar en Zernio (29/11/2026).
 *
 * El link firmado de la imagen vence en 24 horas: antes de agendar, la imagen se sube a Zernio como el resto de la
 * media (con la misma copia en `provider_media`) y lo que viaja es la URL de Zernio. Solo se simula el cliente de
 * Zernio y la descarga del bucket.
 */

import { describe, expect, it, vi } from "vitest";
import { memoryDb } from "@/lib/agent/testing/memory-db";

const presigned = vi.fn();
const createPost = vi.fn();
vi.mock("@/lib/zernio-client", () => ({
  createZernioClient: () => ({ media: { getMediaPresignedUrl: presigned }, posts: { createPost } }),
}));

const { runProviderSchedule } = await import("./provider-dispatch");
const { registerPublisher } = await import("./registry");
const { zernioPublisher } = await import("./zernio");
registerPublisher(zernioPublisher);

const WS = "ws-1";
const POST = "post-1";
const video = { id: "v1", storage_path: `${WS}/${POST}/v1.mp4`, mime_type: "video/mp4", kind: "video", size_bytes: 10 };
const cover = { id: "p1", storage_path: `${WS}/${POST}/p1.jpg`, mime_type: "image/jpeg", kind: "image", size_bytes: 5 };

function world(options: Record<string, unknown>) {
  return memoryDb({
    workspaces: [{ id: WS, timezone: "America/Costa_Rica" }],
    content_posts: [
      {
        id: POST,
        workspace_id: WS,
        title: "Pieza",
        caption: "Caption",
        media: [video, cover],
        networks: [{ platform: "instagram", format: "reel", files: ["v1"], options }],
        status: "approved",
      },
    ],
    social_accounts: [{ id: "acc-1", external_id: "zr-ig", publishers: [{ publisher: "zernio", account_ref: "zr-ig" }] }],
    social_posts: [
      {
        id: "sp-1",
        workspace_id: WS,
        content_post_id: POST,
        platform: "instagram",
        publisher: "zernio",
        publisher_ref: null,
        status: "uploading",
        scheduled_at: "2026-12-05T15:00:00.000Z",
        attempts: 0,
        requested_visibility: null,
        social_account_id: "acc-1",
        publish_progress: null,
      },
    ],
    provider_media: [],
    scheduled_jobs: [],
    notifications: [],
  });
}

const deps = {
  signMedia: async (paths: string[]) => paths.map((p) => `https://firmada.test/${p}`),
  credentialsFor: async () => ({ token: "k" }),
  fetchImpl: (async () => ({ ok: true, status: 200, arrayBuffer: async () => new ArrayBuffer(4) })) as never,
};

describe("portada del Reel al programar en Zernio", () => {
  it("sube la imagen a Zernio y manda esa URL, no el link firmado", async () => {
    presigned.mockReset();
    createPost.mockReset();
    let n = 0;
    presigned.mockImplementation(async ({ body }: { body: { filename: string } }) => {
      n += 1;
      return { data: { uploadUrl: `https://up.zernio.test/${n}`, publicUrl: `https://cdn.zernio.test/${body.filename}` } };
    });
    createPost.mockResolvedValue({ data: { post: { _id: "zp-1" } } });

    const db = world({ coverImageId: "p1" });
    const outcome = await runProviderSchedule(db.client as never, "sp-1", deps as never);

    expect(outcome).toEqual({ kind: "scheduled" });
    const body = createPost.mock.calls[0][0].body;
    expect(body.mediaItems).toEqual([{ type: "video", url: "https://cdn.zernio.test/v1.mp4" }]);
    expect(body.platforms[0].platformSpecificData).toEqual({ instagramThumbnail: "https://cdn.zernio.test/p1.jpg" });
    // El video y la portada, una vez cada uno; queda anotada para no subirla de nuevo.
    expect(presigned).toHaveBeenCalledTimes(2);
    expect(db.tables.provider_media.map((r) => r.storage_path).sort()).toEqual([cover.storage_path, video.storage_path].sort());
  });

  it("sin imagen elegida no se sube nada de mas", async () => {
    presigned.mockReset();
    createPost.mockReset();
    presigned.mockResolvedValue({ data: { uploadUrl: "https://up.zernio.test/x", publicUrl: "https://cdn.zernio.test/x.mp4" } });
    createPost.mockResolvedValue({ data: { post: { _id: "zp-1" } } });

    const db = world({ coverOffsetMs: 2500 });
    await runProviderSchedule(db.client as never, "sp-1", deps as never);

    expect(presigned).toHaveBeenCalledTimes(1);
    expect(createPost.mock.calls[0][0].body.platforms[0].platformSpecificData).toEqual({ thumbOffset: 2500 });
  });
});
