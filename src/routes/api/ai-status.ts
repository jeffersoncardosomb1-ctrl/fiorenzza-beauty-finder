import { createFileRoute } from "@tanstack/react-router";
import { aiStatus } from "@/backend/ai.server";
import { env, requireStaff, respond } from "@/backend/api.server";

/** Informa ao painel o que está configurado, sem revelar nenhuma chave. */
export const Route = createFileRoute("/api/ai-status")({
  server: {
    handlers: {
      GET: ({ request }) =>
        respond(async () => {
          await requireStaff(request);
          return {
            ...aiStatus(),
            canCreateUsers: Boolean(env("SUPABASE_SERVICE_ROLE_KEY") ?? env("SUPABASE_SECRET_KEY")),
          };
        }),
    },
  },
});
