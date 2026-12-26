<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `get_connector_setup_url` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->


## App architecture
- Lovable Cloud provides the connected database, authentication and storage; keep its generated configuration to preserve the connection when publishing.
- Store roles only in protected `user_roles`; `staff_profiles` projects them for the UI. Private Cloud user creation claims the initial-admin reservation once for a confirmed email; browsers cannot modify the reservation or assign roles directly.
- Digital catalog for Fiorenzza Beauty, in Brazilian Portuguese. No cart, checkout, stock or finance. Never seed fictional products.
- `src/routes/_public/*` is the public catalog (SSR); `src/routes/admin/*` is the private panel (client only); `src/routes/api/*` and `src/backend/*` run on the server.
- `docs/database/schema.sql` is the reference schema. Lovable applies it and owns later changes. Access rules live in RLS and triggers; the UI only mirrors them.
- Public pages read through `publicDb()` (always anonymous) and the `catalog_products` view. Prices reach the public only through `product_pricing()`.
- AI never redraws packaging: it returns a cutout or mask that is applied to the original photo (`src/lib/images.ts`). Facts not read from the label go to `review_fields` and block publishing.
- Setup steps for the store owner: `docs/CONFIGURACAO.md`.
