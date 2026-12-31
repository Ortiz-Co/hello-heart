# Hello Heart ordering portal

Live at https://helloheart.ortizandco.com since December 31, 2026.

Customers order show inventory with their company's 4-digit code. Ortiz&Co. staff manage orders, events and inventory at `/admin`, signing in with Microsoft.

`main` is the live site on Vercel. Every other branch gets its own test version.

## Set up

1. **Database.** In the Vercel project, add Neon (Postgres) and connect it. That fills in `DATABASE_URL`. The tables are created on first use. Give test versions their own database branch, so tests never touch live orders.
2. **Files.** Add a private Vercel Blob store and connect it.
3. **Sign-in.** In Microsoft Entra, register an app for this organization only, with the Web redirect address `https://<site>/api/auth/callback`, then create a client secret.
4. **Settings.** In Vercel, under Environment Variables, add:

| Name | Value |
| --- | --- |
| `ENTRA_TENANT_ID` | Directory (tenant) ID |
| `ENTRA_CLIENT_ID` | Application (client) ID |
| `ENTRA_CLIENT_SECRET` | The secret's Value. Mark it Sensitive |
| `ADMIN_EMAILS` | Microsoft sign-in addresses of people who are always full admins, separated by commas |
| `RESEND_API_KEY` | Sends order emails. Mark it Sensitive |
| `EMAIL_FROM` | Optional. The sender, if not `noreply@events.ortizandco.com`. Its domain must be verified in Resend |
| `TEST_EMAIL_TO` | While it is set, every email goes only to this address. Remove it from Production to go live. Branch test versions send nothing without it |
| `AI_GATEWAY_API_KEY` | Optional. Turns on AI order summaries. `AI_MODEL` picks another model |

Changing the client secret signs everyone out, closes unlocked shops and ends open file links. Microsoft secrets expire, so note the date.

## Who can do what

- Only people on the Users page (or in `ADMIN_EMAILS`) can open the admin area.
- Full admins see every company, manage people and change shared settings. Everyone else sees the companies picked for them.
- Customers see only their own company's shop, after its code. Five wrong codes pause that network for 15 minutes.

These rules are checked on the server for every request. Every function in `src/lib/admin.functions.ts` limits itself to the person's companies: keep it that way when adding one.

## Rules worth knowing

- Orders are only created by `create_order_checked` and edited by `admin_edit_order` in `src/db/schema.sql`. They lock stock, so two orders can't take the last unit. Cancelling puts stock back.
- Serial numbers and passcodes go in an item's internal notes, never its description. Customers see descriptions.
- Only the last 4 digits of a card are ever stored.
- Files are private. Each link is signed and expires.
- The site asks search engines not to list it.

## Where things are

| Path | What it is |
| --- | --- |
| `src/routes/shop` | The customer shop |
| `src/routes/_authenticated/admin` | The admin screens |
| `src/routes/api/auth/$step.ts` | Microsoft sign-in |
| `src/routes/api/files.$.ts` | File uploads and downloads |
| `src/lib/*.functions.ts` | Reading and saving data |
| `src/db/schema.sql` | Tables, and the order and stock rules |

Run `npm install`, then `npm run dev`. Check changes with `npm test` and `npm run typecheck`. Never commit data files or an `.env` file.
