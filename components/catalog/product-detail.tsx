"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Copy, Layers, Loader2, Pencil, Plus, Save, Undo2, Archive } from "lucide-react";
import { archiveVariant, duplicateVariant, restoreVariant, setProductStatus, updateProduct } from "@/lib/actions/products";
import { PRODUCT_STATUSES, PRODUCT_STATUS_LABEL, TAXONOMY_NAME_MAX, isProductStatus } from "@/lib/content/taxonomy";
import { PRODUCT_TYPES, PRODUCT_TYPE_LABELS, variantTiming } from "@/lib/catalog/products";
import { archiveLeavesProductUnsellable, variantRow } from "@/lib/catalog/variants";
import type { ProductDetailData, CatalogVariant } from "@/lib/catalog/load";
import { ActionError } from "@/components/contacts/ui";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { Historial } from "@/components/historial/historial";
import { ContentDialog, fieldInput } from "@/components/content/dialog";
import { PageHeader } from "@/components/page-header";
import { DeleteButton } from "@/components/trash/delete-dialog";
import { SettingsTabs } from "@/components/settings/settings-tabs";
import { Tabs } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import { VariantDialog, emptyVariantForm, type VariantFormValues } from "./variant-dialog";
import { VariantPriceTab } from "./variant-price-tab";
import { ClickableBox } from "@/components/ui/clickable-row";
import { InlineSelect } from "@/components/ui/inline-select";
import { Tip } from "@/components/ui/tooltip";

type VariantTab = "precio" | "historial";

export function formFrom(v: CatalogVariant, productType: string): VariantFormValues {
  // Un evento no dura «de por vida»: si el producto cambió de tipo después, se arranca en días.
  const lifetimeEvent = variantTiming(productType) === "event" && v.duration_type === "lifetime";
  return {
    id: v.id,
    name: v.name,
    durationType: lifetimeEvent ? "days" : v.duration_type,
    durationValue: lifetimeEvent || v.duration_value === null ? "" : String(v.duration_value),
    eventDate: v.event_date ?? "",
    billingType: v.billing_type,
    billingInterval: v.billing_interval ?? "",
    priceUsd: "",
    labels: v.labels ?? [],
    description: v.description ?? "",
  };
}

/**
 * Ajustes -> Productos -> un producto (plano F3, F4): el nombre, el tipo y el
 * estado arriba, y las variantes abajo. El detalle de una variante se arma con
 * pestañas desde el principio (hoy una sola, «Precio»): CX va a sumar la suya.
 */
