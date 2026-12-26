import type { ProductStatus, SizeUnit, StoreSettings } from "./types";

const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
export const formatPrice = (value: number) => brl.format(value);

export function formatSize(value: number | null, unit: SizeUnit | null) {
  if (value == null || !unit) return null;
  return `${value.toLocaleString("pt-BR")} ${unit}`;
}

export const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });

export const formatDateTime = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "America/Sao_Paulo",
  });

/** Aceita "1.299,90", "1299,90" e "1299.90". Devolve null se não for um valor positivo. */
export function parseDecimal(input: string): number | null {
  const raw = input.replace(/[^\d.,]/g, "");
  if (!raw) return null;
  const normalized = raw.includes(",")
    ? raw.replace(/\./g, "").replace(",", ".")
    : /^\d{1,3}(\.\d{3})+$/.test(raw)
      ? raw.replace(/\./g, "")
      : raw;
  const value = Number(normalized);
  return Number.isFinite(value) && value > 0 ? Math.round(value * 100) / 100 : null;
}

export const decimalToInput = (value: number | null) =>
  value == null
    ? ""
    : value.toLocaleString("pt-BR", {
        minimumFractionDigits: Number.isInteger(value) ? 0 : 2,
        useGrouping: false,
      });

export const priceToInput = (value: number | null) =>
  value == null ? "" : value.toFixed(2).replace(".", ",");

/** Mesma normalização de public.normalize_text no banco. */
export const normalizeText = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

const STOP_WORDS = new Set(
  "a as o os e de da do das dos para pra com sem em um uma por".split(" "),
);

/** Termos de busca: sem acentos, preposições ou plural, e com "125 ml" unido. */
export function searchTerms(query: string): string[] {
  return (
    normalizeText(query)
      .replace(/(\d) (ml|l|g|kg|mg|un)\b/g, "$1$2")
      .split(" ")
      .filter((word) => word && !STOP_WORDS.has(word))
      // Corta o plural até o radical comum: batons/batom, loções/loção, pincéis/pincel.
      .map((word) => (word.length > 4 ? word.replace(/([aeiou]is|[ao]es|ns|es|s)$/, "") : word))
      .slice(0, 8)
  );
}

export const STATUS_LABEL: Record<ProductStatus, string> = {
  draft: "Rascunho",
  pending_review: "Pendente de revisão",
  published: "Publicado",
  archived: "Arquivado",
};

/** Número brasileiro no formato do wa.me. Devolve null quando está incompleto. */
export function whatsappNumber(raw: string | null) {
  const digits = (raw ?? "").replace(/\D/g, "").replace(/^0+/, "");
  if (digits.length === 10 || digits.length === 11) return `55${digits}`;
  return digits.length >= 12 && digits.length <= 15 ? digits : null;
}

type MessageProduct = { name: string; size?: string | null; url: string };

/** A loja precisa saber de qual item se trata, mesmo que o texto configurado não tenha os marcadores. */
function productMessage(template: string, { name, size, url }: MessageProduct) {
  const compact = (value: string) => value.toLowerCase().replace(/\s/g, "");
  const label = size && !compact(name).includes(compact(size)) ? `${name} (${size})` : name;
  const missing = [
    ...(template.includes("[nome]") ? [] : [label]),
    ...(template.includes("[link do produto]") ? [] : [url]),
  ];
  const text = template
    .replaceAll("[nome]", () => label)
    .replaceAll("[link do produto]", () => url);
  return [text.trim(), ...missing].filter(Boolean).join("\n");
}

export function whatsappLink(settings: StoreSettings, product?: MessageProduct): string | null {
  const number = whatsappNumber(settings.whatsapp);
  if (!number) return null;
  const text = product
    ? productMessage(settings.whatsapp_message, product)
    : `Olá, ${settings.store_name}! Vim pelo catálogo digital.`;
  return `https://wa.me/${number}?text=${encodeURIComponent(text)}`;
}

export function instagramHandle(raw: string | null) {
  const handle = (raw ?? "")
    .trim()
    .replace(/^https?:\/\/(www\.)?instagram\.com\//i, "")
    .replace(/^@/, "")
    .replace(/[/?].*$/, "");
  return /^[\w.]{1,30}$/.test(handle) ? handle : null;
}

export const isHexColor = (value: unknown): value is string =>
  typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);

/** Dígito verificador de EAN-8, UPC-A, EAN-13 e GTIN-14. */
export function isValidBarcode(code: string) {
  if (!/^(\d{8}|\d{12,14})$/.test(code)) return false;
  const digits = [...code].map(Number).reverse();
  const sum = digits.slice(1).reduce((acc, d, i) => acc + d * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - (sum % 10)) % 10 === digits[0];
}
