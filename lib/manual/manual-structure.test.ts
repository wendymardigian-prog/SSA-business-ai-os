/**
 * La forma del manual del sistema (`guias/manual`), que lee el asistente del equipo. Viaja a cada copia, también a la
 * plantilla de estudiantes (ahí, solo con los capítulos de sus módulos), así que este test corre en todas.
 * Que las reglas del código sigan coincidiendo con el texto lo controla `manual-freshness.test.ts`.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { NAV_ITEMS } from "@/lib/nav/items";
import { readManualChapters, MANUAL_DIR } from "./load";
import { REQUIRED_SECTIONS } from "./parse";

const chapters = readManualChapters();

describe("guias/manual", () => {
  it("tiene capítulos", () => {
    expect(chapters.length).toBeGreaterThan(0);
  });

  it("cada capítulo tiene el encabezado completo y las secciones de siempre, en orden", () => {
    for (const c of chapters) {
      expect(c.titulo, `${c.slug}: falta titulo`).not.toBe("");
      expect(c.resumen, `${c.slug}: falta resumen`).not.toBe("");
      expect(c.huella, `${c.slug}: falta huella (node scripts/manual-huellas.mjs --actualizar ${c.slug})`).not.toBe("");
      expect(c.cubre.length, `${c.slug}: cubre tiene que nombrar al menos un archivo con las reglas que explica`).toBeGreaterThan(0);
      const headings = c.sections.map((s) => s.heading);
      const positions = REQUIRED_SECTIONS.map((h) => headings.indexOf(h));
      for (const [i, h] of REQUIRED_SECTIONS.entries()) expect(positions[i], `${c.slug}: falta la sección «${h}»`).toBeGreaterThanOrEqual(0);
      expect([...positions].sort((a, b) => a - b), `${c.slug}: las secciones van en el orden de siempre`).toEqual(positions);
      for (const s of c.sections) expect(s.body.trim(), `${c.slug}: la sección «${s.heading}» está vacía`).not.toBe("");
    }
  });

  it("cada pantalla del menú tiene su capítulo", () => {
    const covered = new Set(chapters.flatMap((c) => c.pantallas));
    const missing = NAV_ITEMS.map((i) => i.href).filter((href) => !covered.has(href));
    expect(missing, "pantallas del menú sin capítulo en guias/manual (sumalas a «pantallas» de un capítulo)").toEqual([]);
  });

  it("las pantallas que nombra un capítulo son rutas del panel", () => {
    for (const c of chapters) for (const p of c.pantallas) expect(p, `${c.slug}`).toMatch(/^\/dashboard(\/[a-z0-9-]+)*$/);
  });

  it("los slugs y los títulos no se repiten", () => {
    expect(new Set(chapters.map((c) => c.titulo.toLowerCase())).size).toBe(chapters.length);
  });

  it("está escrito para personas: sin código, sin historia del proyecto y sin datos de un negocio", () => {
    const rules: Array<{ re: RegExp; why: string }> = [
      { re: /`/, why: "sin código ni nombres técnicos entre comillas invertidas" },
      { re: /\b(?:lib|app|components|supabase|scripts)\/|\.(?:tsx?|mjs|sql)\b/, why: "sin rutas de archivos" },
      { re: /\b[a-z]+_[a-z_]+\(/, why: "sin nombres de funciones" },
      { re: /\b000\d{2}\b/, why: "sin números de migración" },
      { re: /\b\d{1,2}\/\d{1,2}\/\d{4}\b|\b20[2-3]\d\b(?!\s*(?:caracteres|palabras|filas|toques|contactos|mensajes|personas))/, why: "sin fechas ni años: la copia no cuenta la historia del proyecto" },
      { re: /\bPR\s*#\s*\d+/, why: "sin números de PR" },
      { re: new RegExp("\\bWen" + "dy\\b|\\bSSA\\b|Scaling Systems", "i"), why: "sin nombres propios ni la marca de la instalación original" },
      { re: /https?:\/\/(?!app\.tunegocio\.com)/, why: "sin direcciones reales (solo app.tunegocio.com de ejemplo)" },
    ];
    for (const c of chapters) {
      const text = readFileSync(join(process.cwd(), MANUAL_DIR, `${c.slug}.md`), "utf8");
      const body = text.slice(text.indexOf("\n---\n", 4) + 5);
      for (const r of rules) {
        const m = r.re.exec(body);
        expect(m?.[0] ?? null, `${c.slug}: ${r.why}`).toBeNull();
      }
    }
  });
});
