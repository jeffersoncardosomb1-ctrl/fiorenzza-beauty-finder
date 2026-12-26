import { describe, expect, it } from "vitest";
import { rawAnalysisSchema, resolveAnalysis, type CategoryOption } from "@/lib/ai-schema";
import { ATTRIBUTE_KEYS } from "@/lib/attributes";
import { parseFilters } from "@/lib/catalog";
import {
  instagramHandle,
  isValidBarcode,
  parseDecimal,
  searchTerms,
  whatsappLink,
  whatsappNumber,
} from "@/lib/format";
import { contentBox, maskToAlpha } from "@/lib/images";
import type { StoreSettings } from "@/lib/types";

const categories: CategoryOption[] = [
  { id: "p", parent_id: null, slug: "perfumes", name: "Perfumes", attribute_set: "perfume" },
  {
    id: "m",
    parent_id: "p",
    slug: "perfumes-masculinos",
    name: "Masculinos",
    attribute_set: "perfume",
  },
  { id: "s", parent_id: null, slug: "skincare", name: "Skincare", attribute_set: "skincare" },
];

const response = {
  identified: true,
  name: "Perfume X",
  brand: "Marca",
  category_slug: "perfumes",
  subcategory_slug: "perfumes-masculinos",
  suggested_category: null,
  suggested_subcategory: null,
  short_description: "Curta",
  description: "Longa",
  size_value: 100,
  size_unit: "ml",
  audience: null,
  features: [],
  benefits: [],
  usage_instructions: null,
  barcode: "4006381333931",
  keywords: ["perfume"],
  attributes: {
    ...Object.fromEntries(ATTRIBUTE_KEYS.map((k) => [k, null])),
    top_notes: "Canela",
    shade: "Vermelho",
  },
  confidence: 0.95,
  read_from_label: ["name", "brand", "size", "barcode"],
  uncertain_fields: [],
  notes: null,
};
const resolve = (patch: object) =>
  resolveAnalysis(rawAnalysisSchema.parse({ ...response, ...patch }), categories);

describe("análise da IA", () => {
  it("deixa pendente todo fato que não foi lido na embalagem", () => {
    expect(resolve({}).review_fields).toEqual(["top_notes"]);
  });
  it("descarta atributos que não pertencem à categoria", () => {
    expect(resolve({}).attributes).toEqual({ top_notes: "Canela" });
  });
  it("pede confirmação de nome, marca e categoria quando a confiança é baixa", () => {
    expect(resolve({ confidence: 0.4 }).review_fields).toEqual(
      expect.arrayContaining(["name", "brand", "category"]),
    );
  });
  it("ignora categorias inexistentes e corrige a principal pela subcategoria", () => {
    expect(resolve({ category_slug: "inventada", subcategory_slug: null }).category_id).toBeNull();
    expect(resolve({ category_slug: "skincare" }).category_id).toBe("p");
  });
  it("rejeita código de barras com dígito verificador errado", () => {
    expect(resolve({ barcode: "4006381333930" }).barcode).toBeNull();
  });
  it("reprova respostas fora do contrato", () => {
    expect(rawAnalysisSchema.safeParse({ ...response, confidence: 3 }).success).toBe(false);
    expect(rawAnalysisSchema.safeParse({ name: "X" }).success).toBe(false);
  });
});

