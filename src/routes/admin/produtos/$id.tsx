import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, useBlocker, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, ExternalLink, ScanSearch } from "lucide-react";
import { useMe } from "@/components/admin/auth-context";
import { PhotoManager } from "@/components/admin/photo-manager";
import {
  applyAnalysis,
  FlagFields,
  InfoFields,
  PriceFields,
  publishBlockers,
  saveProduct,
  useProductForm,
} from "@/components/admin/product-form";
import {
  BusyButton,
  Confirm,
  Empty,
  Loading,
  Notice,
  Panel,
  QueryError,
  StatusBadge,
  useAction,
} from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import {
  aiStatusQuery,
  brandsQuery,
  callApi,
  discardDraft,
  duplicateProduct,
  imagesQuery,
  productQuery,
} from "@/lib/admin";
import type { Analysis } from "@/lib/ai-schema";
import { formatDateTime } from "@/lib/format";
import type { Brand, Product, ProductStatus } from "@/lib/types";

export const Route = createFileRoute("/admin/produtos/$id")({ component: EditProduct });

function EditProduct() {
  const { id } = Route.useParams();
  const product = useQuery(productQuery(id));
  const brands = useQuery(brandsQuery);
  const error = product.error ?? brands.error;
  if (error)
    return (
      <QueryError
        error={error}
        retry={() => void Promise.all([product.refetch(), brands.refetch()])}
      />
    );
  if (product.isPending || brands.isPending) return <Loading />;
  if (!product.data)
    return (
      <Empty
        title="Produto não encontrado"
        action={
          <Button asChild>
            <Link to="/admin/produtos">Ver produtos</Link>
          </Button>
        }
      />
    );
  return (
    <Editor
      key={`${id}:${product.data.ai_metadata.analyzed_at ?? ""}`}
      product={product.data}
      brands={brands.data ?? []}
    />
  );
}

