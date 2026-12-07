import { describe, expect, it } from "vitest";
import { isStaleDeployError } from "./stale-deploy";

describe("isStaleDeployError", () => {
  it("reconoce el error de Next con una version vieja", () => {
    expect(
      isStaleDeployError(
        'Server Action "608625857ceb0df0e8a0755f3f544ad2535f1d20cc" was not found on the server. Read more: https://nextjs.org/docs/messages/failed-to-find-server-action',
      ),
    ).toBe(true);
    expect(isStaleDeployError('Server Action "abc" was not found on the server.')).toBe(true);
    expect(isStaleDeployError("Read more: https://nextjs.org/docs/messages/failed-to-find-server-action")).toBe(true);
  });

  it("deja pasar cualquier otro mensaje", () => {
    expect(isStaleDeployError("Ese atajo ya lo usa otro recurso.")).toBe(false);
    expect(isStaleDeployError("Contacto was not found on the server")).toBe(false);
    expect(isStaleDeployError("")).toBe(false);
    expect(isStaleDeployError(null)).toBe(false);
    expect(isStaleDeployError(undefined)).toBe(false);
  });
});
