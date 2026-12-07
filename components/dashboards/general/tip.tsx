import type { ReactNode } from "react";

/**
 * El cartelito oscuro del dashboard General: qué es el número y cómo se
 * calculó. Sin estado: aparece cuando el contenedor (con la clase
 * `group/tip relative`) tiene el mouse encima o el foco adentro, así se lee
 * también con el teclado. Quien lo usa le pone `aria-describedby={id}` al
 * botón o al texto que describe.
 */
export function Tip({
  id,
  title,
  children,
  align = "left",
  wide = false,
}: {
  id: string;
  title: string;
  children: ReactNode;
  align?: "left" | "right" | "center";
  wide?: boolean;
}) {
  const side = align === "right" ? "right-0" : align === "center" ? "left-1/2 -translate-x-1/2" : "left-0";
  return (
    <span
      id={id}
      role="tooltip"
      className={`pointer-events-none invisible absolute top-[calc(100%+0.5rem)] z-40 ${side} ${wide ? "w-80" : "w-72"} max-w-[calc(100vw-2rem)] rounded-[0.625rem] bg-zinc-900 px-3.5 py-3 text-left text-xs font-normal leading-relaxed text-zinc-100 opacity-0 shadow-xl transition-opacity group-hover/tip:visible group-hover/tip:opacity-100 group-focus-within/tip:visible group-focus-within/tip:opacity-100 dark:bg-zinc-800`}
    >
      <span className="mb-1 block text-[0.8125rem] font-semibold text-white">{title}</span>
      {children}
    </span>
  );
}

/** Un subtítulo dentro del cartel («Cálculo», «Fórmula»). */
export function TipKey({ children }: { children: ReactNode }) {
  return <span className="mt-2 block text-[0.6875rem] uppercase tracking-wide text-zinc-400">{children}</span>;
}

/** Una cuenta, en monoespaciada y color cálido, como en el diseño. */
export function TipCalc({ children }: { children: ReactNode }) {
  return <span className="block font-mono text-[0.75rem] text-amber-200">{children}</span>;
}

/** Una aclaración en gris. */
export function TipNote({ children }: { children: ReactNode }) {
  return <span className="mt-1 block text-zinc-400">{children}</span>;
}
