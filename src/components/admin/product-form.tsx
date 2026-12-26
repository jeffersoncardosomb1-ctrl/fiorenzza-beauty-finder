import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Check, Sparkles } from "lucide-react";
import { useDeferredValue, useId, useMemo, useState, type ReactNode } from "react";
import { useMe } from "@/components/admin/auth-context";
import {
  BusyButton,
  nativeSelect,
  Notice,
  toLocalInput,
  fromLocalInput,
  useAction,
} from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { aiStatusQuery, brandsQuery, callApi, categoriesQuery } from "@/lib/admin";
import type { Analysis } from "@/lib/ai-schema";
import {
  ATTRIBUTE_LABEL,
  ATTRIBUTE_SUGGESTIONS,
  ATTRIBUTES_BY_SET,
  FIELD_LABEL,
} from "@/lib/attributes";
import {
  decimalToInput,
  formatPrice,
  formatSize,
  isValidBarcode,
  normalizeText,
  parseDecimal,
  priceToInput,
  STATUS_LABEL,
} from "@/lib/format";
import { db } from "@/lib/supabase";
import type { AiMetadata, Brand, Category, Product, ProductStatus, SizeUnit } from "@/lib/types";
import type { DescriptionFacts } from "@/routes/api/generate-product-description";
import { cn } from "@/lib/utils";

export const UNNAMED = "Produto sem nome";

export interface FormState {
  name: string;
  brand: string;
  category_id: string;
  subcategory_id: string;
  short_description: string;
  description: string;
  size_value: string;
  size_unit: SizeUnit;
  audience: string;
  features: string;
  benefits: string;
  usage_instructions: string;
  barcode: string;
  internal_code: string;
  keywords: string;
  attributes: Record<string, string>;
  price: string;
  promo_price: string;
  promo_ends_at: string;
  is_available: boolean;
  is_featured: boolean;
  is_new: boolean;
  review_fields: string[];
  ai_metadata: AiMetadata;
}

export function toForm(p: Product, brands: Brand[]): FormState {
  return {
    name: p.name === UNNAMED ? "" : p.name,
    brand: brands.find((b) => b.id === p.brand_id)?.name ?? p.ai_metadata.suggested_brand ?? "",
    category_id: p.category_id ?? "",
    subcategory_id: p.subcategory_id ?? "",
    short_description: p.short_description,
    description: p.description,
    size_value: decimalToInput(p.size_value),
    size_unit: p.size_unit ?? "ml",
    audience: p.audience ?? "",
    features: p.features.join("\n"),
    benefits: p.benefits.join("\n"),
    usage_instructions: p.usage_instructions,
    barcode: p.barcode ?? "",
    internal_code: p.internal_code,
    keywords: p.keywords.join(", "),
    attributes: p.attributes,
    price: priceToInput(p.price),
    promo_price: priceToInput(p.promo_price),
    promo_ends_at: toLocalInput(p.promo_ends_at),
    is_available: p.is_available,
    is_featured: p.is_featured,
    is_new: p.is_new,
    review_fields: p.review_fields,
    ai_metadata: p.ai_metadata,
  };
}

const split = (text: string, by: RegExp) => [
  ...new Set(
    text
      .split(by)
      .map((s) => s.trim())
      .filter(Boolean),
  ),
];

/** Erros que impedem salvar, em qualquer etapa. */
export function formErrors(f: FormState): string[] {
  const errors: string[] = [];
  if (f.size_value.trim() && parseDecimal(f.size_value) == null)
    errors.push("Volume ou peso inválido.");
  if (f.barcode.trim() && !/^\d{8,14}$/.test(f.barcode.trim()))
    errors.push("O código de barras deve ter de 8 a 14 números.");
  if (!f.internal_code.trim()) errors.push("Informe o código interno.");
  const price = parseDecimal(f.price);
  const promo = parseDecimal(f.promo_price);
  if (f.price.trim() && price == null) errors.push("Preço normal inválido.");
  if (f.promo_price.trim() && promo == null) errors.push("Preço promocional inválido.");
  if (promo != null && (price == null || promo >= price))
    errors.push("O preço promocional deve ser menor que o preço normal.");
  return errors;
}

