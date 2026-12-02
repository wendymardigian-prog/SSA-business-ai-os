import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { MessageText } from "./message-text";
import type { ContactDetail } from "@/lib/messages/text-contacts";

const render = (props: Parameters<typeof MessageText>[0]) => renderToStaticMarkup(createElement(MessageText, props));
const mark = (detail: ContactDetail) => createElement("mark", null, detail.value);

describe("MessageText", () => {
  it("sin renderDetail se dibuja igual que siempre: los emails y teléfonos quedan como texto", () => {
    const text = "Mi mail es ana@b.co y mi cel +506 8888 8888, mirá https://example.com/a?x=1";
    expect(render({ text })).toBe(
      'Mi mail es ana@b.co y mi cel +506 8888 8888, mirá <a href="https://example.com/a?x=1" target="_blank" rel="noopener noreferrer nofollow" class="break-all underline underline-offset-2 hover:opacity-80 focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">https://example.com/a?x=1</a>',
    );
  });

  it("con renderDetail marca los emails y teléfonos, pero nunca adentro de un link", () => {
    const html = render({ text: "Escribime a ana@b.co o al 8888 8888 — https://x.com/u/ana@b.co", renderDetail: mark });
    expect(html).toContain("Escribime a <mark>ana@b.co</mark> o al <mark>8888 8888</mark>");
    expect(html.match(/<mark>/g)).toHaveLength(2);
    expect(html).toContain(">https://x.com/u/ana@b.co</a>");
  });
});
