import { createFileRoute, Link, Navigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { BusyButton, Notice } from "@/components/admin/ui";
import { AuthPage } from "@/components/admin/auth-page";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { errorMessage, useAuth } from "@/lib/admin";
import { db, isSupabaseConfigured } from "@/lib/supabase";

export const Route = createFileRoute("/admin_/entrar")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Entrar | Fiorenzza Beauty" },
      { name: "description", content: "Acesso privado da equipe ao catálogo Fiorenzza Beauty." },
      { property: "og:title", content: "Entrar | Fiorenzza Beauty" },
      { property: "og:description", content: "Acesso privado da equipe ao catálogo Fiorenzza Beauty." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: () => (isSupabaseConfigured ? <Login /> : <Navigate to="/admin" replace />),
});

function Login() {
  const auth = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (auth.state === "ready" || auth.state === "inactive") return <Navigate to="/admin" replace />;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { error: failure } = await db().auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    setBusy(false);
    if (failure)
      setError(
        failure.code === "invalid_credentials"
          ? "E-mail ou senha incorretos."
          : failure.code === "over_request_rate_limit"
            ? "Muitas tentativas. Aguarde alguns minutos."
            : errorMessage(failure),
      );
  };
  const recover = async () => {
    if (!email.trim()) return setError("Digite seu e-mail para receber o link de redefinição.");
    setError(null);
    const { error: failure } = await db().auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/admin/nova-senha`,
    });
    if (failure) setError(errorMessage(failure));
    else toast.success("Se houver uma conta com este e-mail, o link chegará em instantes.");
  };

  return (
    <AuthPage title="Entrar no painel">
      <details className="mt-6 border p-4 text-sm">
        <summary className="cursor-pointer font-medium">Primeiro acesso do proprietário</summary>
        <div className="mt-3 space-y-3 text-muted-foreground">
          <p>O cadastro público está bloqueado. Crie sua conta somente na área segura do Lovable Cloud.</p>
          <ol className="list-decimal space-y-2 pl-5">
            <li>No editor, abra Mais → Usuários → Adicionar usuário.</li>
            <li>Escolha Criar novo usuário e use o e-mail jeffersoncardosomb@gmail.com. Defina uma senha forte de pelo menos 10 caracteres.</li>
            <li>Volte a esta tela e entre com o e-mail e a senha que você criou.</li>
          </ol>
          <p>A primeira conta confirmada desse e-mail recebe acesso administrativo uma única vez. Outras contas não são liberadas automaticamente.</p>
          <p>Não compartilhe sua senha no chat. Nenhum comando de promoção é necessário.</p>
        </div>
      </details>
      <form onSubmit={(e) => void submit(e)} className="mt-8 space-y-5">
        {error && <Notice tone="error">{error}</Notice>}
        <div className="space-y-2">
          <Label htmlFor="email">E-mail</Label>
          <Input
            id="email"
            type="email"
            autoComplete="username"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="password">Senha</Label>
          <Input
            id="password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>
        <BusyButton busy={busy} type="submit" className="h-11 w-full">
          Entrar
        </BusyButton>
      </form>
      <div className="mt-6 flex justify-between text-sm">
        <button
          type="button"
          onClick={() => void recover()}
          className="py-2 underline underline-offset-4"
        >
          Esqueci a senha
        </button>
        <Link to="/" className="py-2 text-muted-foreground hover:text-ink">
          Ver o catálogo
        </Link>
      </div>
    </AuthPage>
  );
}
