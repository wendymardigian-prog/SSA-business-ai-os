// @plantilla-quitar(servicios)
import { describe, expect, it } from "vitest";
import { copyPermissionKeys, missingCopyPermission, variantSetupParts } from "@/lib/services/variant-copy";

describe("variantSetupParts", () => {
  it("una variante sin configurar no copia nada", () => {
    expect(variantSetupParts({ journey_template: { v: 1, phases: [] }, service_settings: {}, portal_settings: {} })).toEqual([]);
    expect(variantSetupParts(null)).toEqual([]);
    expect(variantSetupParts({})).toEqual([]);
  });

  it("«no crea» no cuenta como servicio", () => {
    expect(variantSetupParts({ service_settings: { v: 1, mode: "none" } })).toEqual([]);
  });

  it("detecta cada parte", () => {
    expect(
      variantSetupParts({
        journey_template: { v: 1, phases: [{ key: "ph_a", items: [] }] },
        service_settings: { v: 1, mode: "create" },
        portal_settings: { access: true },
      }),
    ).toEqual(["journey", "service", "portal"]);
    expect(variantSetupParts({ service_settings: { mode: "extend" } })).toEqual(["service"]);
  });
});

describe("permisos para copiar", () => {
  it("camino y servicio piden configurar Servicios; el portal, sus dos claves", () => {
    expect(copyPermissionKeys(["journey"])).toEqual(["services.configure"]);
    expect(copyPermissionKeys(["portal"])).toEqual(["portal.sections", "portal.access_rules"]);
    expect(copyPermissionKeys([])).toEqual([]);
  });

  it("sin nada que copiar no pide nada", () => {
    expect(missingCopyPermission([], () => false)).toBeNull();
  });

  it("con todo, deja pasar; sin una clave, dice cuál falta", () => {
    expect(missingCopyPermission(["journey", "service", "portal"], () => true)).toBeNull();
    expect(missingCopyPermission(["service"], (k) => k !== "services.configure")).toMatch(/configurar Servicios/);
    expect(missingCopyPermission(["portal"], (k) => k !== "portal.access_rules")).toMatch(/configurar el portal/);
  });
});
