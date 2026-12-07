import { DrawerButton } from "./detail-drawer";
import { Tip, TipCalc, TipKey, TipNote } from "./tip";
import { changeText, num, pct } from "@/lib/dashboards/general/format";
import { summaryChanges, summaryRates, type GeneralSummary } from "@/lib/dashboards/general/summary";
import type { DrawerKey } from "@/lib/dashboards/general/drawers";
import type { GeneralPeriod } from "@/lib/dashboards/general/types";

/**
 * El embudo del período, en personas: Contactos → Agendas → Confirmadas →
 * Asistidas → Cierres, con la tasa entre cada paso. Cada número abre su
 * panel; pasando el mouse (o con el foco) se ve la cuenta.
 */

function Change({ value }: { value: number | null }) {
  const c = changeText(value);
  if (!c) return <p className="mt-0.5 text-[0.6875rem] text-muted-foreground">sin comparación</p>;
  return <p className={`mt-0.5 whitespace-nowrap text-[0.6875rem] ${c.tone === "down" ? "text-[var(--bad)]" : c.tone === "up" ? "text-[var(--good)]" : "text-muted-foreground"}`}>{c.text}</p>;
}

const STEP =
  "w-full rounded-[0.625rem] bg-muted/60 px-2.5 py-3 text-center transition-shadow hover:shadow-[inset_0_0_0_1.5px_var(--primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

function Step({ id, drawer, value, label, change, tip, tipTitle, align }: { id: string; drawer: DrawerKey; value: string; label: string; change: number | null; tip: React.ReactNode; tipTitle: string; align?: "left" | "right" }) {
  return (
    <div className="group/tip relative min-w-0 flex-1">
      <DrawerButton drawer={drawer} className={STEP} describedBy={id}>
        <span className="block text-2xl font-semibold leading-tight tabular-nums">{value}</span>
        <span className="mt-0.5 block text-[0.8125rem] text-foreground/80">
          <span className="border-b border-dotted border-muted-foreground">{label}</span>
        </span>
        <Change value={change} />
      </DrawerButton>
      <Tip id={id} title={tipTitle} align={align}>
        {tip}
      </Tip>
    </div>
  );
}

function Connector({ id, value, label, tipTitle, tip, extra, tone, align }: { id: string; value: string; label: string; tipTitle: string; tip: React.ReactNode; extra?: string; tone?: "warn"; align?: "left" | "right" }) {
  return (
    <div className="group/tip relative flex shrink-0 flex-row items-center justify-center gap-2 py-1 text-center lg:w-24 lg:flex-col lg:gap-0.5 lg:py-0">
      <span tabIndex={0} aria-describedby={id} className="flex flex-row items-baseline gap-1.5 rounded outline-none focus-visible:ring-2 focus-visible:ring-primary lg:flex-col lg:items-center lg:gap-0">
        <span className={`text-sm font-semibold tabular-nums ${tone === "warn" ? "text-[var(--warn)]" : ""}`}>{value}</span>
        <span className="text-[0.6875rem] text-muted-foreground">
          <span className="border-b border-dotted border-muted-foreground">{label}</span>
        </span>
        {extra && <span className="text-[0.65rem] text-muted-foreground">{extra}</span>}
      </span>
      <span aria-hidden className="text-muted-foreground lg:rotate-0">
        <span className="hidden lg:inline">→</span>
        <span className="lg:hidden">↓</span>
      </span>
      <Tip id={id} title={tipTitle} align={align ?? "center"}>
        {tip}
      </Tip>
    </div>
  );
}