describe("formatos brasileiros", () => {
  it.each([
    ["1.299,90", 1299.9],
    ["1299,9", 1299.9],
    ["1299.90", 1299.9],
    ["1.299", 1299],
    ["R$ 59,90", 59.9],
    ["", null],
    ["0", null],
    ["abc", null],
  ])("lê o preço %s", (input, expected) => expect(parseDecimal(input)).toBe(expected));

  it("normaliza a busca", () => {
    expect(searchTerms("Batons e Séruns 125 ML")).toEqual(["bato", "seru", "125ml"]);
    expect(searchTerms("pincéis loções flores")).toEqual(["pinc", "loc", "flor"]);
    expect(searchTerms("Óleo%_, para (cabelo)")).toEqual(["oleo", "cabelo"]);
  });
  it("valida WhatsApp, Instagram e EAN", () => {
    expect(whatsappNumber("(11) 98765-4321")).toBe("5511987654321");
    expect(whatsappNumber("98765")).toBeNull();
    expect(instagramHandle("https://www.instagram.com/fiorenzza.beauty/?hl=pt")).toBe(
      "fiorenzza.beauty",
    );
    expect(instagramHandle("javascript:alert(1)")).toBeNull();
    expect(isValidBarcode("4006381333931")).toBe(true);
  });
  it("monta a mensagem com o nome e o link do produto", () => {
    const settings = {
      whatsapp: "11987654321",
      whatsapp_message: "Sobre [nome].\n[link do produto]",
    } as StoreSettings;
    const url = new URL(whatsappLink(settings, { name: "A & B", url: "https://x.com/p" })!);
    expect(url.searchParams.get("text")).toBe("Sobre A & B.\nhttps://x.com/p");
  });
  it("sempre identifica o produto na mensagem, com o tamanho", () => {
    const text = (whatsapp_message: string, name: string) =>
      new URL(
        whatsappLink({ whatsapp: "11987654321", whatsapp_message } as StoreSettings, {
          name,
          size: "100 ml",
          url: "https://x.com/p",
        })!,
      ).searchParams.get("text");
    expect(text("Quero [nome]: [link do produto]", "Água")).toBe(
      "Quero Água (100 ml): https://x.com/p",
    );
    expect(text("Olá!", "Água 100ml")).toBe("Olá!\nÁgua 100ml\nhttps://x.com/p");
    expect(text("", "Água")).toBe("Água (100 ml)\nhttps://x.com/p");
  });
});

describe("filtros da URL", () => {
  it("descarta valores inválidos", () => {
    expect(parseFilters({ min: "-5", max: "abc", ordem: "x", pagina: "1", q: " " })).toEqual({});
    expect(parseFilters({ min: "10", ordem: "a-z", oferta: "true", pagina: 3 })).toEqual({
      min: 10,
      ordem: "a-z",
      oferta: true,
      pagina: 3,
    });
  });
});

describe("recorte da foto", () => {
  const paint = (size: number, white: (x: number, y: number) => boolean) => {
    const data = new Uint8ClampedArray(size * size * 4);
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const v = white(x, y) ? 255 : 0;
        data.set([v, v, v, 255], (y * size + x) * 4);
      }
    return data;
  };
  it("converte a silhueta em opacidade", () => {
    const alpha = maskToAlpha(
      paint(40, (x, y) => x > 9 && x < 30 && y > 9 && y < 30),
      40,
      40,
    );
    expect(alpha[0]).toBe(0);
    expect(alpha[20 * 40 + 20]).toBe(255);
  });
  it("recusa máscaras vazias, cheias ou invertidas", () => {
    expect(() =>
      maskToAlpha(
        paint(40, () => false),
        40,
        40,
      ),
    ).toThrow();
    expect(() =>
      maskToAlpha(
        paint(40, () => true),
        40,
        40,
      ),
    ).toThrow();
    expect(() =>
      maskToAlpha(
        paint(40, (x, y) => x < 10 || y < 10 || x > 29 || y > 29),
        40,
        40,
      ),
    ).toThrow();
  });
  it("encontra o produto e ignora poeira", () => {
    const data = new Uint8ClampedArray(100 * 100 * 4);
    for (let y = 20; y < 80; y++) for (let x = 30; x < 60; x++) data[(y * 100 + x) * 4 + 3] = 255;
    data[(2 * 100 + 2) * 4 + 3] = 255;
    expect(contentBox(data, 100, 100)).toEqual({ x: 30, y: 20, width: 30, height: 60 });
  });
});
