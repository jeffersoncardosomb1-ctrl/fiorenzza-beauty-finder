import { useQuery } from "@tanstack/react-query";
import { Check, Download, Loader2, RefreshCw, Wand2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { OriginalPhoto } from "@/components/admin/photo-manager";
import { BusyButton, Notice, useAction } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import {
  aiStatusQuery,
  callApi,
  downloadOriginal,
  errorMessage,
  removePublicFiles,
  upload,
} from "@/lib/admin";
import { normalizeText } from "@/lib/format";
import {
  BACKGROUNDS,
  compose,
  cutoutFromMask,
  cutoutFromPng,
  DEFAULT_COMPOSE,
  downloadBlob,
  FORMATS,
  squareOriginal,
  thumbnail,
  toBlob,
  type Background,
  type ComposeOptions,
  type Format,
} from "@/lib/images";
import { db, publicUrl } from "@/lib/supabase";
import type { ProductImage } from "@/lib/types";
import { cn } from "@/lib/utils";

async function publishImage(
  image: ProductImage,
  square: HTMLCanvasElement,
  vertical: HTMLCanvasElement | null,
  enhanced: boolean,
  alt: string,
) {
  const [public_path, thumb_path, vertical_path] = await Promise.all([
    toBlob(square, "image/jpeg", 0.88).then((b) => upload("product-images", image.product_id, b)),
    thumbnail(square).then((b) => upload("product-images", image.product_id, b, "-mini")),
    vertical
      ? toBlob(vertical, "image/jpeg", 0.9).then((b) =>
          upload("product-images", image.product_id, b, "-vertical"),
        )
      : null,
  ]);
  const { data } = await db()
    .from("product_images")
    .update({ public_path, thumb_path, vertical_path, is_enhanced: enhanced, alt })
    .eq("id", image.id)
    .select("id")
    .throwOnError();
  if (!data?.length) throw new Error("Seu perfil não tem permissão para alterar esta foto.");
  const { data: primary } = await db()
    .from("product_images")
    .select("id")
    .eq("product_id", image.product_id)
    .eq("is_primary", true)
    .limit(1)
    .throwOnError();
  if (!primary?.length)
    await db().rpc("set_primary_image", { p_image_id: image.id }).throwOnError();
  await removePublicFiles(image);
}

export function ImageStudio({
  image,
  productName,
  onAccepted,
}: {
  image: ProductImage;
  productName: string;
  onAccepted?: () => void;
}) {
  const status = useQuery(aiStatusQuery);
  const cutout = useRef<HTMLCanvasElement | null>(null);
  const [version, setVersion] = useState(0);
  const [options, setOptions] = useState<ComposeOptions>(DEFAULT_COMPOSE);
  const [format, setFormat] = useState<Format>("square");
  const [preview, setPreview] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);

  const enhance = useAction(
    async () => {
      setFailure(null);
      const [result, photo] = await Promise.all([
        callApi<{ kind: "cutout" | "mask"; image: string }>("enhance-product-image", {
          imageId: image.id,
        }),
        downloadOriginal(image.work_path),
      ]);
      const blob = await (await fetch(result.image)).blob();
      return result.kind === "mask" ? cutoutFromMask(photo, blob) : cutoutFromPng(blob);
    },
    {
      inlineError: true,
      onSuccess: (canvas) => {
        cutout.current = canvas;
        setVersion((v) => v + 1);
      },
    },
  );

  // Ajustes são recompostos aqui mesmo, sem nova chamada à IA.
  useEffect(() => {
    if (!cutout.current) return;
    let url: string | null = null;
    let cancelled = false;
    const timer = setTimeout(() => {
      void (async () => {
        try {
          const blob = await toBlob(compose(cutout.current!, format, options));
          if (cancelled) return;
          url = URL.createObjectURL(blob);
          setPreview(url);
        } catch (error) {
          if (!cancelled) setFailure(errorMessage(error));
        }
      })();
    }, 120);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      if (url) URL.revokeObjectURL(url);
    };
  }, [version, format, options]);

  const alt = productName || "Produto";
  const accept = useAction(
    () => {
      const source = cutout.current;
      if (!source) throw new Error("Gere a versão tratada primeiro.");
      return publishImage(
        image,
        compose(source, "square", options),
        compose(source, "vertical", options),
        true,
        alt,
      );
    },
    {
      success: "Imagem aceita.",
      keys: ["product-images", "products"],
      onSuccess: () => onAccepted?.(),
    },
  );
  const useOriginal = useAction(
    async () =>
      publishImage(
        image,
        await squareOriginal(await downloadOriginal(image.work_path)),
        null,
        false,
        alt,
      ),
    {
      success: "Foto original definida para o catálogo.",
      keys: ["product-images", "products"],
      onSuccess: () => onAccepted?.(),
    },
  );
  const download = useAction(async (target: Format) => {
    const name = `${normalizeText(alt).replace(/ /g, "-") || "produto"}-${target === "square" ? "catalogo" : "vertical"}.jpg`;
    if (cutout.current)
      return downloadBlob(
        await toBlob(compose(cutout.current, target, options), "image/jpeg", 0.95),
        name,
      );
    const path = target === "square" ? image.public_path : image.vertical_path;
    if (!path) throw new Error("Esta versão ainda não foi gerada.");
    const response = await fetch(publicUrl("product-images", path));
    if (!response.ok) throw new Error("Não foi possível baixar a imagem.");
    downloadBlob(await response.blob(), name);
  });

  const accepted = publicUrl(
    "product-images",
    format === "vertical" ? image.vertical_path : image.public_path,
  );
  const treated = preview ?? accepted;
  const busy = accept.isPending || useOriginal.isPending;
  const unavailable = status.data && !status.data.enhancement;
  const problem = failure ?? (enhance.isError ? errorMessage(enhance.error) : null);
  const set = (patch: Partial<ComposeOptions>) => setOptions((o) => ({ ...o, ...patch }));

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 sm:gap-5">
        <figure>
          <figcaption className="mb-2 text-sm text-muted-foreground">Original</figcaption>
          <OriginalPhoto
            path={image.work_path}
            alt="Foto original"
            className="aspect-square w-full border bg-background object-contain"
          />
        </figure>
        <figure>
          <figcaption className="mb-2 text-sm text-muted-foreground">
            {preview
              ? "Tratada"
              : image.public_path
                ? image.is_enhanced
                  ? "Aceita"
                  : "No catálogo (original)"
                : "Tratada"}
          </figcaption>
          <div className="relative grid aspect-square w-full place-items-center border bg-muted">
            {treated && !enhance.isPending ? (
              <img src={treated} alt="Versão tratada" className="size-full object-contain" />
            ) : enhance.isPending ? (
              <p role="status" className="px-3 text-center text-sm">
                <Loader2 className="mx-auto mb-3 size-6 animate-spin text-gold" />
                Separando o produto do fundo
              </p>
            ) : (
              <p className="px-3 text-center text-sm text-muted-foreground">
                A versão tratada aparece aqui.
              </p>
            )}
          </div>
        </figure>
      </div>

      {unavailable && (
        <Notice title="Tratamento por IA não configurado">
          Ative o Lovable AI ou adicione o secret <code>REMOVE_BG_API_KEY</code>. Enquanto isso,
          você pode usar a foto original.
        </Notice>
      )}
      {problem && <Notice tone="error">{problem}</Notice>}

      {preview && (
        <div className="grid gap-5 border-y py-5 sm:grid-cols-2">
          <fieldset>
            <legend className="mb-2 text-sm font-medium">Fundo</legend>
            <div className="flex gap-2">
              {(Object.keys(BACKGROUNDS) as Background[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={options.background === key}
                  onClick={() => set({ background: key })}
                  className={cn(
                    "flex h-11 flex-1 items-center justify-center gap-2 border text-sm",
                    options.background === key ? "border-ink" : "border-input",
                  )}
                >
                  <span
                    className="size-4 rounded-full border border-input"
                    style={{ background: BACKGROUNDS[key].css }}
                  />
                  {BACKGROUNDS[key].label}
                </button>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend className="mb-2 text-sm font-medium">Formato em exibição</legend>
            <div className="flex gap-2">
              {(Object.keys(FORMATS) as Format[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={format === key}
                  onClick={() => setFormat(key)}
                  className={cn(
                    "h-11 flex-1 border px-2 text-sm",
                    format === key ? "border-ink" : "border-input",
                  )}
                >
                  {FORMATS[key].label}
                </button>
              ))}
            </div>
          </fieldset>
          <div className="space-y-3">
            <Label id="luz">Iluminação</Label>
            <Slider
              aria-labelledby="luz"
              min={-20}
              max={20}
              step={1}
              value={[options.light]}
              onValueChange={([v]) => set({ light: v ?? 0 })}
            />
          </div>
          <div className="space-y-3">
            <Label id="nitidez">Nitidez</Label>
            <Slider
              aria-labelledby="nitidez"
              min={0}
              max={100}
              step={5}
              value={[options.sharpness]}
              onValueChange={([v]) => set({ sharpness: v ?? 0 })}
            />
          </div>
          <label className="flex items-center gap-3 text-sm">
            <Switch checked={options.shadow} onCheckedChange={(shadow) => set({ shadow })} /> Sombra
            de estúdio
          </label>
          <p className="text-sm text-muted-foreground sm:text-right">
            Confira se rótulo e contorno da embalagem estão completos.
          </p>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {preview ? (
          <>
            <BusyButton
              type="button"
              busy={accept.isPending}
              disabled={busy || enhance.isPending}
              onClick={() => accept.mutate()}
              className="w-full sm:w-auto"
            >
              <Check /> Aceitar imagem
            </BusyButton>
            <Button
              type="button"
              variant="outline"
              disabled={busy || enhance.isPending}
              onClick={() => enhance.mutate()}
            >
              <RefreshCw /> Gerar novamente
            </Button>
          </>
        ) : (
          <BusyButton
            type="button"
            busy={enhance.isPending}
            disabled={busy || !!unavailable}
            onClick={() => enhance.mutate()}
            className="w-full sm:w-auto"
          >
            {!enhance.isPending && <Wand2 />}{" "}
            {image.is_enhanced ? "Refazer tratamento" : "Melhorar foto com IA"}
          </BusyButton>
        )}
        <BusyButton
          type="button"
          variant="outline"
          busy={useOriginal.isPending}
          disabled={busy || enhance.isPending}
          onClick={() => useOriginal.mutate()}
        >
          Utilizar foto original
        </BusyButton>
        {treated && (
          <Button
            type="button"
            variant="outline"
            disabled={download.isPending}
            onClick={() => download.mutate(format)}
          >
            <Download /> Baixar imagem
          </Button>
        )}
      </div>
    </div>
  );
}
