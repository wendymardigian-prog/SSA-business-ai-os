/**
 * La descripción de un evento en la página de reserva, con el Markdown acotado que promete el editor
 * (negrita, cursiva, listas, títulos y links). Lo que no es Markdown queda como texto: React lo escapa y
 * un link solo se dibuja si pasó `safeHref` (web, email o teléfono). Un salto de línea simple se conserva.
 */
import { Fragment } from "react";
import { renderContractMarkdown, type InlineRun } from "@/lib/text/limited-markdown";

function Runs({ runs }: { runs: InlineRun[] }) {
  return (
    <>
      {runs.map((run, i) => {
        let node: React.ReactNode = run.text;
        if (run.italic) node = <em>{node}</em>;
        if (run.bold) node = <strong className="font-semibold text-foreground">{node}</strong>;
        if (run.href) {
          node = (
            <a href={run.href} target="_blank" rel="noopener noreferrer" className="text-primary-ink underline underline-offset-2">
              {node}
            </a>
          );
        }
        return <Fragment key={i}>{node}</Fragment>;
      })}
    </>
  );
}

export function EventDescription({ text }: { text: string }) {
  const blocks = renderContractMarkdown(text);
  if (blocks.length === 0) return null;
  return (
    <div className="mt-1 space-y-2 text-sm leading-relaxed text-muted-foreground">
      {blocks.map((block, i) => {
        if (block.type === "heading") {
          return <p key={i} className="font-semibold text-foreground"><Runs runs={block.runs} /></p>;
        }
        if (block.type === "list") {
          const Tag = block.ordered ? "ol" : "ul";
          return (
            <Tag key={i} className={`${block.ordered ? "list-decimal" : "list-disc"} space-y-0.5 pl-5`}>
              {block.items.map((item, j) => <li key={j}><Runs runs={item} /></li>)}
            </Tag>
          );
        }
        return <p key={i} className="whitespace-pre-line"><Runs runs={block.runs} /></p>;
      })}
    </div>
  );
}
