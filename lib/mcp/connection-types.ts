/** Una conexión MCP tal como la muestra Mi cuenta → Conexiones (los tipos viven fuera del archivo "use server"). */
export interface McpConnectionView {
  id: string;
  clientName: string;
  workspaceId: string;
  workspaceName: string;
  /** Con «Usar el MCP» en ese negocio: datos, acciones y ayuda. Sin él: solo el centro de ayuda. */
  fullAccess: boolean;
  createdAt: string;
  lastUsedAt: string | null;
}

/** Un negocio que la persona puede elegir para la conexión (cualquiera donde es miembro). */
export interface McpWorkspaceOption {
  id: string;
  name: string;
  fullAccess: boolean;
}

/**
 * El nombre corto del conector para `claude mcp add` (la marca de la instalación en minúsculas, sin espacios ni
 * acentos). White label: nunca un nombre escrito en el código. Pura.
 */
export function mcpCliName(brand: string): string {
  const slug = brand
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  return slug || "crm";
}
