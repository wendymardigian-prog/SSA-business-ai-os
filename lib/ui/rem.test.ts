import { describe, expect, it } from "vitest";
import { rem } from "./rem";

describe("rem", () => {
  it("pasa px de diseño a rem sobre 16 px", () => {
    expect(rem(16)).toBe("1rem");
    expect(rem(107)).toBe("6.6875rem");
    expect(rem(620)).toBe("38.75rem");
    expect(rem(0)).toBe("0rem");
  });
  it("no deja colas de decimales", () => {
    expect(rem(10.5)).toBe("0.6563rem");
  });
});
