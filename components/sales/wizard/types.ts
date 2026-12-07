import type { WizardProduct } from "@/lib/sales/wizard/catalog";
import type { PaymentMethodDef } from "@/lib/sales/payment-methods";
import type { SaleCreatedFlow } from "@/lib/sales/wizard/matching-flows";

export interface WizardMember {
  id: string;
  name: string;
}

/** Lo que el asistente recibe de la página: catálogo vendible y ajustes del workspace. */
export interface WizardConfig {
  catalog: WizardProduct[];
  members: WizardMember[];
  /** Las claves activas: lo que se ofrece en pagos nuevos. */
  enabledMethods: string[];
  /** Todos los métodos del negocio (con su comisión): para mostrar nombres y elegir. */
  methods: PaymentMethodDef[];
  maxDiscountPercent: number | null;
  hasAllScope: boolean;
  /** Hoy en la zona del workspace (YYYY-MM-DD). */
  today: string;
  timeZone: string;
  currentUserId: string;
  canManageCatalog: boolean;
  /** F74: puede cambiar el afiliado de la venta en el paso 1 (si no, lo ve de solo lectura). */
  canAssignAffiliate?: boolean;
  /** Los disparadores «Venta creada» publicados (paso 3, «Qué va a pasar»). null = no se pudieron leer. */
  saleCreatedFlows?: SaleCreatedFlow[] | null;
}

/** Lo que ya viene resuelto al abrir el asistente desde la ficha del contacto o de una agenda. */
export interface WizardInitial {
  contact?: { id: string; name: string };
  bookingId?: string | null;
  vendedorId?: string | null;
  /** El producto de interés del contacto (00246): se preselecciona si se puede vender. */
  productId?: string | null;
  variantId?: string | null;
}
