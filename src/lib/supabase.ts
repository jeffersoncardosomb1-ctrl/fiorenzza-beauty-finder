import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const url: string | undefined = import.meta.env["VITE_SUPABASE_URL"];
const key: string | undefined =
  import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"] ?? import.meta.env["VITE_SUPABASE_ANON_KEY"];

export const isSupabaseConfigured = Boolean(url && key);

export type Bucket = "product-originals" | "product-images" | "banners" | "brand-identity";

function make(persistSession: boolean): SupabaseClient {
  if (!url || !key) throw new Error("O banco de dados ainda não foi conectado.");
  return createClient(url, key, {
    auth: persistSession
      ? { persistSession: true, autoRefreshToken: true }
      : {
          persistSession: false,
          autoRefreshToken: false,
          detectSessionInUrl: false,
          storageKey: "fiorenzza-public",
        },
  });
}

let publicClient: SupabaseClient | undefined;
let sessionClient: SupabaseClient | undefined;

/**
 * Cliente do catálogo: sempre anônimo, mesmo com um administrador conectado. Assim a loja vê
 * exatamente o que o público vê, e o SSR nunca carrega sessão de ninguém.
 */
export const publicDb = () => (publicClient ??= make(false));

/** Cliente do painel, com a sessão do usuário. Somente no navegador. */
export function db(): SupabaseClient {
  if (typeof window === "undefined") throw new Error("db() só pode ser usado no navegador.");
  return (sessionClient ??= make(true));
}

export function publicUrl(bucket: Bucket, path: string): string;
export function publicUrl(bucket: Bucket, path: string | null | undefined): string | undefined;
export function publicUrl(bucket: Bucket, path: string | null | undefined) {
  if (!path || !url) return undefined;
  return `${url}/storage/v1/object/public/${bucket}/${path.split("/").map(encodeURIComponent).join("/")}`;
}
