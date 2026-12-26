import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { descriptionJsonSchema, descriptionSchema } from "@/lib/ai-schema";
import { structured, textModel, withJob } from "@/backend/ai.server";
import { ApiError, readJson, requireStaff, respond } from "@/backend/api.server";
import { DESCRIPTION_SYSTEM } from "@/backend/prompts.server";

const short = z.string().max(300);
const Input = z.object({
  productId: z.uuid(),
  facts: z.object({
    nome: short.min(1),
    marca: short.nullable(),
    categoria: short.nullable(),
    volume: short.nullable(),
    publico: short.nullable(),
    caracteristicas: z.array(short).max(30),
    beneficios: z.array(short).max(30),
    modo_de_uso: z.string().max(2000),
    detalhes: z.record(z.string().max(60), short),
  }),
});
export type DescriptionFacts = z.infer<typeof Input>["facts"];

export const Route = createFileRoute("/api/generate-product-description")({
  server: {
    handlers: {
      POST: ({ request }) =>
        respond(async () => {
          const client = await requireStaff(request);
          const input = Input.safeParse(await readJson(request));
          if (!input.success)
            throw new ApiError(400, "Preencha ao menos o nome do produto antes de gerar o texto.");
          const { productId, facts } = input.data;
          return withJob(
            client,
            {
              type: "generate_description",
              productId,
              provider: "lovable",
              model: textModel(),
              input: facts,
            },
            async () => {
              const result = await structured({
                system: DESCRIPTION_SYSTEM,
                content: JSON.stringify(facts),
                name: "descricao",
                schema: descriptionJsonSchema,
                parse: (value) => descriptionSchema.safeParse(value),
              });
              return { result, log: result };
            },
          );
        }),
    },
  },
});
