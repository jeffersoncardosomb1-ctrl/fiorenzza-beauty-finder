import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Barcode,
  Camera,
  ImagePlus,
  Loader2,
  Package,
  PackageOpen,
  Star,
  Trash2,
  Wand2,
} from "lucide-react";
import { useRef, useState, type DragEvent } from "react";
import { toast } from "sonner";
import { ImageStudio } from "@/components/admin/image-studio";
import { Confirm, nativeSelect, QueryError, useAction } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { deleteImage, errorMessage, imagesQuery, signedUrl, upload } from "@/lib/admin";
import { ACCEPTED_TYPES, makeWorkCopy, validateFile } from "@/lib/images";
import { db, publicUrl } from "@/lib/supabase";
import type { ImageKind, ProductImage } from "@/lib/types";
import { cn } from "@/lib/utils";

export const KIND_LABEL: Record<ImageKind, string> = {
  front: "Frente",
  back: "Verso",
  barcode: "Código de barras",
  other: "Detalhe",
};
const SHOTS = [
  { kind: "front", icon: Package },
  { kind: "back", icon: PackageOpen },
  { kind: "barcode", icon: Barcode },
] as const;

export function OriginalPhoto({
  path,
  alt,
  className,
}: {
  path: string;
  alt: string;
  className?: string;
}) {
  const { data } = useQuery({
    queryKey: ["signed", path],
    queryFn: () => signedUrl(path),
    staleTime: 50 * 60_000,
  });
  return data ? (
    <img src={data} alt={alt} className={className} />
  ) : (
    <span className={cn("block animate-pulse bg-muted", className)} />
  );
}

/**
 * Envio e organização das fotos. O produto só é criado no banco na primeira foto (getProductId),
 * para que abrir a tela de cadastro não gere rascunhos vazios.
 */
