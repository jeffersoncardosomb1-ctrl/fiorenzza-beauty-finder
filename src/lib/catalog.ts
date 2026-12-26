import { searchTerms } from "./format";
import { isSupabaseConfigured, publicDb } from "./supabase";
import type { Banner, Brand, CatalogProduct, Category, PublicImage, StoreSettings } from "./types";

export const PAGE_SIZE = 24;

export const SORT_LABEL = {
  recentes: "Mais recentes",
  "menor-preco": "Menor preço",
  "maior-preco": "Maior preço",
  "mais-vistos": "Mais visualizados",
  "a-z": "Ordem alfabética",
} as const;
export type Sort = keyof typeof SORT_LABEL;

export interface CatalogFilters {
  q?: string;
  categoria?: string;
  sub?: string;
  marca?: string;
  min?: number;
  max?: number;
  disponivel?: boolean;
  oferta?: boolean;
  novo?: boolean;
  ordem?: Sort;
  pagina?: number;
}

const positive = (value: unknown) => {
  const n = Number(value);
  return value !== "" && value != null && Number.isFinite(n) && n > 0 ? n : undefined;
};

/** Lê os filtros da URL e descarta o que for inválido. */
export function parseFilters(search: Record<string, unknown>): CatalogFilters {
  const out: CatalogFilters = {};
  for (const key of ["q", "categoria", "sub", "marca"] as const) {
    const value = search[key];
    if ((typeof value === "string" || typeof value === "number") && String(value).trim())
      out[key] = String(value).slice(0, 120);
  }
  const min = positive(search["min"]);
  const max = positive(search["max"]);
  const page = positive(search["pagina"]);
  if (min) out.min = min;
  if (max) out.max = max;
  if (page && page >= 2) out.pagina = Math.floor(page);
  for (const key of ["disponivel", "oferta", "novo"] as const)
    if (search[key] === true || search[key] === "true") out[key] = true;
  const sort = search["ordem"];
  if (typeof sort === "string" && Object.hasOwn(SORT_LABEL, sort)) out.ordem = sort as Sort;
  return out;
}

const SETTINGS_COLUMNS =
  "id,store_name,tagline,logo_path,favicon_path,phone,whatsapp,instagram,address,opening_hours,colors,whatsapp_message,show_prices,show_unavailable";

// Tabela ou função inexistente: o banco foi conectado, mas o esquema ainda não foi aplicado.
const MISSING_SCHEMA = new Set(["PGRST205", "PGRST202", "42P01"]);

/** Devolve null enquanto a loja não foi configurada. Qualquer outra falha segue como erro. */
export async function whenReady<T>(run: () => Promise<T>): Promise<T | null> {
  if (!isSupabaseConfigured) return null;
  try {
    return await run();
  } catch (error) {
    if (MISSING_SCHEMA.has((error as { code?: string }).code ?? "")) return null;
    throw error;
  }
}

export async function fetchShell() {
  const client = publicDb();
  const [settings, categories, brands] = await Promise.all([
    client.from("store_settings").select(SETTINGS_COLUMNS).limit(1).single().throwOnError(),
    client
      .from("categories")
      .select("id,parent_id,name,slug,attribute_set,sort_order,is_active,deleted_at")
      .order("sort_order")
      .order("name")
      .throwOnError(),
    client.from("brands").select("id,name,slug,is_active").order("name").throwOnError(),
  ]);
  return {
    settings: settings.data as unknown as StoreSettings,
    categories: categories.data as Category[],
    brands: brands.data as Brand[],
  };
}
export type Shell = Awaited<ReturnType<typeof fetchShell>>;

/** Dados do layout público a partir das rotas ativas, para os metadados das páginas. */
export function shellFrom(matches: readonly { routeId: string; loaderData?: unknown }[]) {
  return matches.find((m) => m.routeId === "/_public")?.loaderData as Shell | null | undefined;
}

