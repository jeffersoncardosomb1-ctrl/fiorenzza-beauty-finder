import { createFileRoute, getRouteApi, Link, notFound } from "@tanstack/react-router";
import { ChevronLeft, ChevronRight, ImageOff, Link2, Share2, ZoomIn } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { WhatsAppIcon } from "@/components/icons";
import { FavoriteButton, Price, ProductGrid } from "@/components/public/product-card";
import { EmptyState, linkButton } from "@/components/public/shell";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { ATTRIBUTE_LABEL, ATTRIBUTES_BY_SET } from "@/lib/attributes";
import { fetchProduct, registerView, type Shell, shellFrom, whenReady } from "@/lib/catalog";
import { formatDate, formatSize, whatsappLink } from "@/lib/format";
import { getOrigin } from "@/lib/origin";
import { publicUrl } from "@/lib/supabase";
import type { PublicImage } from "@/lib/types";
import { cn } from "@/lib/utils";

const parent = getRouteApi("/_public");

export const Route = createFileRoute("/_public/produto/$slug")({
  loader: async ({ params }) => {
    const data = await whenReady(() => fetchProduct(params.slug));
    if (!data) throw notFound();
    return { ...data, url: `${getOrigin()}/produto/${data.product.slug}` };
  },
  staleTime: 60_000,
  head: ({ loaderData, matches }) => {
    if (!loaderData) return { meta: [{ title: "Produto não encontrado | Fiorenzza Beauty" }] };
    const { product, url } = loaderData;
    const shell = shellFrom(matches);
    const store = shell?.settings.store_name ?? "Fiorenzza Beauty";
    const size = formatSize(product.size_value, product.size_unit);
    const title = `${product.name}${size ? ` ${size}` : ""} | ${store}`;
    const description =
      product.short_description ||
      product.description.slice(0, 160) ||
      `${product.name} no catálogo ${store}.`;
    const image = publicUrl("product-images", product.image_path);
    const jsonLd = {
      "@context": "https://schema.org",
      "@type": "Product",
      name: product.name,
      description,
      url,
      ...(image ? { image: [image] } : {}),
      ...(product.brand_name ? { brand: { "@type": "Brand", name: product.brand_name } } : {}),
      ...(product.effective_price != null
        ? {
            offers: {
              "@type": "Offer",
              priceCurrency: "BRL",
              price: product.effective_price.toFixed(2),
              availability: `https://schema.org/${product.is_available ? "InStock" : "OutOfStock"}`,
              url,
            },
          }
        : {}),
    };
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "product" },
        { property: "og:url", content: url },
        ...(image
          ? [
              { property: "og:image", content: image },
              { property: "og:image:width", content: "1200" },
              { property: "og:image:height", content: "1200" },
              { property: "og:image:alt", content: product.name },
              { name: "twitter:card", content: "summary_large_image" },
              { name: "twitter:image", content: image },
            ]
          : []),
      ],
      links: [{ rel: "canonical", href: url }],
      // "<" escapado: o texto do produto não pode encerrar a tag script.
      scripts: [
        { type: "application/ld+json", children: JSON.stringify(jsonLd).replace(/</g, "\\u003c") },
      ],
    };
  },
  notFoundComponent: () => (
    <EmptyState
      title="Produto não encontrado"
      action={
        <Link to="/catalogo" className={linkButton}>
          Ver o catálogo
        </Link>
      }
    >
      Este item pode ter saído do catálogo ou o link está incompleto.
    </EmptyState>
  ),
  component: ProductPage,
});

