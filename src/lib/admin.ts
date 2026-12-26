import { queryOptions, useQuery } from "@tanstack/react-query";
import type { PostgrestError, Session } from "@supabase/supabase-js";
import { useEffect, useState } from "react";
import { db, type Bucket } from "./supabase";
import type {
  AdminProduct,
  AdminSettings,
  Banner,
  Brand,
  Category,
  Permission,
  Product,
  ProductImage,
  Profile,
  Promotion,
} from "./types";

// ---------------------------------------------------------------- Erros
const CONSTRAINT_MESSAGE: Record<string, string> = {
  products_promo_below_price: "O preço promocional deve ser menor que o preço normal.",
  products_barcode_check: "O código de barras deve ter de 8 a 14 números.",
  products_internal_code_key: "Este código interno já está em uso.",
  categories_unique_name: "Já existe uma categoria com este nome.",
  brands_unique_name: "Já existe uma marca com este nome.",
  promotions_valid_period: "A data final deve ser posterior à inicial.",
  banners_valid_period: "A data final deve ser posterior à inicial.",
  banners_link_url_check: "O link deve começar com / ou https://.",
};

/** Mensagem em português para mostrar à equipe. */
export function errorMessage(error: unknown): string {
  const e = error as Partial<PostgrestError> & { message?: string };
  const text = `${e.message ?? ""} ${e.details ?? ""}`;
  for (const [name, message] of Object.entries(CONSTRAINT_MESSAGE))
    if (text.includes(name)) return message;
  if (e.code === "42501" && /row-level|permission denied/.test(text))
    return "Seu perfil não tem permissão para isso.";
  if (e.code === "PGRST205" || e.code === "PGRST202")
    return "O esquema do banco ainda não foi aplicado. Siga o passo a passo em docs/CONFIGURACAO.md.";
  if (/Failed to fetch|NetworkError|Load failed/i.test(text))
    return "Sem conexão. Verifique a internet e tente de novo.";
  if (/exceeded the maximum allowed size/i.test(text)) return "O arquivo é grande demais.";
  if (/mime type .* is not supported/i.test(text)) return "Formato de arquivo não aceito.";
  return e.message || "Algo deu errado. Tente novamente.";
}

// ---------------------------------------------------------------- Sessão
export type Auth =
  | { state: "loading" }
  | { state: "signed-out" }
  | { state: "error"; message: string }
  | { state: "inactive"; profile: Profile | null }
  | { state: "ready"; profile: Profile; can: (p: Permission) => boolean; isAdmin: boolean };

/** Espelha o acesso protegido pelo banco; perfil inativo nunca recebe permissões. */
export function staffAccess(profile: Pick<Profile, "is_active" | "role" | "permissions">) {
  const isAdmin = profile.is_active && profile.role === "admin";
  return { isAdmin, can: (p: Permission) => profile.is_active && (isAdmin || profile.permissions.includes(p)) };
}

export function useAuth(): Auth {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  useEffect(() => {
    const { data } = db().auth.onAuthStateChange((_event, next) => setSession(next));
    return () => data.subscription.unsubscribe();
  }, []);
  const userId = session?.user.id;
  const profile = useQuery({
    queryKey: ["profile", userId],
    enabled: !!userId,
    staleTime: 60_000,
    queryFn: async () => {
      const { data } = await db()
        .from("staff_profiles")
        .select("*")
        .eq("id", userId!)
        .maybeSingle()
        .throwOnError();
      return data as Profile | null;
    },
  });
  if (session === undefined) return { state: "loading" };
  if (!session) return { state: "signed-out" };
  if (profile.isError) return { state: "error", message: errorMessage(profile.error) };
  if (profile.isPending) return { state: "loading" };
  if (!profile.data?.is_active) return { state: "inactive", profile: profile.data };
  const data = profile.data;
  const access = staffAccess(data);
  return {
    state: "ready",
    profile: data,
    ...access,
  };
}

// ---------------------------------------------------------------- Backend
export class BackendError extends Error {
  constructor(
    message: string,
    public code: string,
  ) {
    super(message);
  }
}

