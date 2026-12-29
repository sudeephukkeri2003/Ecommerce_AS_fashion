# Spy Fashions demonstration database

Review package for **cuykkaxdcwovjcrvjlna** only. No project link or credential is
included. A SQL comment cannot enforce project identity. Verify the Dashboard
project reference before each step. Never run this against the live storefront.
Keep the package outside the automatic migration directory. Do not run db push.

## Read-only preflight after separate approval

1. Open the demo project in the Dashboard. Compare the reference in the address
   bar and project settings with the reference above. Confirm the intended Preview
   URL and public key belong to this project. Check Auth uses email/password,
   the Preview redirect allowlist is narrow and API access includes public.
2. Inspect PostgreSQL version, current execution role, schema ownership and
   effective permissions. Verify auth.users(id) is a UUID key, auth.uid() and
   auth.role() exist, and anon, authenticated and service_role exist. Confirm
   the executor can create the public objects, reference auth.users and own
   the admin function. Check API roles cannot assume the owner role, bypass
   RLS or create objects in public. Review role memberships, default ACLs,
   explicit and inherited grants, PUBLIC access and grant options.
3. Check public tables, views, routines, indexes, sequences, triggers and
   migration history. Expect no target objects, including the identity sequences,
   is_store_admin(), chatbot objects or unexpected exposed functions. Inspect
   storage.buckets and storage.objects, RLS, existing policies and the authorized
   Storage policy creation mechanism. Expect no product-images bucket or existing
   object policies. Check the public schema is empty independently of the UI.
4. Stop on any discrepancy or missing authority. Report metadata only, with no
   customer records or credentials. Obtain separate approval before any writes.

## Installation order after approval

Back up the demo project and verify recovery first. Use an authorized SQL editor
session for each transaction individually. Stop on any error. Validate each
step before proceeding. Do not import production data or apply other migrations.

1. 01-catalogue-admin.sql creates the catalogue, membership, private costs,
   identity, indexes, membership RPC, RLS and grants. The function owner must
   be trusted and able to read membership records. No client can assign admins.
2. 02-orders.sql creates orders, indexes, demo-only constraints, RLS and grants.
   A signed-in checkout must use its own ID. A guest must supply NULL. Orders
   contain item snapshots and client-supplied totals, never proof of payment.
3. In Storage, create a public bucket named product-images with a 5,242,880-byte
   limit and MIME types image/jpeg, image/png, image/webp and image/avif. Then
   run 03-storage.sql using the authorized policy mechanism. It checks the bucket
   and fails on existing object policies. Do not edit managed Storage metadata,
   transfer ownership or broaden grants. If blocked, stop before admin uploads.
4. Run 04-demo-products.sql once. Verify 60 DEMO-prefixed products, ten per
   category, six bundled SVG paths, 360 unique variant SKUs, and total stock
   equal to the sum of variant stock per product. Each variant has two units.
   A repeat skips matching SKUs and does not repair pre-existing records.
5. In Authentication > Users, create three distinct synthetic email/password
   accounts using controlled test addresses and unique passwords stored privately.
   Confirm their identities using the approved Auth process. Keep customers A
   and B outside admin_users. In the trusted database editor, add exactly one
   admin_users row using the verified demo admin's Auth UUID. Verify the UUID
   against the chosen account first. Never grant membership from browser metadata.
   No customer, membership, price-cost or order records are seeded by this package.

## Verification and rollback

Use the public client and three real demo sessions plus a signed-out browser.
Check public catalogue visibility, private costs, admin membership, image
upload/update/delete and public download. Verify customers cannot write products,
costs, membership or images. Test forged ownership, cross-account order reads,
anonymous reads, null owners, non-demo payment markers and protected column
updates. Only eligible own cancellations and admin status updates should work.
Confirm failed simulation and rejected inserts preserve the cart. Verify success
stores one order before clearing the cart. Test sign-out and account switching.
Review effective grants and all policies, including inherited access and PUBLIC.
Keep SHOP_ASSISTANT_LIVE and PREFERENCES_BACKEND_ENABLED false. Use synthetic
delivery details only. Protect Preview access and limit anonymous abuse.

An error inside a transaction requires rollback before any further action.
For committed steps, disable Preview access, preserve a verified backup and
inventory data and dependencies. Prefer a forward correction if records must
survive. For an approved teardown of an unused demo, remove only verified test
objects and accounts. Remove uploaded files through Storage before deleting the
new bucket. Remove the four new policies, then orders, cost details, products,
the admin RPC and membership in dependency order. Identity sequences follow
their owning columns. Remove only the three verified test accounts through Auth
after checking their references. Never use CASCADE to remove unknown objects or
reset shared schemas. Stop if any data or dependency has uncertain ownership.
