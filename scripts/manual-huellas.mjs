#!/usr/bin/env node
// Las huellas del manual del sistema (guias/manual). Ver scripts/manual/fingerprint.mjs.
//
//   node scripts/manual-huellas.mjs --revisar                 lista los capítulos cuyas reglas cambiaron
//   node scripts/manual-huellas.mjs --actualizar atribucion   reescribe la huella de ese capítulo
//   node scripts/manual-huellas.mjs --actualizar --todos      reescribe todas (solo al crear capítulos nuevos)
//
// Actualizar la huella es decir «ya revisé el capítulo y dice lo que hace el código». Antes, leé lo que cambió en
// los archivos de `cubre` (git diff) y corregí el texto del capítulo.

import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fingerprint, readCoverage, withFingerprint } from "./manual/fingerprint.mjs";

const ROOT = process.cwd();
const DIR = join(ROOT, "guias/manual");
const args = process.argv.slice(2);

const chapters = readdirSync(DIR)
  .filter((f) => f.endsWith(".md") && f !== "README.md")
  .sort()
  .map((file) => ({ slug: file.slice(0, -3), path: join(DIR, file) }));

function state(chapter) {
  const text = readFileSync(chapter.path, "utf8");
  const { cubre, huella } = readCoverage(text);
  const missing = cubre.filter((f) => !existsSync(join(ROOT, f)));
  if (missing.length) return { text, cubre, huella, missing, current: null };
  return { text, cubre, huella, missing, current: fingerprint(ROOT, cubre) };
}

if (args.includes("--revisar") || args.length === 0) {
  let stale = 0;
  for (const chapter of chapters) {
    const s = state(chapter);
    if (s.missing.length) {
      stale += 1;
      console.log(`✗ ${chapter.slug}: nombra archivos que no existen: ${s.missing.join(", ")}`);
    } else if (s.current !== s.huella) {
      stale += 1;
      console.log(`✗ ${chapter.slug}: cambió alguna regla que explica (${s.cubre.join(", ")}). Revisá el capítulo y después --actualizar ${chapter.slug}`);
    }
  }
  if (stale === 0) console.log(`✓ Los ${chapters.length} capítulos del manual están al día.`);
  process.exit(stale === 0 ? 0 : 1);
}

if (args.includes("--actualizar")) {
  const all = args.includes("--todos");
  const wanted = args.filter((a) => !a.startsWith("--"));
  const targets = all ? chapters : chapters.filter((c) => wanted.includes(c.slug));
  if (targets.length === 0) {
    console.error("Decí qué capítulo actualizar (por ejemplo --actualizar atribucion) o --todos.");
    process.exit(1);
  }
  for (const chapter of targets) {
    const s = state(chapter);
    if (s.missing.length) {
      console.error(`✗ ${chapter.slug}: nombra archivos que no existen: ${s.missing.join(", ")}`);
      process.exitCode = 1;
      continue;
    }
    if (s.current === s.huella) {
      console.log(`= ${chapter.slug} ya estaba al día`);
      continue;
    }
    writeFileSync(chapter.path, withFingerprint(s.text, s.current));
    console.log(`✓ ${chapter.slug}: huella ${s.current}`);
  }
}
