-- Additive catalog setup for the existing SPY FASHIONS schema.
-- Inspected baseline: products.id is bigint identity/primary key;
-- existing columns include name, description, price, category, image_url,
-- stock, and created_at. This script does not change or delete those columns.
-- Review before running in Supabase. The inspected product-images bucket and
-- storage policies were absent, so this draft creates them without replacing
-- any existing bucket or policy.

begin;

alter table public.products
  add column if not exists product_type text,
  add column if not exists subcategory text,
  add column if not exists brand text,
  add column if not exists sku text,
  add column if not exists hsn_code text,
  add column if not exists original_price numeric,
  add column if not exists regular_price numeric,
  add column if not exists sale_price numeric,
  add column if not exists rating numeric(2, 1),
  add column if not exists tax_rate numeric(5, 2),
  add column if not exists stock_quantity integer,
  add column if not exists stock_status text,
  add column if not exists low_stock_threshold integer not null default 5,
  add column if not exists available boolean not null default true,
  add column if not exists status text not null default 'active',
  add column if not exists images jsonb not null default '[]'::jsonb,
  add column if not exists colors text[] not null default array[]::text[],
  add column if not exists sizes text[] not null default array[]::text[],
  add column if not exists attributes jsonb not null default '{}'::jsonb,
  add column if not exists variants jsonb not null default '[]'::jsonb;

-- Backfill from the existing price and stock columns before setting defaults.
update public.products
set product_type = coalesce(product_type, subcategory, category),
    subcategory = coalesce(subcategory, product_type, category),
    regular_price = coalesce(regular_price, price),
    original_price = coalesce(original_price, regular_price, price),
    sale_price = coalesce(sale_price, price),
    stock_quantity = coalesce(stock_quantity, stock, 0),
    stock_status = case
      when coalesce(stock_quantity, stock, 0) > 0 then 'in_stock'
      else 'out_of_stock'
    end,
    images = case
      when images = '[]'::jsonb and image_url is not null
        then jsonb_build_array(jsonb_build_object('url', image_url, 'path', null))
      else images
    end;

alter table public.products
  alter column product_type set not null,
  alter column regular_price set not null,
  alter column original_price set not null,
  alter column stock_quantity set default 0,
  alter column stock_quantity set not null,
  alter column stock_status set default 'in_stock';

-- Store a private cost price separately. Match the existing bigint product ID.
create table if not exists public.product_admin_details (
  product_id bigint primary key references public.products(id) on delete cascade,
  cost_price numeric(10, 2) check (cost_price is null or cost_price >= 0),
  updated_at timestamptz not null default now()
);

alter table public.products enable row level security;
alter table public.product_admin_details enable row level security;

grant select on public.products to anon, authenticated;
grant insert, update, delete on public.products to authenticated;
grant select, insert, update, delete on public.product_admin_details to authenticated;

-- Public bucket for storefront image URLs. Leave any pre-existing bucket alone.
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
on conflict (id) do nothing;

-- The public bucket allows image retrieval by URL. Only admins may change files.
do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage' and tablename = 'objects'
      and policyname = 'Store admins upload product images'
  ) then
    create policy "Store admins upload product images"
      on storage.objects for insert to authenticated
      with check (
        bucket_id = 'product-images'
        and exists (
          select 1 from public.admin_users where user_id = auth.uid()
        )
      );
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage' and tablename = 'objects'
      and policyname = 'Store admins update product images'
  ) then
    create policy "Store admins update product images"
      on storage.objects for update to authenticated
      using (
        bucket_id = 'product-images'
        and exists (
          select 1 from public.admin_users where user_id = auth.uid()
        )
      )
      with check (
        bucket_id = 'product-images'
        and exists (
          select 1 from public.admin_users where user_id = auth.uid()
        )
      );
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage' and tablename = 'objects'
      and policyname = 'Store admins delete product images'
  ) then
    create policy "Store admins delete product images"
      on storage.objects for delete to authenticated
      using (
        bucket_id = 'product-images'
        and exists (
          select 1 from public.admin_users where user_id = auth.uid()
        )
      );
  end if;
end
$$;

-- The React admin route calls this function. Create it only if absent; do not
-- replace an existing project-specific implementation.
do $$
begin
  if to_regprocedure('public.is_store_admin()') is null then
    execute $ddl$
      create function public.is_store_admin()
      returns boolean
      language sql
      stable
      security definer
      set search_path = ''
      as $function$
        select exists (
          select 1
          from public.admin_users
          where user_id = auth.uid()
        );
      $function$;
    $ddl$;
    execute 'revoke all on function public.is_store_admin() from public, anon';
    execute 'grant execute on function public.is_store_admin() to authenticated';
  end if;
end
$$;

-- These policies are added only when their names are not already present.
do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'products'
      and policyname = 'Storefront reads active products'
  ) then
    create policy "Storefront reads active products"
      on public.products for select to anon, authenticated
      using (status = 'active' and available = true);
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'products'
      and policyname = 'Store admins read all products'
  ) then
    create policy "Store admins read all products"
      on public.products for select to authenticated
      using (exists (
        select 1 from public.admin_users where user_id = auth.uid()
      ));
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'products'
      and policyname = 'Store admins insert products'
  ) then
    create policy "Store admins insert products"
      on public.products for insert to authenticated
      with check (exists (
        select 1 from public.admin_users where user_id = auth.uid()
      ));
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'products'
      and policyname = 'Store admins update products'
  ) then
    create policy "Store admins update products"
      on public.products for update to authenticated
      using (exists (
        select 1 from public.admin_users where user_id = auth.uid()
      ))
      with check (exists (
        select 1 from public.admin_users where user_id = auth.uid()
      ));
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'products'
      and policyname = 'Store admins delete products'
  ) then
    create policy "Store admins delete products"
      on public.products for delete to authenticated
      using (exists (
        select 1 from public.admin_users where user_id = auth.uid()
      ));
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'product_admin_details'
      and policyname = 'Store admins manage product costs'
  ) then
    create policy "Store admins manage product costs"
      on public.product_admin_details for all to authenticated
      using (exists (
        select 1 from public.admin_users where user_id = auth.uid()
      ))
      with check (exists (
        select 1 from public.admin_users where user_id = auth.uid()
      ));
  end if;
end
$$;

commit;
