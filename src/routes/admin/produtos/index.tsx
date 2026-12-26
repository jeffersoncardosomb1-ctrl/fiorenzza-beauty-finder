import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
  Camera,
  ImageOff,
  LayoutGrid,
  MoreHorizontal,
  Search,
  Table as TableIcon,
} from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useMe } from "@/components/admin/auth-context";
import {
  BusyButton,
  Empty,
  fromLocalInput,
  Loading,
  nativeSelect,
  PageHeader,
  QueryError,
  StatusBadge,
  useAction,
} from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  ADMIN_LIST_COLUMNS,
  brandsQuery,
  categoriesQuery,
  duplicateProduct,
  errorMessage,
  type ProductRow,
} from "@/lib/admin";
import { formatPrice, formatSize, parseDecimal, searchTerms, STATUS_LABEL } from "@/lib/format";
import { db, publicUrl } from "@/lib/supabase";
import type { ProductStatus } from "@/lib/types";
import { cn } from "@/lib/utils";

const PAGE = 30;

export interface ProductListSearch {
  q?: string;
  marca?: string;
  categoria?: string;
  status?: ProductStatus;
  disponivel?: "sim" | "nao";
  promocao?: boolean;
  min?: number;
  max?: number;
  pagina?: number;
  ver?: "cartoes";
}

function parseSearch(s: Record<string, unknown>): ProductListSearch {
  const out: ProductListSearch = {};
  for (const key of ["q", "marca", "categoria"] as const) {
    const v = s[key];
    if ((typeof v === "string" || typeof v === "number") && v !== "") out[key] = String(v);
  }
  const status = s["status"];
  if (typeof status === "string" && Object.hasOwn(STATUS_LABEL, status))
    out.status = status as ProductStatus;
  if (s["disponivel"] === "sim" || s["disponivel"] === "nao") out.disponivel = s["disponivel"];
  if (s["promocao"] === true) out.promocao = true;
  if (s["ver"] === "cartoes") out.ver = "cartoes";
  for (const key of ["min", "max", "pagina"] as const) {
    const n = Number(s[key]);
    if (s[key] != null && Number.isFinite(n) && n > 0)
      out[key] = key === "pagina" ? Math.floor(n) : n;
  }
  return out;
}

export const Route = createFileRoute("/admin/produtos/")({
  validateSearch: parseSearch,
  component: Products,
});

async function fetchList(f: ProductListSearch) {
  let query = db().from("admin_products").select(ADMIN_LIST_COLUMNS, { count: "exact" });
  for (const term of searchTerms(f.q ?? "")) query = query.ilike("search_doc", `%${term}%`);
  if (f.marca) query = query.eq("brand_id", f.marca);
  if (f.categoria) query = query.eq("category_id", f.categoria);
  query = f.status ? query.eq("status", f.status) : query.neq("status", "archived");
  if (f.disponivel) query = query.eq("is_available", f.disponivel === "sim");
  if (f.promocao) query = query.not("sale_price", "is", null);
  if (f.min) query = query.gte("effective_price", f.min);
  if (f.max) query = query.lte("effective_price", f.max);
  const from = ((f.pagina ?? 1) - 1) * PAGE;
  const { data, count, error } = await query
    .order("created_at", { ascending: false })
    .order("id")
    .range(from, from + PAGE - 1);
  if (error && error.code !== "PGRST103") throw error;
  return { rows: (data ?? []) as unknown as ProductRow[], total: count ?? 0 };
}

type Patch = (row: ProductRow) => Record<string, unknown>;

/** Aplica item a item: uma exigência não atendida em um produto não impede os outros. */
async function applyToAll(rows: ProductRow[], patch: Patch) {
  const failures: string[] = [];
  let done = 0;
  for (const row of rows) {
    const { data, error } = await db()
      .from("products")
      .update(patch(row))
      .eq("id", row.id)
      .select("id");
    if (error || !data?.length)
      failures.push(`${row.name}: ${error ? errorMessage(error) : "sem permissão."}`);
    else done++;
  }
  return { done, failures };
}

