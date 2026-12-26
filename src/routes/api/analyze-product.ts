import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { analysisJsonSchema, rawAnalysisSchema, resolveAnalysis } from "@/lib/ai-schema";
import type { CategoryOption } from "@/lib/ai-schema";
import { loadPhoto, structured, textModel, toDataUrl, withJob } from "@/backend/ai.server";
import { ApiError, readJson, requireStaff, respond } from "@/backend/api.server";
import { ANALYSIS_SYSTEM } from "@/backend/prompts.server";

const Input = z.object({ productId: z.uuid() });
const MAX_PHOTOS = 6;
const KIND_LABEL: Record<string, string> = {
  front: "frente",
  back: "verso",
  barcode: "código de barras",
  other: "detalhe",
};

export const Route = createFileRoute("/api/analyze-product")({
  server: {
    handlers: {
      POST: ({ request }) =>
        respond(async () => {
          const client = await requireStaff(request);
          const input = Input.safeParse(await readJson(request));
          if (!input.success) throw new ApiError(400, "Requisição inválida.");
          const { productId } = input.data;

          const [images, categories] = await Promise.all([
            client
              .from("product_images")
              .select("kind,work_path")
              .eq("product_id", productId)
              .order("sort_order")
              .limit(MAX_PHOTOS)
              .throwOnError(),
            client
              .from("categories")
              .select("id,parent_id,slug,name,attribute_set")
              .is("deleted_at", null)
              .eq("is_active", true)
              .order("sort_order")
              .throwOnError(),
          ]);
          const photos = images.data as { kind: string; work_path: string }[];
          const options = categories.data as CategoryOption[];
          if (!photos.length) throw new ApiError(400, "Envie ao menos uma foto do produto.");

          return withJob(
            client,
            {
              type: "analyze_product",
              productId,
              provider: "lovable",
              model: textModel(),
              input: { photos: photos.map((p) => p.work_path) },
            },
            async () => {
              const loaded = await Promise.all(photos.map((p) => loadPhoto(client, p.work_path)));
              const tree = options
                .filter((c) => !c.parent_id)
                .map((root) => ({
                  category_slug: root.slug,
                  name: root.name,
                  subcategories: options
                    .filter((c) => c.parent_id === root.id)
                    .map((c) => ({ subcategory_slug: c.slug, name: c.name })),
                }));
              const raw = await structured({
                system: ANALYSIS_SYSTEM,
                name: "produto",
                schema: analysisJsonSchema,
                parse: (value) => rawAnalysisSchema.safeParse(value),
                content: [
                  { type: "text", text: `Categorias disponíveis:\n${JSON.stringify(tree)}` },
                  ...loaded.flatMap((photo, i) => [
                    {
                      type: "text" as const,
                      text: `Foto ${i + 1}: ${KIND_LABEL[photos[i]!.kind]}`,
                    },
                    { type: "image_url" as const, image_url: { url: toDataUrl(photo) } },
                  ]),
                ],
              });
              if (!raw.identified || !raw.name)
                throw new ApiError(
                  422,
                  raw.notes
                    ? `Produto não identificado: ${raw.notes}`
                    : "A IA não identificou um produto nestas fotos. Tente uma foto mais nítida do rótulo ou preencha manualmente.",
                  "not_identified",
                );
              const result = resolveAnalysis(raw, options);
              return { result, log: { raw, review_fields: result.review_fields } };
            },
          );
        }),
    },
  },
});
