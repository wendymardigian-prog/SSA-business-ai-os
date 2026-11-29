// La huella de un capítulo del manual: un sha256 de los archivos que el capítulo dice explicar (`cubre`), en el
// orden en que los nombra. Si cambia una regla en esos archivos, cambia la huella y el test
// lib/manual/manual-freshness.test.ts falla hasta que alguien revise el capítulo y la actualice con
// `node scripts/manual-huellas.mjs --actualizar <capitulo>`.
//
// Lo usan el script y el test: la cuenta vive en un solo lugar.

import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";

/** Los saltos de línea de Windows no cambian la huella. */
export function fingerprint(root, files) {
  const hash = createHash("sha256");
  for (const file of files) {
    const text = readFileSync(join(root, file), "utf8").replace(/\r\n/g, "\n");
    hash.update(`${file}\n`);
    hash.update(text);
    hash.update("\n\u0000\n");
  }
  return hash.digest("hex").slice(0, 16);
}

/** Lo mínimo del encabezado que necesita el script: la lista `cubre` y la `huella`. */
export function readCoverage(text) {
  const normalized = text.replace(/\r\n/g, "\n");
  const end = normalized.indexOf("\n---\n", 4);
  const head = normalized.startsWith("---\n") && end > 0 ? normalized.slice(4, end) : "";
  const cubre = [];
  let inList = false;
  let huella = "";
  for (const line of head.split("\n")) {
    if (/^cubre:\s*$/.test(line)) {
      inList = true;
      continue;
    }
    const item = /^\s+-\s+(.*)$/.exec(line);
    if (inList && item) {
      cubre.push(item[1].trim());
      continue;
    }
    inList = false;
    const h = /^huella:\s*(.*)$/.exec(line);
    if (h) huella = h[1].trim();
  }
  return { cubre, huella };
}

/** El texto con la huella nueva (reemplaza la línea `huella:`). */
export function withFingerprint(text, value) {
  return text.replace(/^huella:.*$/m, `huella: ${value}`);
}
