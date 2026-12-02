"use client";

import { Fragment, memo, useMemo, type ReactNode } from "react";
import { messageSegments } from "@/lib/messages/text-links";
import { splitContactDetails, type ContactDetail } from "@/lib/messages/text-contacts";

/**
 * El texto de un mensaje con sus links clicables. Va adentro del `<p>` que ya tenia cada burbuja, que decide los saltos
 * de linea y el tamaño. El link hereda el color de la burbuja: un fondo de marca y uno gris piden colores distintos.
 *
 * `outbound`: en un mensaje nuestro, un link medido va directo al destino (ver `trackedLinkDestination`).
 *
 * `renderDetail` (opcional): dibuja cada email o telefono que aparece en el texto (nunca adentro de un link). Lo usa la
 * bandeja para ofrecer «Guardar en el contacto». Sin esta prop, el texto se dibuja exactamente igual que siempre.
 */
export const MessageText = memo(function MessageText({
  text,
  outbound = false,
  renderDetail,
}: {
  text: string | null | undefined;
  outbound?: boolean;
  renderDetail?: (detail: ContactDetail) => ReactNode;
}) {
  const segments = useMemo(() => messageSegments(text, outbound), [text, outbound]);
  const withDetails = useMemo(
    () => (renderDetail ? segments.map((segment) => (segment.type === "text" ? splitContactDetails(segment.value) : null)) : null),
    [segments, renderDetail],
  );
  return (
    <>
      {segments.map((segment, index) =>
        segment.type === "link" ? (
          <a
            key={index}
            href={segment.href}
            target="_blank"
            rel="noopener noreferrer nofollow"
            className="break-all underline underline-offset-2 hover:opacity-80 focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {segment.value}
          </a>
        ) : withDetails?.[index] && renderDetail ? (
          <Fragment key={index}>
            {withDetails[index]!.map((piece, pieceIndex) =>
              piece.type === "text" ? piece.value : <Fragment key={pieceIndex}>{renderDetail(piece)}</Fragment>,
            )}
          </Fragment>
        ) : (
          segment.value
        ),
      )}
    </>
  );
});
