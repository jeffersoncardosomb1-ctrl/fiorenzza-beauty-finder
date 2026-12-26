import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ExternalLink,
  Loader2,
  Plus,
  ScanSearch,
} from "lucide-react";
import { useEffect, useState } from "react";
import { useMe } from "@/components/admin/auth-context";
import { ImageStudio } from "@/components/admin/image-studio";
import { KIND_LABEL, OriginalPhoto, PhotoManager } from "@/components/admin/photo-manager";
import {
  applyAnalysis,
  FlagFields,
  InfoFields,
  PriceFields,
  publishBlockers,
  saveProduct,
  UNNAMED,
  useProductForm,
} from "@/components/admin/product-form";
import {
  BusyButton,
  Confirm,
  Empty,
  Loading,
  Notice,
  PageHeader,
  Panel,
  QueryError,
  useAction,
} from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import {
  aiStatusQuery,
  brandsQuery,
  callApi,
  discardDraft,
  errorMessage,
  imagesQuery,
  productQuery,
} from "@/lib/admin";
import type { Analysis } from "@/lib/ai-schema";
import { formatPrice, formatSize, parseDecimal } from "@/lib/format";
import { db, publicUrl } from "@/lib/supabase";
import type { Brand, Product, ProductImage } from "@/lib/types";
import { cn } from "@/lib/utils";

const STEPS = [
  "Fotografar",
  "Analisar",
  "Melhorar imagem",
  "Revisar",
  "Preço",
  "Publicar",
] as const;

export const Route = createFileRoute("/admin/cadastro")({
  validateSearch: (s: Record<string, unknown>): { produto?: string; passo?: number } => {
    const step = Number(s["passo"]);
    return {
      ...(typeof s["produto"] === "string" ? { produto: s["produto"] } : {}),
      ...(Number.isInteger(step) && step >= 2 && step <= STEPS.length ? { passo: step } : {}),
    };
  },
  component: Wizard,
});

