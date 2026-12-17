-- Link customer orders to the signed-in account so My Orders can show the
-- current status. Existing guest orders remain unlinked and unchanged.
begin;

alter table public.orders
  add column if not exists customer_id uuid references auth.users(id) on delete set null;

alter table public.orders enable row level security;
grant select, insert on public.orders to anon, authenticated;
grant update on public.orders to authenticated;

drop policy if exists "Customers can create orders" on public.orders;
create policy "Customers can create orders"
  on public.orders for insert to anon, authenticated
  with check (
    (auth.role() = 'anon' and customer_id is null)
    or (auth.role() = 'authenticated' and (customer_id is null or customer_id = auth.uid()))
  );

drop policy if exists "Customers can read their own orders" on public.orders;
create policy "Customers can read their own orders"
  on public.orders for select to authenticated
  using (customer_id = auth.uid());

drop policy if exists "Admins can update orders" on public.orders;
create policy "Admins can update orders"
  on public.orders for update to authenticated
  using (exists (select 1 from public.admin_users where user_id = auth.uid()))
  with check (exists (select 1 from public.admin_users where user_id = auth.uid()));

commit;
