import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, Navigate, Outlet, useRouterState } from "@tanstack/react-router";
import {
  Camera,
  ExternalLink,
  Images,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Percent,
  Settings,
  Shapes,
  Tag,
} from "lucide-react";
import { useEffect, useState } from "react";
import { AuthProvider } from "@/components/admin/auth-context";
import { Loading, Notice } from "@/components/admin/ui";
import { BrandLogo } from "@/components/brand-logo";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { useAuth } from "@/lib/admin";
import { db, isSupabaseConfigured } from "@/lib/supabase";
import type { Permission } from "@/lib/types";

export const Route = createFileRoute("/admin")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Painel | Fiorenzza Beauty" },
      { name: "description", content: "Painel administrativo Fiorenzza Beauty." },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: AdminGate,
});

function AdminGate() {
  if (!isSupabaseConfigured)
    return (
      <div className="mx-auto max-w-xl px-4 py-20">
        <BrandLogo />
        <h1 className="mt-10 font-display text-3xl">Falta conectar o banco de dados</h1>
        <div className="mt-6">
          <Notice title="O painel ainda não pode ser usado">
            Ative o Lovable Cloud (ou conecte um projeto Supabase) e aplique o arquivo{" "}
            <code>docs/database/schema.sql</code>. O passo a passo está em{" "}
            <code>docs/CONFIGURACAO.md</code>.
          </Notice>
        </div>
      </div>
    );
  return <AdminLayout />;
}

type Item = {
  to: string;
  label: string;
  icon: typeof Tag;
  exact?: boolean;
  needs?: Permission | "admin";
};
const ITEMS: Item[] = [
  { to: "/admin", label: "Dashboard", icon: LayoutDashboard, exact: true },
  { to: "/admin/cadastro", label: "Cadastro com IA", icon: Camera },
  { to: "/admin/produtos", label: "Produtos", icon: Package },
  { to: "/admin/categorias", label: "Categorias", icon: Shapes },
  { to: "/admin/marcas", label: "Marcas", icon: Tag },
  { to: "/admin/promocoes", label: "Promoções", icon: Percent },
  { to: "/admin/banners", label: "Banners", icon: Images },
  { to: "/admin/configuracoes", label: "Configurações", icon: Settings },
];

function Nav({ name, onNavigate }: { name: string; onNavigate?: () => void }) {
  const queryClient = useQueryClient();
  const row =
    "flex h-11 w-full items-center gap-3 border-l-2 border-transparent px-5 text-sm text-sidebar-foreground hover:bg-sidebar-accent focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring";
  return (
    <div className="flex h-full flex-col bg-sidebar py-6 text-sidebar-foreground">
      <div className="px-5 pb-7">
        <BrandLogo />
      </div>
      <nav aria-label="Painel" className="flex-1 overflow-y-auto">
        {ITEMS.map(({ to, label, icon: Icon, exact }) => (
          <Link
            key={to}
            to={to}
            activeOptions={{ exact: !!exact }}
            onClick={onNavigate}
            className={row}
            activeProps={{ className: "border-gold-deep! bg-sidebar-accent text-sidebar-foreground!" }}
          >
            <Icon className="size-4.5 text-gold-deep" strokeWidth={1.5} /> {label}
          </Link>
        ))}
      </nav>
      <div className="border-t border-sidebar-border pt-3">
        <a href="/" target="_blank" rel="noreferrer" className={row}>
          <ExternalLink className="size-4.5 text-gold-deep" strokeWidth={1.5} /> Visualizar catálogo
        </a>
        <button
          type="button"
          className={row}
          onClick={() => {
            void db()
              .auth.signOut({ scope: "local" })
              .then(() => queryClient.clear());
          }}
        >
          <LogOut className="size-4.5 text-gold-deep" strokeWidth={1.5} /> Sair
        </button>
        <p className="truncate px-5 pt-3 text-xs text-sidebar-foreground/80">{name}</p>
      </div>
    </div>
  );
}

function AdminLayout() {
  const auth = useAuth();
  const [open, setOpen] = useState(false);
  const path = useRouterState({ select: (s) => s.location.pathname });
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [path]);

  if (auth.state === "loading") return <Loading label="Abrindo o painel" />;
  if (auth.state === "signed-out") return <Navigate to="/admin/entrar" replace />;
  if (auth.state !== "ready")
    return (
      <div className="mx-auto max-w-md px-4 py-20">
        <BrandLogo />
        <div className="my-8">
          {auth.state === "error" ? (
            <Notice tone="error" title="Não foi possível abrir o painel">
              {auth.message}
            </Notice>
          ) : (
            <Notice title="Acesso ainda não liberado">
              Sua conta existe, mas um administrador precisa ativá-la em Configurações, na aba
              Equipe.
            </Notice>
          )}
        </div>
        <Button variant="outline" onClick={() => void db().auth.signOut({ scope: "local" })}>
          Sair
        </Button>
      </div>
    );

  const name = auth.profile.full_name || auth.profile.email;
  return (
    <AuthProvider value={auth}>
      <div className="min-h-dvh lg:pl-60">
        <aside className="fixed inset-y-0 left-0 hidden w-60 lg:block">
          <Nav name={name} />
        </aside>
        <header className="sticky top-0 z-30 flex h-14 items-center gap-2 bg-sidebar px-2 text-sidebar-foreground lg:hidden">
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger aria-label="Abrir menu" className="grid size-11 place-items-center">
              <Menu className="size-6" strokeWidth={1.5} />
            </SheetTrigger>
            <SheetContent side="left" className="w-72 border-0 p-0 text-ivory">
              <SheetTitle className="sr-only">Menu do painel</SheetTitle>
              <SheetDescription className="sr-only">
                Seções do painel administrativo
              </SheetDescription>
              <Nav name={name} onNavigate={() => setOpen(false)} />
            </SheetContent>
          </Sheet>
          <BrandLogo className="w-32" />
          <Link
            to="/admin/cadastro"
            aria-label="Cadastrar produto com IA"
            className="ml-auto grid size-11 place-items-center text-gold"
          >
            <Camera className="size-5.5" strokeWidth={1.5} />
          </Link>
        </header>
        <main className="mx-auto max-w-6xl px-4 py-8 sm:px-8 lg:py-10">
          <Outlet />
        </main>
      </div>
    </AuthProvider>
  );
}
