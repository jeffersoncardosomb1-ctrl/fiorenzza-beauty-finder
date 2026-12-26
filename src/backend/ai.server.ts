import type { SupabaseClient } from "@supabase/supabase-js";
import { ApiError, env } from "./api.server";

const GATEWAY = "https://ai.gateway.lovable.dev/v1";
const REMOVE_BG = "https://api.remove.bg/v1.0/removebg";

export const textModel = () => env("AI_VISION_MODEL") ?? "google/gemini-3.7-flash";
const maskModel = () => env("AI_IMAGE_MODEL") ?? "google/gemini-3.1-flash-image";

export function aiStatus() {
  const gateway = Boolean(env("LOVABLE_API_KEY"));
  const removeBg = Boolean(env("REMOVE_BG_API_KEY"));
  return {
    analysis: gateway,
    enhancement: gateway || removeBg,
    enhancementProvider: removeBg ? "remove.bg" : gateway ? "Lovable AI" : null,
  };
}

function gatewayKey() {
  const key = env("LOVABLE_API_KEY");
  if (!key)
    throw new ApiError(
      503,
      "A inteligência artificial ainda não foi configurada. Ative o Lovable AI para usar este recurso.",
      "ai_not_configured",
    );
  return key;
}

type Part = { type: "text"; text: string } | { type: "image_url"; image_url: { url: string } };
interface GatewayMessage {
  content?: string | null;
  images?: { image_url?: { url?: string } }[];
}

async function send(url: string, init: RequestInit, provider: string): Promise<Response> {
  let response: Response;
  try {
    response = await fetch(url, { ...init, signal: AbortSignal.timeout(100_000) });
  } catch (error) {
    if (error instanceof Error && error.name === "TimeoutError")
      throw new ApiError(504, "A IA demorou demais para responder. Tente novamente.", "timeout");
    throw new ApiError(502, `Não foi possível falar com ${provider}. Tente novamente.`, "provider");
  }
  if (response.ok) return response;
  console.error(
    `${provider} respondeu ${response.status}: ${(await response.text()).slice(0, 500)}`,
  );
  if (response.status === 402)
    throw new ApiError(
      402,
      `Os créditos de ${provider} acabaram. Recarregue para continuar.`,
      "credits",
    );
  if (response.status === 429)
    throw new ApiError(
      429,
      "Muitas solicitações à IA ao mesmo tempo. Aguarde um minuto.",
      "rate_limit",
    );
  if (response.status === 401 || response.status === 403)
    throw new ApiError(
      503,
      `A chave de ${provider} foi recusada. Verifique a configuração.`,
      "ai_not_configured",
    );
  throw new ApiError(
    502,
    `${provider} não conseguiu processar o pedido. Tente novamente.`,
    "provider",
  );
}

async function chat(body: Record<string, unknown>): Promise<GatewayMessage> {
  const response = await send(
    `${env("LOVABLE_AI_GATEWAY_URL") ?? GATEWAY}/chat/completions`,
    {
      method: "POST",
      headers: { "content-type": "application/json", "Lovable-API-Key": gatewayKey() },
      body: JSON.stringify(body),
    },
    "Lovable AI",
  );
  const payload = (await response.json().catch(() => null)) as {
    choices?: { message?: GatewayMessage }[];
  } | null;
  const message = payload?.choices?.[0]?.message;
  if (!message)
    throw new ApiError(502, "A IA devolveu uma resposta vazia. Tente novamente.", "provider");
  return message;
}

/**
 * Pede JSON estruturado e valida com `parse`. Uma resposta fora do contrato é refeita uma vez;
 * se falhar de novo, vira erro: nunca é "consertada" com dados presumidos.
 */
export async function structured<T>(options: {
  system: string;
  content: string | Part[];
  name: string;
  schema: unknown;
  parse: (value: unknown) => { success: true; data: T } | { success: false; error: Error };
}): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    const message = await chat({
      model: textModel(),
      messages: [
        { role: "system", content: options.system },
        { role: "user", content: options.content },
      ],
      response_format: {
        type: "json_schema",
        json_schema: { name: options.name, strict: true, schema: options.schema },
      },
    });
    const text = (message.content ?? "").replace(/^\s*```(?:json)?|```\s*$/g, "").trim();
    let problem: Error;
    try {
      const result = options.parse(JSON.parse(text));
      if (result.success) return result.data;
      problem = result.error;
    } catch (error) {
      problem = error as Error;
    }
    console.error(
      `Resposta da IA fora do contrato (tentativa ${attempt}): ${problem.message.slice(0, 500)}`,
    );
    if (attempt === 2)
      throw new ApiError(
        502,
        "A IA devolveu dados em formato inválido. Tente novamente.",
        "invalid_output",
      );
  }
}

export interface Photo {
  bytes: Uint8Array;
  type: string;
}

function sniffType(b: Uint8Array): string | null {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "image/png";
  const ascii = String.fromCharCode(...b.slice(0, 12));
  return ascii.startsWith("RIFF") && ascii.endsWith("WEBP") ? "image/webp" : null;
}