export async function callApi<T>(path: string, body?: unknown): Promise<T> {
  const { data } = await db().auth.getSession();
  const response = await fetch(`/api/${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: {
      authorization: `Bearer ${data.session?.access_token ?? ""}`,
      ...(body === undefined ? {} : { "content-type": "application/json" }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const payload = (await response.json().catch(() => null)) as {
    error?: string;
    code?: string;
  } | null;
  if (!response.ok || payload === null)
    throw new BackendError(
      payload?.error ?? "O servidor não respondeu. Tente novamente.",
      payload?.code ?? "error",
    );
  return payload as T;
}

// ---------------------------------------------------------------- Consultas
export const aiStatusQuery = queryOptions({
  queryKey: ["ai-status"],
  staleTime: 5 * 60_000,
  queryFn: () =>
    callApi<{
      analysis: boolean;
      enhancement: boolean;
      enhancementProvider: string | null;
      canCreateUsers: boolean;
    }>("ai-status"),
});

export const categoriesQuery = queryOptions({
  queryKey: ["categories"],
  staleTime: 60_000,
  queryFn: async () => {
    const { data } = await db()
      .from("categories")
      .select("*")
      .is("deleted_at", null)
      .order("sort_order")
      .order("name")
      .throwOnError();
    return data as Category[];
  },
});

export const brandsQuery = queryOptions({
  queryKey: ["brands"],
  staleTime: 60_000,
  queryFn: async () => {
    const { data } = await db()
      .from("brands")
      .select("*")
      .is("deleted_at", null)
      .order("name")
      .throwOnError();
    return data as Brand[];
  },
});

export const settingsQuery = queryOptions({
  queryKey: ["settings"],
  queryFn: async () => {
    const { data } = await db().from("store_settings").select("*").limit(1).single().throwOnError();
    return data as AdminSettings;
  },
});

export const productQuery = (id: string) =>
  queryOptions({
    queryKey: ["product", id],
    queryFn: async () => {
      const { data } = await db()
        .from("products")
        .select("*")
        .eq("id", id)
        .maybeSingle()
        .throwOnError();
      return data as Product | null;
    },
  });

export const imagesQuery = (productId: string) =>
  queryOptions({
    queryKey: ["product-images", productId],
    queryFn: async () => {
      const { data } = await db()
        .from("product_images")
        .select("*")
        .eq("product_id", productId)
        .order("sort_order")
        .order("created_at")
        .throwOnError();
      return data as ProductImage[];
    },
  });

export const promotionsQuery = queryOptions({
  queryKey: ["promotions"],
  queryFn: async () => {
    const { data } = await db()
      .from("promotions")
      .select("*, promotion_products(product_id, promo_price)")
      .order("starts_at", { ascending: false })
      .throwOnError();
    return data as Promotion[];
  },
});

export const bannersQuery = queryOptions({
  queryKey: ["banners"],
  queryFn: async () => {
    const { data } = await db()
      .from("banners")
      .select("*")
      .order("sort_order")
      .order("created_at")
      .throwOnError();
    return data as Banner[];
  },
});

export const ADMIN_LIST_COLUMNS =
  "id,internal_code,barcode,name,slug,brand_id,brand_name,category_id,category_name,subcategory_id,subcategory_name,size_value,size_unit,price,promo_price,promo_ends_at,sale_price,effective_price,is_available,is_featured,is_new,status,published_at,view_count,review_fields,created_at,updated_at,thumb_path,image_path";
export type ProductRow = Omit<
  AdminProduct,
  | "short_description"
  | "description"
  | "audience"
  | "features"
  | "benefits"
  | "usage_instructions"
  | "keywords"
  | "attributes"
  | "ai_confidence"
  | "ai_metadata"
>;

// ---------------------------------------------------------------- Arquivos
/** Sobe um arquivo com nome aleatório, seguro para cache longo porque nunca é sobrescrito. */
export async function upload(
  bucket: Bucket,
  folder: string,
  file: Blob,
  suffix = "",
): Promise<string> {
  const ext =
    {
      "image/jpeg": "jpg",
      "image/png": "png",
      "image/webp": "webp",
      "image/x-icon": "ico",
      "image/vnd.microsoft.icon": "ico",
    }[file.type] ?? "bin";
  const path = `${folder}/${crypto.randomUUID()}${suffix}.${ext}`;
  const { error } = await db()
    .storage.from(bucket)
    .upload(path, file, { contentType: file.type, cacheControl: "31536000" });
  if (error) throw error;
  return path;
}

/** Limpeza de arquivos sem uso. O registro no banco já foi atualizado, então falhar aqui não é grave. */
export async function removeFiles(bucket: Bucket, paths: (string | null | undefined)[]) {
  const list = paths.filter((p): p is string => !!p);
  if (!list.length) return;
  const { error } = await db().storage.from(bucket).remove(list);
  if (error) console.warn(`Arquivos não removidos de ${bucket}:`, error.message);
}

export async function signedUrl(path: string) {
  const { data, error } = await db().storage.from("product-originals").createSignedUrl(path, 3600);
  if (error) throw error;
  return data.signedUrl;
}

export async function downloadOriginal(path: string): Promise<Blob> {
  const { data, error } = await db().storage.from("product-originals").download(path);
  if (error) throw error;
  return data;
}

/** Remove uma foto e os arquivos que nenhum outro produto (cópias duplicadas) ainda usa. */
export async function deleteImage(image: ProductImage) {
  const { data } = await db()
    .from("product_images")
    .delete()
    .eq("id", image.id)
    .select("id")
    .throwOnError();
  if (!data?.length) throw new Error("Seu perfil não tem permissão para remover esta foto.");
  await removeImageFiles(image);
}

export async function removeImageFiles(image: ProductImage) {
  const { data } = await db()
    .from("product_images")
    .select("id")
    .eq("original_path", image.original_path)
    .limit(1);
  if (!data?.length) await removeFiles("product-originals", [image.original_path, image.work_path]);
  await removePublicFiles(image);
}

export async function removePublicFiles(image: ProductImage) {
  if (!image.public_path) return;
  const { data } = await db()
    .from("product_images")
    .select("id")
    .eq("public_path", image.public_path)
    .limit(1);
  if (!data?.length)
    await removeFiles("product-images", [image.public_path, image.thumb_path, image.vertical_path]);
}

// ---------------------------------------------------------------- Ações de produto
export async function duplicateProduct(id: string): Promise<string> {
  const [{ data: source }, { data: images }] = await Promise.all([
    db().from("products").select("*").eq("id", id).single().throwOnError(),
    db().from("product_images").select("*").eq("product_id", id).throwOnError(),
  ]);
  const p = source as Product;
  const { data: created } = await db()
    .from("products")
    .insert({
      name: `${p.name} (cópia)`,
      brand_id: p.brand_id,
      category_id: p.category_id,
      subcategory_id: p.subcategory_id,
      short_description: p.short_description,
      description: p.description,
      size_value: p.size_value,
      size_unit: p.size_unit,
      audience: p.audience,
      features: p.features,
      benefits: p.benefits,
      usage_instructions: p.usage_instructions,
      keywords: p.keywords,
      attributes: p.attributes,
      price: p.price,
      review_fields: p.review_fields,
      is_available: p.is_available,
      status: "draft",
    })
    .select("id")
    .single()
    .throwOnError();
  const newId = (created as { id: string }).id;
  const copies = (images as ProductImage[]).map(({ id: _id, product_id: _p, ...rest }) => ({
    kind: rest.kind,
    original_path: rest.original_path,
    work_path: rest.work_path,
    public_path: rest.public_path,
    thumb_path: rest.thumb_path,
    vertical_path: rest.vertical_path,
    is_enhanced: rest.is_enhanced,
    alt: rest.alt,
    is_primary: rest.is_primary,
    sort_order: rest.sort_order,
    product_id: newId,
  }));
  if (copies.length) await db().from("product_images").insert(copies).throwOnError();
  return newId;
}

export async function discardDraft(id: string) {
  const { data: images } = await db()
    .from("product_images")
    .select("*")
    .eq("product_id", id)
    .throwOnError();
  const { data } = await db().from("products").delete().eq("id", id).select("id").throwOnError();
  if (!data?.length)
    throw new Error("Só rascunhos nunca publicados podem ser descartados. Arquive o produto.");
  for (const image of images as ProductImage[]) await removeImageFiles(image);
}
