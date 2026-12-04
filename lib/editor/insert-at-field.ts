/**
 * Mete un texto donde está el cursor de un campo (por su id). Sin el campo o sin cursor, al final. Lo usan los botones
 * que suman algo a un mensaje de texto (el link del sistema).
 */
export function insertAtField(fieldId: string, value: string, snippet: string): string {
  const el = typeof document !== "undefined" ? (document.getElementById(fieldId) as HTMLTextAreaElement | HTMLInputElement | null) : null;
  const start = el && typeof el.selectionStart === "number" ? el.selectionStart : value.length;
  const end = el && typeof el.selectionEnd === "number" ? el.selectionEnd : start;
  return value.slice(0, start) + snippet + value.slice(end);
}
