/**
 * Dashboard General: cómo se ven los números. Un solo lugar para el tablero,
 * los tooltips y los paneles. Un dato que no existe es «—», nunca 0.
 */

const NUM = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 0 });

export function num(value: number | null | undefined): string {
  return value === null || value === undefined ? "—" : NUM.format(Math.round(value));
}

/** Plata entera, como en el diseño: `$82.455`. Viene en céntimos. */
export function money(cents: number | null | undefined): string {
  if (cents === null || cents === undefined) return "—";
  const body = NUM.format(Math.round(Math.abs(cents) / 100));
  return `${cents < 0 ? "−" : ""}$${body}`;
}

/** `27,7 %`. */
export function pct(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  return `${(value * 100).toFixed(1).replace(".", ",")} %`;
}

/** La variación contra el período anterior: `↓ 56,7 % vs. ant.` y su tono. */
export function changeText(value: number | null): { text: string; tone: "up" | "down" | "flat" } | null {
  if (value === null || !Number.isFinite(value)) return null;
  if (Math.abs(value) < 0.0005) return { text: "= igual que el ant.", tone: "flat" };
  return { text: `${value > 0 ? "↑" : "↓"} ${pct(Math.abs(value))} vs. ant.`, tone: value > 0 ? "up" : "down" };
}

/** `23/09` para las listas. */
export function shortDay(day: string | null | undefined): string {
  if (!day) return "—";
  const [, m, d] = day.split("-");
  return `${d}/${m}`;
}