export async function fetchProducts(filters: CatalogFilters, pageSize = PAGE_SIZE) {
  let query = publicDb().from("catalog_products").select("*", { count: "exact" });
  for (const term of searchTerms(filters.q ?? "")) query = query.ilike("search_doc", `%${term}%`);
  if (filters.categoria) query = query.eq("category_slug", filters.categoria);
  if (filters.sub) query = query.eq("subcategory_slug", filters.sub);
  if (filters.marca) query = query.eq("brand_slug", filters.marca);
  if (filters.min) query = query.gte("effective_price", filters.min);
  if (filters.max) query = query.lte("effective_price", filters.max);
  if (filters.disponivel) query = query.eq("is_available", true);
  if (filters.oferta) query = query.not("sale_price", "is", null);
  if (filters.novo) query = query.eq("is_new", true);

  switch (filters.ordem) {
    case "menor-preco":
      query = query.order("effective_price", { ascending: true, nullsFirst: false });
      break;
    case "maior-preco":
      query = query.order("effective_price", { ascending: false, nullsFirst: false });
      break;
    case "mais-vistos":
      query = query.order("view_count", { ascending: false });
      break;
    case "a-z":
      query = query.order("name");
      break;
    default:
      query = query.order("published_at", { ascending: false });
  }
  const from = ((filters.pagina ?? 1) - 1) * pageSize;
  const { data, count, error } = await query.order("id").range(from, from + pageSize - 1);
  // PGRST103: página além do fim. Para quem navega, é só uma lista vazia.
  if (error && error.code !== "PGRST103") throw error;
  return { products: (data ?? []) as CatalogProduct[], total: count ?? 0 };
}

export async function fetchHome() {
  const client = publicDb();
  const pick = (column: "is_featured" | "is_new") =>
    client
      .from("catalog_products")
      .select("*")
      .eq(column, true)
      .order("published_at", { ascending: false })
      .limit(8)
      .throwOnError();
  const [banners, featured, news, offers, recent] = await Promise.all([
    client
      .from("banners")
      .select("*")
      .order("sort_order")
      .order("created_at", { ascending: false })
      .limit(8)
      .throwOnError(),
    pick("is_featured"),
    pick("is_new"),
    fetchProducts({ oferta: true }, 8),
    fetchProducts({}, 8),
  ]);
  return {
    banners: banners.data as Banner[],
    featured: featured.data as CatalogProduct[],
    news: news.data as CatalogProduct[],
    offers: offers.products,
    recent: recent.products,
    total: recent.total,
  };
}

export async function fetchProduct(slug: string) {
  const client = publicDb();
  const { data } = await client
    .from("catalog_products")
    .select("*")
    .eq("slug", slug)
    .maybeSingle()
    .throwOnError();
  if (!data) return null;
  const product = data as CatalogProduct;
  const [images, sameSub, sameCategory] = await Promise.all([
    client
      .from("product_images")
      .select("id,public_path,thumb_path,alt")
      .eq("product_id", product.id)
      .order("is_primary", { ascending: false })
      .order("sort_order")
      .order("created_at")
      .throwOnError(),
    related("subcategory_id", product.subcategory_id, product.id),
    related("category_id", product.category_id, product.id),
  ]);
  const seen = new Set<string>();
  const relatedProducts = [...sameSub, ...sameCategory]
    .filter((p) => !seen.has(p.id) && seen.add(p.id))
    .slice(0, 4);
  return { product, images: images.data as PublicImage[], related: relatedProducts };
}

async function related(column: string, value: string | null, exclude: string) {
  if (!value) return [];
  const { data } = await publicDb()
    .from("catalog_products")
    .select("*")
    .eq(column, value)
    .neq("id", exclude)
    .order("is_available", { ascending: false })
    .order("view_count", { ascending: false })
    .limit(4)
    .throwOnError();
  return data as CatalogProduct[];
}

export async function fetchByIds(ids: string[]) {
  if (!ids.length) return [];
  const { data } = await publicDb()
    .from("catalog_products")
    .select("*")
    .in("id", ids.slice(0, 100))
    .throwOnError();
  const byId = new Map((data as CatalogProduct[]).map((p) => [p.id, p]));
  return ids.flatMap((id) => byId.get(id) ?? []);
}

export function registerView(productId: string) {
  let session: string | null = null;
  try {
    session = localStorage.getItem("fiorenzza:visita");
    if (!session) localStorage.setItem("fiorenzza:visita", (session = crypto.randomUUID()));
  } catch {
    session = crypto.randomUUID();
  }
  // Métrica auxiliar: uma falha aqui não deve atrapalhar a navegação.
  void publicDb()
    .rpc("register_product_view", { p_product_id: productId, p_session_id: session })
    .then(undefined, () => undefined);
}
