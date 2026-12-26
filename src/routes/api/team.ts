import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { ApiError, readJson, requireStaff, respond, serviceClient } from "@/backend/api.server";

const Input = z.object({
  full_name: z.string().trim().min(2).max(120),
  email: z.email().max(200),
  password: z.string().min(10).max(72),
  role: z.enum(["admin", "operator"]),
  permissions: z.array(z.enum(["publish", "catalog", "marketing"])),
});

/** Cria contas da equipe. Só administradores: não existe cadastro público. */
export const Route = createFileRoute("/api/team")({
  server: {
    handlers: {
      POST: ({ request }) =>
        respond(async () => {
          const client = await requireStaff(request);
          const { data: isAdmin } = await client.rpc("is_admin").throwOnError();
          if (isAdmin !== true)
            throw new ApiError(403, "Só administradores podem criar contas.", "forbidden");
          const input = Input.safeParse(await readJson(request));
          if (!input.success)
            throw new ApiError(400, "Confira nome, e-mail e senha (mínimo de 10 caracteres).");
          const { full_name, email, password, role, permissions } = input.data;
          const service = serviceClient();
          const { data, error } = await service.auth.admin.createUser({
            email,
            password,
            email_confirm: true,
            user_metadata: { full_name },
          });
          if (error)
            throw new ApiError(
              400,
              error.code === "email_exists"
                ? "Já existe uma conta com este e-mail."
                : `Não foi possível criar a conta: ${error.message}`,
            );
          // Com a identidade do administrador, para a auditoria registrar quem concedeu o acesso.
          const { data: updated, error: failure } = await client
            .from("profiles")
            .update({ full_name, role, permissions, is_active: true })
            .eq("id", data.user.id)
            .select("id");
          if (failure || !updated?.length) {
            await service.auth.admin.deleteUser(data.user.id);
            throw new ApiError(500, "Não foi possível liberar o acesso. Nenhuma conta foi criada.");
          }
          return { id: data.user.id };
        }),
    },
  },
});
