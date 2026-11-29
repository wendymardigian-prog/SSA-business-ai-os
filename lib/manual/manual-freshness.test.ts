/**
 * La alarma del manual: cada capítulo de `guias/manual` nombra los archivos con las reglas que explica (`cubre`) y
 * guarda su huella. Si alguien cambia una de esas reglas y no revisa el capítulo, este test falla y dice cuál.
 *
 * Qué hacer cuando falla: mirar qué cambió en esos archivos (git diff), corregir el texto del capítulo para que diga lo
 * que hace el código, y recién ahí `node scripts/manual-huellas.mjs --actualizar <capitulo>`.
 *
 * Corre en el proyecto y en las copias de clientes (que llevan el código tal cual). En la plantilla de estudiantes no:
 * el export saca partes de esos archivos y la huella cambiaría sin que cambie ninguna regla. Que cada capítulo viaje
 * con su módulo lo controla scripts/plantilla/manual-modulos.test.ts.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { fingerprint, readCoverage } from "@/scripts/manual/fingerprint.mjs";
import { readManualChapters, MANUAL_DIR } from "./load";

const ROOT = process.cwd();
const chapters = readManualChapters();

describe("guias/manual está al día con el código", () => {
  it("cada archivo que nombra un capítulo existe", () => {
    for (const c of chapters) {
      const missing = c.cubre.filter((f) => !existsSync(join(ROOT, f)));
      expect(missing, `${c.slug}: nombra archivos que no existen`).toEqual([]);
    }
  });

  it("la huella de cada capítulo coincide con sus reglas", () => {
    const stale = chapters
      .filter((c) => c.cubre.every((f) => existsSync(join(ROOT, f))))
      .filter((c) => fingerprint(ROOT, c.cubre) !== c.huella)
      .map((c) => `«${c.titulo}» (guias/manual/${c.slug}.md): cambió alguno de estos archivos: ${c.cubre.join(", ")}. Revisá el capítulo y después node scripts/manual-huellas.mjs --actualizar ${c.slug}`);
    expect(stale, "capítulos del manual que explican reglas que cambiaron").toEqual([]);
  });

  it("el script lee el encabezado igual que la app", () => {
    for (const c of chapters) {
      const text = readFileSync(join(ROOT, MANUAL_DIR, `${c.slug}.md`), "utf8");
      expect(readCoverage(text), c.slug).toEqual({ cubre: c.cubre, huella: c.huella });
    }
  });
});
