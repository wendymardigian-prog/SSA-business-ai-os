import { describe, expect, it } from "vitest";
import { serviceFlowVariables, serviceVariables } from "./automation";
import { interpolateVariables } from "@/lib/flow-engine/interpolate";
import { linkIdsFromVariables } from "@/lib/forms/link-variables";

const SERVICE_ID = "11111111-1111-4111-8111-111111111111";
const SALE_ID = "22222222-2222-4222-8222-222222222222";
const service = {
  id: SERVICE_ID,
  status: "active",
  product_snapshot: { product_name: "Academy", variant_name: "6 meses" },
  starts_on: "2026-11-17",
  ends_on: null,
  light: "green",
  phase_name: "Onboarding",
};

describe("serviceFlowVariables", () => {
  it("el flujo lee {{service.*}} (antes quedaban sin resolver: la clave era plana)", () => {
    const vars = serviceFlowVariables(service, SALE_ID);
    expect(interpolateVariables("{{service.variant}} · {{service.phase}}", vars)).toBe("6 meses · Onboarding");
  });

  it("el link firmado recibe el servicio Y la venta (de ahi salen venta.variante y venta.monto del contrato)", () => {
    expect(linkIdsFromVariables(serviceFlowVariables(service, SALE_ID))).toEqual({ serviceId: SERVICE_ID, saleId: SALE_ID });
  });

  it("sin venta en el servicio, no inventa `sale`", () => {
    const vars = serviceFlowVariables(service, null);
    expect(vars).not.toHaveProperty("sale");
    expect(linkIdsFromVariables(vars)).toEqual({ serviceId: SERVICE_ID, saleId: null });
  });

  it("conserva las claves planas de siempre", () => {
    const vars = serviceFlowVariables(service, SALE_ID);
    for (const [key, value] of Object.entries(serviceVariables(service))) expect(vars[key]).toBe(value);
  });

  it("la descripción de hoy del producto y de la variante (00549)", () => {
    const vars = serviceFlowVariables({ ...service, descriptions: { product: "El programa", variant: "Seis meses" } }, SALE_ID);
    expect(interpolateVariables("{{service.product_description}} / {{service.variant_description}}", vars)).toBe("El programa / Seis meses");
    expect(serviceVariables(service)["service.variant_description"]).toBe("");
  });

  it("sin servicio no devuelve nada", () => {
    expect(serviceFlowVariables(null, SALE_ID)).toEqual({});
  });
});

describe("las variables nuevas del servicio (5/12/2026)", () => {
  it("fechas legibles, duración, responsable, estado y días que faltan; las de las condiciones no cambian", () => {
    const vars = serviceFlowVariables(
      { ...service, ends_on: "2027-05-16", product_snapshot: { ...service.product_snapshot, duration_type: "months", duration_value: 6 }, owner_name: "Laura Gómez", today: "2027-05-10" },
      SALE_ID,
    );
    expect(interpolateVariables("{{service.start}} | {{service.end}} | {{service.duration}} | {{service.owner}} | {{service.status_label}} | {{service.days_left}}", vars)).toBe(
      "17 de noviembre de 2026 | 16 de mayo de 2027 | 6 meses | Laura Gómez | Activo | 6",
    );
    expect(interpolateVariables("{{service.start_on}} {{service.status}}", vars)).toBe("2026-11-17 active");
  });
});

describe("producto y variante por id (los compara «Condiciones»)", () => {
  it("planos y anidados; sin ids, vacíos", () => {
    const vars = serviceFlowVariables({ ...service, product_id: "prod-1", product_variant_id: "var-1" }, SALE_ID);
    expect(vars["service.product_id"]).toBe("prod-1");
    expect((vars.service as Record<string, string>).variant_id).toBe("var-1");
    expect(serviceVariables(service)["service.variant_id"]).toBe("");
  });
});
