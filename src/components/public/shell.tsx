import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { Clock, Heart, Instagram, MapPin, Menu, Phone, Search } from "lucide-react";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { BrandLogo } from "@/components/brand-logo";
import { WhatsAppIcon } from "@/components/icons";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import type { Shell } from "@/lib/catalog";
import { useFavorites } from "@/lib/favorites";
import { instagramHandle, isHexColor, whatsappLink } from "@/lib/format";
import { cn } from "@/lib/utils";
import { brandColors } from "@/lib/branding";

/** Cores definidas em Configurações. Só hexadecimais válidos chegam ao CSS. */
function ThemeStyle({ colors }: { colors: Shell["settings"]["colors"] }) {
  colors = brandColors(colors);
  const map = {
    ivory: "ivory",
    beige: "beige",
    gold: "gold",
    black: "ink",
    white: "paper",
  } as const;
  const vars = (Object.keys(map) as (keyof typeof map)[])
    .filter((key) => isHexColor(colors?.[key]))
    .map((key) => `--${map[key]}:${colors[key]}`)
    .join(";");
  return vars ? <style>{`:root{${vars}}`}</style> : null;
}

export function SearchForm({ className, onDone }: { className?: string; onDone?: () => void }) {
  const navigate = useNavigate();
  const current = useRouterState({
    select: (s) => (s.location.search as { q?: string }).q ?? "",
  });
  const [value, setValue] = useState(current);
  useEffect(() => setValue(current), [current]);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const q = value.trim();
    void navigate({ to: "/catalogo", search: q ? { q } : {} });
    onDone?.();
  };
  return (
    <form role="search" onSubmit={submit} className={cn("relative", className)}>
      <input
        type="search"
        name="q"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        aria-label="Buscar no catálogo"
        placeholder="Produto, marca ou volume"
        className="h-11 w-full border-b border-input bg-transparent pl-1 pr-11 text-sm placeholder:text-muted-foreground focus-visible:border-ink focus-visible:outline-none"
      />
      <button
        type="submit"
        aria-label="Buscar"
        className="absolute right-0 top-0 grid size-11 place-items-center hover:text-gold-deep focus-visible:outline-2 focus-visible:outline-ring"
      >
        <Search className="size-5" strokeWidth={1.5} />
      </button>
    </form>
  );
}

function MobileMenu({ shell }: { shell: Shell }) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  const roots = shell.categories.filter((c) => !c.parent_id);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger
        aria-label="Abrir menu"
        className="-ml-2.5 grid size-11 place-items-center focus-visible:outline-2 focus-visible:outline-ring lg:hidden"
      >
        <Menu className="size-6" strokeWidth={1.5} />
      </SheetTrigger>
      <SheetContent side="left" className="w-[88vw] max-w-sm overflow-y-auto bg-background">
        <SheetTitle className="font-display text-xl font-normal">Categorias</SheetTitle>
        <SheetDescription className="sr-only">Navegue pelo catálogo</SheetDescription>
        <SearchForm onDone={close} className="mt-2" />
        <nav className="mt-4" aria-label="Categorias">
          {roots.map((root) => (
            <div key={root.id} className="border-b py-3">
              <Link
                to="/catalogo"
                search={{ categoria: root.slug }}
                onClick={close}
                className="block py-1 font-display text-lg"
              >
                {root.name}
              </Link>
              <div className="flex flex-wrap gap-x-4">
                {shell.categories
                  .filter((c) => c.parent_id === root.id)
                  .map((sub) => (
                    <Link
                      key={sub.id}
                      to="/catalogo"
                      search={{ categoria: root.slug, sub: sub.slug }}
                      onClick={close}
                      className="py-2 text-sm text-muted-foreground"
                    >
                      {sub.name}
                    </Link>
                  ))}
              </div>
            </div>
          ))}
          <Link
            to="/catalogo"
            search={{ oferta: true }}
            onClick={close}
            className="block py-4 font-display text-lg text-gold-deep"
          >
            Ofertas
          </Link>
        </nav>
      </SheetContent>
    </Sheet>
  );
}