function Stepper({
  step,
  reachable,
  go,
}: {
  step: number;
  reachable: boolean;
  go: (n: number) => void;
}) {
  return (
    <ol className="mb-8 grid grid-cols-6 gap-1.5" aria-label="Etapas do cadastro">
      {STEPS.map((label, i) => {
        const n = i + 1;
        return (
          <li key={label}>
            <button
              type="button"
              disabled={!reachable || n === step}
              onClick={() => go(n)}
              aria-current={n === step ? "step" : undefined}
              aria-label={`Etapa ${n}: ${label}`}
              className={cn(
                "w-full border-t-2 pt-2 text-left text-sm",
                n <= step ? "border-gold" : "border-beige/60 text-muted-foreground",
              )}
            >
              <span className="tabular-nums">{n}</span>
              <span className={cn("ml-1.5 hidden md:inline", n === step && "font-medium")}>
                {label}
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}

function Wizard() {
  const { produto, passo = 1 } = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const product = useQuery({ ...productQuery(produto ?? ""), enabled: !!produto });
  const brands = useQuery(brandsQuery);
  const step = produto ? passo : 1;
  const go = (n: number, id = produto) => {
    void navigate({ search: { ...(id ? { produto: id } : {}), ...(n > 1 ? { passo: n } : {}) } });
  };
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [step]);

  const getProductId = async () => {
    if (produto) return produto;
    const { data } = await db()
      .from("products")
      .insert({ name: UNNAMED })
      .select("id")
      .single()
      .throwOnError();
    const id = (data as { id: string }).id;
    go(1, id);
    return id;
  };

  const loading = brands.isPending || (!!produto && product.isPending);
  const failed = product.error ?? brands.error;
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Cadastro com IA" />
      <Stepper step={step} reachable={!!product.data} go={go} />
      {failed ? (
        <QueryError
          error={failed}
          retry={() => void Promise.all([product.refetch(), brands.refetch()])}
        />
      ) : loading ? (
        <Loading />
      ) : produto && !product.data ? (
        <Empty
          title="Este cadastro não existe mais"
          action={<Button onClick={() => void navigate({ search: {} })}>Começar outro</Button>}
        />
      ) : !product.data ? (
        <Capture productId={undefined} getProductId={getProductId} go={go} />
      ) : (
        // A chave recria o formulário quando a análise troca os dados do produto.
        <Steps
          key={`${product.data.id}:${product.data.ai_metadata.analyzed_at ?? ""}`}
          product={product.data}
          brands={brands.data ?? []}
          step={step}
          go={go}
          getProductId={getProductId}
          restart={() => void navigate({ search: {} })}
        />
      )}
    </div>
  );
}

function Capture({
  productId,
  getProductId,
  go,
}: {
  productId: string | undefined;
  getProductId: () => Promise<string>;
  go: (n: number) => void;
}) {
  const images = useQuery({ ...imagesQuery(productId ?? ""), enabled: !!productId });
  const ready = !!images.data?.length;
  return (
    <Panel title="Fotografe o produto">
      <p className="mb-5 text-sm text-muted-foreground">
        Frente e verso legíveis dão o melhor resultado. A foto do código de barras ajuda a evitar
        cadastros repetidos.
      </p>
      <PhotoManager productId={productId} productName="" getProductId={getProductId} />
      <div className="mt-6 flex flex-wrap justify-end gap-2">
        <Button variant="ghost" disabled={!ready} onClick={() => go(3)}>
          Preencher sem IA
        </Button>
        <Button disabled={!ready} onClick={() => go(2)} className="w-full sm:w-auto">
          Continuar <ArrowRight />
        </Button>
      </div>
    </Panel>
  );
}

function Analyze({
  product,
  brands,
  go,
}: {
  product: Product;
  brands: Brand[];
  go: (n: number) => void;
}) {
  const queryClient = useQueryClient();
  const status = useQuery(aiStatusQuery);
  const images = useQuery(imagesQuery(product.id));
  const analyze = useAction(
    async () =>
      applyAnalysis(
        product,
        await callApi<Analysis>("analyze-product", { productId: product.id }),
        brands,
      ),
    {
      success: "Análise concluída.",
      inlineError: true,
      keys: ["products"],
      onSuccess: (updated) => {
        queryClient.setQueryData(productQuery(product.id).queryKey, updated);
        go(3);
      },
    },
  );
  const off = status.data?.analysis === false;
  const done = !!product.ai_metadata.analyzed_at;
  return (
    <Panel title="Analisar com IA">
      <ul className="flex gap-2 overflow-x-auto pb-1">
        {images.data?.map((image) => (
          <li key={image.id} className="w-24 shrink-0">
            <OriginalPhoto
              path={image.work_path}
              alt={KIND_LABEL[image.kind]}
              className="aspect-square w-full border object-cover"
            />
            <span className="mt-1 block truncate text-xs text-muted-foreground">
              {KIND_LABEL[image.kind]}
            </span>
          </li>
        ))}
      </ul>
      <div className="mt-5 space-y-4">
        {off && (
          <Notice title="A IA ainda não está configurada">
            Ative o Lovable AI no projeto para que a chave <code>LOVABLE_API_KEY</code> fique
            disponível no backend. Você pode preencher os dados manualmente enquanto isso.
          </Notice>
        )}
        {status.isError && <QueryError error={status.error} retry={() => void status.refetch()} />}
        {analyze.isPending && (
          <div role="status" className="border bg-secondary p-5">
            <p className="flex items-center gap-3 text-sm font-medium">
              <Loader2 className="size-5 animate-spin text-gold" /> Lendo os rótulos e identificando
              o produto
            </p>
            <p className="mt-1 pl-8 text-sm text-muted-foreground">
              Mantenha esta tela aberta até terminar.
            </p>
          </div>
        )}
        {analyze.isError && (
          <Notice tone="error" title="A análise não foi concluída">
            {errorMessage(analyze.error)}
          </Notice>
        )}
        {done && !analyze.isPending && (
          <Notice title="Este produto já foi analisado">
            Uma nova análise substitui os textos e características atuais. O preço não muda.
          </Notice>
        )}
      </div>
      <Footer back={() => go(1)}>
        <Button variant="ghost" disabled={analyze.isPending} onClick={() => go(3)}>
          {done ? "Manter dados atuais" : "Preencher sem IA"}
        </Button>
        <BusyButton
          busy={analyze.isPending}
          disabled={off || !images.data?.length}
          onClick={() => analyze.mutate()}
          className="w-full sm:w-auto"
        >
          {!analyze.isPending && <ScanSearch />}{" "}
          {analyze.isError ? "Tentar novamente" : "Analisar com IA"}
        </BusyButton>
      </Footer>
    </Panel>
  );
}

function Footer({ back, children }: { back: () => void; children: React.ReactNode }) {
  return (
    <div className="mt-7 flex flex-wrap justify-between gap-2 border-t pt-5">
      <Button variant="ghost" onClick={back} className="-ml-3">
        <ArrowLeft /> Voltar
      </Button>
      <div className="flex flex-1 flex-wrap justify-end gap-2">{children}</div>
    </div>
  );
}

function Enhance({
  images,
  name,
  go,
}: {
  images: ProductImage[];
  name: string;
  go: (n: number) => void;
}) {
  const candidates = images.filter((i) => i.kind !== "barcode");
  const [selected, setSelected] = useState<string | undefined>();
  const current = candidates.find((i) => i.id === selected) ?? candidates[0];
  const accepted = images.some((i) => i.public_path);
  return (
    <Panel title="Melhorar imagem">
      {candidates.length > 1 && (
        <ul className="mb-5 flex gap-2 overflow-x-auto pb-1">
          {candidates.map((image) => (
            <li key={image.id} className="shrink-0">
              <button
                type="button"
                onClick={() => setSelected(image.id)}
                aria-label={`Tratar foto: ${KIND_LABEL[image.kind]}`}
                aria-current={image.id === current?.id}
                className={cn(
                  "relative block size-18 border-2",
                  image.id === current?.id ? "border-gold" : "border-transparent",
                )}
              >
                <OriginalPhoto path={image.work_path} alt="" className="size-full object-cover" />
                {image.public_path && (
                  <Check
                    className="absolute bottom-0 right-0 size-5 bg-ink p-0.5 text-ivory"
                    aria-label="Aceita"
                  />
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
      {current ? (
        <ImageStudio key={current.id} image={current} productName={name} />
      ) : (
        <Notice>
          Só há foto do código de barras. Volte e fotografe a frente do produto para ter uma imagem
          no catálogo.
        </Notice>
      )}
      <Footer back={() => go(2)}>
        <Button onClick={() => go(4)} variant={accepted ? "default" : "outline"}>
          {accepted ? "Continuar" : "Decidir depois"} <ArrowRight />
        </Button>
      </Footer>
    </Panel>
  );
}

function Steps({
  product,
  brands,
  step,
  go,
  getProductId,
  restart,
}: {
  product: Product;
  brands: Brand[];
  step: number;
  go: (n: number) => void;
  getProductId: () => Promise<string>;
  restart: () => void;
}) {
  const { can } = useMe();
  const queryClient = useQueryClient();
  const images = useQuery(imagesQuery(product.id));
  const { form, set, setDirty } = useProductForm(product, brands);
  const list = images.data ?? [];
  const primary =
    list.find((i) => i.is_primary && i.public_path) ?? list.find((i) => i.public_path);
  const save = useAction(
    async ({ status }: { next?: number; status?: "published" | "pending_review" }) =>
      saveProduct(product.id, form, status),
    {
      keys: ["products", "brands", "dashboard"],
      onSuccess: (saved, { next }) => {
        setDirty(false);
        queryClient.setQueryData(productQuery(product.id).queryKey, saved);
        if (next) go(next);
      },
    },
  );
  const discard = useAction(() => discardDraft(product.id), {
    success: "Cadastro descartado.",
    keys: ["products", "dashboard"],
    onSuccess: restart,
  });

  if (step === 1) return <Capture productId={product.id} getProductId={getProductId} go={go} />;
  if (step === 2) return <Analyze product={product} brands={brands} go={go} />;
  if (step === 3)
    return images.isPending ? <Loading /> : <Enhance images={list} name={form.name} go={go} />;

  if (step === 4)
    return (
      <Panel title="Revise as informações">
        <InfoFields productId={product.id} form={form} set={set} />
        <Footer back={() => go(3)}>
          <BusyButton
            busy={save.isPending}
            disabled={!form.name.trim()}
            onClick={() => save.mutate({ next: 5 })}
          >
            Salvar e continuar <ArrowRight />
          </BusyButton>
        </Footer>
      </Panel>
    );
  if (step === 5)
    return (
      <Panel title="Informe o preço">
        <PriceFields form={form} set={set} />
        <div className="mt-6 border-t pt-2">
          <FlagFields form={form} set={set} />
        </div>
        <Footer back={() => go(4)}>
          <BusyButton busy={save.isPending} onClick={() => save.mutate({ next: 6 })}>
            Salvar e continuar <ArrowRight />
          </BusyButton>
        </Footer>
      </Panel>
    );

  if (product.status === "published")
    return (
      <Panel>
        <div className="py-8 text-center">
          <span className="mx-auto grid size-12 place-items-center rounded-full bg-ink text-gold">
            <Check />
          </span>
          <h2 className="mt-5 font-display text-2xl">{product.name} está no catálogo</h2>
          <div className="mt-7 flex flex-wrap justify-center gap-2">
            <Button onClick={restart}>
              <Plus /> Cadastrar próximo produto
            </Button>
            <Button variant="outline" asChild>
              <a href={`/produto/${product.slug}`} target="_blank" rel="noreferrer">
                <ExternalLink /> Ver no catálogo
              </a>
            </Button>
          </div>
        </div>
      </Panel>
    );

  const blockers = publishBlockers(form, !!primary);
  const price = parseDecimal(form.price);
  const promo = parseDecimal(form.promo_price);
  return (
    <Panel title="Publicar">
      <div className="flex gap-5">
        {primary ? (
          <img
            src={publicUrl("product-images", primary.thumb_path)}
            alt=""
            className="size-28 shrink-0 border object-contain sm:size-40"
          />
        ) : (
          <span className="size-28 shrink-0 border bg-muted sm:size-40" />
        )}
        <div className="min-w-0">
          {form.brand && <p className="text-sm text-gold-deep">{form.brand}</p>}
          <p className="font-display text-xl">{form.name || UNNAMED}</p>
          <p className="text-sm text-muted-foreground">
            {formatSize(parseDecimal(form.size_value), form.size_unit)}
          </p>
          {price && (
            <p className="mt-2 font-semibold tabular-nums">
              {promo ? (
                <s className="mr-2 font-normal text-muted-foreground">{formatPrice(price)}</s>
              ) : null}
              {formatPrice(promo ?? price)}
            </p>
          )}
        </div>
      </div>
      <div className="mt-6 space-y-3">
        {blockers.length > 0 && (
          <Notice title="Falta pouco para publicar">
            <ul className="mt-1 list-disc space-y-1 pl-4">
              {blockers.map((b) => (
                <li key={b}>{b}</li>
              ))}
            </ul>
          </Notice>
        )}
        {!can("publish") && (
          <Notice>
            Seu perfil não publica produtos. Envie para revisão e um responsável fará a publicação.
          </Notice>
        )}
      </div>
      <Footer back={() => go(5)}>
        <Confirm
          trigger={<Button variant="ghost">Descartar</Button>}
          title="Descartar este cadastro?"
          description="As fotos e os dados deste produto serão apagados."
          confirm="Descartar"
          destructive
          onConfirm={() => discard.mutate()}
        />
        <BusyButton
          variant="outline"
          busy={save.isPending && save.variables.status === "pending_review"}
          disabled={save.isPending}
          onClick={() => save.mutate({ status: "pending_review" }, { onSuccess: restart })}
        >
          Deixar para revisão
        </BusyButton>
        {can("publish") && (
          <BusyButton
            busy={save.isPending && save.variables.status === "published"}
            disabled={save.isPending || blockers.length > 0}
            onClick={() => save.mutate({ status: "published" })}
          >
            Publicar no catálogo
          </BusyButton>
        )}
      </Footer>
    </Panel>
  );
}
