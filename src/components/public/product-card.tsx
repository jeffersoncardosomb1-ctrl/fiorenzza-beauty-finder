import { getRouteApi, Link } from "@tanstack/react-router";
import { Heart, ImageOff } from "lucide-react";
import { WhatsAppIcon } from "@/components/icons";
import { useFavorites } from "@/lib/favorites";
import { formatPrice, formatSize, whatsappLink } from "@/lib/format";
import { getOrigin } from "@/lib/origin";
import { publicUrl } from "@/lib/supabase";
import type { CatalogProduct } from "@/lib/types";
import { cn } from "@/lib/utils";

const layout = getRouteApi("/_public");

export function Price({
  product,
  size = "sm",
}: {
  product: Pick<CatalogProduct, "price" | "sale_price">;
  size?: "sm" | "lg";
}) {
  if (product.price == null)
    return <p className="text-sm text-muted-foreground">Consulte o preço</p>;
  const main = size === "lg" ? "text-3xl" : "text-base";
  if (product.sale_price == null)
    return <p className={cn("font-semibold tabular-nums", main)}>{formatPrice(product.price)}</p>;
  return (
    <p className="flex flex-wrap items-baseline gap-x-2 tabular-nums">
      <span className="sr-only">Preço normal</span>
      <s className={cn("text-muted-foreground", size === "lg" ? "text-lg" : "text-sm")}>
        {formatPrice(product.price)}
      </s>
      <span className="sr-only">Preço promocional</span>
      <span className={cn("font-semibold text-gold-deep", main)}>
        {formatPrice(product.sale_price)}
      </span>
    </p>
  );
}

export function FavoriteButton({
  id,
  name,
  className,
}: {
  id: string;
  name: string;
  className?: string;
}) {
  const { ids, toggle } = useFavorites();
  const active = ids.includes(id);
  return (
    <button
      type="button"
      onClick={() => toggle(id)}
      aria-pressed={active}
      aria-label={`${active ? "Remover" : "Adicionar"} ${name} ${active ? "dos" : "aos"} favoritos`}
      className={cn(
        "grid size-11 place-items-center rounded-full text-ink transition-colors hover:text-gold-deep focus-visible:outline-2 focus-visible:outline-ring",
        className,
      )}
    >
      <Heart className={cn("size-5", active && "fill-gold text-gold")} strokeWidth={1.5} />
    </button>
  );
}

export function ProductCard({
  product,
  priority = false,
}: {
  product: CatalogProduct;
  priority?: boolean;
}) {
  const image = publicUrl("product-images", product.thumb_path ?? product.image_path);
  const size = formatSize(product.size_value, product.size_unit);
  const settings = layout.useLoaderData()?.settings;
  const whatsapp =
    settings &&
    whatsappLink(settings, {
      name: product.name,
      size,
      url: `${getOrigin()}/produto/${product.slug}`,
    });
  const flag = product.sale_price != null ? "Oferta" : product.is_new ? "Lançamento" : null;
  return (
    <article className="group relative flex h-full flex-col">
      <div className="relative aspect-square overflow-hidden bg-card">
        {image ? (
          <img
            src={image}
            alt={product.name}
            width={560}
            height={560}
            loading={priority ? "eager" : "lazy"}
            fetchPriority={priority ? "high" : "auto"}
            className={cn(
              "size-full object-contain transition-transform duration-500 group-hover:scale-[1.03]",
              !product.is_available && "opacity-55",
            )}
          />
        ) : (
          <span className="grid size-full place-items-center text-beige">
            <ImageOff className="size-8" strokeWidth={1.25} aria-hidden="true" />
          </span>
        )}
        {flag && (
          <span className="absolute left-0 top-3 bg-ink px-2.5 py-1 text-xs font-medium text-ivory">
            {flag}
          </span>
        )}
        <FavoriteButton
          id={product.id}
          name={product.name}
          className="absolute right-0.5 top-0.5 z-10"
        />
      </div>
      <div className="flex flex-1 flex-col gap-1 pt-3">
        {product.brand_name && <p className="text-xs text-gold-deep">{product.brand_name}</p>}
        <h3 className="line-clamp-2 text-sm font-medium leading-snug sm:text-[0.9375rem]">
          {product.name}
          {size && <span className="font-normal text-muted-foreground"> · {size}</span>}
        </h3>
        <div className="mt-auto pt-1.5">
          <Price product={product} />
          <p
            className={cn(
              "mt-1 flex items-center gap-1.5 text-xs",
              product.is_available ? "text-muted-foreground" : "text-destructive",
            )}
          >
            <span
              className={cn(
                "size-1.5 rounded-full",
                product.is_available ? "bg-gold" : "bg-destructive",
              )}
            />
            {product.is_available ? "Disponível" : "Indisponível"}
          </p>
          <Link
            to="/produto/$slug"
            params={{ slug: product.slug }}
            aria-label={`Ver detalhes de ${product.name}`}
            className="mt-3 inline-flex h-10 w-full items-center justify-center border border-ink text-sm font-medium transition-colors after:absolute after:inset-0 hover:bg-ink hover:text-ivory focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            Ver detalhes
          </Link>
          {whatsapp && (
            <a
              href={whatsapp}
              target="_blank"
              rel="noreferrer"
              aria-label={`Tenho interesse em ${product.name}: falar no WhatsApp`}
              className="relative z-10 mt-2 inline-flex h-11 w-full items-center justify-center gap-2 bg-ink text-sm font-medium text-ivory transition-colors hover:bg-ink/85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <WhatsAppIcon className="size-4" /> Tenho interesse
            </a>
          )}
        </div>
      </div>
    </article>
  );
}

export function ProductGrid({
  products,
  eager = 0,
}: {
  products: CatalogProduct[];
  eager?: number;
}) {
  return (
    <ul className="grid grid-cols-2 gap-x-3 gap-y-8 sm:gap-x-5 md:grid-cols-3 lg:grid-cols-4">
      {products.map((product, i) => (
        <li key={product.id}>
          <ProductCard product={product} priority={i < eager} />
        </li>
      ))}
    </ul>
  );
}
