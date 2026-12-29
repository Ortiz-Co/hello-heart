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
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules

- Access model: only Ortiz&Co. staff have logins (admins via `user_roles`, `is_admin()`). Clients shop publicly at `/shop` with no sign-in. `client_logins` is deprecated and `current_client_id()` always returns NULL. Why: user wants products open to the public and only admins to have a username and password.
- First account to sign in becomes admin; more admins come from `staff_invites`, claimed in the `my_access()` RPC. Why: bootstraps the portal without a hard-coded email.
- Orders are only created through `create_order_checked` (service_role only), via `shop_place_order` (`submitShopOrder`) or `admin_place_order` (`submitOrder`); never direct inserts. Any of the client's active products can be ordered for any of its events. `place_order` is deprecated. Why: one place enforces event, items, stock, billing code and carrier.
- Stock: `create_order_checked` locks product rows and deducts ordered qty; trigger `orders_restock_on_cancel` returns it on cancel. UI shows "Out of stock" at 0 and blocks carts over stock (`itemsOverStock`). Why: keep inventory current.
- Admin: one `admin_groups` row holds every company (`clients.group_id`) and the only admin code (`unlockAdmin`, `set_admin_code`, lockout via `isLockedOut`). Admin RLS, storage policies and RPCs scope to `current_admin_group()` / `admin_client_ids()`, never bare `is_admin()`. Why: one admin, data keyed per company.
- Public shop reads go through SECURITY DEFINER RPCs (`shop_catalog`, `shop_event`) called by server functions in `src/lib/shop.functions.ts` with the service-role client after the code check; they return only safe fields (no team emails, contacts, notes; carrier accounts as last 4). Why: public data without opening tables to anon.
- Staff pages read with the browser Supabase client under `_authenticated` (ssr: false); RLS scopes rows. Staff order entry lives at `/admin/new-order`. Why: the session lives in browser storage.
- Inventory images: seeded photos are CDN URLs in `image_url`; admin uploads go to the private `inventory-images` bucket under `<client_id>/` in `image_path`, shown via signed URLs. Why: workspace blocks public buckets.
- Storage has no anon read policies. The public shop gets signed URLs from `signPaths` (service role, `src/lib/shop.server.ts`) only for paths the `shop_*` RPCs return. Why: an open storage read rule lets anyone download any matching file directly.
- Sensitive item notes (serials, passcodes) live in admin-only `inventory_internal_notes`, never in `description`. Why: keeps them off order screens and out of any future client-facing view.
- `payment_cards` and `orders.payment_card_label` remain deprecated; optional card ending digits use `team_members.credit_card_last4`, constrained to four digits and excluded from public shop RPCs. Why: support member card references without collecting payment credentials.
- Order emails use the managed `sendTemplateEmail` helper and registered React Email templates, one send per recipient; confirmations run after both order server functions, summaries remain team-only, and failures never roll back orders. No email queue or email tables. Why: managed sending owns delivery and suppression.
- No indexing: `public/robots.txt` disallows all, `__root` meta robots noindex, `src/server.ts` adds `X-Robots-Tag` to every response; child routes never set robots. Why: private portal must stay out of search and AI crawlers.
- Shared client inventory: each client has one inventory (`inventory_items`) offered at every event; `event_items` is deprecated and unused. The .xlsx is uploaded on the admin Inventory page (`InventorySheetImport` → `src/lib/inventory-import.ts`, exceljs in the browser, pure rules in `src/lib/inventory-sheet.ts`); re-upload matches by category+name and hides products missing from the sheet (never deletes, orders reference them); photos go to the private bucket, sensitive notes to `inventory_internal_notes`. Staff and shop read products with `clientItemsQuery` / `shop_catalog` / `shop_event`. Why: user said the client uses the same stock for all shows.
- Shop page rules (filters, branding, log out, avatars, access code, saved carts): see `src/routes/shop/AGENTS.md`.

- No Clients list page; company profiles (`/admin/clients/$clientId`) open from Settings. Why: user dropped the page.
- Team lives at `/admin/team` with a client selector. Why: in the admin menu.
- Shop document uploads use a FormData server function that verifies the shop pass and event/client relationship, stores private files and event_documents rows, and cleans failed saves; public storage access remains closed. Why: documents persist per event without requiring client sign-in.
- Shop warehouse address fields serialize through `warehouseAddressNotes` into the existing order notes payload. Why: keep each entered address with its order without changing event addresses or order contracts.
- Payment options add only active client members' card endings after the shop access check; submission resolves the selected member server-side into order notes. Why: retain a trustworthy card reference without exposing contact details or collecting payment credentials.
- Existing orders edit through `admin_edit_order`, with an admin check, revision guard and ordered product locks; snapshots and lines save atomically with stock deltas. Why: edits must not lose stock or overwrite concurrent changes.
- Tracking numbers are edited inline under existing admin-only order RLS with an edit-revision match. Why: shipment references persist separately from notes without overwriting a concurrent edit.

- Shared site styling lives in `src/styles.css`: bars use `sidebar` tokens; links on light surfaces use `text-link`, never `text-primary`. Why: consistent styling and readable links.

- AI summaries use admin-guarded Gateway SDK with saved content-key claims. Why: prevent public spending and duplicate calls.
