import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { ArrowDown, ArrowUp, Plus } from "lucide-react";
import { useState } from "react";
import { useMe } from "@/components/admin/auth-context";
import { ImagePicker } from "@/components/admin/image-picker";
import {
  BusyButton,
  Confirm,
  Empty,
  fromLocalInput,
  Loading,
  PageHeader,
  QueryError,
  toLocalInput,
  useAction,
} from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { bannersQuery, removeFiles, upload } from "@/lib/admin";
import { formatDate } from "@/lib/format";
import { makeWorkCopy } from "@/lib/images";
import { db, publicUrl } from "@/lib/supabase";
import type { Banner } from "@/lib/types";

export const Route = createFileRoute("/admin/banners")({ component: Banners });

function situation(b: Banner) {
  if (!b.is_active) return "Inativo";
  if (b.ends_at && Date.parse(b.ends_at) <= Date.now()) return "Encerrado";
  if (b.starts_at && Date.parse(b.starts_at) > Date.now())
    return `Começa em ${formatDate(b.starts_at)}`;
  return b.ends_at ? `No ar até ${formatDate(b.ends_at)}` : "No ar";
}

function Banners() {
  const { can } = useMe();
  const editable = can("marketing");
  const { data, isPending, error, refetch } = useQuery(bannersQuery);
  const [editing, setEditing] = useState<Banner | "new" | null>(null);
  const update = (id: string, values: Partial<Banner>) =>
    Promise.resolve(db().from("banners").update(values).eq("id", id).throwOnError());
  const toggle = useAction((b: Banner) => update(b.id, { is_active: !b.is_active }), {
    keys: ["banners"],
  });
  const move = useAction(
    async ({ index, step }: { index: number; step: number }) => {
      const next = [...(data ?? [])];
      const [item] = next.splice(index, 1);
      next.splice(index + step, 0, item!);
      await Promise.all(
        next.flatMap((b, i) => (b.sort_order === i + 1 ? [] : update(b.id, { sort_order: i + 1 }))),
      );
    },
    { keys: ["banners"] },
  );
  const remove = useAction(
    async (b: Banner) => {
      await db().from("banners").delete().eq("id", b.id).throwOnError();
      await removeFiles("banners", [b.desktop_path, b.mobile_path]);
    },
    { success: "Banner excluído.", keys: ["banners"] },
  );
  return (
    <>
      <PageHeader
        title="Banners"
        description="Aparecem no topo da página inicial, na ordem abaixo."
      >
        {editable && (
          <Button onClick={() => setEditing("new")}>
            <Plus /> Novo banner
          </Button>
        )}
      </PageHeader>
      {error ? (
        <QueryError error={error} retry={() => void refetch()} />
      ) : isPending ? (
        <Loading />
      ) : !data.length ? (
        <Empty title="Nenhum banner">Sem banners, a página inicial abre com o nome da loja.</Empty>
      ) : (
        <ul className="space-y-4">
          {data.map((b, i) => (
            <li
              key={b.id}
              className="flex flex-col gap-4 border bg-card p-4 sm:flex-row sm:items-center"
            >
              <img
                src={publicUrl("banners", b.desktop_path)}
                alt={b.title ?? "Banner"}
                className="aspect-[12/5] w-full border object-cover sm:w-64"
              />
              <div className="min-w-0 flex-1">
                <p className="font-medium">{b.title || "Sem título"}</p>
                <p className="text-sm text-muted-foreground">{situation(b)}</p>
                {b.link_url && (
                  <p className="truncate text-sm text-muted-foreground">{b.link_url}</p>
                )}
              </div>
              {editable && (
                <div className="flex items-center gap-1">
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label="Subir"
                    disabled={i === 0 || move.isPending}
                    onClick={() => move.mutate({ index: i, step: -1 })}
                  >
                    <ArrowUp />
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label="Descer"
                    disabled={i === data.length - 1 || move.isPending}
                    onClick={() => move.mutate({ index: i, step: 1 })}
                  >
                    <ArrowDown />
                  </Button>
                  <Button variant="outline" size="sm" className="h-9" onClick={() => setEditing(b)}>
                    Editar
                  </Button>
                  <Confirm
                    trigger={
                      <Button variant="ghost" size="sm" className="h-9">
                        Excluir
                      </Button>
                    }
                    title="Excluir este banner?"
                    description="As imagens dele também serão apagadas."
                    confirm="Excluir"
                    destructive
                    onConfirm={() => remove.mutate(b)}
                  />
                  <Switch
                    aria-label="Banner ativo"
                    checked={b.is_active}
                    onCheckedChange={() => toggle.mutate(b)}
                    className="ml-1"
                  />
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      <Dialog open={!!editing} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent className="max-h-dvh max-w-2xl overflow-y-auto">
          {editing && (
            <BannerForm
              banner={editing === "new" ? null : editing}
              nextOrder={Math.max(0, ...(data ?? []).map((b) => b.sort_order)) + 1}
              close={() => setEditing(null)}
            />
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

function BannerForm({
  banner,
  nextOrder,
  close,
}: {
  banner: Banner | null;
  nextOrder: number;
  close: () => void;
}) {
  const [desktop, setDesktop] = useState<File | null>(null);
  const [mobile, setMobile] = useState<File | null>(null);
  const [title, setTitle] = useState(banner?.title ?? "");
  const [link, setLink] = useState(banner?.link_url ?? "");
  const [starts, setStarts] = useState(toLocalInput(banner?.starts_at ?? null));
  const [ends, setEnds] = useState(toLocalInput(banner?.ends_at ?? null));
  const linkOk = !link.trim() || /^(\/([^/]|$)|https:\/\/)/.test(link.trim());
  const save = useAction(
    async () => {
      const send = async (file: File | null, max: number) =>
        file ? upload("banners", "banner", await makeWorkCopy(file, max)) : null;
      const [desktopPath, mobilePath] = await Promise.all([
        send(desktop, 2400),
        send(mobile, 1400),
      ]);
      const values = {
        title: title.trim() || null,
        link_url: link.trim() || null,
        starts_at: fromLocalInput(starts),
        ends_at: fromLocalInput(ends),
        ...(desktopPath ? { desktop_path: desktopPath } : {}),
        ...(mobilePath ? { mobile_path: mobilePath } : {}),
      };
      try {
        if (banner) await db().from("banners").update(values).eq("id", banner.id).throwOnError();
        else
          await db()
            .from("banners")
            .insert({ ...values, sort_order: nextOrder })
            .throwOnError();
      } catch (error) {
        await removeFiles("banners", [desktopPath, mobilePath]);
        throw error;
      }
      if (banner)
        await removeFiles("banners", [
          desktopPath && banner.desktop_path,
          mobilePath && banner.mobile_path,
        ]);
    },
    { success: "Banner salvo.", keys: ["banners"], onSuccess: close },
  );
  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate();
      }}
    >
      <div>
        <DialogTitle className="font-display text-xl font-normal">
          {banner ? "Editar banner" : "Novo banner"}
        </DialogTitle>
        <DialogDescription>O texto da campanha deve estar na própria imagem.</DialogDescription>
      </div>
      <div className="grid gap-5 sm:grid-cols-[1fr_10rem]">
        <ImagePicker
          label="Imagem para computador"
          hint="Ideal: 2400 × 1000 px"
          currentUrl={publicUrl("banners", banner?.desktop_path)}
          file={desktop}
          onPick={setDesktop}
          className="aspect-[12/5]"
        />
        <ImagePicker
          label="Imagem para celular"
          hint="Ideal: 1080 × 1350 px"
          currentUrl={publicUrl("banners", banner?.mobile_path)}
          file={mobile}
          onPick={setMobile}
          className="aspect-[4/5] w-32"
        />
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="b-title">Título (opcional)</Label>
          <Input
            id="b-title"
            maxLength={120}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
          <p className="text-xs text-muted-foreground">Lido por leitores de tela.</p>
        </div>
        <div className="space-y-2">
          <Label htmlFor="b-link">Link de destino</Label>
          <Input
            id="b-link"
            placeholder="/catalogo?oferta=true"
            value={link}
            onChange={(e) => setLink(e.target.value)}
          />
          {!linkOk && (
            <p className="text-xs text-destructive">
              Comece com / para páginas do catálogo ou https:// para outros sites.
            </p>
          )}
        </div>
        <div className="space-y-2">
          <Label htmlFor="b-start">Início (opcional)</Label>
          <Input
            id="b-start"
            type="datetime-local"
            value={starts}
            onChange={(e) => setStarts(e.target.value)}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="b-end">Término (opcional)</Label>
          <Input
            id="b-end"
            type="datetime-local"
            value={ends}
            onChange={(e) => setEnds(e.target.value)}
          />
        </div>
      </div>
      <BusyButton type="submit" busy={save.isPending} disabled={!linkOk || (!banner && !desktop)}>
        Salvar banner
      </BusyButton>
    </form>
  );
}
