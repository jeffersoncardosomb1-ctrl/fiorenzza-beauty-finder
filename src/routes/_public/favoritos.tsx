import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ProductGrid } from "@/components/public/product-card";
import { EmptyState, linkButton } from "@/components/public/shell";
import { Skeleton } from "@/components/ui/skeleton";
import { fetchByIds } from "@/lib/catalog";
import { useFavorites } from "@/lib/favorites";

export const Route = createFileRoute("/_public/favoritos")({
  head: () => ({
    meta: [
      { title: "Favoritos | Fiorenzza Beauty" },
      { name: "description", content: "Os produtos que você guardou neste aparelho." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Favorites,
});

function Favorites() {
  const { ids } = useFavorites();
  const { data, isPending, isError } = useQuery({
    queryKey: ["favoritos", ids],
    queryFn: () => fetchByIds(ids),
    placeholderData: (prev) => prev,
  });
  const products = data?.filter((p) => ids.includes(p.id)) ?? [];
  return (
    <div className="mx-auto max-w-6xl px-4 pt-10 sm:px-6">
      <h1 className="font-display text-3xl sm:text-4xl">Favoritos</h1>
      <p className="mt-2 text-sm text-muted-foreground">Guardados apenas neste aparelho.</p>
      <div className="pt-8">
        {isPending ? (
          <div className="grid grid-cols-2 gap-5 md:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="aspect-square" />
            ))}
          </div>
        ) : isError ? (
          <EmptyState title="Não foi possível carregar">
            Verifique sua conexão e abra esta página de novo.
          </EmptyState>
        ) : products.length ? (
          <ProductGrid products={products} />
        ) : (
          <EmptyState
            title="Sua seleção está vazia"
            action={
              <Link to="/catalogo" className={linkButton}>
                Explorar o catálogo
              </Link>
            }
          >
            Toque no coração de um produto para encontrá-lo aqui depois.
          </EmptyState>
        )}
      </div>
    </div>
  );
}
