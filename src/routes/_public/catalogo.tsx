import { createFileRoute, getRouteApi, Link, useNavigate } from "@tanstack/react-router";
import { SlidersHorizontal, X } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { ProductGrid } from "@/components/public/product-card";
import { EmptyState, linkButton } from "@/components/public/shell";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import {
  fetchProducts,
  PAGE_SIZE,
  parseFilters,
  SORT_LABEL,
  type CatalogFilters,
  type Shell,
  type Sort,
  shellFrom,
  whenReady,
} from "@/lib/catalog";
import { decimalToInput, formatPrice, parseDecimal } from "@/lib/format";
import { getOrigin } from "@/lib/origin";

const parent = getRouteApi("/_public");

export const Route = createFileRoute("/_public/catalogo")({
  validateSearch: parseFilters,
  loaderDeps: ({ search }) => search,
  loader: async ({ deps }) => ({
    origin: getOrigin(),
    ...((await whenReady(() => fetchProducts(deps))) ?? { products: [], total: 0 }),
  }),
  staleTime: 30_000,
  head: ({ loaderData, matches, match }) => {
    const shell = shellFrom(matches);
    const store = shell?.settings.store_name ?? "Fiorenzza Beauty";
    const heading = shell ? headingFor(match.search, shell) : "Catálogo";
    const description = `${heading} no catálogo ${store}. Consulte detalhes e disponibilidade.`;
    // Combinações de filtro não viram páginas próprias nos buscadores: só categoria e marca.
    const { categoria, sub, marca, ...others } = match.search;
    const params = new URLSearchParams(
      Object.entries({ categoria, sub, marca }).filter((e): e is [string, string] => !!e[1]),
    ).toString();
    const url = `${loaderData?.origin ?? ""}/catalogo${params ? `?${params}` : ""}`;
    return {
      meta: [
        { title: `${heading} | ${store}` },
        { name: "description", content: description },
        { property: "og:title", content: `${heading} | ${store}` },
        { property: "og:description", content: description },
        { property: "og:url", content: url },
        ...(Object.keys(others).length ? [{ name: "robots", content: "noindex, follow" }] : []),
      ],
      links: [{ rel: "canonical", href: url }],
    };
  },
  component: CatalogPage,
});

function headingFor(f: CatalogFilters, shell: Shell) {
  if (f.q) return `Resultados para “${f.q}”`;
  const root = shell.categories.find((c) => c.slug === f.categoria);
  const sub = shell.categories.find((c) => c.slug === f.sub);
  if (sub) return root ? `${root.name}: ${sub.name}` : sub.name;
  if (root) return root.name;
  const brand = shell.brands.find((b) => b.slug === f.marca);
  if (brand) return brand.name;
  if (f.oferta) return "Ofertas";
  if (f.novo) return "Lançamentos";
  return "Todos os produtos";
}

/** Troca de filtro sempre volta para a primeira página. */
function useFilters() {
  const filters = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const set = (patch: { [K in keyof CatalogFilters]?: CatalogFilters[K] | undefined }) =>
    void navigate({
      search: (prev) => parseFilters({ ...prev, pagina: undefined, ...patch }),
      resetScroll: false,
    });
  return { filters, set };
}

const selectClass =
  "h-11 w-full rounded-none border border-input bg-card px-3 text-sm focus-visible:outline-2 focus-visible:outline-ring";

