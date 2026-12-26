import { createFileRoute, getRouteApi, Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import type { ReactNode } from "react";
import { BannerCarousel } from "@/components/public/banner-carousel";
import { ProductGrid } from "@/components/public/product-card";
import { EmptyState, linkButton, SearchForm } from "@/components/public/shell";
import { fetchHome, type CatalogFilters, shellFrom, whenReady } from "@/lib/catalog";
import { getOrigin } from "@/lib/origin";
import { publicUrl } from "@/lib/supabase";
import type { CatalogProduct } from "@/lib/types";

const parent = getRouteApi("/_public");

export const Route = createFileRoute("/_public/")({
  loader: async () => ({
    origin: getOrigin(),
    home: await whenReady(fetchHome),
  }),
  staleTime: 60_000,
  head: ({ loaderData, matches }) => {
    const shell = shellFrom(matches);
    const name = shell?.settings?.store_name ?? "Fiorenzza Beauty";
    const description =
      shell?.settings?.tagline || "Catálogo digital de perfumes, maquiagem e cuidados.";
    const image =
      publicUrl("banners", loaderData?.home?.banners[0]?.desktop_path) ??
      publicUrl("product-images", loaderData?.home?.featured[0]?.image_path);
    return {
      meta: [
        { title: `${name} | Catálogo digital` },
        { name: "description", content: description },
        { property: "og:title", content: `${name} | Catálogo digital` },
        { property: "og:description", content: description },
        { property: "og:type", content: "website" },
        ...(loaderData ? [{ property: "og:url", content: `${loaderData.origin}/` }] : []),
        ...(image
          ? [
              { property: "og:image", content: image },
              { name: "twitter:card", content: "summary_large_image" },
            ]
          : []),
      ],
      links: loaderData ? [{ rel: "canonical", href: `${loaderData.origin}/` }] : [],
    };
  },
  component: Home,
});

function Section({
  title,
  products,
  search,
}: {
  title: string;
  products: CatalogProduct[];
  search: CatalogFilters;
}) {
  if (!products.length) return null;
  return (
    <section className="mx-auto max-w-6xl px-4 pt-16 sm:px-6">
      <div className="mb-6 flex items-end justify-between gap-4 border-b pb-3">
        <h2 className="font-display text-2xl sm:text-3xl">{title}</h2>
        <SeeAll search={search}>Ver todos</SeeAll>
      </div>
      <ProductGrid products={products} />
    </section>
  );
}

function SeeAll({ search, children }: { search: CatalogFilters; children: ReactNode }) {
  return (
    <Link
      to="/catalogo"
      search={search}
      className="inline-flex shrink-0 items-center gap-1.5 py-1 text-sm text-gold-deep hover:text-ink"
    >
      {children} <ArrowRight className="size-4" aria-hidden="true" />
    </Link>
  );
}

function Home() {
  const { home } = Route.useLoaderData();
  const shell = parent.useLoaderData();
  if (!home || !shell) return null;
  const { settings, categories, brands } = shell;
  const roots = categories.filter((c) => !c.parent_id);
  const curated = home.featured.length + home.news.length + home.offers.length > 0;

  return (
    <>
      {home.banners.length > 0 ? (
        <>
          <h1 className="sr-only">{settings.store_name}</h1>
          <BannerCarousel banners={home.banners} />
        </>
      ) : (
        <section className="border-b bg-secondary">
          <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24">
            <h1 className="max-w-3xl font-display text-[clamp(2.5rem,9vw,5rem)] leading-[1.02] tracking-tight">
              {settings.store_name}
            </h1>
            <p className="mt-5 max-w-md text-lg text-muted-foreground">{settings.tagline}</p>
            <Link to="/catalogo" className={`${linkButton} mt-8`}>
              Ver o catálogo
            </Link>
          </div>
        </section>
      )}

      <div className="mx-auto max-w-6xl px-4 pt-6 sm:px-6 lg:hidden">
        <SearchForm />
      </div>

      {home.total === 0 ? (
        <EmptyState title="Novidades a caminho">
          Os primeiros produtos do catálogo serão publicados em breve.
        </EmptyState>
      ) : (
        <>
          <Section title="Em destaque" products={home.featured} search={{}} />
          <Section title="Lançamentos" products={home.news} search={{ novo: true }} />
          <Section title="Ofertas" products={home.offers} search={{ oferta: true }} />
          {!curated && <Section title="Chegaram há pouco" products={home.recent} search={{}} />}
        </>
      )}

      <section className="mx-auto max-w-6xl px-4 pt-20 sm:px-6">
        <h2 className="font-display text-2xl sm:text-3xl">Explore por categoria</h2>
        <ul className="mt-6 border-t">
          {roots.map((root) => {
            const subs = categories.filter((c) => c.parent_id === root.id);
            return (
              <li
                key={root.id}
                className="grid gap-x-8 gap-y-1 border-b py-5 md:grid-cols-[18rem_1fr] md:items-baseline"
              >
                <Link
                  to="/catalogo"
                  search={{ categoria: root.slug }}
                  className="font-display text-xl hover:text-gold-deep sm:text-2xl"
                >
                  {root.name}
                </Link>
                {subs.length > 0 && (
                  <div className="flex flex-wrap gap-x-5">
                    {subs.map((sub) => (
                      <Link
                        key={sub.id}
                        to="/catalogo"
                        search={{ categoria: root.slug, sub: sub.slug }}
                        className="py-1.5 text-sm text-muted-foreground hover:text-ink"
                      >
                        {sub.name}
                      </Link>
                    ))}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      {brands.length > 0 && (
        <section className="mx-auto max-w-6xl px-4 pt-20 sm:px-6">
          <h2 className="font-display text-2xl sm:text-3xl">Marcas</h2>
          <ul className="mt-6 flex flex-wrap gap-2">
            {brands.map((brand) => (
              <li key={brand.id}>
                <Link
                  to="/catalogo"
                  search={{ marca: brand.slug }}
                  className="inline-flex h-11 items-center border bg-card px-5 text-sm transition-colors hover:border-ink"
                >
                  {brand.name}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
