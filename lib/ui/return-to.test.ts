import { describe, expect, it } from "vitest";
import { RETURN_PARAM, currentPath, returnHref, safeInternalPath, stripReturnParam, withReturnTo } from "./return-to";

describe("safeInternalPath", () => {
  it("acepta rutas del panel con su query", () => {
    expect(safeInternalPath("/dashboard/ventas")).toBe("/dashboard/ventas");
    expect(safeInternalPath("/dashboard/ventas?producto=a,b&pagina=2")).toBe("/dashboard/ventas?producto=a,b&pagina=2");
    expect(safeInternalPath("/dashboard")).toBe("/dashboard");
  });

  it("rechaza todo lo que lleve a otro sitio o no sea del panel", () => {
    for (const bad of [
      "https://malo.example/dashboard/x",
      "//malo.example/dashboard/x",
      "/\\malo.example",
      "/dashboard/\\malo",
      "javascript:alert(1)",
      "/login",
      "/dashboardx",
      "dashboard/ventas",
      "",
      "/dashboard/\u0000x",
      "/dashboard/x\ny",
    ]) {
      expect(safeInternalPath(bad)).toBeNull();
    }
  });

  it("rechaza lo que no es texto y lo desmedido", () => {
    expect(safeInternalPath(null)).toBeNull();
    expect(safeInternalPath(42)).toBeNull();
    expect(safeInternalPath(`/dashboard/${"a".repeat(2100)}`)).toBeNull();
    expect(safeInternalPath("/dashboard/abc", 5)).toBeNull();
  });
});

describe("withReturnTo", () => {
  it("le suma a la ficha la dirección de la lista", () => {
    const href = withReturnTo("/dashboard/ventas/v1", "/dashboard/ventas?producto=a,b&pagina=2");
    const url = new URL(href, "https://x.test");
    expect(url.pathname).toBe("/dashboard/ventas/v1");
    expect(url.searchParams.get(RETURN_PARAM)).toBe("/dashboard/ventas?producto=a,b&pagina=2");
  });

  it("conserva el query propio de la ficha", () => {
    const url = new URL(withReturnTo("/dashboard/llamadas/c1?tab=analisis", "/dashboard/llamadas"), "https://x.test");
    expect(url.searchParams.get("tab")).toBe("analisis");
    expect(url.searchParams.get(RETURN_PARAM)).toBe("/dashboard/llamadas");
  });

  it("no encadena vueltas", () => {
    const fromDetail = withReturnTo("/dashboard/contacts/k1", "/dashboard/ventas/v1?volver=%2Fdashboard%2Fventas%3Fq%3Dana");
    const url = new URL(fromDetail, "https://x.test");
    expect(url.searchParams.get(RETURN_PARAM)).toBe("/dashboard/ventas/v1");
  });

  it("sin dirección válida, el link queda igual", () => {
    expect(withReturnTo("/dashboard/ventas/v1", null)).toBe("/dashboard/ventas/v1");
    expect(withReturnTo("/dashboard/ventas/v1", "https://malo.example")).toBe("/dashboard/ventas/v1");
    expect(withReturnTo("/dashboard/ventas/v1", `/dashboard/ventas?q=${"a".repeat(2100)}`)).toBe("/dashboard/ventas/v1");
  });
});

describe("returnHref", () => {
  it("usa la dirección si es válida y si no la de siempre", () => {
    expect(returnHref("/dashboard/ventas/pagos?metodo=whop", "/dashboard/ventas")).toBe("/dashboard/ventas/pagos?metodo=whop");
    expect(returnHref(["/dashboard/contacts?tag=a"], "/dashboard/ventas")).toBe("/dashboard/contacts?tag=a");
    expect(returnHref("//malo.example", "/dashboard/ventas")).toBe("/dashboard/ventas");
    expect(returnHref(undefined, "/dashboard/ventas")).toBe("/dashboard/ventas");
  });
});

describe("stripReturnParam y currentPath", () => {
  it("saca solo la vuelta", () => {
    expect(stripReturnParam("/dashboard/x?a=1&volver=%2Fdashboard")).toBe("/dashboard/x?a=1");
    expect(stripReturnParam("/dashboard/x?volver=%2Fdashboard")).toBe("/dashboard/x");
    expect(stripReturnParam("/dashboard/x?a=1")).toBe("/dashboard/x?a=1");
  });

  it("arma la dirección actual", () => {
    expect(currentPath("/dashboard/ventas", "")).toBe("/dashboard/ventas");
    expect(currentPath("/dashboard/ventas", "?q=ana")).toBe("/dashboard/ventas?q=ana");
    expect(currentPath("/dashboard/ventas", new URLSearchParams("q=ana"))).toBe("/dashboard/ventas?q=ana");
  });
});
