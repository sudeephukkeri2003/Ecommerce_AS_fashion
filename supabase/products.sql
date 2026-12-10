-- DEPRECATED for the inspected production schema. Do not run this file there.
-- The existing products table has a bigint identity id and image_url column;
-- this script assumes a text id and image column. See align_existing_products.sql.
-- Additive product catalog setup. Run in the Supabase SQL Editor.
-- Existing product, customer, cart, order, and auth data is not deleted.
-- Existing public.products tables must already have id, name, category, price,
-- image, and created_at columns. public.admin_users(user_id) must also exist.

create table if not exists public.products (
  id text primary key,
  name text not null,
  product_type text not null,
  category text not null,
  price numeric(10, 2) not null check (price > 0),
  original_price numeric(10, 2) not null check (original_price > 0),
  rating numeric(2, 1) not null default 5 check (rating >= 0 and rating <= 5),
  image text not null,
  colors text[] not null default array[]::text[],
  sizes text[] not null default array[]::text[],
  created_at timestamptz not null default now()
);

alter table public.products
  add column if not exists description text,
  add column if not exists product_type text,
  add column if not exists subcategory text,
  add column if not exists brand text,
  add column if not exists sku text,
  add column if not exists hsn_code text,
  add column if not exists original_price numeric(10, 2),
  add column if not exists regular_price numeric(10, 2),
  add column if not exists sale_price numeric(10, 2),
  add column if not exists tax_rate numeric(5, 2),
  add column if not exists stock_quantity integer not null default 0,
  add column if not exists stock_status text not null default 'in_stock',
  add column if not exists available boolean not null default true,
  add column if not exists low_stock_threshold integer not null default 5,
  add column if not exists status text not null default 'active',
  add column if not exists images jsonb not null default '[]'::jsonb,
  add column if not exists attributes jsonb not null default '{}'::jsonb,
  add column if not exists variants jsonb not null default '[]'::jsonb;

update public.products
set original_price = coalesce(original_price, regular_price, price),
    regular_price = coalesce(regular_price, original_price, price),
    sale_price = coalesce(sale_price, price),
    product_type = coalesce(product_type, subcategory, category, 'General'),
    subcategory = coalesce(subcategory, product_type, category, 'General'),
    stock_status = case when stock_quantity > 0 then 'in_stock' else 'out_of_stock' end,
    images = case
      when images = '[]'::jsonb and image is not null
        then jsonb_build_array(jsonb_build_object('url', image, 'path', null))
      else images
    end
where regular_price is null
   or original_price is null
   or sale_price is null
   or product_type is null
   or subcategory is null
   or stock_status <> case when stock_quantity > 0 then 'in_stock' else 'out_of_stock' end
   or images = '[]'::jsonb;

alter table public.products
  alter column original_price set not null,
  alter column regular_price set not null,
  alter column product_type set not null;

create index if not exists products_status_category_created_idx
  on public.products (status, category, created_at desc);
create index if not exists products_status_price_idx
  on public.products (status, price);
create index if not exists products_stock_quantity_idx
  on public.products (stock_quantity);
create unique index if not exists products_sku_unique_idx
  on public.products (lower(sku))
  where sku is not null and length(trim(sku)) > 0;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'products_status_check'
      and conrelid = 'public.products'::regclass
  ) then
    alter table public.products
      add constraint products_status_check
      check (status in ('active', 'draft', 'out_of_stock'));
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'products_regular_price_check'
      and conrelid = 'public.products'::regclass
  ) then
    alter table public.products
      add constraint products_regular_price_check
      check (regular_price > 0);
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'products_original_price_check'
      and conrelid = 'public.products'::regclass
  ) then
    alter table public.products
      add constraint products_original_price_check
      check (original_price > 0);
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'products_stock_check'
      and conrelid = 'public.products'::regclass
  ) then
    alter table public.products
      add constraint products_stock_check
      check (stock_quantity >= 0 and low_stock_threshold >= 0);
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'products_stock_status_check'
      and conrelid = 'public.products'::regclass
  ) then
    alter table public.products
      add constraint products_stock_status_check
      check (stock_status in ('in_stock', 'out_of_stock'));
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'products_sale_price_check'
      and conrelid = 'public.products'::regclass
  ) then
    alter table public.products
      add constraint products_sale_price_check
      check (sale_price is null or (sale_price > 0 and sale_price <= regular_price));
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'products_tax_rate_check'
      and conrelid = 'public.products'::regclass
  ) then
    alter table public.products
      add constraint products_tax_rate_check
      check (tax_rate is null or (tax_rate >= 0 and tax_rate <= 100));
  end if;
end
$$;

create table if not exists public.product_admin_details (
  product_id text primary key references public.products(id) on delete cascade,
  cost_price numeric(10, 2) check (cost_price is null or cost_price >= 0),
  updated_at timestamptz not null default now()
);

create or replace function public.is_store_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.admin_users
    where user_id = auth.uid()
  );
$$;

revoke all on function public.is_store_admin() from public;
grant execute on function public.is_store_admin() to authenticated;

alter table public.products enable row level security;
alter table public.product_admin_details enable row level security;

grant select on public.products to anon, authenticated;
grant insert, update, delete on public.products to authenticated;
grant select, insert, update, delete on public.product_admin_details to authenticated;

drop policy if exists "Anyone can view products" on public.products;
drop policy if exists "Customers can view active products" on public.products;
create policy "Customers can view active products"
  on public.products for select to anon, authenticated
  using (status = 'active' and available = true);

drop policy if exists "Admins can view all products" on public.products;
create policy "Admins can view all products"
  on public.products for select to authenticated
  using (public.is_store_admin());

drop policy if exists "Admins can insert products" on public.products;
create policy "Admins can insert products"
  on public.products for insert to authenticated
  with check (public.is_store_admin());

drop policy if exists "Admins can update products" on public.products;
create policy "Admins can update products"
  on public.products for update to authenticated
  using (public.is_store_admin())
  with check (public.is_store_admin());

drop policy if exists "Admins can delete products" on public.products;
create policy "Admins can delete products"
  on public.products for delete to authenticated
  using (public.is_store_admin());

drop policy if exists "Admins manage product cost details" on public.product_admin_details;
create policy "Admins manage product cost details"
  on public.product_admin_details for all to authenticated
  using (public.is_store_admin())
  with check (public.is_store_admin());

insert into storage.buckets (
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
)
values (
  'product-images',
  'product-images',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'image/avif']::text[]
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Public can view product images" on storage.objects;
create policy "Public can view product images"
  on storage.objects for select to anon, authenticated
  using (bucket_id = 'product-images');

drop policy if exists "Admins can upload product images" on storage.objects;
create policy "Admins can upload product images"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'product-images' and public.is_store_admin());

drop policy if exists "Admins can update product images" on storage.objects;
create policy "Admins can update product images"
  on storage.objects for update to authenticated
  using (bucket_id = 'product-images' and public.is_store_admin())
  with check (bucket_id = 'product-images' and public.is_store_admin());

drop policy if exists "Admins can delete product images" on storage.objects;
create policy "Admins can delete product images"
  on storage.objects for delete to authenticated
  using (bucket_id = 'product-images' and public.is_store_admin());
