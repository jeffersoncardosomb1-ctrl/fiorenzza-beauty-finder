import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Check, Pencil, Trash2, X } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useMe } from "@/components/admin/auth-context";
import {
  BusyButton,
  Confirm,
  Empty,
  Loading,
  PageHeader,
  QueryError,
  useAction,
} from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { brandsQuery } from "@/lib/admin";
import { db } from "@/lib/supabase";
import type { Brand } from "@/lib/types";

export const Route = createFileRoute("/admin/marcas")({ component: Brands });

const patch = (id: string, values: Record<string, unknown>) =>
  Promise.resolve(db().from("brands").update(values).eq("id", id).throwOnError());

function Brands() {
  const { can } = useMe();
  const editable = can("catalog");
  const { data, isPending, error, refetch } = useQuery(brandsQuery);
  const [name, setName] = useState("");
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(null);
  const keys = ["brands", "products"];
  const create = useAction(
    () => Promise.resolve(db().from("brands").insert({ name: name.trim() }).throwOnError()),
    {
      success: "Marca criada.",
      keys,
      onSuccess: () => setName(""),
    },
  );
  const rename = useAction(
    (b: { id: string; name: string }) => patch(b.id, { name: b.name.trim() }),
    {
      success: "Marca renomeada.",
      keys,
      onSuccess: () => setEditing(null),
    },
  );
  const toggle = useAction((b: Brand) => patch(b.id, { is_active: !b.is_active }), { keys });
  const remove = useAction((b: Brand) => patch(b.id, { deleted_at: new Date().toISOString() }), {
    success: "Marca excluída.",
    keys,
  });
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title="Marcas"
        description="Marcas novas também são criadas durante o cadastro de produtos."
      />
      {editable && (
        <form
          className="mb-6 flex gap-2"
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            create.mutate();
          }}
        >
          <Input
            aria-label="Nome da nova marca"
            placeholder="Nome da marca"
            maxLength={80}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <BusyButton type="submit" busy={create.isPending} disabled={!name.trim()}>
            Adicionar
          </BusyButton>
        </form>
      )}
      {error ? (
        <QueryError error={error} retry={() => void refetch()} />
      ) : isPending ? (
        <Loading />
      ) : !data.length ? (
        <Empty title="Nenhuma marca ainda">
          Elas aparecem aqui conforme você cadastra produtos.
        </Empty>
      ) : (
        <ul className="divide-y border bg-card px-4 sm:px-6">
          {data.map((b) => (
            <li key={b.id} className="flex min-h-14 items-center gap-1 py-1.5">
              {editing?.id === b.id ? (
                <form
                  className="flex flex-1 gap-1"
                  onSubmit={(e: FormEvent) => {
                    e.preventDefault();
                    rename.mutate(editing);
                  }}
                >
                  <Input
                    autoFocus
                    required
                    maxLength={80}
                    aria-label="Nome da marca"
                    value={editing.name}
                    onChange={(e) => setEditing({ id: b.id, name: e.target.value })}
                  />
                  <Button
                    type="submit"
                    size="icon"
                    variant="ghost"
                    aria-label="Salvar nome"
                    disabled={rename.isPending}
                  >
                    <Check />
                  </Button>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    aria-label="Cancelar"
                    onClick={() => setEditing(null)}
                  >
                    <X />
                  </Button>
                </form>
              ) : (
                <>
                  <Link
                    to="/admin/produtos"
                    search={{ marca: b.id }}
                    className="flex-1 py-2 hover:text-gold-deep"
                  >
                    {b.name}
                    {!b.is_active && (
                      <span className="ml-2 text-xs text-muted-foreground">Inativa</span>
                    )}
                  </Link>
                  {editable && (
                    <>
                      <Button
                        size="icon"
                        variant="ghost"
                        aria-label={`Renomear ${b.name}`}
                        onClick={() => setEditing(b)}
                      >
                        <Pencil />
                      </Button>
                      <Confirm
                        trigger={
                          <Button size="icon" variant="ghost" aria-label={`Excluir ${b.name}`}>
                            <Trash2 />
                          </Button>
                        }
                        title={`Excluir “${b.name}”?`}
                        description="Marcas com produtos não podem ser excluídas."
                        confirm="Excluir"
                        destructive
                        onConfirm={() => remove.mutate(b)}
                      />
                      <Switch
                        aria-label={`${b.name} ativa`}
                        checked={b.is_active}
                        onCheckedChange={() => toggle.mutate(b)}
                      />
                    </>
                  )}
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
