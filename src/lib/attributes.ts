import type { AttributeSet } from "./types";

export const ATTRIBUTE_SET_LABEL: Record<AttributeSet, string> = {
  perfume: "Perfume",
  makeup: "Maquiagem",
  skincare: "Skincare",
  hair: "Capilar",
  body: "Corporal",
  generic: "Sem campos específicos",
};

export const ATTRIBUTE_LABEL = {
  olfactory_family: "Família olfativa",
  concentration: "Concentração",
  top_notes: "Notas de saída",
  heart_notes: "Notas de coração",
  base_notes: "Notas de fundo",
  gender: "Classificação",
  makeup_type: "Tipo de maquiagem",
  shade: "Cor e tonalidade",
  finish: "Acabamento",
  product_type: "Tipo de produto",
  purpose: "Finalidade",
  skin_type: "Tipo de pele",
  hair_type: "Tipo de cabelo",
} as const;

export type AttributeKey = keyof typeof ATTRIBUTE_LABEL;
export const ATTRIBUTE_KEYS = Object.keys(ATTRIBUTE_LABEL) as AttributeKey[];

export const ATTRIBUTES_BY_SET: Record<AttributeSet, AttributeKey[]> = {
  perfume: [
    "gender",
    "concentration",
    "olfactory_family",
    "top_notes",
    "heart_notes",
    "base_notes",
  ],
  makeup: ["makeup_type", "shade", "finish"],
  skincare: ["product_type", "purpose", "skin_type"],
  hair: ["product_type", "purpose", "hair_type"],
  body: ["product_type", "purpose", "skin_type"],
  generic: ["product_type", "purpose"],
};

export const ATTRIBUTE_SUGGESTIONS: Partial<Record<AttributeKey, string[]>> = {
  gender: ["Masculino", "Feminino", "Unissex"],
  concentration: [
    "Body splash",
    "Eau de Cologne (EDC)",
    "Eau de Toilette (EDT)",
    "Eau de Parfum (EDP)",
    "Parfum",
  ],
  finish: ["Matte", "Acetinado", "Cremoso", "Cintilante", "Gloss", "Natural"],
};

/** Rótulos dos campos que podem ficar pendentes de revisão. */
export const FIELD_LABEL: Record<string, string> = {
  name: "Nome",
  brand: "Marca",
  category: "Categoria",
  size: "Volume ou peso",
  audience: "Público-alvo",
  features: "Características",
  benefits: "Benefícios",
  usage_instructions: "Modo de uso",
  barcode: "Código de barras",
  short_description: "Descrição resumida",
  description: "Descrição detalhada",
  ...ATTRIBUTE_LABEL,
};