function Gallery({ images, name }: { images: PublicImage[]; name: string }) {
  const [index, setIndex] = useState(0);
  const [zoom, setZoom] = useState(false);
  const [close, setClose] = useState(false);
  const current = images[index] ?? images[0];
  const move = (step: number) => setIndex((i) => (i + step + images.length) % images.length);
  if (!current)
    return (
      <div className="grid aspect-square place-items-center bg-card text-beige">
        <ImageOff className="size-12" strokeWidth={1} aria-label="Sem foto" />
      </div>
    );
  return (
    <div>
      <button
        type="button"
        onClick={() => setZoom(true)}
        aria-label="Ampliar foto"
        className="group relative block w-full cursor-zoom-in bg-card focus-visible:outline-2 focus-visible:outline-ring"
      >
        <img
          src={publicUrl("product-images", current.public_path)}
          alt={current.alt || name}
          width={1200}
          height={1200}
          fetchPriority="high"
          className="aspect-square w-full object-contain"
        />
        <span className="absolute bottom-3 right-3 grid size-10 place-items-center bg-ivory/90">
          <ZoomIn className="size-5" strokeWidth={1.5} />
        </span>
      </button>
      {images.length > 1 && (
        <ul className="mt-3 flex gap-2 overflow-x-auto p-0.5 scrollbar-none">
          {images.map((image, i) => (
            <li key={image.id} className="shrink-0">
              <button
                type="button"
                onClick={() => setIndex(i)}
                aria-label={`Ver foto ${i + 1}`}
                aria-current={i === index}
                className={cn(
                  "block size-18 border bg-card",
                  i === index ? "border-ink" : "border-transparent",
                )}
              >
                <img
                  src={publicUrl("product-images", image.thumb_path ?? image.public_path)}
                  alt=""
                  loading="lazy"
                  className="size-full object-contain"
                />
              </button>
            </li>
          ))}
        </ul>
      )}
      <Dialog
        open={zoom}
        onOpenChange={(open) => {
          setZoom(open);
          setClose(false);
        }}
      >
        <DialogContent
          className="h-dvh max-w-none gap-0 border-0 bg-card p-0 sm:rounded-none"
          onKeyDown={(e) => {
            if (e.key === "ArrowLeft") move(-1);
            if (e.key === "ArrowRight") move(1);
          }}
        >
          <DialogTitle className="sr-only">{name}</DialogTitle>
          <DialogDescription className="sr-only">Toque na foto para aproximar.</DialogDescription>
          <div className="h-dvh overflow-auto">
            <img
              src={publicUrl("product-images", current.public_path)}
              alt={current.alt || name}
              onClick={() => setClose((v) => !v)}
              className={cn(
                close
                  ? "w-[220vw] max-w-none cursor-zoom-out md:w-[130vw]"
                  : "size-full cursor-zoom-in object-contain",
              )}
            />
          </div>
          {images.length > 1 && (
            <>
              <button
                type="button"
                aria-label="Foto anterior"
                onClick={() => move(-1)}
                className="absolute left-3 top-1/2 grid size-11 place-items-center bg-ivory/90"
              >
                <ChevronLeft />
              </button>
              <button
                type="button"
                aria-label="Próxima foto"
                onClick={() => move(1)}
                className="absolute right-3 top-1/2 grid size-11 place-items-center bg-ivory/90"
              >
                <ChevronRight />
              </button>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="border-t py-6">
      <h2 className="mb-3 font-display text-xl">{title}</h2>
      {children}
    </section>
  );
}

const Bullets = ({ items }: { items: string[] }) => (
  <ul className="space-y-2 text-[0.9375rem]">
    {items.map((item) => (
      <li key={item} className="flex gap-3">
        <span className="mt-2.5 h-px w-3 shrink-0 bg-gold" />
        {item}
      </li>
    ))}
  </ul>
);

function ProductPage() {
  const { product, images, related, url } = Route.useLoaderData();
  const shell = parent.useLoaderData();
  useEffect(() => registerView(product.id), [product.id]);
  if (!shell) return null;

  const size = formatSize(product.size_value, product.size_unit);
  const whatsapp = whatsappLink(shell.settings, { name: product.name, url });
  const specs: [string, string][] = [
    ...(size ? [["Conteúdo", size] as [string, string]] : []),
    ...(product.audience ? [["Público", product.audience] as [string, string]] : []),
    ...ATTRIBUTES_BY_SET[product.attribute_set ?? "generic"].flatMap((key): [string, string][] => {
      const value = product.attributes[key];
      return value ? [[ATTRIBUTE_LABEL[key], value]] : [];
    }),
  ];

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Link copiado.");
    } catch {
      toast.error("Não foi possível copiar. Copie o endereço na barra do navegador.");
    }
  };
  const share = async () => {
    if (!navigator.share) return copy();
    try {
      await navigator.share({
        title: product.name,
        text: product.short_description || product.name,
        url,
      });
    } catch (error) {
      if ((error as Error).name !== "AbortError") await copy();
    }
  };
  const secondary =
    "inline-flex h-11 flex-1 items-center justify-center gap-2 border border-input bg-card px-3 text-sm hover:border-ink focus-visible:outline-2 focus-visible:outline-ring";
  const consult = whatsapp && (
    <a
      href={whatsapp}
      target="_blank"
      rel="noreferrer"
      className={cn(linkButton, "h-13 w-full text-base")}
    >
      <WhatsAppIcon className="size-5" /> Consultar pelo WhatsApp
    </a>
  );

  return (
    <div className="mx-auto max-w-6xl px-4 pt-6 sm:px-6">
      <nav
        aria-label="Você está em"
        className="mb-6 flex flex-wrap gap-x-2 text-sm text-muted-foreground"
      >
        <Link to="/catalogo" className="hover:text-ink">
          Catálogo
        </Link>
        {product.category_slug && (
          <>
            <span aria-hidden="true">/</span>
            <Link
              to="/catalogo"
              search={{ categoria: product.category_slug }}
              className="hover:text-ink"
            >
              {product.category_name}
            </Link>
          </>
        )}
        {product.category_slug && product.subcategory_slug && (
          <>
            <span aria-hidden="true">/</span>
            <Link
              to="/catalogo"
              search={{ categoria: product.category_slug, sub: product.subcategory_slug }}
              className="hover:text-ink"
            >
              {product.subcategory_name}
            </Link>
          </>
        )}
      </nav>
      <div className="grid gap-8 md:grid-cols-2 lg:gap-14">
        <Gallery key={product.id} images={images} name={product.name} />
        <div>
          {product.brand_name && product.brand_slug && (
            <Link
              to="/catalogo"
              search={{ marca: product.brand_slug }}
              className="text-sm text-gold-deep hover:text-ink"
            >
              {product.brand_name}
            </Link>
          )}
          <div className="flex items-start justify-between gap-3">
            <h1 className="mt-1 font-display text-3xl leading-tight sm:text-4xl">{product.name}</h1>
            <FavoriteButton id={product.id} name={product.name} className="-mr-2 shrink-0" />
          </div>
          {size && <p className="mt-2 text-muted-foreground">{size}</p>}
          <div className="mt-6">
            <Price product={product} size="lg" />
            {product.sale_price != null && product.sale_ends_at && (
              <p className="mt-1 text-sm text-muted-foreground">
                Oferta até {formatDate(product.sale_ends_at)}
              </p>
            )}
          </div>
          <p
            className={cn(
              "mt-4 flex items-center gap-2 text-sm",
              !product.is_available && "text-destructive",
            )}
          >
            <span
              className={cn(
                "size-2 rounded-full",
                product.is_available ? "bg-gold" : "bg-destructive",
              )}
            />
            {product.is_available ? "Disponível" : "Indisponível no momento"}
          </p>
          {product.short_description && (
            <p className="mt-5 text-pretty leading-relaxed">{product.short_description}</p>
          )}
          {consult && (
            <>
              <div className="mt-7 hidden md:block">{consult}</div>
              <div className="fixed inset-x-0 bottom-0 z-30 border-t bg-background p-3 md:hidden">
                {consult}
              </div>
            </>
          )}
          <div className="mt-3 flex gap-2">
            <button type="button" onClick={() => void share()} className={secondary}>
              <Share2 className="size-4" /> Compartilhar
            </button>
            <button type="button" onClick={() => void copy()} className={secondary}>
              <Link2 className="size-4" /> Copiar link
            </button>
          </div>
          <div className="mt-8 border-b">
            {product.description && (
              <Block title="Sobre o produto">
                <p className="whitespace-pre-line text-pretty leading-relaxed">
                  {product.description}
                </p>
              </Block>
            )}
            {specs.length > 0 && (
              <Block title="Informações">
                <dl className="grid grid-cols-[minmax(7rem,auto)_1fr] gap-x-6 gap-y-2.5 text-[0.9375rem]">
                  {specs.map(([label, value]) => (
                    <div key={label} className="contents">
                      <dt className="text-muted-foreground">{label}</dt>
                      <dd>{value}</dd>
                    </div>
                  ))}
                </dl>
              </Block>
            )}
            {product.features.length > 0 && (
              <Block title="Características">
                <Bullets items={product.features} />
              </Block>
            )}
            {product.benefits.length > 0 && (
              <Block title="Benefícios">
                <Bullets items={product.benefits} />
              </Block>
            )}
            {product.usage_instructions && (
              <Block title="Modo de uso">
                <p className="whitespace-pre-line leading-relaxed">{product.usage_instructions}</p>
              </Block>
            )}
          </div>
        </div>
      </div>
      {related.length > 0 && (
        <section className="pt-20">
          <h2 className="mb-6 border-b pb-3 font-display text-2xl sm:text-3xl">
            Você também pode gostar
          </h2>
          <ProductGrid products={related} />
        </section>
      )}
    </div>
  );
}
