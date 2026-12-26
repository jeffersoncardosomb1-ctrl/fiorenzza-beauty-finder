import { z } from "zod";
import { ATTRIBUTE_KEYS } from "./attributes";
import { isValidBarcode } from "./format";
import type { AttributeSet, SizeUnit } from "./types";
import { ATTRIBUTES_BY_SET } from "./attributes";

export const SIZE_UNITS = ["ml", "L", "g", "kg", "mg", "un"] as const satisfies SizeUnit[];

const text = (max: number) =>
  z
    .string()
    .nullable()
    .transform((v) => v?.trim().slice(0, max) || null);
const list = z
  .array(z.string())
  .transform((items) =>
    [...new Set(items.map((i) => i.trim().slice(0, 200)).filter(Boolean))].slice(0, 20),
  );

/** Campos factuais: precisam ter sido lidos na embalagem ou confirmados por uma pessoa. */
export const FACT_FIELDS = [
  "name",
  "brand",
  "size",
  "audience",
  "features",
  "benefits",
  "usage_instructions",
  "barcode",
  ...ATTRIBUTE_KEYS,
] as const;
const REVIEWABLE = [...FACT_FIELDS, "category", "short_description", "description"] as const;

/** Resposta bruta do modelo. Qualquer desvio reprova a análise inteira. */
export const rawAnalysisSchema = z.object({
  identified: z.boolean(),
  name: text(200),
  brand: text(80),
  category_slug: text(120),
  subcategory_slug: text(120),
  suggested_category: text(80),
  suggested_subcategory: text(80),
  short_description: text(300),
  description: text(4000),
  size_value: z.number().nullable(),
  size_unit: z.enum(SIZE_UNITS).nullable(),
  audience: text(120),
  features: list,
  benefits: list,
  usage_instructions: text(2000),
  barcode: text(20),
  keywords: list,
  attributes: z.object(
    Object.fromEntries(ATTRIBUTE_KEYS.map((k) => [k, text(300)])) as Record<
      (typeof ATTRIBUTE_KEYS)[number],
      ReturnType<typeof text>
    >,
  ),
  confidence: z.number().min(0).max(1),
  read_from_label: z.array(z.enum(FACT_FIELDS)),
  uncertain_fields: z.array(z.enum(REVIEWABLE)),
  notes: text(500),
});
export type RawAnalysis = z.output<typeof rawAnalysisSchema>;

const nullable = (type: string) => ({ type: [type, "null"] });
const strings = { type: "array", items: { type: "string" } };
const object = (properties: Record<string, unknown>) => ({
  type: "object",
  additionalProperties: false,
  required: Object.keys(properties),
  properties,
});

/** Mesmo contrato em JSON Schema, enviado ao modelo. */
export const analysisJsonSchema = object({
  identified: { type: "boolean" },
  name: nullable("string"),
  brand: nullable("string"),
  category_slug: nullable("string"),
  subcategory_slug: nullable("string"),
  suggested_category: nullable("string"),
  suggested_subcategory: nullable("string"),
  short_description: nullable("string"),
  description: nullable("string"),
  size_value: nullable("number"),
  size_unit: { type: ["string", "null"], enum: [...SIZE_UNITS, null] },
  audience: nullable("string"),
  features: strings,
  benefits: strings,
  usage_instructions: nullable("string"),
  barcode: nullable("string"),
  keywords: strings,
  attributes: object(Object.fromEntries(ATTRIBUTE_KEYS.map((k) => [k, nullable("string")]))),
  confidence: { type: "number" },
  read_from_label: { type: "array", items: { type: "string", enum: [...FACT_FIELDS] } },
  uncertain_fields: { type: "array", items: { type: "string", enum: [...REVIEWABLE] } },
  notes: nullable("string"),
});

export interface CategoryOption {
  id: string;
  parent_id: string | null;
  slug: string;
  name: string;
  attribute_set: AttributeSet;
}

export interface Analysis {
  name: string | null;
  brand: string | null;
  category_id: string | null;
  subcategory_id: string | null;
  suggested_category: string | null;
  suggested_subcategory: string | null;
  short_description: string;
  description: string;
  size_value: number | null;
  size_unit: SizeUnit | null;
  audience: string | null;
  features: string[];
  benefits: string[];
  usage_instructions: string;
  barcode: string | null;
  keywords: string[];
  attributes: Record<string, string>;
  confidence: number;
  review_fields: string[];
  notes: string | null;
}

const LOW_CONFIDENCE = 0.7;

/**
 * Transforma a resposta do modelo em dados do cadastro. A pendência não depende só da autocrítica
 * do modelo: todo fato que ele não declarou ter lido na embalagem exige confirmação humana.
 */
export function resolveAnalysis(raw: RawAnalysis, categories: CategoryOption[]): Analysis {
  const root = categories.find((c) => c.slug === raw.category_slug && !c.parent_id);
  const sub = categories.find((c) => c.slug === raw.subcategory_slug && c.parent_id);
  // Uma subcategoria válida define a categoria, mesmo que o modelo erre a principal.
  const category = sub ? categories.find((c) => c.id === sub.parent_id) : root;

  const allowed = ATTRIBUTES_BY_SET[category?.attribute_set ?? "generic"];
  const attributes: Record<string, string> = {};
  for (const key of allowed) {
    const value = raw.attributes[key];
    if (value) attributes[key] = value;
  }

  const hasSize = raw.size_value != null && raw.size_value > 0 && raw.size_unit != null;
  const digits = raw.barcode?.replace(/\D/g, "") ?? "";
  const barcode = isValidBarcode(digits) ? digits : null;

  const filled: Record<string, boolean> = {
    name: !!raw.name,
    brand: !!raw.brand,
    size: hasSize,
    audience: !!raw.audience,
    features: raw.features.length > 0,
    benefits: raw.benefits.length > 0,
    usage_instructions: !!raw.usage_instructions,
    barcode: !!barcode,
    category: !!category,
    short_description: !!raw.short_description,
    description: !!raw.description,
    ...Object.fromEntries(Object.keys(attributes).map((k) => [k, true])),
  };
  const review = new Set<string>(raw.uncertain_fields);
  for (const field of FACT_FIELDS) if (!raw.read_from_label.includes(field)) review.add(field);
  if (raw.confidence < LOW_CONFIDENCE) for (const f of ["name", "brand", "category"]) review.add(f);

  return {
    name: raw.name,
    brand: raw.brand,
    category_id: category?.id ?? null,
    subcategory_id: sub?.id ?? null,
    suggested_category: category ? null : raw.suggested_category,
    suggested_subcategory: sub ? null : raw.suggested_subcategory,
    short_description: raw.short_description ?? "",
    description: raw.description ?? "",
    size_value: hasSize ? Math.round(raw.size_value! * 100) / 100 : null,
    size_unit: hasSize ? raw.size_unit : null,
    audience: raw.audience,
    features: raw.features,
    benefits: raw.benefits,
    usage_instructions: raw.usage_instructions ?? "",
    barcode,
    keywords: raw.keywords,
    attributes,
    confidence: raw.confidence,
    review_fields: [...review].filter((field) => filled[field]),
    notes: raw.notes,
  };
}

export const descriptionSchema = z.object({
  short_description: z.string().trim().min(1).max(400),
  description: z.string().trim().min(1).max(4000),
});
export const descriptionJsonSchema = object({
  short_description: { type: "string" },
  description: { type: "string" },
});