/** Baixa a foto do bucket privado com a permissão de quem chamou e confere o conteúdo real. */
export async function loadPhoto(client: SupabaseClient, path: string): Promise<Photo> {
  const { data, error } = await client.storage.from("product-originals").download(path);
  if (error || !data) throw new ApiError(404, "Foto não encontrada. Envie-a novamente.");
  if (data.size > 6 * 1024 * 1024)
    throw new ApiError(413, "A foto é grande demais para a análise.");
  const bytes = new Uint8Array(await data.arrayBuffer());
  const type = sniffType(bytes);
  if (!type) throw new ApiError(415, "O arquivo enviado não é uma foto válida.");
  return { bytes, type };
}

export function toBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000)
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}
export const toDataUrl = (photo: Photo) => `data:${photo.type};base64,${toBase64(photo.bytes)}`;

const MASK_PROMPT = `Crie uma MÁSCARA DE SEGMENTAÇÃO desta foto, com exatamente o mesmo enquadramento, proporção, posição e escala.
Pinte de branco puro (#FFFFFF) toda a área ocupada pelo produto de beleza (embalagem, frasco, tampa, caixa e acessórios que fazem parte dele), incluindo rótulos e partes transparentes ou de vidro.
Pinte de preto puro (#000000) todo o resto: fundo, mesa, mãos, sombras e reflexos fora do produto.
A silhueta deve ser sólida, sem furos, sem tons de cinza, sem texto e sem contorno. Não mova, gire, corte nem redimensione nada. Responda só com a imagem.`;

export interface EnhanceResult {
  /** cutout: foto original já sem fundo. mask: silhueta a aplicar sobre a foto original. */
  kind: "cutout" | "mask";
  image: string;
}

export const enhancementTarget = () =>
  env("REMOVE_BG_API_KEY")
    ? { provider: "remove.bg", model: "removebg-v1.0" }
    : { provider: "lovable", model: maskModel() };

/**
 * Separa o produto do fundo. Nos dois provedores a embalagem final vem dos pixels da fotografia:
 * o modelo generativo só desenha a silhueta, nunca o produto.
 */
export async function separateBackground(photo: Photo): Promise<EnhanceResult> {
  const removeBgKey = env("REMOVE_BG_API_KEY");
  if (removeBgKey) {
    const form = new FormData();
    form.append("image_file", new Blob([photo.bytes as BlobPart], { type: photo.type }), "produto");
    form.append("size", "auto");
    const response = await send(
      env("REMOVE_BG_URL") ?? REMOVE_BG,
      { method: "POST", headers: { "X-Api-Key": removeBgKey }, body: form },
      "remove.bg",
    );
    const bytes = new Uint8Array(await response.arrayBuffer());
    const type = sniffType(bytes);
    if (!type)
      throw new ApiError(
        502,
        "remove.bg devolveu um arquivo inválido. Tente novamente.",
        "provider",
      );
    return { kind: "cutout", image: toDataUrl({ bytes, type }) };
  }
  const message = await chat({
    model: maskModel(),
    modalities: ["image", "text"],
    messages: [
      {
        role: "user",
        content: [
          { type: "text", text: MASK_PROMPT },
          { type: "image_url", image_url: { url: toDataUrl(photo) } },
        ],
      },
    ],
  });
  const image = message.images?.[0]?.image_url?.url;
  if (!image?.startsWith("data:image/"))
    throw new ApiError(502, "A IA não devolveu o recorte da foto. Tente novamente.", "provider");
  return { kind: "mask", image };
}

type JobType = "analyze_product" | "enhance_image" | "generate_description";

/** Registra o processamento, aplica os limites de uso e garante o fechamento do registro. */
export async function withJob<T>(
  client: SupabaseClient,
  job: { type: JobType; productId: string; provider: string; model: string; input: unknown },
  run: () => Promise<{ result: T; log: unknown }>,
): Promise<T> {
  const { data: id, error } = await client.rpc("start_ai_job", {
    p_type: job.type,
    p_product_id: job.productId,
    p_provider: job.provider,
    p_model: job.model,
    p_input: job.input,
  });
  if (error) {
    if (error.code === "P0429") throw new ApiError(429, error.message, "limit");
    if (error.code === "23503") throw new ApiError(404, "Produto não encontrado.");
    throw error;
  }
  const finish = async (ok: boolean, output: unknown, message: string | null) => {
    const { error: failure } = await client.rpc("finish_ai_job", {
      p_id: id,
      p_ok: ok,
      p_output: output,
      p_error: message,
    });
    if (failure) console.error("Falha ao registrar processamento de IA", failure.message);
  };
  try {
    const { result, log } = await run();
    await finish(true, log, null);
    return result;
  } catch (cause) {
    await finish(false, null, cause instanceof ApiError ? cause.message : "Erro inesperado.");
    throw cause;
  }
}
