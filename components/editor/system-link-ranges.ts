import type { Editor } from "@tiptap/react";
import { describeSystemLink, type SystemLinkTargets } from "@/lib/editor/system-links";

export interface SystemLinkRange {
  from: number;
  to: number;
  href: string;
}

/**
 * Los links del sistema del documento, en orden: cada tramo seguido de texto con la misma marca de link es UN enlace
 * (la marca de link envuelve a la negrita y la cursiva, así que no se parte). Mismo filtro que `systemLinksInHtml`.
 */
export function systemLinkRanges(editor: Editor, targets: SystemLinkTargets | null): SystemLinkRange[] {
  const ranges: SystemLinkRange[] = [];
  editor.state.doc.descendants((node, pos) => {
    if (!node.isText && node.type.name !== "variable") return;
    const mark = node.marks.find((m) => m.type.name === "link");
    if (!mark) return;
    const href = String(mark.attrs.href ?? "");
    const last = ranges[ranges.length - 1];
    if (last && last.to === pos && last.href === href) last.to = pos + node.nodeSize;
    else ranges.push({ from: pos, to: pos + node.nodeSize, href });
  });
  return ranges.filter((r) => describeSystemLink(r.href, targets) !== null);
}

/** Cambia el texto de un link (por el nombre de hoy) y conserva su destino. */
export function replaceSystemLinkText(editor: Editor, range: SystemLinkRange, text: string): void {
  editor
    .chain()
    .focus()
    .insertContentAt({ from: range.from, to: range.to }, { type: "text", text, marks: [{ type: "link", attrs: { href: range.href } }] })
    .run();
}