function Editor({ product, brands }: { product: Product; brands: Brand[] }) {
  const { can } = useMe();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const images = useQuery(imagesQuery(product.id));
  const ai = useQuery(aiStatusQuery);
  const { form, set, dirty, setDirty } = useProductForm(product, brands);
  useBlocker({
    shouldBlockFn: () => dirty && !window.confirm("Há alterações não salvas. Sair mesmo assim?"),
    enableBeforeUnload: () => dirty,
  });

  const published = product.status === "published";
  const locked = published && !can("publish");
  const store = (saved: Product) => {
    setDirty(false);
    queryClient.setQueryData(productQuery(product.id).queryKey, saved);
  };
  const keys = ["products", "brands", "dashboard"];
  const save = useAction(
    ({ status }: { status?: ProductStatus }) => saveProduct(product.id, form, status),
    {
      success: (saved) =>
        saved.status === product.status
          ? "Alterações salvas."
          : saved.status === "published"
            ? "Produto publicado."
            : saved.status === "archived"
              ? "Produto arquivado."
              : "Situação atualizada.",
      keys,
      onSuccess: store,
    },
  );
  const analyze = useAction(
    async () =>
      applyAnalysis(
        product,
        await callApi<Analysis>("analyze-product", { productId: product.id }),
        brands,
      ),
    { success: "Análise concluída. Revise os campos destacados.", keys, onSuccess: store },
  );
  const duplicate = useAction(() => duplicateProduct(product.id), {
    success: "Cópia criada como rascunho.",
    keys,
    onSuccess: (id) => void navigate({ to: "/admin/produtos/$id", params: { id } }),
  });
  const discard = useAction(() => discardDraft(product.id), {
    success: "Rascunho descartado.",
    keys,
    onSuccess: () => {
      setDirty(false);
      // Espera o bloqueio de saída perceber que não há mais nada a salvar.
      setTimeout(() => void navigate({ to: "/admin/produtos" }));
    },
  });

  const hasImage = !!images.data?.some((i) => i.public_path);
  const blockers = publishBlockers(form, hasImage);
  const busyWith = (status?: ProductStatus) => save.isPending && save.variables.status === status;

  return (
    <>
      <Link
        to="/admin/produtos"
        className="mb-4 inline-flex items-center gap-2 py-1 text-sm text-muted-foreground hover:text-ink"
      >
        <ArrowLeft className="size-4" /> Produtos
      </Link>
      <div className="mb-8 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="font-display text-3xl">{product.name}</h1>
          <p className="mt-2 flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
            <StatusBadge status={product.status} /> {product.internal_code}
          </p>
        </div>
        {published && (
          <Button variant="outline" asChild>
            <a href={`/produto/${product.slug}`} target="_blank" rel="noreferrer">
              <ExternalLink /> Ver no catálogo
            </a>
          </Button>
        )}
      </div>
      {locked && (
        <div className="mb-6">
          <Notice>
            Este produto está publicado. Só quem tem permissão de publicar pode alterá-lo.
          </Notice>
        </div>
      )}
      <fieldset
        disabled={locked}
        className="grid min-w-0 gap-6 lg:grid-cols-[1fr_20rem] lg:items-start"
      >
        <div className="min-w-0 space-y-6">
          <Panel title="Fotos">
            <PhotoManager
              productId={product.id}
              productName={form.name}
              getProductId={() => Promise.resolve(product.id)}
              manage
            />
          </Panel>
          <Panel
            title="Informações"
            aside={
              published ? undefined : (
                <Confirm
                  trigger={
                    <BusyButton
                      size="sm"
                      variant="outline"
                      className="h-9"
                      busy={analyze.isPending}
                      disabled={!ai.data?.analysis || !images.data?.length}
                    >
                      {!analyze.isPending && <ScanSearch />} Analisar com IA
                    </BusyButton>
                  }
                  title="Analisar as fotos com IA?"
                  description="Os textos e características atuais serão substituídos pelo resultado. O preço não muda."
                  confirm="Analisar"
                  onConfirm={() => analyze.mutate()}
                />
              )
            }
          >
            <InfoFields productId={product.id} form={form} set={set} />
          </Panel>
        </div>
        <div className="space-y-6 lg:sticky lg:top-6">
          <Panel title="Preço">
            <PriceFields form={form} set={set} />
          </Panel>
          <Panel>
            <FlagFields form={form} set={set} />
          </Panel>
          <Panel title="Publicação">
            {!published && blockers.length > 0 && (
              <ul className="mb-4 list-disc space-y-1 pl-4 text-sm text-muted-foreground">
                {blockers.map((b) => (
                  <li key={b}>{b}</li>
                ))}
              </ul>
            )}
            <div className="grid gap-2">
              {!published && can("publish") && (
                <BusyButton
                  busy={busyWith("published")}
                  disabled={save.isPending || blockers.length > 0}
                  onClick={() => save.mutate({ status: "published" })}
                >
                  Publicar
                </BusyButton>
              )}
              <BusyButton
                variant={published ? "default" : "outline"}
                busy={busyWith()}
                disabled={save.isPending || !dirty}
                onClick={() => save.mutate({})}
              >
                Salvar alterações
              </BusyButton>
              {product.status === "draft" && (
                <BusyButton
                  variant="outline"
                  busy={busyWith("pending_review")}
                  disabled={save.isPending}
                  onClick={() => save.mutate({ status: "pending_review" })}
                >
                  Enviar para revisão
                </BusyButton>
              )}
              {published && (
                <BusyButton
                  variant="outline"
                  busy={busyWith("draft")}
                  disabled={save.isPending}
                  onClick={() => save.mutate({ status: "draft" })}
                >
                  Despublicar
                </BusyButton>
              )}
              <BusyButton
                variant="outline"
                busy={duplicate.isPending}
                onClick={() => duplicate.mutate()}
              >
                Duplicar
              </BusyButton>
              {product.status === "archived" ? (
                <BusyButton
                  variant="outline"
                  busy={busyWith("draft")}
                  disabled={save.isPending}
                  onClick={() => save.mutate({ status: "draft" })}
                >
                  Restaurar como rascunho
                </BusyButton>
              ) : (
                <Confirm
                  trigger={<Button variant="ghost">Arquivar</Button>}
                  title="Arquivar este produto?"
                  description="Ele sai do catálogo e das listas, mas pode ser restaurado depois."
                  confirm="Arquivar"
                  onConfirm={() => save.mutate({ status: "archived" })}
                />
              )}
              {!product.published_at &&
                (product.status === "draft" || product.status === "pending_review") && (
                  <Confirm
                    trigger={
                      <Button variant="ghost" className="text-destructive">
                        Descartar rascunho
                      </Button>
                    }
                    title="Descartar este rascunho?"
                    description="As fotos e os dados serão apagados definitivamente."
                    confirm="Descartar"
                    destructive
                    onConfirm={() => discard.mutate()}
                  />
                )}
            </div>
            <dl className="mt-5 space-y-1 border-t pt-4 text-xs text-muted-foreground">
              <div className="flex justify-between">
                <dt>Cadastrado em</dt>
                <dd>{formatDateTime(product.created_at)}</dd>
              </div>
              <div className="flex justify-between">
                <dt>Atualizado em</dt>
                <dd>{formatDateTime(product.updated_at)}</dd>
              </div>
              <div className="flex justify-between">
                <dt>Visualizações</dt>
                <dd>{product.view_count}</dd>
              </div>
              {product.ai_confidence != null && (
                <div className="flex justify-between">
                  <dt>Confiança da IA</dt>
                  <dd>{Math.round(product.ai_confidence * 100)}%</dd>
                </div>
              )}
            </dl>
          </Panel>
        </div>
      </fieldset>
    </>
  );
}
