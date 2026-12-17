-- Adds explicit payment fields for the checkout demo. This does not charge
-- money; payment_status='demo_paid' is only a simulated payment marker.
begin;

alter table public.orders
  add column if not exists payment_status text not null default 'unpaid',
  add column if not exists payment_method text not null default 'demo';

alter table public.orders
  drop constraint if exists orders_payment_status_check;

alter table public.orders
  add constraint orders_payment_status_check
  check (payment_status in ('unpaid', 'demo_paid', 'paid', 'failed', 'refunded'));

commit;
