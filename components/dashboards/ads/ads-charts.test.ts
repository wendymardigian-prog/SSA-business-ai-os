import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

describe("los tooltips de los gráficos de anuncios", () => {
  it("todos llevan el color de texto legible: sin eso, recharts pinta de negro sobre el fondo oscuro", () => {
    const source = readFileSync(join(__dirname, "ads-charts.tsx"), "utf8");
    const tooltips = source.match(/<Tooltip\b[^>]*?\n?[\s\S]*?\/>/g) ?? [];
    expect(tooltips.length).toBeGreaterThan(0);
    expect(tooltips.filter((tooltip) => !tooltip.includes("{...TOOLTIP_TEXT}"))).toEqual([]);
  });
});

describe("la comparativa por campaña", () => {
  it("no tiene leyenda: con muchos anuncios la lista rompía la tarjeta; el color está en el recuadro del mouse", () => {
    const source = readFileSync(join(__dirname, "ads-charts.tsx"), "utf8");
    const start = source.indexOf("export function StackedCampaignChart");
    const end = source.indexOf("export function", start + 1);
    const body = source.slice(start, end);
    expect(body).not.toContain("<Legend");
    expect(body).toContain("<SwatchTooltip");
  });
});

describe("las filas del recuadro al pasar el mouse", () => {
  const format = (value: number, name: string): [string, string] => [`USD ${value}`, name];

  it("cada fila lleva el color de su serie y salta los vacíos y los ceros", async () => {
    const { tooltipRows } = await import("./ads-charts");
    const rows = tooltipRows(
      [
        { name: "Anuncio A", dataKey: "a", value: 18.88, color: "#ef4444" },
        { name: "Anuncio B", dataKey: "b", value: 0, color: "#22c55e" },
        { name: "Anuncio C", dataKey: "c", value: undefined, color: "#eab308" },
        { name: "Anuncio D", dataKey: "d", value: 8.06, color: "#8b5cf6" },
      ],
      format,
    );
    expect(rows.map((r) => [r.name, r.value, r.color])).toEqual([
      ["Anuncio A", "USD 18.88", "#ef4444"],
      ["Anuncio D", "USD 8.06", "#8b5cf6"],
    ]);
  });

  it("en barras con celdas y en la dona toma el color del dato", async () => {
    const { tooltipRows } = await import("./ads-charts");
    const rows = tooltipRows([{ name: "Hombre", value: 120, payload: { color: "#3b82f6" } }], format);
    expect(rows[0].color).toBe("#3b82f6");
  });

  it("sin datos no devuelve filas", async () => {
    const { tooltipRows } = await import("./ads-charts");
    expect(tooltipRows(undefined, format)).toEqual([]);
  });
});