/** O que falta para publicar. O banco aplica as mesmas exigências. */
export function publishBlockers(f: FormState, hasImage: boolean): string[] {
  const out = formErrors(f);
  if (!f.name.trim()) out.push("Informe o nome.");
  if (!f.category_id) out.push("Escolha a categoria.");
  if (parseDecimal(f.price) == null) out.push("Informe o preço.");
  if (!hasImage) out.push("Aceite ao menos uma imagem para o catálogo.");
  if (f.review_fields.length)
    out.push(
      `Confirme os campos pendentes: ${f.review_fields.map((k) => FIELD_LABEL[k] ?? k).join(", ")}.`,
    );
  return [...new Set(out)];
}

export async function saveProduct(
  id: string,
  f: FormState,
  status?: ProductStatus,
): Promise<Product> {
  const errors = formErrors(f);
  if (errors.length) throw new Error(errors[0]);
  const { data: brandId } = f.brand.trim()
    ? await db().rpc("ensure_brand", { p_name: f.brand }).throwOnError()
    : { data: null };
  const size = parseDecimal(f.size_value);
  const promo = parseDecimal(f.promo_price);
  const { data } = await db()
    .from("products")
    .update({
      name: f.name.trim() || UNNAMED,
      brand_id: brandId,
      category_id: f.category_id || null,
      subcategory_id: f.subcategory_id || null,
      short_description: f.short_description.trim(),
      description: f.description.trim(),
      size_value: size,
      size_unit: size == null ? null : f.size_unit,
      audience: f.audience.trim() || null,
      features: split(f.features, /\n/),
      benefits: split(f.benefits, /\n/),
      usage_instructions: f.usage_instructions.trim(),
      barcode: f.barcode.trim() || null,
      internal_code: f.internal_code.trim(),
      keywords: split(f.keywords, /[,\n]/),
      attributes: Object.fromEntries(Object.entries(f.attributes).filter(([, v]) => v.trim())),
      price: parseDecimal(f.price),
      promo_price: promo,
      promo_ends_at: promo == null ? null : fromLocalInput(f.promo_ends_at),
      is_available: f.is_available,
      is_featured: f.is_featured,
      is_new: f.is_new,
      review_fields: f.review_fields,
      ai_metadata: { ...f.ai_metadata, suggested_brand: null },
      ...(status ? { status } : {}),
    })
    .eq("id", id)
    .select("*")
    .throwOnError();
  if (!data?.length) throw new Error("Produto não encontrado ou sem permissão para alterar.");
  return data[0] as Product;
}

/** Grava a análise da IA. Nunca toca em preço e não apaga o que já estava preenchido. */
export async function applyAnalysis(
  product: Product,
  a: Analysis,
  brands: Brand[],
): Promise<Product> {
  const brand = a.brand
    ? brands.find((b) => normalizeText(b.name) === normalizeText(a.brand!))
    : undefined;
  const { data } = await db()
    .from("products")
    .update({
      name: a.name ?? product.name,
      ...(a.brand ? { brand_id: brand?.id ?? null } : {}),
      ...(a.category_id
        ? { category_id: a.category_id, subcategory_id: a.subcategory_id, attributes: a.attributes }
        : {}),
      short_description: a.short_description || product.short_description,
      description: a.description || product.description,
      ...(a.size_value != null ? { size_value: a.size_value, size_unit: a.size_unit } : {}),
      audience: a.audience ?? product.audience,
      features: a.features.length ? a.features : product.features,
      benefits: a.benefits.length ? a.benefits : product.benefits,
      usage_instructions: a.usage_instructions || product.usage_instructions,
      barcode: a.barcode ?? product.barcode,
      keywords: a.keywords.length ? a.keywords : product.keywords,
      ai_confidence: a.confidence,
      review_fields: a.review_fields,
      status: "pending_review",
      ai_metadata: {
        // Marca nova só é criada quando alguém revisa e salva.
        suggested_brand: brand ? null : a.brand,
        suggested_category: a.suggested_category,
        suggested_subcategory: a.suggested_subcategory,
        notes: a.notes,
        analyzed_at: new Date().toISOString(),
      } satisfies AiMetadata,
    })
    .eq("id", product.id)
    .select("*")
    .single()
    .throwOnError();
  return data as Product;
}

