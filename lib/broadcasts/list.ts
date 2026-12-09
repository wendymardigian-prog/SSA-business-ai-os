/**
 * Reglas de la lista de Broadcasts: el filtro por estado (`?estado=`) y cuándo
 * se ofrece "Eliminar". Puro.
 */
import type { BroadcastStatus } from "@/lib/types/database";
import { csvListParam, csvParamValue, type SearchParamValue } from "@/lib/url-params";

/** El orden de las píldoras y la palabra que va en la URL. */
export const STATUS_FILTERS: { param: string; status: BroadcastStatus }[] = [
  { param: "borrador", status: "draft" },
  { param: "programado", status: "scheduled" },
  { param: "enviando", status: "sending" },
  { param: "pausado", status: "paused" },
  { param: "terminado", status: "completed" },
  { param: "cancelado", status: "cancelled" },
];

/**
 * Los estados que pide `?estado=` (varios a la vez: `?estado=borrador,programado` o repetido; un link viejo con uno
 * solo es una lista de uno). Lo que no conoce se descarta; vacío es "Todos". Salen en el orden de las píldoras.
 */
export function parseStatusFilters(value: SearchParamValue): BroadcastStatus[] {
  const params = csvListParam(value);
  return STATUS_FILTERS.filter((f) => params.includes(f.param)).map((f) => f.status);
}

/** Lo inverso: la palabra de cada estado unida con comas, o null si no hay ninguno (el filtro no se escribe). */
export function statusFiltersParam(statuses: readonly BroadcastStatus[]): string | null {
  return csvParamValue(STATUS_FILTERS.filter((f) => statuses.includes(f.status)).map((f) => f.param));
}

export function statusFilterParam(status: BroadcastStatus): string {
  return STATUS_FILTERS.find((f) => f.status === status)?.param ?? "";
}

/**
 * Si se muestra "Eliminar": nunca salió nada y no se está enviando. Es solo la
 * pista para la pantalla; la que decide es la base (`delete_unsent_broadcast`,
 * 00347), que además mira si hay un envío a mitad de camino.
 */
export function canDeleteBroadcast(b: { status: BroadcastStatus; sent: number; failed: number }): boolean {
  return b.status !== "sending" && b.sent === 0 && b.failed === 0;
}

/**
 * Si se ofrece «Editar» (todo: vuelve a borrador): programado o pausado y
 * nunca salió nada. La que decide es la base (`reopen_unsent_broadcast`, 00355).
 */
export function canReopenBroadcast(b: { status: BroadcastStatus; sent: number; failed: number }): boolean {
  return (b.status === "scheduled" || b.status === "paused") && b.sent === 0 && b.failed === 0;
}

/**
 * Si se ofrece «Editar mensaje»: programado o pausado, aunque ya haya mandado
 * algunos (el texto se arma al mandar). Uno que se está enviando primero se pausa.
 */
export function canEditBroadcastMessage(status: BroadcastStatus): boolean {
  return status === "scheduled" || status === "paused";
}
