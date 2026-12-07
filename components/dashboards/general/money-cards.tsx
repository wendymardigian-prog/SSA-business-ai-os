import { DrawerButton } from "./detail-drawer";
import { Tip, TipCalc, TipKey, TipNote } from "./tip";
import { changeText, money, num } from "@/lib/dashboards/general/format";
import { summaryChanges, type GeneralSummary } from "@/lib/dashboards/general/summary";
import type { GeneralPeriod } from "@/lib/dashboards/general/types";

/**
 * Resultado (cierres, facturación, revenue) y cobranza (morosos, por cobrar,
 * seguimientos). Cada tarjeta abre su panel.
 */

const CARD =
  "w-full rounded-[0.875rem] border border-border bg-card text-left transition-shadow hover:shadow-[inset_0_0_0_1.5px_var(--primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

function Change({ value }: { value: number | null }) {
  const c = changeText(value);
  if (!c) return null;
  return <span className={`text-[0.71875rem] ${c.tone === "down" ? "text-[var(--bad)]" : c.tone === "up" ? "text-[var(--good)]" : "text-muted-foreground"}`}>{c.text}</span>;
}

function Label({ children }: { children: React.ReactNode }) {
  return <span className="border-b border-dotted border-muted-foreground">{children}</span>;
}

export function ResultCards({ summary: s, period }: { summary: GeneralSummary; period: GeneralPeriod }) {
  const c = summaryChanges(s);
  const k = s.closes;
  const total = Math.max(1, k.total);
  const widths = [k.withBookingInPeriod, k.withBookingBefore, k.withoutBooking].map((v) => `${((v / total) * 100).toFixed(1)}%`);

  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
      <div className="group/tip relative md:col-span-2">
        <DrawerButton drawer="cierres" describedBy="tip-res-cierres" className={`${CARD} flex flex-col gap-2 px-4 py-3.5`}>
          <span className="flex items-center justify-between text-[0.8125rem] text-foreground/80">
            <Label>Cierres</Label>
            <span className="text-xs font-medium text-primary-ink">Ver detalle de cierres →</span>
          </span>
          <span className="flex flex-wrap items-stretch gap-x-4 gap-y-2">
            <span>
              <span className="block text-2xl font-semibold leading-tight tabular-nums">{num(k.total)}</span>
              <span className="block text-xs text-foreground/80">Cierres totales</span>
              <Change value={c.closes} />
            </span>
            <span aria-hidden className="w-px bg-border" />
            <span>
              <span className="block text-2xl font-semibold leading-tight tabular-nums text-primary-ink">{num(k.withBookingInPeriod)}</span>
              <span className="block text-xs leading-snug text-foreground/80">
                De personas con agenda
                <br />
                en el período
              </span>
            </span>
            <span aria-hidden className="w-px bg-border" />
            <span>
              <span className="block text-2xl font-semibold leading-tight tabular-nums">{num(k.withBookingBefore)}</span>
              <span className="block text-xs leading-snug text-foreground/80">
                Con agenda en
                <br />
                meses anteriores
              </span>
            </span>
            {k.awaitingFirstPayment > 0 && <span className="ml-auto self-end text-[0.6875rem] text-muted-foreground">+ {num(k.awaitingFirstPayment)} sin primer pago</span>}
          </span>
          <span className="flex h-1.5 overflow-hidden rounded-sm bg-muted" aria-hidden>
            <span style={{ width: widths[0], background: "var(--primary)" }} />
            <span style={{ width: widths[1], background: "color-mix(in oklab, var(--primary) 50%, transparent)" }} />
            <span style={{ width: widths[2], background: "var(--c-ext)" }} />
          </span>
          <span className="flex flex-wrap gap-x-3.5 gap-y-1 text-[0.71875rem] text-foreground/80">
            <Legend color="var(--primary)">Con agenda en el período: {num(k.withBookingInPeriod)}</Legend>
            <Legend color="color-mix(in oklab, var(--primary) 50%, transparent)">Agenda en meses anteriores: {num(k.withBookingBefore)}</Legend>
            <Legend color="var(--c-ext)">Sin agenda: {num(k.withoutBooking)}</Legend>
          </span>
        </DrawerButton>
        <Tip id="tip-res-cierres" title="Cierres" wide>
          Ventas cerradas en el período (sin anuladas, reembolsadas ni las que esperan su primer pago).
          <TipKey>Cálculo</TipKey>
          <TipCalc>
            Totales: {num(k.total)}
            {k.prev !== null ? ` · período anterior ${num(k.prev)}` : ""}
          </TipCalc>
          <TipCalc>Con agenda en el período: {num(k.withBookingInPeriod)}</TipCalc>
          <TipCalc>Con agenda en meses anteriores: {num(k.withBookingBefore)}</TipCalc>
          <TipCalc>Sin agenda (referido, webinar, directa): {num(k.withoutBooking)}</TipCalc>
          {k.awaitingFirstPayment > 0 && <TipNote>Además, {num(k.awaitingFirstPayment)} ventas cargadas sin su primer pago: no cuentan hasta que entra.</TipNote>}
        </Tip>
      </div>

      <div className="group/tip relative">
        <DrawerButton drawer="facturacion" describedBy="tip-res-fact" className={`${CARD} flex h-full flex-col gap-0.5 px-4 py-3.5`}>
          <span className="text-[0.8125rem] text-foreground/80">
            <Label>Facturación total</Label>
          </span>
          <span className="mt-0.5 text-2xl font-semibold tabular-nums">{money(s.cash.now.cents)}</span>
          <Change value={c.cash} />
          <span className="text-xs text-muted-foreground">Cash collected · {num(s.cash.now.count)} pagos</span>
        </DrawerButton>
        <Tip id="tip-res-fact" title="Facturación total">
          Plata que entró en el período, de ventas nuevas y de cuotas de ventas viejas. Los reembolsos restan.
          <TipKey>Cálculo</TipKey>
          <TipCalc>
            Suma de pagos cobrados {period.label} = {money(s.cash.now.cents)}
          </TipCalc>
          {s.cash.prev && <TipCalc>Período anterior: {money(s.cash.prev.cents)}</TipCalc>}
        </Tip>
      </div>

      <div className="group/tip relative">
        <DrawerButton drawer="revenue" describedBy="tip-res-rev" className={`${CARD} flex h-full flex-col gap-0.5 px-4 py-3.5`}>
          <span className="text-[0.8125rem] text-foreground/80">
            <Label>Revenue generado</Label>
          </span>
          <span className="mt-0.5 text-2xl font-semibold tabular-nums">{money(k.revenueCents)}</span>
          <span className="text-xs text-muted-foreground">Valor de los {num(k.total)} cierres</span>
        </DrawerButton>
        <Tip id="tip-res-rev" title="Revenue generado" align="right">
          Valor total de las ventas cerradas en el período, cobrado o no. Difiere de la facturación por los planes en cuotas.
          <TipKey>Cálculo</TipKey>
          <TipCalc>
            Suma del total de {num(k.total)} ventas = {money(k.revenueCents)}
          </TipCalc>
        </Tip>
      </div>
    </div>
  );
}