function Filters({ shell }: { shell: Shell }) {
  const { filters, set } = useFilters();
  const [min, setMin] = useState(decimalToInput(filters.min ?? null));
  const [max, setMax] = useState(decimalToInput(filters.max ?? null));
  useEffect(() => setMin(decimalToInput(filters.min ?? null)), [filters.min]);
  useEffect(() => setMax(decimalToInput(filters.max ?? null)), [filters.max]);
  const roots = shell.categories.filter((c) => !c.parent_id);
  const root = roots.find((c) => c.slug === filters.categoria);
  const subs = root ? shell.categories.filter((c) => c.parent_id === root.id) : [];
  const applyPrice = (e: FormEvent) => {
    e.preventDefault();
    set({ min: parseDecimal(min) ?? undefined, max: parseDecimal(max) ?? undefined });
  };
  return (
    <div className="space-y-6 text-sm">
      <label className="block space-y-2">
        <span className="font-medium">Categoria</span>
        <select
          className={selectClass}
          value={filters.categoria ?? ""}
          onChange={(e) => set({ categoria: e.target.value || undefined, sub: undefined })}
        >
          <option value="">Todas</option>
          {roots.map((c) => (
            <option key={c.id} value={c.slug}>
              {c.name}
            </option>
          ))}
        </select>
      </label>
      {subs.length > 0 && (
        <label className="block space-y-2">
          <span className="font-medium">Subcategoria</span>
          <select
            className={selectClass}
            value={filters.sub ?? ""}
            onChange={(e) => set({ sub: e.target.value || undefined })}
          >
            <option value="">Todas</option>
            {subs.map((c) => (
              <option key={c.id} value={c.slug}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
      )}
      {shell.brands.length > 0 && (
        <label className="block space-y-2">
          <span className="font-medium">Marca</span>
          <select
            className={selectClass}
            value={filters.marca ?? ""}
            onChange={(e) => set({ marca: e.target.value || undefined })}
          >
            <option value="">Todas</option>
            {shell.brands.map((b) => (
              <option key={b.id} value={b.slug}>
                {b.name}
              </option>
            ))}
          </select>
        </label>
      )}
      {shell.settings.show_prices && (
        <form onSubmit={applyPrice} className="space-y-2">
          <fieldset>
            <legend className="mb-2 font-medium">Faixa de preço (R$)</legend>
            <div className="flex items-center gap-2">
              <input
                inputMode="decimal"
                aria-label="Preço mínimo"
                placeholder="De"
                value={min}
                onChange={(e) => setMin(e.target.value)}
                className={selectClass}
              />
              <input
                inputMode="decimal"
                aria-label="Preço máximo"
                placeholder="Até"
                value={max}
                onChange={(e) => setMax(e.target.value)}
                className={selectClass}
              />
            </div>
          </fieldset>
          <button
            type="submit"
            className="h-10 w-full border border-ink font-medium hover:bg-ink hover:text-ivory"
          >
            Aplicar preço
          </button>
        </form>
      )}
      <div className="space-y-1">
        {(
          [
            ["disponivel", "Somente disponíveis"],
            ["oferta", "Em oferta"],
            ["novo", "Lançamentos"],
          ] as const
        ).map(([key, label]) => (
          <label key={key} className="flex min-h-9 items-center gap-3">
            <Checkbox
              checked={!!filters[key]}
              onCheckedChange={(checked) => set({ [key]: checked === true ? true : undefined })}
            />
            {label}
          </label>
        ))}
      </div>
    </div>
  );
}

function ActiveFilters({ shell }: { shell: Shell }) {
  const { filters, set } = useFilters();
  const chips: [string, () => void][] = [];
  const category = shell.categories.find((c) => c.slug === filters.categoria);
  const sub = shell.categories.find((c) => c.slug === filters.sub);
  const brand = shell.brands.find((b) => b.slug === filters.marca);
  if (filters.q) chips.push([`“${filters.q}”`, () => set({ q: undefined })]);
  if (category) chips.push([category.name, () => set({ categoria: undefined, sub: undefined })]);
  if (sub) chips.push([sub.name, () => set({ sub: undefined })]);
  if (brand) chips.push([brand.name, () => set({ marca: undefined })]);
  if (filters.min)
    chips.push([`A partir de ${formatPrice(filters.min)}`, () => set({ min: undefined })]);
  if (filters.max) chips.push([`Até ${formatPrice(filters.max)}`, () => set({ max: undefined })]);
  if (filters.disponivel) chips.push(["Disponíveis", () => set({ disponivel: undefined })]);
  if (filters.oferta) chips.push(["Em oferta", () => set({ oferta: undefined })]);
  if (filters.novo) chips.push(["Lançamentos", () => set({ novo: undefined })]);
  if (!chips.length) return null;
  return (
    <ul className="mb-6 flex flex-wrap gap-2" aria-label="Filtros aplicados">
      {chips.map(([label, remove]) => (
        <li key={label}>
          <button
            type="button"
            onClick={remove}
            aria-label={`Remover filtro ${label}`}
            className="inline-flex h-9 items-center gap-2 bg-secondary px-3 text-sm hover:bg-beige"
          >
            {label} <X className="size-3.5" />
          </button>
        </li>
      ))}
    </ul>
  );
}

function CatalogPage() {
  const { products, total } = Route.useLoaderData();
  const shell = parent.useLoaderData();
  const { filters, set } = useFilters();
  if (!shell) return null;
  const page = filters.pagina ?? 1;
  const pages = Math.ceil(total / PAGE_SIZE);
  return (
    <div className="mx-auto max-w-6xl px-4 pt-10 sm:px-6">
      <h1 className="font-display text-3xl sm:text-4xl">{headingFor(filters, shell)}</h1>
      <div className="mt-6 flex items-center justify-between gap-3 border-b pb-4">
        <p className="hidden text-sm text-muted-foreground sm:block" aria-live="polite">
          {total === 1 ? "1 produto" : `${total} produtos`}
        </p>
        <Sheet>
          <SheetTrigger className="inline-flex h-11 items-center gap-2 border border-input bg-card px-4 text-sm lg:hidden">
            <SlidersHorizontal className="size-4" /> Filtrar
          </SheetTrigger>
          <SheetContent side="left" className="w-[88vw] max-w-sm overflow-y-auto bg-background">
            <SheetTitle className="font-display text-xl font-normal">Filtrar</SheetTitle>
            <SheetDescription aria-live="polite">
              {total === 1 ? "1 produto encontrado" : `${total} produtos encontrados`}
            </SheetDescription>
            <div className="mt-4">
              <Filters shell={shell} />
            </div>
          </SheetContent>
        </Sheet>
        <label className="flex items-center gap-2 text-sm">
          <span className="sr-only sm:not-sr-only sm:whitespace-nowrap sm:text-muted-foreground">
            Ordenar por
          </span>
          <select
            className={`${selectClass} w-auto`}
            value={filters.ordem ?? "recentes"}
            onChange={(e) =>
              set({ ordem: e.target.value === "recentes" ? undefined : (e.target.value as Sort) })
            }
          >
            {(Object.keys(SORT_LABEL) as Sort[])
              .filter((key) => shell.settings.show_prices || !key.endsWith("preco"))
              .map((key) => (
                <option key={key} value={key}>
                  {SORT_LABEL[key]}
                </option>
              ))}
          </select>
        </label>
      </div>
      <div className="grid gap-10 pt-6 lg:grid-cols-[14rem_1fr]">
        <aside className="hidden lg:block" aria-label="Filtros">
          <Filters shell={shell} />
        </aside>
        <div>
          <ActiveFilters shell={shell} />
          {products.length ? (
            <ProductGrid products={products} eager={4} />
          ) : (
            <EmptyState
              title="Nada por aqui"
              action={
                <Link to="/catalogo" className={linkButton}>
                  Ver todos os produtos
                </Link>
              }
            >
              Nenhum produto corresponde a esta seleção. Remova um filtro ou busque por outro termo.
            </EmptyState>
          )}
          {pages > 1 && (
            <nav
              className="mt-12 flex items-center justify-center gap-6 text-sm"
              aria-label="Páginas"
            >
              {page > 1 && (
                <Link
                  to="/catalogo"
                  search={parseFilters({ ...filters, pagina: page - 1 })}
                  className="py-3 underline underline-offset-4"
                >
                  Anterior
                </Link>
              )}
              <span className="text-muted-foreground">
                Página {page} de {pages}
              </span>
              {page < pages && (
                <Link
                  to="/catalogo"
                  search={parseFilters({ ...filters, pagina: page + 1 })}
                  className="py-3 underline underline-offset-4"
                >
                  Próxima
                </Link>
              )}
            </nav>
          )}
        </div>
      </div>
    </div>
  );
}
