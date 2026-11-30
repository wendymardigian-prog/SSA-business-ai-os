import { defineConfig } from "vitest/config";
import { resolve } from "node:path";

export default defineConfig({
  resolve: {
    alias: {
      "@": resolve(__dirname, "."),
    },
  },
  test: {
    include: ["**/*.test.ts"],
    // node_modules: obvio.
    // docs/referencia: codigo de referencia de la etapa 2, se lee y no se corre.
    // .claude/worktrees: copias completas del repo que crea la app de Claude
    //   Code para otras sesiones. Sin esta linea, `vitest run` desde la raiz
    //   corre tambien los tests de la otra sesion (y falla por su trabajo a
    //   medio hacer, que no es nuestro).
    exclude: ["node_modules/**", "docs/referencia/**", ".claude/worktrees/**"],
    environment: "node",
    // Tope de procesos por corrida. Sin tope, vitest abre uno por nucleo y con varias sesiones de Claude
    // a la vez la maquina colapsa. VITEST_MAX_WORKERS lo cambia para una corrida. Ver CLAUDE.md,
    // «Cómo se compila y se corren los tests».
    maxWorkers: Number(process.env.VITEST_MAX_WORKERS) || 3,
    // Con la maquina ocupada por otras sesiones, el primer test de un archivo que carga mucho codigo
    // pasaba los 5 s por defecto y fallaba sin estar roto. Un test que de verdad se cuelga igual falla a los 20 s.
    testTimeout: 20_000,
    // Bloquea `fetch` real en todos los tests (ver el archivo).
    setupFiles: ["./vitest.setup.ts"],
  },
});
