import { describe, expect, it } from "vitest";
import { parseChapter } from "@/lib/manual/parse";
import { answerHelp, filterScreens, screenLink, visibleScreens } from "./help";

/** La ayuda del conector, pura (docs/mcp.md, «Centro de ayuda»). */

const chapter = parseChapter(
  "bandeja",
  `---
titulo: Bandeja
resumen: Las conversaciones.
pantallas:
  - /dashboard/inbox
cubre:
  - lib/inbox/awaiting.ts
huella: x
---
# Bandeja

Intro.

## Para qué sirve

Responder chats.

## Cómo se usa

### El responsable

Cada conversación tiene un responsable.
`,
);

describe("screenLink", () => {
  it("une la dirección y la ruta sin barras de más", () => {
    expect(screenLink("https://app.tunegocio.com/", "/dashboard/inbox")).toBe("https://app.tunegocio.com/dashboard/inbox");
    expect(screenLink("https://app.tunegocio.com", "dashboard/inbox")).toBe("https://app.tunegocio.com/dashboard/inbox");
  });
});

describe("answerHelp", () => {
  it("con consulta: las secciones y el link de su pantalla", () => {
    const a = answerHelp([chapter], "https://app.tunegocio.com", { consulta: "responsable" });
    expect(a.kind).toBe("sections");
    if (a.kind !== "sections") return;
    expect(a.secciones[0].seccion).toContain("El responsable");
    expect(a.pantallas).toEqual([{ capitulo: "bandeja", nombre: "Bandeja", link: "https://app.tunegocio.com/dashboard/inbox" }]);
  });

  it("sin nada: el índice; sin coincidencias: el índice con su motivo (nunca vacío)", () => {
    const idx = answerHelp([chapter], "https://app.tunegocio.com", {});
    expect(idx.kind === "index" && idx.motivo).toBe("indice");
    const none = answerHelp([chapter], "https://app.tunegocio.com", { consulta: "zzzz" });
    expect(none.kind === "index" && none.motivo).toBe("sin_coincidencias");
    expect(none.kind === "index" && none.capitulos[0].pantallas[0].link).toBe("https://app.tunegocio.com/dashboard/inbox");
  });
});

describe("visibleScreens", () => {
  const base = "https://app.tunegocio.com";

  it("una persona sin permisos ve Recursos (Ajustes) y Mi cuenta, nada más del menú con permiso", () => {
    const screens = visibleScreens({ baseUrl: base, can: () => false, permissionKeys: [], flags: {} });
    const rutas = screens.map((s) => s.ruta);
    expect(rutas).toContain("/dashboard/settings/recursos");
    expect(rutas).toContain("/dashboard/cuenta");
    expect(rutas).not.toContain("/dashboard/contacts");
    expect(rutas).not.toContain("/dashboard/settings/team");
  });

  it("respeta las banderas del menú (la bandeja solo con canales)", () => {
    const sin = visibleScreens({ baseUrl: base, can: () => false, permissionKeys: [], flags: { inbox: false } });
    const con = visibleScreens({ baseUrl: base, can: () => false, permissionKeys: [], flags: { inbox: true } });
    expect(sin.some((s) => s.ruta === "/dashboard/inbox")).toBe(false);
    expect(con.some((s) => s.ruta === "/dashboard/inbox")).toBe(true);
  });

  it("cada pantalla trae su link completo", () => {
    for (const s of visibleScreens({ baseUrl: base, can: () => true, permissionKeys: ["contacts.view"], flags: {} })) {
      expect(s.link.startsWith(`${base}/dashboard`)).toBe(true);
    }
  });
});

describe("filterScreens", () => {
  it("busca sin tildes ni mayúsculas", () => {
    const screens = [
      { nombre: "Automatizaciones", ruta: "/dashboard/flows", link: "x", seccion: "Menú" },
      { nombre: "Ajustes: Equipo y roles", ruta: "/dashboard/settings/team", link: "y", seccion: "Ajustes" },
    ];
    expect(filterScreens(screens, "AUTOMATIZACIÓN").map((s) => s.ruta)).toEqual(["/dashboard/flows"]);
    expect(filterScreens(screens, "")).toHaveLength(2);
  });
});