export function ProductDetail({
  product,
  userNames,
  timeZone,
  linksCard,
  canDelete = false,
}: {
  product: ProductDetailData;
  userNames: Record<string, string>;
  timeZone: string;
  /** La tarjeta Links (afiliados, F70), si la persona puede editarla. Sin la prop, la ficha es la de siempre. */
  linksCard?: React.ReactNode;
  /** Con `products.delete`: «Eliminar producto» (Papelera). */
  canDelete?: boolean;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState(product.name);
  const [editingDescription, setEditingDescription] = useState(false);
  const [variantForm, setVariantForm] = useState<VariantFormValues | null>(null);
  const [confirmArchive, setConfirmArchive] = useState<string | null>(null);
  const firstLive = product.variants.find((v) => !v.archived_at) ?? product.variants[0];
  const [selectedId, setSelectedId] = useState<string | null>(firstLive?.id ?? null);
  const [tab, setTab] = useState<VariantTab>("precio");

  const selected = product.variants.find((v) => v.id === selectedId) ?? null;
  const dirty = name.trim() !== product.name;
  const rows = useMemo(() => new Map(product.variants.map((v) => [v.id, variantRow(v, v.activePrice, product.type)])), [product.variants, product.type]);

  function run(task: () => Promise<{ ok: true; data?: { warning?: string } } | { ok: false; error: string }>, then?: () => void) {
    setError(null);
    start(async () => {
      const result = await task();
      if (!result.ok) {
        setError(result.error);
        return;
      }
      // Duplicar una variante puede salir bien a medias (la copia se creó, su configuración no): se avisa.
      if (result.data?.warning) setError(result.data.warning);
      then?.();
      router.refresh();
    });
  }

  function askArchive(id: string) {
    if (archiveLeavesProductUnsellable(product.variants, id)) setConfirmArchive(id);
    else run(() => archiveVariant(id));
  }

  return (
    <div className="flex h-full flex-col">
      <PageHeader
        tabs={<SettingsTabs />}
        title={product.name}
        tooltip="Las variantes del producto y, en cada una, su precio vigente y el historial de precios."
        backHref={
          <Link
            href="/dashboard/settings/productos"
            aria-label="Volver a Productos"
            className="-ml-1 rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
        }
        right={canDelete ? <DeleteButton entity="product" id={product.id} redirectTo="/dashboard/settings/productos" variant="icon" label="Eliminar" className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-red-500/40 text-red-700 hover:bg-red-500/10 dark:text-red-400" /> : undefined}
      />

      <div className="min-h-0 flex-1 overflow-auto">
      <div className="mx-auto w-full max-w-4xl space-y-6 px-4 py-6 md:px-8">
        {/* Volver a la lista: la flecha de la barra de arriba queda chica y lejos del contenido. */}
        <Link
          href="/dashboard/settings/productos"
          className="-mb-2 inline-flex items-center gap-1.5 rounded-md text-sm text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-edge"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden />
          Productos
        </Link>

        {/* Encabezado del producto */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex w-full min-w-0 items-center gap-2 sm:w-auto sm:flex-1">
            <label htmlFor="product-name" className="sr-only">
              Nombre del producto
            </label>
            <input
              id="product-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={TAXONOMY_NAME_MAX}
              className="h-10 min-w-0 flex-1 rounded-lg sm:max-w-xs border border-transparent bg-transparent px-2 text-lg font-semibold hover:border-border focus:border-primary-edge focus:outline-none"
            />
            <Tip asChild content="Editar descripción">
              <button
                type="button"
                onClick={() => setEditingDescription(true)}
                aria-label="Editar la descripción"
                className="rounded-md p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground"
              >
                <Pencil className="h-4 w-4" aria-hidden />
              </button>
            </Tip>
            {dirty && (
              <button
                type="button"
                disabled={pending || !name.trim()}
                onClick={() => run(() => updateProduct({ id: product.id, name }))}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-medium text-primary-foreground hover:opacity-90 disabled:opacity-50"
              >
                <Save className="h-3.5 w-3.5" aria-hidden />
                Guardar
              </button>
            )}
          </div>

          <label className="flex items-center gap-2 text-xs text-muted-foreground">
            Tipo
            <select
              value={product.type}
              disabled={pending}
              onChange={(e) => run(() => updateProduct({ id: product.id, type: e.target.value }))}
              className="h-9 rounded-lg border border-border bg-background px-2 text-sm text-foreground"
            >
              {PRODUCT_TYPES.map((t) => (
                <option key={t} value={t}>
                  {PRODUCT_TYPE_LABELS[t]}
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-2 text-xs text-muted-foreground">
            Estado
            <select
              value={product.status}
              disabled={pending}
              onChange={(e) => {
                const next = e.target.value;
                if (isProductStatus(next)) run(() => setProductStatus({ id: product.id, status: next }));
              }}
              className="h-9 rounded-lg border border-border bg-background px-2 text-sm text-foreground"
            >
              {PRODUCT_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {PRODUCT_STATUS_LABEL[s]}
                </option>
              ))}
            </select>
          </label>
        </div>
        {product.description && <p className="-mt-3 px-2 text-sm text-muted-foreground">{product.description}</p>}

        {error && <ActionError message={error} />}

        {/* Variantes */}
        <section aria-labelledby="variantes-title">
          <div className="flex items-center justify-between gap-3">
            <h2 id="variantes-title" className="flex items-center gap-2 text-sm font-semibold">
              <Layers className="h-4 w-4 text-muted-foreground" aria-hidden />
              Variantes
            </h2>
            <button
              type="button"
              onClick={() => setVariantForm(emptyVariantForm(product.type))}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border px-3 text-sm font-medium hover:bg-accent"
            >
              <Plus className="h-4 w-4" aria-hidden />
              Nueva variante
            </button>
          </div>

          {product.variants.length === 0 ? (
            <p className="mt-3 rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
              Este producto todavía no tiene variantes. Creá la primera para poder cargarle un precio.
            </p>
          ) : (
            <ul className="mt-3 grid gap-2 sm:grid-cols-2">
              {product.variants.map((variant) => {
                const row = rows.get(variant.id)!;
                const isSelected = variant.id === selectedId;
                return (
                  <li key={variant.id}>
                    {/* La tarjeta entera elige la variante (docs/tablas.md); los íconos de abajo hacen lo suyo. */}
                    <ClickableBox
                      onOpen={() => setSelectedId(variant.id)}
                      aria-current={isSelected ? "true" : undefined}
                      aria-label={`Ver ${variant.name}`}
                      className={cn(
                        "rounded-lg border p-3 transition-colors",
                        isSelected ? "border-primary-edge bg-primary/5" : "border-border hover:bg-accent/40",
                        row.archived && "opacity-60",
                      )}
                    >
                      <div className="block w-full text-left">
                        <span className="flex items-center justify-between gap-2">
                          <span className="truncate text-sm font-medium">{variant.name}</span>
                          <span className={cn("shrink-0 text-sm font-semibold", !row.sellable && "text-amber-700 dark:text-amber-300")}>{row.priceLabel}</span>
                        </span>
                        <span className="mt-1 block text-xs text-muted-foreground">
                          {[row.missingEventDate ? null : row.timing, row.billing].filter(Boolean).join(" · ")}
                        </span>
                        {variant.description && (
                          <span className="mt-1 line-clamp-2 block whitespace-pre-line text-xs text-muted-foreground">{variant.description}</span>
                        )}
                        {row.missingEventDate && (
                          <span className="mt-1 block text-xs text-amber-700 dark:text-amber-300">Falta la fecha del evento: editala para cargarla.</span>
                        )}
                        {variant.labels.length > 0 && (
                          <span className="mt-1.5 flex flex-wrap gap-1" aria-label="Etiquetas">
                            {variant.labels.map((label) => (
                              <span key={label} className="rounded-full bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">
                                {label}
                              </span>
                            ))}
                          </span>
                        )}
                      </div>
                      <div className="mt-2 flex items-center gap-1">
                        <InlineSelect
                          label={`Activar o archivar ${variant.name}`}
                          value={row.archived ? "archived" : "active"}
                          display={<span className={cn("rounded-full px-2 py-0.5 text-[11px] font-medium", row.archived ? "bg-muted text-muted-foreground" : "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400")}>{row.archived ? "Archivada" : "Activa"}</span>}
                          canEdit={!pending}
                          width={180}
                          className="mr-1"
                          options={[
                            { value: "active", label: "Activa" },
                            { value: "archived", label: "Archivada", onPick: !row.archived && archiveLeavesProductUnsellable(product.variants, variant.id) ? () => setConfirmArchive(variant.id) : undefined },
                          ]}
                          onSelect={async (v) => {
                            const res = v === "archived" ? await archiveVariant(variant.id) : await restoreVariant(variant.id);
                            return res.ok ? { ok: true } : { ok: false, error: res.error };
                          }}
                        />
                        <button
                          type="button"
                          onClick={() => setVariantForm(formFrom(variant, product.type))}
                          aria-label={`Editar ${variant.name}`}
                          className="rounded p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground"
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden />
                        </button>
                        <button
                          type="button"
                          onClick={() => run(() => duplicateVariant(variant.id), () => undefined)}
                          disabled={pending}
                          aria-label={`Duplicar ${variant.name}`}
                          className="rounded p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground"
                        >
                          <Copy className="h-3.5 w-3.5" aria-hidden />
                        </button>
                        {row.archived ? (
                          <button
                            type="button"
                            onClick={() => run(() => restoreVariant(variant.id))}
                            disabled={pending}
                            aria-label={`Restaurar ${variant.name}`}
                            className="rounded p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground"
                          >
                            <Undo2 className="h-3.5 w-3.5" aria-hidden />
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => askArchive(variant.id)}
                            disabled={pending}
                            aria-label={`Archivar ${variant.name}`}
                            className="rounded p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground"
                          >
                            <Archive className="h-3.5 w-3.5" aria-hidden />
                          </button>
                        )}
                        {canDelete && (
                          <DeleteButton
                            entity="variant"
                            id={variant.id}
                            variant="icon"
                            label="Eliminar"
                            className="rounded p-1.5 text-muted-foreground hover:bg-red-500/10 hover:text-red-700 dark:hover:text-red-400 [&>svg]:h-3.5 [&>svg]:w-3.5"
                          />
                        )}
                        {pending && <Loader2 className="ml-auto h-3.5 w-3.5 animate-spin text-muted-foreground" aria-hidden />}
                      </div>
                    </ClickableBox>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {linksCard}

        {/* Historial del producto */}
        <section aria-label="Historial del producto" className="rounded-lg border border-border p-4">
          <h3 className="mb-3 text-sm font-semibold">Historial del producto</h3>
          <Historial entityType="product" entityId={product.id} names={{ users: userNames }} timeZone={timeZone} pageSize={10} />
        </section>

        {/* Detalle de la variante, con pestañas */}
        {selected && (
          <section aria-label={`Detalle de ${selected.name}`} className="rounded-lg border border-border p-4">
            <h3 className="mb-3 text-sm font-semibold">{selected.name}</h3>
            <Tabs tabs={[{ value: "precio", label: "Precio" }, { value: "historial", label: "Historial" }]} value={tab} onChange={setTab} label="Detalle de la variante">
              {tab === "historial" ? (
                <Historial key={selected.id} entityType="product_variant" entityId={selected.id} names={{ users: userNames }} timeZone={timeZone} />
              ) : (
                <VariantPriceTab
                  key={selected.id}
                  variantId={selected.id}
                  price={selected.price}
                  userNames={userNames}
                  timeZone={timeZone}
                />
              )}
            </Tabs>
          </section>
        )}
      </div>
      </div>

      {variantForm && <VariantDialog productId={product.id} productType={product.type} initial={variantForm} onClose={() => setVariantForm(null)} />}
      {editingDescription && (
        <DescriptionDialog
          productId={product.id}
          initial={product.description ?? ""}
          onClose={() => setEditingDescription(false)}
        />
      )}
      <ConfirmDialog
        open={!!confirmArchive}
        title="Archivar la única variante"
        message="Es la única variante activa de este producto: si la archivás, el producto deja de poder venderse hasta que crees o restaures otra."
        confirmLabel="Archivar"
        cancelLabel="Cancelar"
        destructive
        onConfirm={() => {
          const id = confirmArchive;
          setConfirmArchive(null);
          if (id) run(() => archiveVariant(id));
        }}
        onCancel={() => setConfirmArchive(null)}
      />
    </div>
  );
}

function DescriptionDialog({ productId, initial, onClose }: { productId: string; initial: string; onClose: () => void }) {
  const router = useRouter();
  const [text, setText] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function save() {
    setError(null);
    start(async () => {
      const result = await updateProduct({ id: productId, description: text });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      onClose();
      router.refresh();
    });
  }

  return (
    <ContentDialog
      title="Descripción del producto"
      label="Descripción del producto"
      onClose={onClose}
      footer={
        <>
          <button type="button" onClick={save} disabled={pending} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-3 text-sm font-medium text-primary-foreground hover:opacity-90 disabled:opacity-50">
            {pending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
            Guardar
          </button>
          <button type="button" onClick={onClose} className="h-9 rounded-lg border border-border px-3 text-sm hover:bg-accent">
            Cancelar
          </button>
          {error && (
            <p role="alert" className="w-full text-xs text-red-700 dark:text-red-400">
              {error}
            </p>
          )}
        </>
      }
    >
      <label className="block space-y-1">
        <span className="text-xs font-medium">Descripción</span>
        <textarea value={text} onChange={(e) => setText(e.target.value)} rows={4} maxLength={1000} className={fieldInput} />
      </label>
    </ContentDialog>
  );
}
