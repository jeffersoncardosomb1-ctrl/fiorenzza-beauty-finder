import { createFileRoute } from "@tanstack/react-router";
import { getOrigin } from "@/lib/origin";
import { isSupabaseConfigured, publicDb } from "@/lib/supabase";

const escapeXml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export const Route = createFileRoute("/sitemap.xml")({
  server: {
    handlers: {
      GET: async () => {
        const origin = getOrigin();
        const urls: { path: string; lastmod?: string }[] = [{ path: "/" }, { path: "/catalogo" }];
        if (isSupabaseConfigured) {
          const { data } = await publicDb()
            .from("catalog_products")
            .select("slug,updated_at")
            .order("published_at", { ascending: false })
            .limit(1000)
            .throwOnError();
          for (const p of data ?? [])
            urls.push({ path: `/produto/${p.slug}`, lastmod: p.updated_at });
        }
        const body = urls
          .map(
            (u) =>
              `<url><loc>${escapeXml(origin + u.path)}</loc>${u.lastmod ? `<lastmod>${u.lastmod}</lastmod>` : ""}</url>`,
          )
          .join("");
        return new Response(
          `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${body}</urlset>`,
          {
            headers: { "content-type": "application/xml", "cache-control": "public, max-age=3600" },
          },
        );
      },
    },
  },
});
