// @plantilla-quitar(servicios)
"use client";

import { useSearchParams } from "next/navigation";
import { TopbarTabs } from "@/components/ui/topbar-tabs";
import { carryClientesParams } from "@/lib/services/screens/clientes-tabs";

/**
 * Las dos vistas de Clientes (Servicios · Clientes), en la barra superior. Pasar de una a la otra conserva lo que las
 * dos entienden (la búsqueda, tabla o tablero y agrupar por semáforo o responsable): `carryClientesParams`.
 */
export function ClientesTabs({ active }: { active: "servicios" | "clientes" }) {
  const qs = carryClientesParams(useSearchParams());
  const suffix = qs ? `?${qs}` : "";
  return (
    <TopbarTabs
      label="Vistas de Clientes"
      active={active}
      tabs={[
        { key: "servicios", label: "Servicios", href: `/dashboard/clientes${suffix}` },
        { key: "clientes", label: "Clientes", href: `/dashboard/clientes/lista${suffix}` },
      ]}
    />
  );
}