function Products() {
  const filters = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const { can } = useMe();
  const [selected, setSelected] = useState<Map<string, ProductRow>>(new Map());
  const [dialog, setDialog] = useState<"category" | "promo" | null>(null);
  const { data: categories = [] } = useQuery(categoriesQuery);
  const { data: brands = [] } = useQuery(brandsQuery);
  const list = useQuery({
    queryKey: ["products", filters],
    queryFn: () => fetchList(filters),
    placeholderData: keepPreviousData,
  });
  const set = (patch: { [K in keyof ProductListSearch]?: ProductListSearch[K] | undefined }) => {
    void navigate({
      search: (prev) => parseSearch({ ...prev, pagina: undefined, ...patch }),
      replace: true,
    });
  };
  const [text, setText] = useState(filters.q ?? "");
  useEffect(() => {
    if (text === (filters.q ?? "")) return;
    const timer = setTimeout(() => set({ q: text || undefined }), 350);
    return () => clearTimeout(timer);
  });

  const bulk = useAction(
    ({ rows, patch }: { rows: ProductRow[]; patch: Patch }) => applyToAll(rows, patch),
    {
      keys: ["products", "dashboard", "product"],
      onSuccess: ({ done, failures }) => {
        setSelected(new Map());
        setDialog(null);
        if (done)
          toast.success(done === 1 ? "1 produto atualizado." : `${done} produtos atualizados.`);
        if (failures.length)
          toast.error(
            `${failures.length} não ${failures.length === 1 ? "atualizado" : "atualizados"}`,
            {
              description: failures.slice(0, 4).join(" "),
              duration: 12_000,
            },
          );
      },
    },
  );
  const duplicate = useAction(duplicateProduct, {
    success: "Cópia criada como rascunho.",
    keys: ["products", "dashboard"],
    onSuccess: (id) => void navigate({ to: "/admin/produtos/$id", params: { id } }),
  });
  const run = (rows: ProductRow[], patch: Patch) => bulk.mutate({ rows, patch });

  const rows = list.data?.rows ?? [];
  const chosen = [...selected.values()];
  const toggle = (row: ProductRow) =>
    setSelected((prev) => {
      const next = new Map(prev);
      if (!next.delete(row.id)) next.set(row.id, row);
      return next;
    });
  const allOnPage = rows.length > 0 && rows.every((r) => selected.has(r.id));
  const toggleAll = () => setSelected(allOnPage ? new Map() : new Map(rows.map((r) => [r.id, r])));
  const page = filters.pagina ?? 1;
  const pages = Math.ceil((list.data?.total ?? 0) / PAGE);
  const hasFilters = Object.keys(filters).some((k) => k !== "ver" && k !== "pagina");

  const menu = (row: ProductRow) => (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button size="icon" variant="ghost" aria-label={`Ações para ${row.name}`}>
          <MoreHorizontal />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem asChild>
          <Link to="/admin/produtos/$id" params={{ id: row.id }}>
            Editar
          </Link>
        </DropdownMenuItem>
        {can("publish") &&
          (row.status === "published" ? (
            <DropdownMenuItem onSelect={() => run([row], () => ({ status: "draft" }))}>
              Despublicar
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem onSelect={() => run([row], () => ({ status: "published" }))}>
              Publicar
            </DropdownMenuItem>
          ))}
        {row.status === "published" && (
          <DropdownMenuItem asChild>
            <a href={`/produto/${row.slug}`} target="_blank" rel="noreferrer">
              Ver no catálogo
            </a>
          </DropdownMenuItem>
        )}
        <DropdownMenuItem onSelect={() => run([row], () => ({ is_available: !row.is_available }))}>
          Marcar como {row.is_available ? "indisponível" : "disponível"}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => duplicate.mutate(row.id)}>Duplicar</DropdownMenuItem>
        {row.status === "archived" ? (
          <DropdownMenuItem onSelect={() => run([row], () => ({ status: "draft" }))}>
            Restaurar como rascunho
          </DropdownMenuItem>
        ) : (
          <DropdownMenuItem onSelect={() => run([row], () => ({ status: "archived" }))}>
            Arquivar
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );

  return (
    <>
      <PageHeader title="Produtos">
        <Button asChild>
          <Link to="/admin/cadastro">
            <Camera /> Cadastrar com IA
          </Link>
        </Button>
      </PageHeader>

      <div className="mb-5 grid grid-cols-2 gap-2 md:grid-cols-4">
        <div className="relative col-span-2">
          <Search className="absolute left-3 top-3 size-4 text-muted-foreground" />
          <Input
            type="search"
            aria-label="Buscar por nome, código ou código de barras"
            placeholder="Nome, código interno ou código de barras"
            value={text}
            onChange={(e) => setText(e.target.value)}
            className="pl-9"
          />
        </div>
        <select
          aria-label="Marca"
          className={nativeSelect}
          value={filters.marca ?? ""}
          onChange={(e) => set({ marca: e.target.value || undefined })}
        >
          <option value="">Todas as marcas</option>
          {brands.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>
        <select
          aria-label="Categoria"
          className={nativeSelect}
          value={filters.categoria ?? ""}
          onChange={(e) => set({ categoria: e.target.value || undefined })}
        >
          <option value="">Todas as categorias</option>
          {categories
            .filter((c) => !c.parent_id)
            .map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
        </select>
        <select
          aria-label="Situação"
          className={nativeSelect}
          value={filters.status ?? ""}
          onChange={(e) =>
            set({ status: (e.target.value || undefined) as ProductStatus | undefined })
          }
        >
          <option value="">Todas, menos arquivados</option>
          {Object.entries(STATUS_LABEL).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <select
          aria-label="Disponibilidade"
          className={nativeSelect}
          value={filters.disponivel ?? ""}
          onChange={(e) =>
            set({ disponivel: (e.target.value || undefined) as "sim" | "nao" | undefined })
          }
        >
          <option value="">Qualquer disponibilidade</option>
          <option value="sim">Disponíveis</option>
          <option value="nao">Indisponíveis</option>
        </select>
        <div className="flex gap-2">
          <Input
            key={`min${filters.min}`}
            inputMode="decimal"
            aria-label="Preço mínimo"
            placeholder="R$ de"
            defaultValue={filters.min ?? ""}
            onBlur={(e) => set({ min: parseDecimal(e.target.value) ?? undefined })}
          />
          <Input
            key={`max${filters.max}`}
            inputMode="decimal"
            aria-label="Preço máximo"
            placeholder="R$ até"
            defaultValue={filters.max ?? ""}
            onBlur={(e) => set({ max: parseDecimal(e.target.value) ?? undefined })}
          />
        </div>
        <div className="flex items-center justify-between gap-2">
          <label className="flex items-center gap-2 text-sm">
            <Checkbox
              checked={!!filters.promocao}
              onCheckedChange={(v) => set({ promocao: v === true ? true : undefined })}
            />{" "}
            Em promoção
          </label>
          <div className="flex border">
            {(
              [
                [undefined, TableIcon, "Ver em tabela"],
                ["cartoes", LayoutGrid, "Ver em cartões"],
              ] as const
            ).map(([value, Icon, label]) => (
              <button
                key={label}
                type="button"
                aria-label={label}
                aria-pressed={filters.ver === value}
                onClick={() =>
                  void navigate({
                    search: (prev) => parseSearch({ ...prev, ver: value }),
                    replace: true,
                  })
                }
                className={cn(
                  "grid size-9 place-items-center",
                  filters.ver === value ? "bg-ink text-ivory" : "bg-card",
                )}
              >
                <Icon className="size-4" />
              </button>
            ))}
          </div>
        </div>
      </div>

      {chosen.length > 0 && (
        <div className="sticky top-14 z-20 mb-4 flex flex-wrap items-center gap-2 bg-ink p-3 text-sm text-ivory lg:top-0">
          <span className="mr-2 font-medium tabular-nums">
            {chosen.length} {chosen.length === 1 ? "selecionado" : "selecionados"}
          </span>
          {(
            [
              ...(can("publish")
                ? ([
                    ["Publicar", () => run(chosen, () => ({ status: "published" }))],
                    [
                      "Despublicar",
                      () =>
                        run(
                          chosen.filter((r) => r.status === "published"),
                          () => ({ status: "draft" }),
                        ),
                    ],
                  ] as const)
                : []),
              ["Disponível", () => run(chosen, () => ({ is_available: true }))],
              ["Indisponível", () => run(chosen, () => ({ is_available: false }))],
              ["Categoria", () => setDialog("category")],
              ["Promoção", () => setDialog("promo")],
              ["Arquivar", () => run(chosen, () => ({ status: "archived" }))],
            ] as [string, () => void][]
          ).map(([label, action]) => (
            <button
              key={label}
              type="button"
              disabled={bulk.isPending}
              onClick={action}
              className="h-9 border border-ivory/30 px-3 hover:bg-ivory hover:text-ink disabled:opacity-50"
            >
              {label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setSelected(new Map())}
            className="ml-auto h-9 px-2 underline underline-offset-4"
          >
            Limpar
          </button>
        </div>
      )}

      {list.isError ? (
        <QueryError error={list.error} retry={() => void list.refetch()} />
      ) : list.isPending ? (
        <Loading />
      ) : !rows.length ? (
        hasFilters ? (
          <Empty
            title="Nenhum produto com estes filtros"
            action={
              <Button
                variant="outline"
                onClick={() => {
                  setText("");
                  void navigate({ search: {} });
                }}
              >
                Limpar filtros
              </Button>
            }
          />
        ) : (
          <Empty
            title="Nenhum produto cadastrado"
            action={
              <Button asChild>
                <Link to="/admin/cadastro">Fotografar o primeiro produto</Link>
              </Button>
            }
          >
            Os produtos que você cadastrar aparecem aqui.
          </Empty>
        )
      ) : (
        <>
          <p className="mb-2 text-sm text-muted-foreground" aria-live="polite">
            {list.data.total === 1 ? "1 produto" : `${list.data.total} produtos`}
          </p>
          {filters.ver === "cartoes" ? (
            <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
              {rows.map((row) => (
                <li
                  key={row.id}
                  className={cn(
                    "relative border bg-card",
                    selected.has(row.id) && "outline-2 outline-gold",
                  )}
                >
                  <span className="absolute left-2 top-2 z-10 grid size-8 place-items-center bg-card/90">
                    <Checkbox
                      aria-label={`Selecionar ${row.name}`}
                      checked={selected.has(row.id)}
                      onCheckedChange={() => toggle(row)}
                    />
                  </span>
                  <Link to="/admin/produtos/$id" params={{ id: row.id }} className="block">
                    <Thumb row={row} className="aspect-square w-full border-b" />
                    <div className="p-3">
                      <StatusBadge status={row.status} />
                      <p className="mt-2 line-clamp-2 text-sm font-medium">{row.name}</p>
                      <p className="text-xs text-muted-foreground">{row.brand_name}</p>
                    </div>
                  </Link>
                  <div className="flex items-center justify-between pb-2 pl-3 pr-1">
                    <RowPrice row={row} />
                    {menu(row)}
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <div className="overflow-x-auto border bg-card">
              <table className="w-full text-sm">
                <thead className="border-b text-left text-muted-foreground">
                  <tr>
                    <th className="w-11 p-3">
                      <Checkbox
                        aria-label="Selecionar todos desta página"
                        checked={allOnPage}
                        onCheckedChange={toggleAll}
                      />
                    </th>
                    <th className="p-3 font-medium">Produto</th>
                    <th className="hidden p-3 font-medium lg:table-cell">Categoria</th>
                    <th className="hidden p-3 text-right font-medium sm:table-cell">Preço</th>
                    <th className="hidden p-3 font-medium md:table-cell">Situação</th>
                    <th className="w-12 p-1" aria-label="Ações" />
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {rows.map((row) => (
                    <tr key={row.id} className={cn(selected.has(row.id) && "bg-secondary")}>
                      <td className="p-3">
                        <Checkbox
                          aria-label={`Selecionar ${row.name}`}
                          checked={selected.has(row.id)}
                          onCheckedChange={() => toggle(row)}
                        />
                      </td>
                      <td className="p-3">
                        <Link
                          to="/admin/produtos/$id"
                          params={{ id: row.id }}
                          className="flex items-center gap-3"
                        >
                          <Thumb row={row} className="size-13 shrink-0 border" />
                          <span className="min-w-0">
                            <span className="line-clamp-2 font-medium">{row.name}</span>
                            <span className="block text-xs text-muted-foreground">
                              {[
                                row.brand_name,
                                formatSize(row.size_value, row.size_unit),
                                row.internal_code,
                              ]
                                .filter(Boolean)
                                .join(" · ")}
                            </span>
                            <span className="mt-1 flex flex-wrap items-center gap-2 md:hidden">
                              <StatusBadge status={row.status} />
                              <span className="sm:hidden">
                                <RowPrice row={row} />
                              </span>
                            </span>
                          </span>
                        </Link>
                      </td>
                      <td className="hidden p-3 lg:table-cell">
                        {row.category_name ?? "Sem categoria"}
                        {row.subcategory_name && (
                          <span className="block text-xs text-muted-foreground">
                            {row.subcategory_name}
                          </span>
                        )}
                      </td>
                      <td className="hidden p-3 text-right sm:table-cell">
                        <RowPrice row={row} />
                      </td>
                      <td className="hidden p-3 md:table-cell">
                        <StatusBadge status={row.status} />
                        {!row.is_available && (
                          <span className="mt-1 block text-xs text-destructive">Indisponível</span>
                        )}
                      </td>
                      <td className="p-1">{menu(row)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {pages > 1 && (
            <div className="mt-5 flex items-center justify-center gap-4 text-sm">
              <Button
                variant="outline"
                disabled={page <= 1}
                onClick={() => set({ pagina: page - 1 })}
              >
                Anterior
              </Button>
              Página {page} de {pages}
              <Button
                variant="outline"
                disabled={page >= pages}
                onClick={() => set({ pagina: page + 1 })}
              >
                Próxima
              </Button>
            </div>
          )}
        </>
      )}

      <Dialog open={dialog !== null} onOpenChange={(open) => !open && setDialog(null)}>
        <DialogContent>
          {dialog === "category" ? (
            <BulkCategory
              count={chosen.length}
              busy={bulk.isPending}
              apply={(patch) => run(chosen, () => patch)}
            />
          ) : (
            <BulkPromo rows={chosen} busy={bulk.isPending} apply={(patch) => run(chosen, patch)} />
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

function Thumb({ row, className }: { row: ProductRow; className: string }) {
  return row.thumb_path ? (
    <img
      src={publicUrl("product-images", row.thumb_path)}
      alt=""
      loading="lazy"
      className={cn("object-contain", className)}
    />
  ) : (
    <span className={cn("grid place-items-center text-beige", className)}>
      <ImageOff className="size-4" />
    </span>
  );
}

function RowPrice({ row }: { row: ProductRow }) {
  if (row.price == null) return <span className="text-sm text-muted-foreground">Sem preço</span>;
  return (
    <span className="text-sm tabular-nums">
      {row.sale_price != null && (
        <s className="mr-1.5 text-xs text-muted-foreground">{formatPrice(row.price)}</s>
      )}
      {formatPrice(row.sale_price ?? row.price)}
    </span>
  );
}

function BulkCategory({
  count,
  busy,
  apply,
}: {
  count: number;
  busy: boolean;
  apply: (patch: Record<string, unknown>) => void;
}) {
  const { data: categories = [] } = useQuery(categoriesQuery);
  const [root, setRoot] = useState("");
  const [sub, setSub] = useState("");
  const subs = categories.filter((c) => c.parent_id && c.parent_id === root);
  return (
    <div className="space-y-5">
      <div>
        <DialogTitle className="font-display text-xl font-normal">Alterar categoria</DialogTitle>
        <DialogDescription>
          {count === 1 ? "1 produto será movido." : `${count} produtos serão movidos.`}
        </DialogDescription>
      </div>
      <select
        aria-label="Categoria"
        className={nativeSelect}
        value={root}
        onChange={(e) => {
          setRoot(e.target.value);
          setSub("");
        }}
      >
        <option value="">Selecione a categoria</option>
        {categories
          .filter((c) => !c.parent_id)
          .map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
      </select>
      <select
        aria-label="Subcategoria"
        className={nativeSelect}
        disabled={!subs.length}
        value={sub}
        onChange={(e) => setSub(e.target.value)}
      >
        <option value="">Sem subcategoria</option>
        {subs.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </select>
      <BusyButton
        busy={busy}
        disabled={!root}
        onClick={() => apply({ category_id: root, subcategory_id: sub || null })}
      >
        Mover produtos
      </BusyButton>
    </div>
  );
}

function BulkPromo({
  rows,
  busy,
  apply,
}: {
  rows: ProductRow[];
  busy: boolean;
  apply: (patch: Patch) => void;
}) {
  const [percent, setPercent] = useState("");
  const [ends, setEnds] = useState("");
  const off = parseDecimal(percent);
  const valid = off != null && off < 100;
  const withoutPrice = rows.filter((r) => r.price == null).length;
  return (
    <div className="space-y-5">
      <div>
        <DialogTitle className="font-display text-xl font-normal">Aplicar promoção</DialogTitle>
        <DialogDescription>
          O desconto é calculado sobre o preço normal de cada produto. Para campanhas com nome e
          período, use Promoções.
        </DialogDescription>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-2">
          <Label htmlFor="off">Desconto (%)</Label>
          <Input
            id="off"
            inputMode="decimal"
            value={percent}
            onChange={(e) => setPercent(e.target.value)}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="ends">Válida até (opcional)</Label>
          <Input
            id="ends"
            type="datetime-local"
            value={ends}
            onChange={(e) => setEnds(e.target.value)}
          />
        </div>
      </div>
      {withoutPrice > 0 && (
        <p className="text-sm text-destructive">
          {withoutPrice} sem preço normal não {withoutPrice === 1 ? "receberá" : "receberão"} o
          desconto.
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <BusyButton
          busy={busy}
          disabled={!valid}
          onClick={() =>
            apply((row) =>
              row.price == null
                ? { promo_price: 0.01 }
                : {
                    promo_price: Math.max(0.01, Math.round(row.price * (100 - off!)) / 100),
                    promo_ends_at: fromLocalInput(ends),
                  },
            )
          }
        >
          Aplicar desconto
        </BusyButton>
        <Button
          variant="outline"
          disabled={busy}
          onClick={() => apply(() => ({ promo_price: null, promo_ends_at: null }))}
        >
          Remover promoção
        </Button>
      </div>
    </div>
  );
}
