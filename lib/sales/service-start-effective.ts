/**
 * El inicio del servicio de una venta, en UN solo lugar. Puro.
 *
 * `sales.service_starts_at` es el inicio PREVISTO: con él nace el servicio cuando la variante arranca «en la fecha de
 * la venta» (00334). Una vez que la venta tiene su servicio, la fecha la define el servicio (se cambia desde su ficha,
 * con motivo) y la de la venta deja de mandar: la ficha, el modal y el contrato muestran la del servicio.
 * Un servicio que espera confirmación todavía no tiene fecha: ahí vale la prevista.
 */

export interface SaleServiceRef {
  id: string;
  startsOn: string | null;
  status: string;
}

export type ServiceStartSource = "service" | "sale" | "none";

export function effectiveServiceStart(
  saleStart: string | null | undefined,
  service: Pick<SaleServiceRef, "startsOn"> | null | undefined,
): { date: string | null; source: ServiceStartSource } {
  if (service?.startsOn) return { date: service.startsOn, source: "service" };
  if (saleStart) return { date: saleStart, source: "sale" };
  return { date: null, source: "none" };
}
