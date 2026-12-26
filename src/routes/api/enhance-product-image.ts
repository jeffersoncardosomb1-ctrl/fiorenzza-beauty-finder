import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import {
  aiStatus,
  enhancementTarget,
  loadPhoto,
  separateBackground,
  withJob,
} from "@/backend/ai.server";
import { ApiError, readJson, requireStaff, respond } from "@/backend/api.server";

const Input = z.object({ imageId: z.uuid() });

export const Route = createFileRoute("/api/enhance-product-image")({
  server: {
    handlers: {
      POST: ({ request }) =>
        respond(async () => {
          const client = await requireStaff(request);
          const input = Input.safeParse(await readJson(request));
          if (!input.success) throw new ApiError(400, "Requisição inválida.");
          if (!aiStatus().enhancement)
            throw new ApiError(
              503,
              "O tratamento de fotos por IA ainda não foi configurado.",
              "ai_not_configured",
            );
          const { data: image } = await client
            .from("product_images")
            .select("id,product_id,work_path")
            .eq("id", input.data.imageId)
            .maybeSingle()
            .throwOnError();
          if (!image) throw new ApiError(404, "Foto não encontrada.");

          return withJob(
            client,
            {
              type: "enhance_image",
              productId: image.product_id,
              ...enhancementTarget(),
              input: { image_id: image.id, photo: image.work_path },
            },
            async () => {
              const result = await separateBackground(await loadPhoto(client, image.work_path));
              return { result, log: { kind: result.kind, bytes: result.image.length } };
            },
          );
        }),
    },
  },
});
