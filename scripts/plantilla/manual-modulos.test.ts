/**
 * El manual del sistema (`guias/manual`) en la plantilla de estudiantes: el capítulo de un módulo que no viaja se va
 * con ese módulo (`modulo_plantilla` + la ruta en `paths` del perfil), y uno que sí viaja no está en ningún `paths`.
 * Vive acá (y no en lib/manual) porque el perfil no viaja a las copias.
 */
import { describe, expect, it } from "vitest";
import { readManualChapters, MANUAL_DIR } from "@/lib/manual/load";
import { MODULES } from "./perfiles/estudiantes.mjs";

describe("guias/manual y la plantilla de estudiantes", () => {
  it("cada capítulo de un módulo que no viaja se va con su módulo", () => {
    const modules = MODULES as Record<string, { paths: string[] }>;
    for (const c of readManualChapters()) {
      const path = `${MANUAL_DIR}/${c.slug}.md`;
      const owners = Object.entries(modules)
        .filter(([, m]) => m.paths.includes(path))
        .map(([k]) => k);
      if (c.moduloPlantilla) {
        expect(Object.keys(modules), `${c.slug}: modulo_plantilla desconocido`).toContain(c.moduloPlantilla);
        expect(owners, `${c.slug}: sumá ${path} a los paths del módulo ${c.moduloPlantilla} (perfiles/estudiantes.mjs)`).toEqual([c.moduloPlantilla]);
      } else {
        expect(owners, `${c.slug}: está en los paths de un módulo pero no tiene modulo_plantilla`).toEqual([]);
      }
    }
  });
});
