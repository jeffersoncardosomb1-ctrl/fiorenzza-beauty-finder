import { createFileRoute, Link, Navigate, useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { AuthPage } from "@/components/admin/auth-page";
import { BusyButton, Loading, Notice } from "@/components/admin/ui";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { errorMessage, useAuth } from "@/lib/admin";
import { db, isSupabaseConfigured } from "@/lib/supabase";

export const Route = createFileRoute("/admin_/nova-senha")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Nova senha | Fiorenzza Beauty" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: () => (isSupabaseConfigured ? <NewPassword /> : <Navigate to="/admin" replace />),
});

function NewPassword() {
  const auth = useAuth();
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (auth.state === "loading") return <Loading />;
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const { error: failure } = await db().auth.updateUser({ password });
    setBusy(false);
    if (failure) return setError(errorMessage(failure));
    toast.success("Senha alterada.");
    void navigate({ to: "/admin" });
  };
  return (
    <AuthPage title="Definir nova senha">
      {auth.state === "signed-out" ? (
        <div className="mt-8 space-y-5">
          <Notice tone="error">
            Este link expirou ou já foi usado. Peça um novo na tela de entrada.
          </Notice>
          <Link to="/admin/entrar" className="text-sm underline underline-offset-4">
            Voltar
          </Link>
        </div>
      ) : (
        <form onSubmit={(e) => void submit(e)} className="mt-8 space-y-5">
          {error && <Notice tone="error">{error}</Notice>}
          <div className="space-y-2">
            <Label htmlFor="password">Nova senha (mínimo de 10 caracteres)</Label>
            <Input
              id="password"
              type="password"
              autoComplete="new-password"
              minLength={10}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          <BusyButton busy={busy} type="submit" className="h-11 w-full">
            Salvar senha
          </BusyButton>
        </form>
      )}
    </AuthPage>
  );
}
