import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public code = "error",
  ) {
    super(message);
  }
}

// Lido a cada requisição: no Worker as variáveis só existem durante o atendimento.
export const env = (name: string): string | undefined => process.env[name]?.trim() || undefined;

function supabaseEnv() {
  const url =
    env("SUPABASE_URL") ?? env("VITE_SUPABASE_URL") ?? import.meta.env["VITE_SUPABASE_URL"];
  const key =
    env("SUPABASE_PUBLISHABLE_KEY") ??
    env("SUPABASE_ANON_KEY") ??
    env("VITE_SUPABASE_PUBLISHABLE_KEY") ??
    import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"] ??
    import.meta.env["VITE_SUPABASE_ANON_KEY"];
  if (!url || !key)
    throw new ApiError(503, "O banco de dados ainda não foi conectado.", "not_configured");
  return { url: url as string, key: key as string };
}

const stateless = { auth: { persistSession: false, autoRefreshToken: false } };

/** Cliente que age com a identidade de quem chamou: o RLS continua valendo no backend. */
export async function requireStaff(request: Request): Promise<SupabaseClient> {
  const token = /^Bearer (\S+)$/.exec(request.headers.get("authorization") ?? "")?.[1];
  if (!token) throw new ApiError(401, "Entre no painel para continuar.", "unauthorized");
  const { url, key } = supabaseEnv();
  const client = createClient(url, key, {
    ...stateless,
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const { data, error } = await client.rpc("is_staff");
  if (error) throw new ApiError(401, "Sua sessão expirou. Entre novamente.", "unauthorized");
  if (data !== true) throw new ApiError(403, "Seu acesso ao painel não está ativo.", "forbidden");
  return client;
}

export function serviceClient(): SupabaseClient {
  const key = env("SUPABASE_SERVICE_ROLE_KEY") ?? env("SUPABASE_SECRET_KEY");
  if (!key)
    throw new ApiError(
      503,
      "Falta o secret SUPABASE_SERVICE_ROLE_KEY no backend. Sem ele não é possível criar contas pelo painel.",
      "not_configured",
    );
  return createClient(supabaseEnv().url, key, stateless);
}

export async function readJson(request: Request, maxBytes = 100_000): Promise<unknown> {
  const body = await request.text();
  if (body.length > maxBytes) throw new ApiError(413, "Requisição grande demais.");
  try {
    return JSON.parse(body);
  } catch {
    throw new ApiError(400, "Requisição inválida.");
  }
}

/** Envolve um handler: erros previstos viram JSON legível, o resto é registrado e ocultado. */
export async function respond(run: () => Promise<unknown>): Promise<Response> {
  const headers = { "content-type": "application/json", "cache-control": "no-store" };
  try {
    return new Response(JSON.stringify(await run()), { headers });
  } catch (error) {
    const known = error instanceof ApiError;
    if (!known) console.error(error);
    return new Response(
      JSON.stringify({
        error: known ? error.message : "Ocorreu um erro inesperado. Tente novamente.",
        code: known ? error.code : "error",
      }),
      { status: known ? error.status : 500, headers },
    );
  }
}
