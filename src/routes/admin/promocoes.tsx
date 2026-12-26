import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Plus, Search, X } from "lucide-react";
import { useState } from "react";
import { useMe } from "@/components/admin/auth-context";
import {
  BusyButton,
  Confirm,
  Empty,
  fromLocalInput,
  Loading,
  nativeSelect,
  Notice,
  PageHeader,
  Panel,
  QueryError,
  toLocalInput,
  useAction,
} from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { promotionsQuery } from "@/lib/admin";
import { formatDateTime, formatPrice, parseDecimal, priceToInput, searchTerms } from "@/lib/format";
import { db } from "@/lib/supabase";
import type { Promotion } from "@/lib/types";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/admin/promocoes")({ component: Promotions });

/** Situação real: o período manda, mesmo quando a campanha está marcada como ativa. */
function phase(p: Promotion): { label: string; live: boolean } {
  if (p.status === "draft") return { label: "Rascunho", live: false };
  if (p.status === "paused") return { label: "Pausada", live: false };
  const now = Date.now();
  if (now >= Date.parse(p.ends_at)) return { label: "Encerrada", live: false };
  if (now < Date.parse(p.starts_at)) return { label: "Agendada", live: false };
  return { label: "Em andamento", live: true };
}

function Promotions() {
  const { can } = useMe();
  const editable = can("marketing");
  const { data, isPending, error, refetch } = useQuery(promotionsQuery);
  const [editing, setEditing] = useState<Promotion | "new" | null>(null);
  const remove = useAction(
    (id: string) => Promise.resolve(db().from("promotions").delete().eq("id", id).throwOnError()),
    {
      success: "Promoção excluída.",
      keys: ["promotions", "products", "dashboard"],
    },
  );
  if (editing)
    return (
      <Editor
        key={editing === "new" ? "new" : editing.id}
        promotion={editing === "new" ? null : editing}
        close={() => setEditing(null)}
      />
    );
  return (
    <>
      <PageHeader
        title="Promoções"
        description="O preço promocional sai do catálogo automaticamente quando o período termina."
      >
        {editable && (
          <Button onClick={() => setEditing("new")}>
            <Plus /> Nova promoção
          </Button>
        )}
      </PageHeader>
      {error ? (
        <QueryError error={error} retry={() => void refetch()} />
      ) : isPending ? (
        <Loading />
      ) : !data.length ? (
        <Empty title="Nenhuma campanha criada">
          Reúna produtos com preço especial por um período definido.
        </Empty>
      ) : (
        <ul className="divide-y border bg-card">
          {data.map((p) => {
            const { label, live } = phase(p);
            return (
              <li key={p.id} className="flex flex-wrap items-center gap-x-4 gap-y-3 p-4 sm:px-6">
                <div className="min-w-0 flex-1 basis-60">
                  <p className="font-medium">{p.name}</p>
                  <p className="text-sm text-muted-foreground">
                    {formatDateTime(p.starts_at)} até {formatDateTime(p.ends_at)}
                  </p>
                </div>
                <span className="text-sm text-muted-foreground">
                  {p.promotion_products.length === 1
                    ? "1 produto"
                    : `${p.promotion_products.length} produtos`}
                </span>
                <span
                  className={cn(
                    "px-2 py-0.5 text-xs font-medium",
                    live ? "bg-ink text-ivory" : "bg-muted text-muted-foreground",
                  )}
                >
                  {label}
                </span>
                {editable && (
                  <div className="flex gap-1">
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-9"
                      onClick={() => setEditing(p)}
                    >
                      Editar
                    </Button>
                    <Confirm
                      trigger={
                        <Button variant="ghost" size="sm" className="h-9">
                          Excluir
                        </Button>
                      }
                      title={`Excluir “${p.name}”?`}
                      description="Os produtos voltam ao preço normal imediatamente."
                      confirm="Excluir"
                      destructive
                      onConfirm={() => remove.mutate(p.id)}
                    />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

interface Item {
  id: string;
  name: string;
  price: number | null;
}

function Editor({ promotion, close }: { promotion: Promotion | null; close: () => void }) {
  const [name, setName] = useState(promotion?.name ?? "");
  const [status, setStatus] = useState<Promotion["status"]>(promotion?.status ?? "active");
  const [starts, setStarts] = useState(
    toLocalInput(promotion?.starts_at ?? new Date().toISOString()),
  );
  const [ends, setEnds] = useState(toLocalInput(promotion?.ends_at ?? null));
  const [prices, setPrices] = useState<Record<string, string>>(
    Object.fromEntries(
      promotion?.promotion_products.map((i) => [i.product_id, priceToInput(i.promo_price)]) ?? [],
    ),
  );
  const [added, setAdded] = useState<Item[]>([]);
  const [term, setTerm] = useState("");
  const [percent, setPercent] = useState("");

  const initialIds = promotion?.promotion_products.map((i) => i.product_id) ?? [];
  const initial = useQuery({
    queryKey: ["products", "promotion", promotion?.id],
    enabled: initialIds.length > 0,
    queryFn: async () => {
      const { data } = await db()
        .from("products")
        .select("id,name,price")
        .in("id", initialIds)
        .throwOnError();
      return data as Item[];
    },
  });
  const terms = searchTerms(term);
  const search = useQuery({
    queryKey: ["products", "picker", terms],
    enabled: terms.length > 0,
    queryFn: async () => {
      let query = db()
        .from("admin_products")
        .select("id,name,price")
        .neq("status", "archived")
        .not("price", "is", null);
      for (const t of terms) query = query.ilike("search_doc", `%${t}%`);
      const { data } = await query.order("name").limit(10).throwOnError();
      return data as Item[];
    },
  });
  const items = [...(initial.data ?? []), ...added].filter((i) => i.id in prices);
  const invalid = items.filter((i) => {
    const promo = parseDecimal(prices[i.id] ?? "");
    return promo == null || i.price == null || promo >= i.price;
  });
  const periodOk = !!starts && !!ends && ends > starts;
  const save = useAction(
    () =>
      Promise.resolve(
        db()
          .rpc("save_promotion", {
            p_id: promotion?.id ?? null,
            p_name: name,
            p_starts_at: fromLocalInput(starts),
            p_ends_at: fromLocalInput(ends),
            p_status: status,
            p_items: items.map((i) => ({
              product_id: i.id,
              promo_price: parseDecimal(prices[i.id]!),
            })),
          })
          .throwOnError(),
      ),
    { success: "Promoção salva.", keys: ["promotions", "products", "dashboard"], onSuccess: close },
  );
  const add = (item: Item) => {
    setAdded((list) =>
      items.some((i) => i.id === item.id) || list.some((i) => i.id === item.id)
        ? list
        : [...list, item],
    );
    setPrices((p) => ({ ...p, [item.id]: p[item.id] ?? "" }));
    setTerm("");
  };
  const applyPercent = () => {
    const off = parseDecimal(percent);
    if (off == null || off >= 100) return;
    setPrices((p) => ({
      ...p,
      ...Object.fromEntries(
        items.flatMap((i) =>
          i.price == null ? [] : [[i.id, priceToInput(Math.round(i.price * (100 - off)) / 100)]],
        ),
      ),
    }));
  };
  if (initialIds.length > 0 && initial.isPending) return <Loading />;
  if (initial.isError)
    return <QueryError error={initial.error} retry={() => void initial.refetch()} />;

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title={promotion ? "Editar promoção" : "Nova promoção"} />
      <form
        className="space-y-6"
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate();
        }}
      >
        <Panel>
          <div className="grid gap-5 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="p-name">Nome da campanha</Label>
              <Input
                id="p-name"
                required
                maxLength={120}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="p-status">Status</Label>
              <select
                id="p-status"
                className={nativeSelect}
                value={status}
                onChange={(e) => setStatus(e.target.value as Promotion["status"])}
              >
                <option value="active">Ativa no período</option>
                <option value="draft">Rascunho</option>
                <option value="paused">Pausada</option>
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="p-start">Início</Label>
              <Input
                id="p-start"
                type="datetime-local"
                required
                value={starts}
                onChange={(e) => setStarts(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="p-end">Término</Label>
              <Input
                id="p-end"
                type="datetime-local"
                required
                value={ends}
                onChange={(e) => setEnds(e.target.value)}
              />
              {ends && !periodOk && (
                <p className="text-xs text-destructive">O término deve ser depois do início.</p>
              )}
            </div>
          </div>
        </Panel>
        <Panel title="Produtos participantes">
          <div className="relative">
            <Search className="absolute left-3 top-3 size-4 text-muted-foreground" />
            <Input
              type="search"
              aria-label="Buscar produto para adicionar"
              placeholder="Buscar produto para adicionar"
              className="pl-9"
              value={term}
              onChange={(e) => setTerm(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
            />
            {terms.length > 0 && (
              <ul className="absolute inset-x-0 top-11 z-10 max-h-72 overflow-y-auto border bg-card shadow-lg">
                {search.data?.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => add(item)}
                      className="flex min-h-11 w-full items-center justify-between gap-3 px-3 text-left text-sm hover:bg-accent"
                    >
                      {item.name}{" "}
                      <span className="shrink-0 text-muted-foreground">
                        {formatPrice(item.price!)}
                      </span>
                    </button>
                  </li>
                ))}
                {search.isFetching && !search.data && (
                  <li className="p-3 text-sm text-muted-foreground">Buscando</li>
                )}
                {search.data?.length === 0 && (
                  <li className="p-3 text-sm text-muted-foreground">
                    Nenhum produto com preço encontrado.
                  </li>
                )}
              </ul>
            )}
          </div>
          {items.length > 0 && (
            <>
              <div className="mt-5 flex items-center gap-2">
                <Input
                  inputMode="decimal"
                  aria-label="Desconto percentual"
                  placeholder="%"
                  className="w-20"
                  value={percent}
                  onChange={(e) => setPercent(e.target.value)}
                />
                <Button type="button" variant="outline" onClick={applyPercent}>
                  Aplicar % a todos
                </Button>
              </div>
              <ul className="mt-3 divide-y border-t">
                {items.map((item) => (
                  <li key={item.id} className="flex flex-wrap items-center gap-3 py-3">
                    <span className="min-w-0 flex-1 basis-48 text-sm">
                      {item.name}
                      <span className="block text-muted-foreground">
                        Normal: {item.price == null ? "sem preço" : formatPrice(item.price)}
                      </span>
                    </span>
                    <Input
                      inputMode="decimal"
                      aria-label={`Preço promocional de ${item.name}`}
                      aria-invalid={invalid.includes(item)}
                      placeholder="0,00"
                      className={cn(
                        "w-32 text-right tabular-nums",
                        prices[item.id] && invalid.includes(item) && "border-destructive",
                      )}
                      value={prices[item.id]}
                      onChange={(e) => setPrices((p) => ({ ...p, [item.id]: e.target.value }))}
                    />
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      aria-label={`Retirar ${item.name}`}
                      onClick={() => setPrices(({ [item.id]: _removed, ...rest }) => rest)}
                    >
                      <X />
                    </Button>
                  </li>
                ))}
              </ul>
            </>
          )}
          {items.length > 0 && invalid.length > 0 && (
            <div className="mt-3">
              <Notice>
                Informe um preço promocional menor que o normal para todos os produtos.
              </Notice>
            </div>
          )}
        </Panel>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={close}>
            Cancelar
          </Button>
          <BusyButton
            type="submit"
            busy={save.isPending}
            disabled={!name.trim() || !periodOk || !items.length || invalid.length > 0}
          >
            Salvar promoção
          </BusyButton>
        </div>
      </form>
    </div>
  );
}