export function PhotoManager({
  productId,
  productName,
  getProductId,
  manage = false,
}: {
  productId: string | undefined;
  productName: string;
  getProductId: () => Promise<string>;
  manage?: boolean;
}) {
  const queryClient = useQueryClient();
  const camera = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLInputElement>(null);
  const nextKind = useRef<ImageKind>("front");
  const [sending, setSending] = useState<{ done: number; total: number } | null>(null);
  const [dragging, setDragging] = useState(false);
  const [studio, setStudio] = useState<string | null>(null);
  const images = useQuery({ ...imagesQuery(productId ?? ""), enabled: !!productId });
  const list = images.data ?? [];
  const editing = list.find((i) => i.id === studio);

  const send = async (files: File[], kind?: ImageKind) => {
    const valid = files.filter((file) => {
      const problem = validateFile(file);
      if (problem) toast.error(problem);
      return !problem;
    });
    if (!valid.length || sending) return;
    setSending({ done: 0, total: valid.length });
    try {
      const id = await getProductId();
      const { data: last } = await db()
        .from("product_images")
        .select("sort_order")
        .eq("product_id", id)
        .order("sort_order", { ascending: false })
        .limit(1)
        .throwOnError();
      let order = (last?.[0]?.sort_order ?? -1) + 1;
      const isEmpty = order === 0;
      for (const [i, file] of valid.entries()) {
        const work = await makeWorkCopy(file);
        const [original_path, work_path] = await Promise.all([
          upload("product-originals", id, file, "-original"),
          upload("product-originals", id, work, "-trabalho"),
        ]);
        await db()
          .from("product_images")
          .insert({
            product_id: id,
            kind: kind ?? (isEmpty && i === 0 ? "front" : "other"),
            original_path,
            work_path,
            sort_order: order++,
          })
          .throwOnError();
        setSending({ done: i + 1, total: valid.length });
      }
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setSending(null);
      void queryClient.invalidateQueries({ queryKey: ["product-images"] });
    }
  };

  const setKind = useAction(
    ({ id, kind }: { id: string; kind: ImageKind }) =>
      Promise.resolve(db().from("product_images").update({ kind }).eq("id", id).throwOnError()),
    { keys: ["product-images"] },
  );
  const remove = useAction((image: ProductImage) => deleteImage(image), {
    success: "Foto removida.",
    keys: ["product-images"],
  });
  const setPrimary = useAction(
    (id: string) =>
      Promise.resolve(db().rpc("set_primary_image", { p_image_id: id }).throwOnError()),
    { success: "Imagem principal definida.", keys: ["product-images", "products"] },
  );

  const drop = (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    void send([...e.dataTransfer.files]);
  };

  return (
    <div>
      <input
        ref={camera}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        data-testid="camera-input"
        onChange={(e) => {
          void send([...(e.target.files ?? [])], nextKind.current);
          e.target.value = "";
        }}
      />
      <input
        ref={gallery}
        type="file"
        multiple
        accept={ACCEPTED_TYPES.join(",")}
        className="hidden"
        data-testid="gallery-input"
        onChange={(e) => {
          void send([...(e.target.files ?? [])]);
          e.target.value = "";
        }}
      />
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={drop}
        className={cn(
          "border border-dashed p-3 transition-colors sm:p-5",
          dragging ? "border-gold bg-secondary" : "border-input",
        )}
      >
        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          {SHOTS.map(({ kind, icon: Icon }) => (
            <button
              key={kind}
              type="button"
              disabled={!!sending}
              onClick={() => {
                nextKind.current = kind;
                camera.current?.click();
              }}
              className="flex min-h-28 flex-col items-center justify-center gap-2 border bg-background px-1 text-center text-sm transition-colors hover:border-ink focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-50"
            >
              <span className="relative">
                <Icon className="size-7 text-gold-deep" strokeWidth={1.25} />
                <Camera
                  className="absolute -bottom-1 -right-2.5 size-4 bg-background"
                  strokeWidth={1.75}
                />
              </span>
              {KIND_LABEL[kind]}
            </button>
          ))}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <Button
            type="button"
            variant="outline"
            disabled={!!sending}
            onClick={() => gallery.current?.click()}
            className="w-full sm:w-auto"
          >
            <ImagePlus /> Escolher da galeria
          </Button>
          <p className="hidden text-sm text-muted-foreground sm:block">
            ou arraste as fotos para cá. JPG, PNG ou WebP, até 15 MB.
          </p>
        </div>
        {sending && (
          <p role="status" className="mt-3 flex items-center gap-2 text-sm">
            <Loader2 className="size-4 animate-spin text-gold" />
            Enviando foto {Math.min(sending.done + 1, sending.total)} de {sending.total}
          </p>
        )}
      </div>

      {images.isError && (
        <div className="mt-4">
          <QueryError error={images.error} retry={() => void images.refetch()} />
        </div>
      )}
      {list.length > 0 && (
        <ul className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-3">
          {list.map((image) => (
            <li key={image.id} className="border bg-background">
              <div className="relative aspect-square">
                {image.thumb_path && manage ? (
                  <img
                    src={publicUrl("product-images", image.thumb_path)}
                    alt={KIND_LABEL[image.kind]}
                    className="size-full object-contain"
                  />
                ) : (
                  <OriginalPhoto
                    path={image.work_path}
                    alt={KIND_LABEL[image.kind]}
                    className="size-full object-contain"
                  />
                )}
                {manage && (
                  <span
                    className={cn(
                      "absolute left-0 top-2 px-2 py-0.5 text-xs",
                      image.public_path ? "bg-ink text-ivory" : "bg-beige",
                    )}
                  >
                    {image.public_path
                      ? image.is_primary
                        ? "Principal"
                        : "No catálogo"
                      : "Não exibida"}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1 p-2">
                <select
                  aria-label="Tipo da foto"
                  value={image.kind}
                  onChange={(e) =>
                    setKind.mutate({ id: image.id, kind: e.target.value as ImageKind })
                  }
                  className={cn(nativeSelect, "h-9 min-w-0 flex-1 px-2")}
                >
                  {(Object.keys(KIND_LABEL) as ImageKind[]).map((kind) => (
                    <option key={kind} value={kind}>
                      {KIND_LABEL[kind]}
                    </option>
                  ))}
                </select>
                <Confirm
                  trigger={
                    <Button type="button" size="icon" variant="ghost" aria-label="Remover foto">
                      <Trash2 />
                    </Button>
                  }
                  title="Remover esta foto?"
                  description="A foto original e a versão tratada serão apagadas."
                  confirm="Remover"
                  destructive
                  onConfirm={() => remove.mutate(image)}
                />
              </div>
              {manage && (
                <div className="flex gap-1 px-2 pb-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-9 flex-1"
                    onClick={() => setStudio(image.id)}
                  >
                    <Wand2 /> Tratar
                  </Button>
                  {image.public_path && !image.is_primary && (
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      aria-label="Usar como imagem principal"
                      onClick={() => setPrimary.mutate(image.id)}
                    >
                      <Star />
                    </Button>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      <Dialog open={!!editing} onOpenChange={(open) => !open && setStudio(null)}>
        <DialogContent className="max-h-dvh max-w-3xl overflow-y-auto">
          <DialogTitle className="font-display text-xl font-normal">Melhorar foto</DialogTitle>
          <DialogDescription className="sr-only">
            Compare a foto original com a versão tratada.
          </DialogDescription>
          {editing && (
            <ImageStudio
              key={editing.id}
              image={editing}
              productName={productName}
              onAccepted={() => setStudio(null)}
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