export type SetForm = (patch: Partial<FormState>, reviewed?: string) => void;

export function useProductForm(product: Product, brands: Brand[]) {
  const [form, setState] = useState(() => toForm(product, brands));
  const [dirty, setDirty] = useState(false);
  /** Editar um campo pendente equivale a confirmá-lo. */
  const set: SetForm = (patch, reviewed) => {
    setDirty(true);
    setState((f) => ({
      ...f,
      ...patch,
      review_fields: (patch.review_fields ?? f.review_fields).filter((k) => k !== reviewed),
    }));
  };
  const reset = (next: Product, nextBrands = brands) => {
    setState(toForm(next, nextBrands));
    setDirty(false);
  };
  return { form, set, reset, dirty, setDirty };
}

function Field({
  label,
  field,
  form,
  set,
  children,
  hint,
  className,
}: {
  label: string;
  field?: string;
  form: FormState;
  set: SetForm;
  children: (id: string) => ReactNode;
  hint?: ReactNode;
  className?: string;
}) {
  const id = useId();
  const pending = !!field && form.review_fields.includes(field);
  return (
    <div
      className={cn(
        "space-y-2",
        pending && "border-l-2 border-gold bg-secondary/60 py-3 pl-3 pr-2",
        className,
      )}
    >
      <div className="flex min-h-5 items-center justify-between gap-2">
        <label htmlFor={id} className="text-sm font-medium">
          {label}
        </label>
        {pending && (
          <button
            type="button"
            onClick={() => set({}, field)}
            aria-label={`Confirmar ${label}`}
            className="-my-1 inline-flex h-8 items-center gap-1.5 bg-ink px-3 text-xs font-medium text-ivory hover:bg-ink/85"
          >
            <Check className="size-3.5" /> Confirmar
          </button>
        )}
      </div>
      {children(id)}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

interface Duplicate {
  id: string;
  name: string;
  internal_code: string;
  status: ProductStatus;
  reason: string;
}

function DuplicateNotice({
  productId,
  form,
  brands,
}: {
  productId: string;
  form: FormState;
  brands: Brand[];
}) {
  const brandId =
    brands.find((b) => normalizeText(b.name) === normalizeText(form.brand))?.id ?? null;
  const barcode = /^\d{8,14}$/.test(form.barcode.trim()) ? form.barcode.trim() : "";
  const key = useDeferredValue(
    JSON.stringify([
      form.name.trim(),
      brandId,
      parseDecimal(form.size_value),
      form.size_unit,
      barcode,
    ]),
  );
  const { data } = useQuery<Duplicate[]>({
    queryKey: ["duplicates", productId, key],
    enabled: form.name.trim().length >= 4 || !!barcode,
    placeholderData: (prev) => prev,
    queryFn: async ({ signal }) => {
      // Espera a digitação parar antes de consultar.
      await new Promise((r) => setTimeout(r, 400));
      if (signal.aborted) return [];
      const [name, brand, size, unit, code] = JSON.parse(key) as [
        string,
        string | null,
        number | null,
        string,
        string,
      ];
      const { data: rows } = await db()
        .rpc("find_duplicate_products", {
          p_name: name,
          p_brand_id: brand,
          p_size_value: size,
          p_size_unit: unit,
          p_barcode: code,
          p_exclude: productId,
        })
        .throwOnError();
      return rows as Duplicate[];
    },
  });
  if (!data?.length) return null;
  return (
    <Notice title="Este produto pode já estar cadastrado">
      <ul className="mt-1 space-y-1">
        {data.map((d) => (
          <li key={d.id}>
            <Link
              to="/admin/produtos/$id"
              params={{ id: d.id }}
              target="_blank"
              className="underline underline-offset-4"
            >
              {d.name}
            </Link>{" "}
            ({d.internal_code}, {STATUS_LABEL[d.status].toLowerCase()}). {d.reason}.
          </li>
        ))}
      </ul>
    </Notice>
  );
}

function SuggestedCategory({
  form,
  set,
  categories,
}: {
  form: FormState;
  set: SetForm;
  categories: Category[];
}) {
  const { can } = useMe();
  const meta = form.ai_metadata;
  const isRoot = !form.category_id && !!meta.suggested_category;
  const name = isRoot
    ? meta.suggested_category
    : form.category_id && !form.subcategory_id
      ? meta.suggested_subcategory
      : null;
  const parentId = isRoot ? null : form.category_id;
  const existing = categories.find(
    (c) => c.parent_id === parentId && normalizeText(c.name) === normalizeText(name ?? ""),
  );
  const pick = (id: string) =>
    isRoot
      ? set(
          {
            category_id: id,
            subcategory_id: "",
            ai_metadata: { ...meta, suggested_category: null },
          },
          "category",
        )
      : set(
          { subcategory_id: id, ai_metadata: { ...meta, suggested_subcategory: null } },
          "category",
        );
  const create = useAction(
    async () => {
      const { data } = await db()
        .from("categories")
        .insert({ name, parent_id: parentId, sort_order: 99 })
        .select("id")
        .single()
        .throwOnError();
      return (data as { id: string }).id;
    },
    { success: "Categoria criada.", keys: ["categories"], onSuccess: pick },
  );
  if (!name) return null;
  return (
    <Notice
      title={`A IA sugere ${isRoot ? "a categoria" : "a subcategoria"} “${name}”`}
      action={
        existing ? (
          <Button size="sm" onClick={() => pick(existing.id)}>
            Usar
          </Button>
        ) : can("catalog") ? (
          <BusyButton size="sm" busy={create.isPending} onClick={() => create.mutate()}>
            Criar e usar
          </BusyButton>
        ) : undefined
      }
    >
      {existing
        ? "Ela já existe no catálogo."
        : can("catalog")
          ? "Ela ainda não existe. Confirme para criá-la."
          : "Ela ainda não existe. Peça a um administrador para criá-la ou escolha outra."}
    </Notice>
  );
}

export function InfoFields({
  productId,
  form,
  set,
}: {
  productId: string;
  form: FormState;
  set: SetForm;
}) {
  const { data: categories = [] } = useQuery(categoriesQuery);
  const { data: brands = [] } = useQuery(brandsQuery);
  const status = useQuery(aiStatusQuery);
  const listId = useId();
  const roots = categories.filter((c) => !c.parent_id);
  const subs = categories.filter((c) => c.parent_id && c.parent_id === form.category_id);
  const category = roots.find((c) => c.id === form.category_id);
  const keys = ATTRIBUTES_BY_SET[category?.attribute_set ?? "generic"];
  const bind = <K extends keyof FormState>(key: K, field?: string) => ({
    value: form[key] as string,
    onChange: (e: { target: { value: string } }) =>
      set({ [key]: e.target.value } as Partial<FormState>, field),
  });
  const barcodeHint = useMemo(() => {
    const code = form.barcode.trim();
    return code && !isValidBarcode(code)
      ? "O dígito verificador não confere. Compare com a embalagem."
      : undefined;
  }, [form.barcode]);

  const describe = useAction(
    () => {
      const facts: DescriptionFacts = {
        nome: form.name.trim(),
        marca: form.brand.trim() || null,
        categoria: category?.name ?? null,
        volume: formatSize(parseDecimal(form.size_value), form.size_unit),
        publico: form.audience.trim() || null,
        caracteristicas: split(form.features, /\n/),
        beneficios: split(form.benefits, /\n/),
        modo_de_uso: form.usage_instructions,
        detalhes: Object.fromEntries(
          keys.flatMap((k) =>
            form.attributes[k]?.trim() ? [[ATTRIBUTE_LABEL[k], form.attributes[k]!.trim()]] : [],
          ),
        ),
      };
      return callApi<{ short_description: string; description: string }>(
        "generate-product-description",
        { productId, facts },
      );
    },
    {
      success: "Textos gerados. Revise antes de publicar.",
      onSuccess: (texts) => set(texts),
    },
  );

  return (
    <div className="space-y-6">
      {form.review_fields.length > 0 && (
        <Notice
          title={
            form.review_fields.length === 1
              ? "1 campo precisa de confirmação"
              : `${form.review_fields.length} campos precisam de confirmação`
          }
        >
          A IA não leu estas informações na embalagem ou ficou em dúvida. Corrija ou confirme cada
          campo destacado.
          {form.ai_metadata.notes && (
            <span className="mt-1 block">Observação da IA: {form.ai_metadata.notes}</span>
          )}
        </Notice>
      )}
      <DuplicateNotice productId={productId} form={form} brands={brands} />
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Nome comercial" field="name" form={form} set={set} className="sm:col-span-2">
          {(id) => <Input id={id} maxLength={200} {...bind("name", "name")} />}
        </Field>
        <Field
          label="Marca"
          field="brand"
          form={form}
          set={set}
          hint={
            form.brand.trim() &&
            !brands.some((b) => normalizeText(b.name) === normalizeText(form.brand))
              ? "Marca nova: será criada ao salvar."
              : undefined
          }
        >
          {(id) => (
            <>
              <Input
                id={id}
                list={listId}
                maxLength={80}
                autoComplete="off"
                {...bind("brand", "brand")}
              />
              <datalist id={listId}>
                {brands.map((b) => (
                  <option key={b.id} value={b.name} />
                ))}
              </datalist>
            </>
          )}
        </Field>
        <Field label="Volume ou peso" field="size" form={form} set={set}>
          {(id) => (
            <div className="flex gap-2">
              <Input
                id={id}
                inputMode="decimal"
                placeholder="100"
                {...bind("size_value", "size")}
              />
              <select
                aria-label="Unidade de medida"
                className={cn(nativeSelect, "w-24")}
                {...bind("size_unit", "size")}
              >
                {["ml", "L", "g", "kg", "mg", "un"].map((u) => (
                  <option key={u}>{u}</option>
                ))}
              </select>
            </div>
          )}
        </Field>
        <Field label="Categoria" field="category" form={form} set={set}>
          {(id) => (
            <select
              id={id}
              className={nativeSelect}
              value={form.category_id}
              onChange={(e) => set({ category_id: e.target.value, subcategory_id: "" }, "category")}
            >
              <option value="">Selecione</option>
              {roots.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field label="Subcategoria" form={form} set={set}>
          {(id) => (
            <select
              id={id}
              className={nativeSelect}
              disabled={!subs.length}
              {...bind("subcategory_id")}
            >
              <option value="">{subs.length ? "Selecione" : "Nenhuma disponível"}</option>
              {subs.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          )}
        </Field>
      </div>
      <SuggestedCategory form={form} set={set} categories={categories} />

      {category && (
        <fieldset className="border-t pt-5">
          <legend className="sr-only">Informações específicas de {category.name}</legend>
          <div className="grid gap-5 sm:grid-cols-2">
            {keys.map((key) => (
              <Field key={key} label={ATTRIBUTE_LABEL[key]} field={key} form={form} set={set}>
                {(id) => (
                  <>
                    <Input
                      id={id}
                      maxLength={300}
                      list={ATTRIBUTE_SUGGESTIONS[key] ? `${id}-lista` : undefined}
                      value={form.attributes[key] ?? ""}
                      onChange={(e) =>
                        set({ attributes: { ...form.attributes, [key]: e.target.value } }, key)
                      }
                    />
                    {ATTRIBUTE_SUGGESTIONS[key] && (
                      <datalist id={`${id}-lista`}>
                        {ATTRIBUTE_SUGGESTIONS[key].map((s) => (
                          <option key={s} value={s} />
                        ))}
                      </datalist>
                    )}
                  </>
                )}
              </Field>
            ))}
          </div>
        </fieldset>
      )}

      <div className="grid gap-5 border-t pt-5 sm:grid-cols-2">
        <Field label="Características" field="features" form={form} set={set} hint="Uma por linha.">
          {(id) => <Textarea id={id} rows={4} {...bind("features", "features")} />}
        </Field>
        <Field
          label="Benefícios"
          field="benefits"
          form={form}
          set={set}
          hint="Uma por linha. Use só o que a embalagem ou o fabricante afirma."
        >
          {(id) => <Textarea id={id} rows={4} {...bind("benefits", "benefits")} />}
        </Field>
        <Field
          label="Modo de uso"
          field="usage_instructions"
          form={form}
          set={set}
          className="sm:col-span-2"
        >
          {(id) => (
            <Textarea id={id} rows={2} {...bind("usage_instructions", "usage_instructions")} />
          )}
        </Field>
      </div>

      <div className="space-y-5 border-t pt-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-display text-lg">Textos do catálogo</h3>
          <BusyButton
            type="button"
            size="sm"
            variant="outline"
            className="h-9"
            busy={describe.isPending}
            disabled={!form.name.trim() || status.data?.analysis === false}
            onClick={() => describe.mutate()}
          >
            {!describe.isPending && <Sparkles />} Gerar textos com IA
          </BusyButton>
        </div>
        <Field label="Descrição resumida" field="short_description" form={form} set={set}>
          {(id) => (
            <Textarea
              id={id}
              rows={2}
              maxLength={300}
              {...bind("short_description", "short_description")}
            />
          )}
        </Field>
        <Field label="Descrição detalhada" field="description" form={form} set={set}>
          {(id) => (
            <Textarea id={id} rows={5} maxLength={4000} {...bind("description", "description")} />
          )}
        </Field>
      </div>

      <div className="grid gap-5 border-t pt-5 sm:grid-cols-2">
        <Field label="Público-alvo" field="audience" form={form} set={set}>
          {(id) => <Input id={id} maxLength={120} {...bind("audience", "audience")} />}
        </Field>
        <Field
          label="Palavras-chave"
          form={form}
          set={set}
          hint="Separadas por vírgula. Ajudam na busca do catálogo."
        >
          {(id) => <Input id={id} {...bind("keywords")} />}
        </Field>
        <Field
          label="Código de barras (opcional)"
          field="barcode"
          form={form}
          set={set}
          hint={barcodeHint}
        >
          {(id) => (
            <Input id={id} inputMode="numeric" maxLength={14} {...bind("barcode", "barcode")} />
          )}
        </Field>
        <Field label="Código interno" form={form} set={set}>
          {(id) => <Input id={id} maxLength={40} {...bind("internal_code")} />}
        </Field>
      </div>
    </div>
  );
}

export function PriceFields({ form, set }: { form: FormState; set: SetForm }) {
  const price = parseDecimal(form.price);
  const promo = parseDecimal(form.promo_price);
  const off = price && promo && promo < price ? Math.round((1 - promo / price) * 100) : null;
  return (
    <div className="space-y-5">
      <Field
        label="Preço normal (R$)"
        form={form}
        set={set}
        hint={price ? formatPrice(price) : "O preço é sempre informado por você."}
      >
        {(id) => (
          <Input
            id={id}
            inputMode="decimal"
            placeholder="0,00"
            className="h-12 text-lg! tabular-nums"
            value={form.price}
            onChange={(e) => set({ price: e.target.value })}
          />
        )}
      </Field>
      <Field
        label="Preço promocional (opcional)"
        form={form}
        set={set}
        hint={off ? `${formatPrice(promo!)}, ${off}% de desconto` : undefined}
      >
        {(id) => (
          <Input
            id={id}
            inputMode="decimal"
            placeholder="0,00"
            className="tabular-nums"
            value={form.promo_price}
            onChange={(e) => set({ promo_price: e.target.value })}
          />
        )}
      </Field>
      {form.promo_price.trim() && (
        <Field
          label="Promoção válida até"
          form={form}
          set={set}
          hint="Sem data, a promoção vale até você removê-la."
        >
          {(id) => (
            <Input
              id={id}
              type="datetime-local"
              value={form.promo_ends_at}
              onChange={(e) => set({ promo_ends_at: e.target.value })}
            />
          )}
        </Field>
      )}
    </div>
  );
}

export function FlagFields({ form, set }: { form: FormState; set: SetForm }) {
  return (
    <div className="divide-y">
      {(
        [
          ["is_available", "Disponível", "Desative quando o item estiver em falta."],
          ["is_featured", "Produto em destaque", "Aparece na página inicial."],
          ["is_new", "Lançamento", "Aparece na seção de lançamentos."],
        ] as const
      ).map(([key, label, hint]) => (
        <label key={key} className="flex cursor-pointer items-center justify-between gap-4 py-3">
          <span>
            <span className="block text-sm font-medium">{label}</span>
            <span className="text-xs text-muted-foreground">{hint}</span>
          </span>
          <Switch checked={form[key]} onCheckedChange={(checked) => set({ [key]: checked })} />
        </label>
      ))}
    </div>
  );
}