export function PublicShell({ shell, children }: { shell: Shell; children: ReactNode }) {
  const { settings, categories } = shell;
  const { ids } = useFavorites();
  const whatsapp = whatsappLink(settings);
  const instagram = instagramHandle(settings.instagram);
  const roots = categories.filter((c) => !c.parent_id);
  // A página do produto tem o próprio botão de WhatsApp, com a mensagem sobre o item.
  const onProduct = useRouterState({ select: (s) => s.location.pathname.startsWith("/produto/") });
  return (
    <div className="flex min-h-dvh flex-col">
      <ThemeStyle colors={settings.colors} />
      <a
        href="#conteudo"
        className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-ink focus:p-3 focus:text-ivory"
      >
        Ir para o conteúdo
      </a>
      <header className="sticky top-0 z-30 border-b bg-brand">
        <div className="mx-auto flex h-18 max-w-6xl items-center gap-4 px-4 sm:px-6">
          <MobileMenu shell={shell} />
          <Link
            to="/"
            aria-label={`${settings.store_name}, página inicial`}
            className="mx-auto lg:mx-0"
          >
            <BrandLogo name={settings.store_name} logoPath={settings.logo_path} />
          </Link>
          <SearchForm className="ml-auto hidden w-72 lg:block" />
          <Link
            to="/favoritos"
            aria-label={`Favoritos (${ids.length})`}
            className="relative -mr-2.5 grid size-11 place-items-center hover:text-gold-deep focus-visible:outline-2 focus-visible:outline-ring lg:mr-0"
          >
            <Heart className="size-6" strokeWidth={1.5} />
            {ids.length > 0 && (
              <span className="absolute right-0.5 top-1 grid min-w-4.5 place-items-center rounded-full bg-ink px-1 text-[0.6875rem] leading-4.5 text-ivory">
                {ids.length}
              </span>
            )}
          </Link>
        </div>
        <nav
          aria-label="Categorias"
          className="mx-auto hidden max-w-6xl justify-between gap-4 px-6 lg:flex"
        >
          {roots.map((root) => (
            <Link
              key={root.id}
              to="/catalogo"
              search={{ categoria: root.slug }}
              activeOptions={{ includeSearch: true }}
              className="whitespace-nowrap border-b-2 border-transparent pb-3 pt-1 text-sm hover:text-gold-deep"
              activeProps={{ className: "border-gold!" }}
            >
              {root.name}
            </Link>
          ))}
          <Link
            to="/catalogo"
            search={{ oferta: true }}
            activeOptions={{ includeSearch: true }}
            className="border-b-2 border-transparent pb-3 pt-1 text-sm font-medium text-gold-deep"
            activeProps={{ className: "border-gold!" }}
          >
            Ofertas
          </Link>
        </nav>
      </header>

      <main id="conteudo" className="flex-1">
        {children}
      </main>

      <footer className={cn("mt-20 bg-ink text-ivory", onProduct && "pb-20 md:pb-0")}>
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-3">
          <div>
            <BrandLogo name={settings.store_name} logoPath={settings.logo_path} />
            <p className="mt-4 max-w-xs text-sm text-beige">{settings.tagline}</p>
          </div>
          <ul className="space-y-3 text-sm">
            {settings.phone && (
              <li className="flex gap-3">
                <Phone className="mt-0.5 size-4 shrink-0 text-gold" /> {settings.phone}
              </li>
            )}
            {whatsapp && (
              <li>
                <a
                  href={whatsapp}
                  target="_blank"
                  rel="noreferrer"
                  className="flex gap-3 hover:text-gold"
                >
                  <WhatsAppIcon className="mt-0.5 size-4 shrink-0 text-gold" /> Falar no WhatsApp
                </a>
              </li>
            )}
            {instagram && (
              <li>
                <a
                  href={`https://instagram.com/${instagram}`}
                  target="_blank"
                  rel="noreferrer"
                  className="flex gap-3 hover:text-gold"
                >
                  <Instagram className="mt-0.5 size-4 shrink-0 text-gold" /> @{instagram}
                </a>
              </li>
            )}
          </ul>
          <ul className="space-y-3 text-sm">
            {settings.address && (
              <li className="flex gap-3">
                <MapPin className="mt-0.5 size-4 shrink-0 text-gold" />
                <span className="whitespace-pre-line">{settings.address}</span>
              </li>
            )}
            {settings.opening_hours && (
              <li className="flex gap-3">
                <Clock className="mt-0.5 size-4 shrink-0 text-gold" />
                <span className="whitespace-pre-line">{settings.opening_hours}</span>
              </li>
            )}
          </ul>
        </div>
      </footer>

      {whatsapp && !onProduct && (
        <a
          href={whatsapp}
          target="_blank"
          rel="noreferrer"
          aria-label="Falar com a loja no WhatsApp"
          className="fixed bottom-5 right-4 z-40 grid size-14 place-items-center rounded-full bg-ink text-ivory shadow-lg transition-colors hover:text-gold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:right-6"
        >
          <WhatsAppIcon className="size-7" />
        </a>
      )}
    </div>
  );
}

export function EmptyState({
  title,
  children,
  action,
}: {
  title: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="mx-auto max-w-md px-4 py-20 text-center">
      <span className="mx-auto block h-px w-12 bg-gold" />
      <h2 className="mt-6 font-display text-2xl">{title}</h2>
      <p className="mt-3 text-pretty text-muted-foreground">{children}</p>
      {action && <div className="mt-7 flex justify-center">{action}</div>}
    </div>
  );
}

export const linkButton =
  "inline-flex h-11 items-center justify-center gap-2 bg-ink px-6 text-sm font-medium text-ivory transition-colors hover:bg-ink/85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";
