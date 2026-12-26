import { createFileRoute, Outlet } from "@tanstack/react-router";
import { BrandLogo } from "@/components/brand-logo";
import { PublicShell } from "@/components/public/shell";
import { fetchShell, whenReady } from "@/lib/catalog";
import { publicUrl } from "@/lib/supabase";

export const Route = createFileRoute("/_public")({
  loader: () => whenReady(fetchShell),
  staleTime: 5 * 60_000,
  head: ({ loaderData }) => {
    const favicon = publicUrl("brand-identity", loaderData?.settings.favicon_path);
    return {
      meta: loaderData
        ? [{ property: "og:site_name", content: loaderData.settings.store_name }]
        : [],
      links: favicon ? [{ rel: "icon", href: favicon }] : [],
    };
  },
  component: PublicLayout,
});

function PublicLayout() {
  const shell = Route.useLoaderData();
  // Antes de o banco ser conectado, o público vê uma página de abertura, sem produtos fictícios.
  if (!shell)
    return (
      <main className="grid min-h-dvh place-items-center px-6 text-center">
        <div>
          <BrandLogo className="items-center scale-150" />
          <span className="mx-auto mt-12 block h-px w-12 bg-gold" />
          <h1 className="mt-6 font-display text-2xl">Nosso catálogo está quase pronto</h1>
          <p className="mt-3 text-muted-foreground">Volte em breve para conhecer os produtos.</p>
        </div>
      </main>
    );
  return (
    <PublicShell shell={shell}>
      <Outlet />
    </PublicShell>
  );
}
