import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Camera, ImageOff } from "lucide-react";
import type { ReactNode } from "react";
import {
  Empty,
  Loading,
  Notice,
  PageHeader,
  Panel,
  QueryError,
  StatusBadge,
} from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { ADMIN_LIST_COLUMNS, aiStatusQuery, type ProductRow } from "@/lib/admin";
import { formatDate } from "@/lib/format";
import { db, publicUrl } from "@/lib/supabase";
import type { ProductListSearch } from "./produtos/index";

export const Route = createFileRoute("/admin/")({ component: Dashboard });

interface Stats {
  total: number;
  published: number;
  pending: number;
  on_sale: number;
  unavailable: number;
  categories: number;
  subcategories: number;
}

async function fetchDashboard() {
  const list = () =>
    db().from("admin_products").select(ADMIN_LIST_COLUMNS).neq("status", "archived").limit(5);
  const [stats, recent, viewed] = await Promise.all([
    db().rpc("dashboard_stats").throwOnError(),
    list().order("created_at", { ascending: false }).throwOnError(),
    list().gt("view_count", 0).order("view_count", { ascending: false }).throwOnError(),
  ]);
  return {
    stats: stats.data as Stats,
    recent: recent.data as unknown as ProductRow[],
    viewed: viewed.data as unknown as ProductRow[],
  };
}

function Rows({
  products,
  detail,
}: {
  products: ProductRow[];
  detail: (p: ProductRow) => ReactNode;
}) {
  return (
    <ul className="divide-y">
      {products.map((p) => (
        <li key={p.id}>
          <Link
            to="/admin/produtos/$id"
            params={{ id: p.id }}
            className="flex items-center gap-3 py-3 hover:bg-muted"
          >
            {p.thumb_path ? (
              <img
                src={publicUrl("product-images", p.thumb_path)}
                alt=""
                className="size-12 border object-contain"
              />
            ) : (
              <span className="grid size-12 place-items-center border text-beige">
                <ImageOff className="size-4" />
              </span>
            )}
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium">{p.name}</span>
              <span className="block truncate text-xs text-muted-foreground">
                {p.brand_name ?? "Sem marca"}
              </span>
            </span>
            {detail(p)}
          </Link>
        </li>
      ))}
    </ul>
  );
}

function Dashboard() {
  const { data, isPending, error, refetch } = useQuery({
    queryKey: ["dashboard"],
    queryFn: fetchDashboard,
  });
  const ai = useQuery(aiStatusQuery);
  const figures: { label: string; value: number; search?: ProductListSearch }[] = data
    ? [
        { label: "Produtos cadastrados", value: data.stats.total, search: {} },
        { label: "Publicados", value: data.stats.published, search: { status: "published" } },
        {
          label: "Pendentes de revisão",
          value: data.stats.pending,
          search: { status: "pending_review" },
        },
        {
          label: "Em promoção",
          value: data.stats.on_sale,
          search: { status: "published", promocao: true },
        },
        { label: "Indisponíveis", value: data.stats.unavailable, search: { disponivel: "nao" } },
      ]
    : [];
  return (
    <>
      <PageHeader title="Dashboard">
        <Button asChild size="lg" className="h-12 px-6">
          <Link to="/admin/cadastro">
            <Camera className="text-gold" /> Cadastrar produto com IA
          </Link>
        </Button>
      </PageHeader>
      {ai.data && !ai.data.analysis && (
        <div className="mb-6">
          <Notice title="A inteligência artificial ainda não está configurada">
            Análise de fotos e geração de textos ficam desativadas até o Lovable AI ser ativado no
            projeto. O cadastro manual funciona normalmente.
          </Notice>
        </div>
      )}
      {error ? (
        <QueryError error={error} retry={() => void refetch()} />
      ) : isPending ? (
        <Loading />
      ) : (
        <div className="space-y-8">
          <dl className="grid grid-cols-2 border-l border-t bg-card md:grid-cols-3">
            {figures.map((f) => (
              <Link
                key={f.label}
                to="/admin/produtos"
                search={f.search ?? {}}
                className="flex flex-col-reverse border-b border-r p-4 hover:bg-muted sm:p-5"
              >
                <dt className="mt-1 text-sm text-muted-foreground">{f.label}</dt>
                <dd className="font-display text-4xl tabular-nums">{f.value}</dd>
              </Link>
            ))}
            <Link
              to="/admin/categorias"
              className="flex flex-col-reverse border-b border-r p-4 hover:bg-muted sm:p-5"
            >
              <dt className="mt-1 text-sm text-muted-foreground">
                Categorias, com {data.stats.subcategories} subcategorias
              </dt>
              <dd className="font-display text-4xl tabular-nums">{data.stats.categories}</dd>
            </Link>
          </dl>
          {data.stats.total === 0 ? (
            <Empty
              title="Seu catálogo começa aqui"
              action={
                <Button asChild>
                  <Link to="/admin/cadastro">Fotografar o primeiro produto</Link>
                </Button>
              }
            >
              Fotografe a embalagem, revise os dados, informe o preço e publique.
            </Empty>
          ) : (
            <div className="grid gap-6 lg:grid-cols-2">
              <Panel title="Últimos cadastrados">
                <Rows
                  products={data.recent}
                  detail={(p) => (
                    <span className="text-right">
                      <StatusBadge status={p.status} />
                      <span className="mt-1 block text-xs text-muted-foreground">
                        {formatDate(p.created_at)}
                      </span>
                    </span>
                  )}
                />
              </Panel>
              <Panel title="Mais visualizados">
                {data.viewed.length ? (
                  <Rows
                    products={data.viewed}
                    detail={(p) => (
                      <span className="text-sm tabular-nums">
                        {p.view_count} {p.view_count === 1 ? "visita" : "visitas"}
                      </span>
                    )}
                  />
                ) : (
                  <p className="text-sm text-muted-foreground">
                    As visitas aparecem aqui quando o catálogo começar a ser acessado.
                  </p>
                )}
              </Panel>
            </div>
          )}
        </div>
      )}
    </>
  );
}