export function FunnelCard({ summary: s, period }: { summary: GeneralSummary; period: GeneralPeriod }) {
  const r = summaryRates(s);
  const c = summaryChanges(s);
  const f = s.funnel;
  const prev = period.prevLabel ? `Período anterior (${period.prevLabel})` : "Sin período anterior para comparar";

  return (
    <section aria-labelledby="funnel-title" className="rounded-[0.875rem] border border-border bg-card px-4 py-3.5 sm:px-5">
      <div className="mb-2.5 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id="funnel-title" className="text-sm font-semibold">
          Embudo del período · personas
        </h2>
        <span className="text-xs text-muted-foreground">
          {period.prevLabel ? `Variación contra el período anterior de igual largo (${period.prevLabel})` : "Sin comparación en todo el historial"} · pasá el mouse para ver cada cuenta
        </span>
      </div>

      <div className="flex flex-col items-stretch lg:flex-row">
        <Step
          id="tip-contactos"
          drawer="contactos"
          value={num(s.contacts.now)}
          label="Contactos"
          change={c.contacts}
          tipTitle="Contactos creados"
          tip={
            <>
              Personas nuevas que entraron al CRM en el período (sin los perfiles todavía sin identificar).
              <TipKey>Cálculo</TipKey>
              <TipCalc>
                Contactos creados {period.label} = {num(s.contacts.now)}
              </TipCalc>
              <TipNote>{prev}: {num(s.contacts.prev)}</TipNote>
            </>
          }
        />
        <Connector
          id="tip-c2a"
          value={pct(r.contactToAgenda)}
          label="agendaron"
          tipTitle="Conv. contacto → agenda"
          tip={
            <>
              De cada 100 contactos nuevos, cuántos terminan con una reunión de ventas.
              <TipKey>Fórmula</TipKey>Personas con agenda ÷ Contactos
              <TipKey>Cálculo</TipKey>
              <TipCalc>
                {num(f.agendas)} ÷ {num(s.contacts.now)} = {pct(r.contactToAgenda)}
              </TipCalc>
            </>
          }
        />
        <Step
          id="tip-agendas"
          drawer="agendas"
          value={num(f.agendas)}
          label="Agendas"
          change={c.agendas}
          tipTitle="Agendas (personas)"
          tip={
            <>
              Personas con al menos una reunión del área Ventas en el período. Si una persona tuvo dos reuniones, cuenta una vez.
              <TipKey>Cálculo</TipKey>
              <TipCalc>
                {num(f.agendas)} personas ({num(f.citas)} reuniones)
              </TipCalc>
              {s.prevFunnel && <TipCalc>Período anterior: {num(s.prevFunnel.agendas)} personas</TipCalc>}
            </>
          }
        />
        <div className="flex shrink-0 flex-row items-center justify-center gap-6 py-1 lg:w-28 lg:flex-col lg:gap-1.5 lg:py-0">
          <div className="group/tip relative text-center">
            <span tabIndex={0} aria-describedby="tip-confirmaron" className="block rounded outline-none focus-visible:ring-2 focus-visible:ring-primary">
              <span className="block text-sm font-semibold tabular-nums">{pct(r.agendaToConfirmed)}</span>
              <span className="text-[0.6875rem] text-muted-foreground">
                <span className="border-b border-dotted border-muted-foreground">confirmaron</span>
              </span>
            </span>
            <Tip id="tip-confirmaron" title="Agenda → confirmada" align="center">
              Personas agendadas que siguieron en el calendario del closer (no cancelaron ni reagendaron).
              <TipKey>Cálculo</TipKey>
              <TipCalc>
                {num(f.confirmadas)} ÷ {num(f.agendas)} = {pct(r.agendaToConfirmed)}
              </TipCalc>
            </Tip>
          </div>
          <div className="group/tip relative text-center">
            <span tabIndex={0} aria-describedby="tip-cancelaron" className="block rounded outline-none focus-visible:ring-2 focus-visible:ring-primary">
              <span className="block text-sm font-semibold tabular-nums text-[var(--warn)]">{pct(r.cancelled)}</span>
              <span className="text-[0.6875rem] text-muted-foreground">
                <span className="border-b border-dotted border-muted-foreground">cancelaron</span>
              </span>
            </span>
            <Tip id="tip-cancelaron" title={`Cancelaron: ${num(f.canceladas)} personas`} align="center" wide>
              Personas agendadas que no llegaron al calendario del closer, por el estado de su última reunión.
              <TipKey>Por estado · cantidad · % de las agendas</TipKey>
              {f.cancelBy.map((x) => (
                <span key={x.status} className="flex justify-between gap-3">
                  <span>{x.label}</span>
                  <TipCalcInline>
                    {num(x.count)} · {pct(f.agendas ? x.count / f.agendas : null)}
                  </TipCalcInline>
                </span>
              ))}
              <span className="mt-1 flex justify-between gap-3 border-t border-zinc-700 pt-1">
                <b>Total</b>
                <TipCalcInline>
                  {num(f.canceladas)} · {pct(r.cancelled)}
                </TipCalcInline>
              </span>
              <TipNote>
                En triaje (las dos primeras): {num(f.enTriaje)} · {pct(f.agendas ? f.enTriaje / f.agendas : null)}
              </TipNote>
            </Tip>
          </div>
        </div>
        <Step
          id="tip-confirmadas"
          drawer="confirmadas"
          value={num(f.confirmadas)}
          label="Confirmadas"
          change={c.confirmadas}
          tipTitle="Confirmadas (personas)"
          tip={
            <>
              Personas con al menos una reunión que no se canceló ni se reagendó.
              <TipKey>Fórmula</TipKey>Agendas − canceladas en triaje − canceladas generales y reagendas
              <TipKey>Cálculo</TipKey>
              <TipCalc>
                {num(f.agendas)} − {num(f.enTriaje)} − {num(f.canceladas - f.enTriaje)} = {num(f.confirmadas)}
              </TipCalc>
              <TipKey>Conversión</TipKey>
              <TipCalc>
                Contacto → confirmada: {pct(s.contacts.now ? f.confirmadas / s.contacts.now : null)}
              </TipCalc>
              <TipCalc>Agenda → confirmada: {pct(r.agendaToConfirmed)}</TipCalc>
            </>
          }
        />
        <Connector
          id="tip-show"
          value={pct(r.showRate)}
          label="show rate"
          tipTitle="Show rate (tasa de asistencia)"
          tip={
            <>
              De las personas confirmadas, cuántas llegaron a la llamada. Quien no tiene resultado cargado cuenta como no asistida.
              <TipKey>Fórmula</TipKey>Asistidas ÷ Confirmadas
              <TipKey>Cálculo</TipKey>
              <TipCalc>
                {num(f.asistidas)} ÷ {num(f.confirmadas)} = {pct(r.showRate)}
              </TipCalc>
            </>
          }
        />
        <Step
          id="tip-asistidas"
          drawer="asistidas"
          value={num(f.asistidas)}
          label="Asistidas"
          change={c.asistidas}
          tipTitle="Asistidas (personas)"
          tip={
            <>
              Personas que llegaron a la llamada: su reunión tiene resultado (seguimiento, venta o no califica).
              <TipKey>Cálculo</TipKey>
              <TipCalc>
                {num(f.asistidas)} personas ({num(f.citasAsistidas)} reuniones)
              </TipCalc>
              <TipKey>Conversión</TipKey>
              <TipCalc>Contacto → asistida: {pct(s.contacts.now ? f.asistidas / s.contacts.now : null)}</TipCalc>
              <TipCalc>Agenda → asistida: {pct(f.agendas ? f.asistidas / f.agendas : null)}</TipCalc>
              <TipCalc>Confirmada → asistida: {pct(r.showRate)}</TipCalc>
            </>
          }
        />
        <Connector
          id="tip-closing"
          value={pct(r.closingOnAttended)}
          label="closing rate"
          align="right"
          tipTitle="Closing rate"
          tip={
            <>
              De las personas que llegaron a la llamada en el período, cuántas compraron después. Es «hasta hoy»: las del final del período todavía pueden cerrar.
              <TipKey>Sobre asistidas (principal)</TipKey>
              <TipCalc>
                {num(s.attendedBuyers)} ÷ {num(f.asistidas)} = {pct(r.closingOnAttended)}
              </TipCalc>
              <TipKey>Sobre confirmadas</TipKey>
              <TipCalc>
                {num(s.confirmedBuyers)} ÷ {num(f.confirmadas)} = {pct(r.closingOnConfirmed)}
              </TipCalc>
              <TipKey>Sobre agendas</TipKey>
              <TipCalc>
                {num(s.agendaBuyers)} ÷ {num(f.agendas)} = {pct(r.closingOnAgendas)}
              </TipCalc>
              {s.buyersWithoutAttending > 0 && <TipNote>Sobre agendas suma {num(s.buyersWithoutAttending)} personas que compraron sin llegar a la llamada.</TipNote>}
            </>
          }
        />
        <div className="group/tip relative min-w-0 lg:flex-[1.7_1_0]">
          <DrawerButton drawer="cierres" describedBy="tip-cierres" className={`${STEP} flex items-center`}>
            <span className="flex-1 text-center">
              <span className="block text-2xl font-semibold leading-tight tabular-nums">{num(s.agendaBuyers)}</span>
              <span className="mt-0.5 block text-[0.8125rem] text-foreground/80">
                <span className="border-b border-dotted border-muted-foreground">Cierres de agendas</span>
              </span>
            </span>
            <span aria-hidden className="mx-1 w-px self-stretch bg-border" />
            <span className="flex-1 text-center">
              <span className="block text-2xl font-semibold leading-tight tabular-nums">{num(s.closes.total)}</span>
              <span className="mt-0.5 block text-[0.8125rem] text-foreground/80">Cierres totales</span>
              <Change value={c.closes} />
            </span>
          </DrawerButton>
          <Tip id="tip-cierres" title="Cierres" align="right" wide>
            <b>Cierres de agendas:</b> personas con reunión en el período que ya compraron. <b>Cierres totales:</b> todas las ventas del período, tengan reunión o no.
            <TipKey>Cálculo</TipKey>
            <TipCalc>Cierres de agendas: {num(s.agendaBuyers)} personas</TipCalc>
            <TipCalc>
              ({num(s.attendedBuyers)} asistieron a la llamada, {num(s.buyersWithoutAttending)} no)
            </TipCalc>
            <TipCalc>
              Cierres totales: {num(s.closes.total)} ventas{s.closes.prev !== null ? ` · período anterior ${num(s.closes.prev)}` : ""}
            </TipCalc>
            <TipKey>Conversión a cierre</TipKey>
            <TipCalc>Contacto → cierre: {pct(r.contactToClose)}</TipCalc>
            <TipCalc>Agenda → cierre: {pct(r.closingOnAgendas)}</TipCalc>
            <TipCalc>Confirmada → cierre: {pct(r.closingOnConfirmed)}</TipCalc>
            <TipCalc>Asistida → cierre: {pct(r.closingOnAttended)}</TipCalc>
          </Tip>
        </div>
      </div>
    </section>
  );
}

function TipCalcInline({ children }: { children: React.ReactNode }) {
  return <span className="font-mono text-[0.75rem] text-amber-200">{children}</span>;
}
