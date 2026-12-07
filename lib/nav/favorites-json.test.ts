import { describe, expect, it } from "vitest";
import { mergeFavoritesJson } from "./favorites-json";

describe("mergeFavoritesJson: el menu y el dashboard conviven en la misma columna", () => {
  const saved = { herramientas: "/dashboard/flows", dashboards: "agenda" };

  it("guardar una favorita del menu conserva el dashboard", () => {
    const out = mergeFavoritesJson(saved, { kind: "nav", group: "ventas", href: "/dashboard/contacts" });
    expect(out.value).toEqual({ herramientas: "/dashboard/flows", ventas: "/dashboard/contacts", dashboards: "agenda" });
    expect(out.nav).toEqual({ herramientas: "/dashboard/flows", ventas: "/dashboard/contacts" });
    expect(out.dashboard).toBe("agenda");
  });

  it("guardar el dashboard conserva las del menu", () => {
    const out = mergeFavoritesJson(saved, { kind: "dashboard", key: "ads" });
    expect(out.value).toEqual({ herramientas: "/dashboard/flows", dashboards: "ads" });
  });

  it("sacar uno no toca el otro", () => {
    expect(mergeFavoritesJson(saved, { kind: "dashboard", key: null }).value).toEqual({ herramientas: "/dashboard/flows" });
    expect(mergeFavoritesJson(saved, { kind: "nav", group: "herramientas", href: null }).value).toEqual({ dashboards: "agenda" });
  });

  it("descarta lo desconocido o invalido", () => {
    const out = mergeFavoritesJson(
      { herramientas: "/dashboard/flows", cualquiera: "x", dashboards: "inventado", ventas: "https://otro-sitio.com" },
      { kind: "nav", group: "ventas", href: "/dashboard/agenda" },
    );
    expect(out.value).toEqual({ herramientas: "/dashboard/flows", ventas: "/dashboard/agenda" });
    expect(out.dashboard).toBeNull();
  });

  it("sin nada guardado arranca vacio", () => {
    expect(mergeFavoritesJson(null, { kind: "dashboard", key: "chat" }).value).toEqual({ dashboards: "chat" });
  });
});
