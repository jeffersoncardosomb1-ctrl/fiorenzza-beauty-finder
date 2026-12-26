import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { ArrowDown, ArrowUp, Pencil, Plus, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useMe } from "@/components/admin/auth-context";
import {
  BusyButton,
  Confirm,
  Loading,
  nativeSelect,
  Notice,
  PageHeader,
  QueryError,
  useAction,
} from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { categoriesQuery } from "@/lib/admin";
import { ATTRIBUTE_SET_LABEL } from "@/lib/attributes";
import { db } from "@/lib/supabase";
import type { AttributeSet, Category } from "@/lib/types";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/admin/categorias")({ component: Categories });

type Draft = Pick<Category, "name" | "parent_id" | "attribute_set"> & { id?: string };
const patch = (id: string, values: Partial<Category>) =>
  Promise.resolve(db().from("categories").update(values).eq("id", id).throwOnError());

function Categories() {
  const { can } = useMe();
  const editable = can("catalog");
  const { data, isPending, error, refetch } = useQuery(categoriesQuery);
  const [draft, setDraft] = useState<Draft | null>(null);
  const keys = ["categories", "dashboard"];

  const save = useAction(
    async (d: Draft) => {
      const values = { name: d.name.trim(), attribute_set: d.attribute_set };
      if (d.id) return patch(d.id, values);
      const siblings = (data ?? []).filter((c) => c.parent_id === d.parent_id);
      const sort_order = Math.max(0, ...siblings.map((c) => c.sort_order)) + 1;
      return db()
        .from("categories")
        .insert({ ...values, parent_id: d.parent_id, sort_order })
        .throwOnError();
    },
    { success: "Categoria salva.", keys, onSuccess: () => setDraft(null) },
  );
  const toggle = useAction((c: Category) => patch(c.id, { is_active: !c.is_active }), { keys });
  const remove = useAction((c: Category) => patch(c.id, { deleted_at: new Date().toISOString() }), {
    success: "Categoria excluída.",
    keys,
  });
  const move = useAction(
    async ({ list, index, step }: { list: Category[]; index: number; step: number }) => {
      const next = [...list];
      const [item] = next.splice(index, 1);
      next.splice(index + step, 0, item!);
      await Promise.all(
        next.flatMap((c, i) => (c.sort_order === i + 1 ? [] : patch(c.id, { sort_order: i + 1 }))),
      );
    },
    { keys },
  );

  const row = (c: Category, index: number, list: Category[]) => (
    <div
      className={cn(
        "flex min-h-13 items-center gap-1 py-1",
        !c.is_active && "text-muted-foreground",
      )}
    >
      <span className={cn("min-w-0 flex-1", !c.parent_id && "font-display text-lg")}>
        {c.name}
        {!c.is_active && <span className="ml-2 font-sans text-xs">Inativa</span>}
      </span>
      {editable && (
        <>
          <Button
            size="icon"
            variant="ghost"
            className="hidden sm:inline-flex"
            aria-label={`Subir ${c.name}`}
            disabled={index === 0 || move.isPending}
            onClick={() => move.mutate({ list, index, step: -1 })}
          >
            <ArrowUp />
          </Button>
          <Button
            size="icon"
            variant="ghost"
            aria-label={`Descer ${c.name}`}
            disabled={index === list.length - 1 || move.isPending}
            onClick={() => move.mutate({ list, index, step: 1 })}
          >
            <ArrowDown />
          </Button>
          <Button
            size="icon"
            variant="ghost"
            aria-label={`Editar ${c.name}`}
            onClick={() => setDraft(c)}
          >
            <Pencil />
          </Button>
          <Confirm
            trigger={
              <Button size="icon" variant="ghost" aria-label={`Excluir ${c.name}`}>
                <Trash2 />
              </Button>
            }
            title={`Excluir “${c.name}”?`}
            description="Ela deixa de aparecer no painel e no catálogo. Categorias com produtos não podem ser excluídas."
            confirm="Excluir"
            destructive
            onConfirm={() => remove.mutate(c)}
          />
          <Switch
            aria-label={`${c.name} ativa`}
            checked={c.is_active}
            onCheckedChange={() => toggle.mutate(c)}
          />
        </>
      )}
    </div>
  );

  const roots = data?.filter((c) => !c.parent_id) ?? [];
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title="Categorias"
        description="Uma categoria inativa some do menu do catálogo. Os produtos dela continuam publicados."
      >
        {editable && (
          <Button onClick={() => setDraft({ name: "", parent_id: null, attribute_set: "generic" })}>
            <Plus /> Nova categoria
          </Button>
        )}
      </PageHeader>
      {!editable && (
        <div className="mb-5">
          <Notice>Seu perfil pode consultar as categorias, mas não alterá-las.</Notice>
        </div>
      )}
      {error ? (
        <QueryError error={error} retry={() => void refetch()} />
      ) : isPending ? (
        <Loading />
      ) : (
        <ul className="border bg-card px-4 sm:px-6">
          {roots.map((root, i) => {
            const subs = data.filter((c) => c.parent_id === root.id);
            return (
              <li key={root.id} className="border-b py-2 last:border-0">
                {row(root, i, roots)}
                <ul className="ml-1 border-l pl-4">
                  {subs.map((sub, j) => (
                    <li key={sub.id}>{row(sub, j, subs)}</li>
                  ))}
                  {editable && (
                    <li>
                      <button
                        type="button"
                        className="py-2.5 text-sm text-gold-deep hover:text-ink"
                        onClick={() =>
                          setDraft({
                            name: "",
                            parent_id: root.id,
                            attribute_set: root.attribute_set,
                          })
                        }
                      >
                        Adicionar subcategoria
                      </button>
                    </li>
                  )}
                </ul>
              </li>
            );
          })}
        </ul>
      )}
      <Dialog open={!!draft} onOpenChange={(open) => !open && setDraft(null)}>
        <DialogContent>
          {draft && (
            <form
              className="space-y-5"
              onSubmit={(e: FormEvent) => {
                e.preventDefault();
                save.mutate(draft);
              }}
            >
              <div>
                <DialogTitle className="font-display text-xl font-normal">
                  {draft.id ? "Editar" : "Nova"} {draft.parent_id ? "subcategoria" : "categoria"}
                </DialogTitle>
                <DialogDescription>
                  {draft.parent_id
                    ? `Dentro de ${roots.find((r) => r.id === draft.parent_id)?.name}.`
                    : "Aparece no menu principal do catálogo."}
                </DialogDescription>
              </div>
              <div className="space-y-2">
                <Label htmlFor="cat-name">Nome</Label>
                <Input
                  id="cat-name"
                  autoFocus
                  required
                  maxLength={80}
                  value={draft.name}
                  onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                />
              </div>
              {!draft.parent_id && (
                <div className="space-y-2">
                  <Label htmlFor="cat-set">Campos específicos no cadastro</Label>
                  <select
                    id="cat-set"
                    className={nativeSelect}
                    value={draft.attribute_set}
                    onChange={(e) =>
                      setDraft({ ...draft, attribute_set: e.target.value as AttributeSet })
                    }
                  >
                    {Object.entries(ATTRIBUTE_SET_LABEL).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <BusyButton type="submit" busy={save.isPending}>
                Salvar
              </BusyButton>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
