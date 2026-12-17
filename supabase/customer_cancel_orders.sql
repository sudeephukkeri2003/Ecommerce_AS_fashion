-- Let signed-in customers cancel only their own orders while still pending
-- or processing. Admin order management remains covered by its existing policy.
begin;

drop policy if exists "Customers can cancel their own pending orders" on public.orders;
create policy "Customers can cancel their own pending orders"
  on public.orders for update to authenticated
  using (
    customer_id = auth.uid()
    and lower(status) in ('pending', 'processing')
  )
  with check (
    customer_id = auth.uid()
    and lower(status) = 'cancelled'
  );

commit;
