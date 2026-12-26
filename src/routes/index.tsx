import { createFileRoute } from "@tanstack/react-router";
import { ArrowDown, ArrowUpRight, Search, Sparkles, Leaf, Heart } from "lucide-react";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { useEffect, useState } from "react";

export const Route = createFileRoute("/")({
  validateSearch: (s: Record<string, unknown>): { categoria?: string; q?: string } => ({
    ...(typeof s["categoria"] === "string" ? { categoria: s["categoria"] } : {}),
    ...(typeof s["q"] === "string" ? { q: s["q"] } : {}),
  }),
  head: () => ({ meta: [
    { title: "catalogoFiorenzza Beuty | Seu ritual de beleza" },
    { name: "description", content: "Conheça o catálogo Fiorenzza Beuty: beleza, cuidado e um toque de você." },
    { property: "og:title", content: "catalogoFiorenzza Beuty" },
    { property: "og:description", content: "Beleza, cuidado e um toque de você." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary_large_image" },
  ] }),
  component: Catalogo,
});

const produtos = [
  { id: 1, nome: "Sérum Facial Glow", categoria: "Skincare", tipo: "serum", cor: "rose", detalhe: "30 ml · Hidratação e luminosidade", preco: "R$ 59,90", selo: "Queridinho", descricao: "Um toque de cuidado para o seu ritual diário. Sérum de textura leve para uma pele com aparência hidratada e luminosa." },
  { id: 2, nome: "Batom Velvet Nude", categoria: "Maquiagem", tipo: "lipstick", cor: "peach", detalhe: "3,5 g · Acabamento aveludado", preco: "R$ 29,90", selo: "", descricao: "Um nude delicado para acompanhar todos os seus momentos. Cor elegante com acabamento aveludado." },
  { id: 3, nome: "Creme Hidratante Facial", categoria: "Skincare", tipo: "jar", cor: "sage", detalhe: "50 g · Cuidado diário", preco: "R$ 49,90", selo: "", descricao: "Seu momento de autocuidado em um potinho. Uma opção de hidratação para completar a rotina de beleza." },
  { id: 4, nome: "Perfume Flor de Lis", categoria: "Perfumaria", tipo: "perfume", cor: "lavender", detalhe: "50 ml · Floral delicado", preco: "R$ 89,90", selo: "Novidade", descricao: "Uma inspiração floral, suave e envolvente. Um toque de delicadeza para deixar sua marca." },
  { id: 5, nome: "Óleo Corporal Essencial", categoria: "Corpo & banho", tipo: "oil", cor: "sand", detalhe: "100 ml · Toque acetinado", preco: "R$ 39,90", selo: "", descricao: "Transforme o cuidado com o corpo em um pequeno ritual. Óleo corporal inspirado em um toque macio e acetinado." },
  { id: 6, nome: "Gloss Rosé Shine", categoria: "Maquiagem", tipo: "gloss", cor: "rose", detalhe: "5 ml · Brilho delicado", preco: "R$ 24,90", selo: "", descricao: "Um brilho rosado que combina com você. O toque final para uma maquiagem leve e delicada." },
];
const categorias = ["Todos", "Skincare", "Maquiagem", "Perfumaria", "Corpo & banho"];
function ProdutoArte({ tipo, cor }: { tipo: string; cor: string }) {
  return <div className={`product-art ${cor}`} aria-hidden="true"><div className={`bottle ${tipo}`}><div className="bottle-cap" /><div className="bottle-body"><span className="bottle-brand">FIORENZZA</span><span className="bottle-rule" /><span className="bottle-label">BEUTY<br />{tipo === "serum" ? "GLOW SÉRUM" : tipo === "perfume" ? "FLOR DE LIS" : "ESSENTIAL"}</span></div></div><div className="product-shadow" /></div>;
}
function Catalogo() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const categoria = search.categoria ?? "Todos";
  const [selecionado, setSelecionado] = useState<(typeof produtos)[number] | null>(null);
  const [pronto, setPronto] = useState(false);
  useEffect(() => { setPronto(true); }, []);
  const visiveis = produtos.filter(p => (categoria === "Todos" || p.categoria === categoria) && p.nome.toLocaleLowerCase("pt-BR").includes((search.q ?? "").toLocaleLowerCase("pt-BR")));
  return <div className="catalog-page">
    <div className="top-note">Um pouquinho de autocuidado faz toda a diferença <Sparkles size={12} /></div>
    <header className="site-header"><a href="#" className="wordmark" aria-label="Fiorenzza Beuty, início">Fiorenzza<span>BEUTY</span></a><span className="header-caption">SEU CATÁLOGO DE BELEZA</span><span className="header-love"><Heart size={15} /> Feito para você</span></header>
    <main>
      <section className="intro"><div className="intro-copy"><div className="eyebrow"><span /> BELEZA QUE FLORESCE</div><h1>Seu cuidado.<br />Sua beleza. <em>Você.</em></h1><p>Pequenos rituais, grandes sensações. Descubra produtos<br className="desktop-break" /> para realçar o que você tem de mais bonito.</p><a className="explore" href="#catalogo">Explore o catálogo <ArrowDown size={16} /></a></div><div className="intro-art" aria-hidden="true"><div className="art-circle"/><span className="art-sparkle">✧</span><div className="hero-bottle"><ProdutoArte tipo="serum" cor="rose" /></div><div className="hero-jar"><ProdutoArte tipo="jar" cor="sage" /></div><div className="art-caption">um momento só seu.</div></div></section>
      <div className="values"><span><Sparkles size={15} /> Beleza em cada detalhe</span><span><Leaf size={15} /> Seu ritual de autocuidado</span><span><Heart size={15} /> Escolhidos com carinho</span></div>
      <section className="catalog" id="catalogo"><div className="catalog-heading"><div><div className="eyebrow">ENCONTRE SEU NOVO FAVORITO</div><h2>Nosso catálogo<span>.</span></h2></div><label className="search-box"><Search size={18} /><input aria-label="Buscar produtos" placeholder="O que você está procurando?" value={search.q ?? ""} onChange={e => { void navigate({ to: ".", search: prev => ({ ...prev, q: e.target.value }), replace: true, resetScroll: false }); }} /></label></div>
        <div className="filter-line"><div className="categories" aria-label="Categorias">{categorias.map(c => <button key={c} disabled={!pronto} aria-pressed={categoria === c} onClick={() => { void navigate({ to: ".", search: prev => ({ ...prev, categoria: c }), resetScroll: false }); }}>{c}</button>)}</div><span className="product-count">{visiveis.length} produtos</span></div>
        <div className="product-grid">{visiveis.map(p => <article className="product-card" key={p.id}><div className="product-picture"><ProdutoArte tipo={p.tipo} cor={p.cor}/>{p.selo && <span className="product-badge">{p.selo}</span>}</div><div className="product-info"><span className="product-category">{p.categoria}</span><h3>{p.nome}</h3><p>{p.detalhe}</p><div className="product-bottom"><strong>{p.preco}</strong><button disabled={!pronto} aria-label={`Ver detalhes de ${p.nome}`} onClick={() => setSelecionado(p)}>Ver detalhes <ArrowUpRight size={15} /></button></div></div></article>)}</div>
        {visiveis.length === 0 && <div className="empty"><Search size={26}/><h3>Nenhum produto encontrado</h3><p>Tente outro nome ou escolha uma categoria diferente.</p></div>}
        <p className="sample-note">Catálogo demonstrativo · Produtos, ilustrações e preços de exemplo.</p>
      </section>
      <section className="closing"><Sparkles size={22}/><h2>A beleza começa com você.</h2><p>Reserve um momento do seu dia para se cuidar.</p></section>
    </main>
    <footer><a href="#" className="wordmark">Fiorenzza<span>BEUTY</span></a><p>catalogoFiorenzza Beuty</p><span>Beleza com carinho, sempre.</span></footer>
    <Dialog open={selecionado !== null} onOpenChange={open => { if (!open) setSelecionado(null); }}><DialogContent className="detail-dialog">{selecionado && <><ProdutoArte tipo={selecionado.tipo} cor={selecionado.cor}/><span className="product-category">{selecionado.categoria}</span><DialogTitle>{selecionado.nome}</DialogTitle><DialogDescription>{selecionado.descricao}</DialogDescription><p className="detail-size">{selecionado.detalhe}</p><strong className="detail-price">{selecionado.preco}</strong><p className="sample-note">Produto e preço ilustrativos. Vendas não disponíveis nesta demonstração.</p></>}</DialogContent></Dialog>
  </div>;
}
