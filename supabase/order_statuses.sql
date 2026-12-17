-- Allow the order lifecycle used by the storefront and admin dashboard.
-- Existing statuses are normalized to lowercase equivalents before the check
-- is replaced. Review the status mapping if this project uses custom statuses.
begin;

alter table public.orders
  drop constraint if exists orders_status_check;

update public.orders
set status = lower(trim(status))
where status is not null;

alter table public.orders
  add constraint orders_status_check
  check (status in ('pending', 'processing', 'dispatched', 'delivered', 'cancelled'));

commit;
