import { ArrowLeft } from "lucide-react";
import { ReturnLink } from "@/components/ui/return-link";

/**
 * La flecha de volver a la lista de llamadas, para la barra de las pantallas de detalle. Vuelve con los filtros que
 * tenía la lista (o a la pantalla de donde se abrió la grabación): `?volver=`, ver `components/ui/return-link.tsx`.
 */
export function BackToCalls({ label = "Volver a Grabaciones" }: { label?: string }) {
  return (
    <ReturnLink
      fallback="/dashboard/llamadas"
      aria-label={label}
      className="-ml-1 flex h-10 w-10 items-center justify-center rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground"
    >
      <ArrowLeft className="h-4 w-4" aria-hidden />
    </ReturnLink>
  );
}