function Legend({ color, children }: { color: string; children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span aria-hidden className="h-2 w-2 rounded-sm" style={{ background: color }} />
      {children}
    </span>
  );
}

function Pair({ a, aLabel, b, bLabel, bTone }: { a: string; aLabel: string; b: string; bLabel: string; bTone?: "bad" }) {
  return (
    <span className="flex gap-4">
      <span>
        <span className="block text-xl font-semibold leading-tight tabular-nums">{a}</span>
        <span className="block text-[0.71875rem] text-muted-foreground">{aLabel}</span>
      </span>
      <span aria-hidden className="w-px bg-border" />
      <span>
        <span className={`block text-xl font-semibold leading-tight tabular-nums ${bTone === "bad" ? "text-[var(--bad)]" : ""}`}>{b}</span>
        <span className="block text-[0.71875rem] text-muted-foreground">{bLabel}</span>
      </span>
    </span>
  );
}

export function CollectionCards({ summary: s, period }: { summary: GeneralSummary; period: GeneralPeriod }) {
  const o = s.overdue;
  const rc = s.receivable;
  const fu = s.followups;
  const head = (title: string) => (
    <span className="flex items-center justify-between text-[0.8125rem] text-foreground/80">
      <Label>{title}</Label>
      <span className="text-xs font-medium text-primary-ink">Ver detalle →</span>
    </span>
  );
  const dueLabel = period.dueFrom ? `${period.dueFrom.slice(8)}/${period.dueFrom.slice(5, 7)} al ${period.dueTo.slice(8)}/${period.dueTo.slice(5, 7)}` : "todo el historial";

  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
      <div className="group/tip relative">
        <DrawerButton drawer="morosos" describedBy="tip-morosos" className={`${CARD} flex h-full flex-col gap-1.5 border-l-[3px] border-l-[var(--bad)] px-4 py-3`}>
          {head("Morosos")}
          <Pair a={money(o.period.cents)} aLabel={`Del período · ${num(o.period.count)} pagos`} b={money(o.all.cents)} bLabel={`Histórico · ${num(o.all.count)} pagos`} bTone="bad" />
        </DrawerButton>
        <Tip id="tip-morosos" title="Morosos" wide>
          Pagos programados cuya fecha ya pasó y no se cobraron.
          <TipKey>Del período (vencen {dueLabel})</TipKey>
          <TipCalc>{num(o.period.count)} pagos · {money(o.period.cents)}</TipCalc>
          <TipKey>Histórico (cualquier fecha hasta hoy)</TipKey>
          <TipCalc>
            {num(o.markedOverdue.count)} morosos + {num(o.pastScheduled.count)} vencidos = {num(o.all.count)} · {money(o.all.cents)}
          </TipCalc>
          <TipCalc>
            Con más de 90 días: {num(o.over90.count)} · {money(o.over90.cents)}
          </TipCalc>
          {o.over90.count > 0 && <span className="mt-1.5 block text-amber-200">Los de más de 90 días probablemente haya que pasarlos a incobrables.</span>}
        </Tip>
      </div>

      <div className="group/tip relative">
        <DrawerButton drawer="porcobrar" describedBy="tip-porcobrar" className={`${CARD} flex h-full flex-col gap-1.5 border-l-[3px] border-l-[var(--warn)] px-4 py-3`}>
          {head("Por cobrar")}
          <Pair a={money(rc.period.cents)} aLabel={`Del período · ${num(rc.period.count)} pagos`} b={money(rc.all.cents)} bLabel={`Total · ${num(rc.all.count)} pagos`} />
        </DrawerButton>
        <Tip id="tip-porcobrar" title="Por cobrar" wide>
          Pagos que todavía no se cobraron, incluidos los morosos.
          <TipKey>Del período (vencen {dueLabel})</TipKey>
          <TipCalc>
            Morosos: {num(o.period.count)} · {money(o.period.cents)}
          </TipCalc>
          <TipCalc>
            Por vencer: {num(rc.periodFuture.count)} · {money(rc.periodFuture.cents)}
          </TipCalc>
          <TipKey>Total: pasado + futuro</TipKey>
          <TipCalc>
            Morosos: {num(o.all.count)} · {money(o.all.cents)}
          </TipCalc>
          <TipCalc>
            Por vencer: {num(rc.future.count)} · {money(rc.future.cents)}
          </TipCalc>
        </Tip>
      </div>

      <div className="group/tip relative">
        <DrawerButton drawer="seguimientos" describedBy="tip-seguimientos" className={`${CARD} flex h-full flex-col gap-1.5 border-l-[3px] border-l-primary px-4 py-3`}>
          {head("Seguimientos")}
          <Pair a={num(fu.period)} aLabel="Programados en el período" b={num(fu.overdue)} bLabel="Vencidos" bTone="bad" />
        </DrawerButton>
        <Tip id="tip-seguimientos" title="Seguimientos" align="right" wide>
          Contactos con fecha de próximo seguimiento.
          <TipKey>Programados en el período</TipKey>
          <TipCalc>
            Fecha entre {dueLabel}: {num(fu.period)}
          </TipCalc>
          <TipCalc>
            ya vencidos {num(fu.periodOverdue)} · próximos {num(fu.periodUpcoming)}
          </TipCalc>
          <TipKey>Vencidos</TipKey>
          <TipCalc>Fecha antes de hoy: {num(fu.overdue)}</TipCalc>
          <TipNote>Los contactos sin fecha cargada no aparecen acá.</TipNote>
        </Tip>
      </div>
    </div>
  );
}
