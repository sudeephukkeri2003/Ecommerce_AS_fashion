# Product listing management

## Supabase setup status

The existing production schema was inspected with read-only queries. Its
`public.products` table uses a bigint identity primary key and the existing
`image_url` and `stock` columns. The older `supabase/products.sql` script
assumes a different schema; do not run it against this database.

`supabase/align_existing_products.sql` is a new additive migration draft for
the inspected schema. It backfills the new stock and image metadata from the
existing columns and adds product access policies and admin-only cost details.
It also creates the missing public image bucket and admin-only file write
policies. It has not been run. Review it against the complete database schema
before running it in Supabase.

The migration relies on `public.admin_users(user_id)` to identify store
administrators. Add the store owner's Auth user ID there to grant administration
access.

The source includes product management at `/admin/listings` and a Supabase
storefront catalog. Product management is not ready on the inspected database
until the reviewed migration is applied. Image upload and storefront access
have not yet been tested against Supabase.

Storefront browsing is public. Customers can choose **Sign in / Sign up** in
the navbar to register or access their account. Enable the Email provider and
customer sign-ups in Supabase Authentication settings. Admins use the same
login and must also be listed in `public.admin_users`. The React admin route is
for navigation and user experience only; database row-level security is the
authorization boundary for product changes and cost-price access.

The app also requires `VITE_SUPABASE_URL` and
`VITE_SUPABASE_PUBLISHABLE_KEY` in `.env`.

## React + Vite

This template provides a minimal setup to get React working in Vite with HMR and some Oxlint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the Oxlint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and Oxlint's TypeScript related rules in your project.
