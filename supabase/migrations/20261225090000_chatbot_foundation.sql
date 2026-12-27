-- Local development proposal. All writes go through a trusted backend.
-- PostgreSQL 15+. Execute as the trusted migration owner. No existing objects are changed.
-- Private helpers are outside the public API schema. Never expose this schema in PostgREST.
-- Provision the dedicated private bucket separately via the local Storage API
-- or local config. Never write storage metadata directly. These restrictive
-- policies protect only this bucket, even if a broad existing policy matches.
create policy chatbot_private_images on storage.objects as restrictive
  for all to anon, authenticated
  using (bucket_id <> 'chatbot-images')
  with check (bucket_id <> 'chatbot-images');

create schema chatbot_private;
revoke all on schema chatbot_private from public, anon, authenticated, service_role;
grant usage on schema chatbot_private to service_role;

-- Guest credentials are random tokens. Store only their SHA-256 digests.
create table public.chatbot_leads (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid unique references auth.users(id) on delete restrict,
  guest_token_hash bytea unique,
  guest_expires_at timestamptz,
  guest_retired_at timestamptz,
  display_name text check (char_length(display_name) between 1 and 100),

  created_at timestamptz not null default now(),
  check (
    (customer_id is not null and guest_token_hash is null and guest_expires_at is null and guest_retired_at is null)
    or (customer_id is null and guest_expires_at is not null
        and ((guest_retired_at is null and guest_token_hash is not null and octet_length(guest_token_hash) = 32)
          or (guest_retired_at >= guest_expires_at and guest_retired_at is not null and guest_token_hash is null))
        and guest_expires_at > created_at and guest_expires_at <= created_at + interval '24 hours')
  )
);

-- A trusted verification worker records a destination only after proof of control.
-- Each channel is verified independently. Changing a destination requires a new row.
create table chatbot_private.verified_contacts (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references public.chatbot_leads(id) on delete cascade,
  channel text not null check (channel in ('email', 'sms', 'whatsapp')),
  destination text not null,
  verified_at timestamptz not null default now(),
  revoked_at timestamptz check (revoked_at >= verified_at),
  unique (lead_id, id, channel),
  check (case when channel = 'email' then
    char_length(destination) <= 254 and destination ~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
    else destination ~ '^[+][1-9][0-9]{7,14}$' end)
);
revoke all on chatbot_private.verified_contacts from public, anon, authenticated, service_role;
alter table chatbot_private.verified_contacts enable row level security;
create unique index chatbot_current_contact on chatbot_private.verified_contacts (lead_id, channel)
  where revoked_at is null;

create table public.chatbot_conversations (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references public.chatbot_leads(id) on delete cascade,
  created_at timestamptz not null default now(),
  closed_at timestamptz check (closed_at >= created_at),
  unique (lead_id, id)
);

create table public.chatbot_messages (
  id bigint generated always as identity primary key,
  conversation_id uuid not null references public.chatbot_conversations(id) on delete cascade,
  role text not null check (role in ('customer', 'assistant', 'support')),
  body text check (char_length(btrim(body)) between 1 and 12000),
  image_id uuid unique,
  image_mime text,
  image_bytes integer,
  image_deleted_at timestamptz,
  check (body is not null or image_id is not null),
  check ((image_id is null and image_mime is null and image_bytes is null and image_deleted_at is null)
    or (image_id is not null and role = 'customer' and image_mime is not null
        and image_mime in ('image/jpeg', 'image/png', 'image/webp')
        and image_bytes is not null and image_bytes between 1 and 5242880)),
  created_at timestamptz not null default now(),
  check (image_deleted_at is null or image_deleted_at >= created_at)
);

create index chatbot_messages_thread on public.chatbot_messages (conversation_id, id);

create table public.chatbot_customer_preferences (
  lead_id uuid not null references public.chatbot_leads(id) on delete cascade,
  purpose text not null check (purpose in ('language', 'size_and_fit', 'interests', 'categories',
    'brands', 'colours', 'styles', 'budget')),
  primary key (lead_id, purpose),
  consented_at timestamptz not null,
  consent_version text not null check (btrim(consent_version) <> ''),
  withdrawn_at timestamptz,
  language text check (char_length(btrim(language)) between 1 and 32),
  size_preferences jsonb check (jsonb_typeof(size_preferences) = 'object'),
  shopping_values text[] check (cardinality(shopping_values) between 1 and 30
    and array_ndims(shopping_values) = 1 and array_position(shopping_values, null) is null
    and char_length(array_to_string(shopping_values, ',')) <= 1500),
  budget_min_inr numeric(12,2) check (budget_min_inr >= 0),
  budget_max_inr numeric(12,2) check (budget_max_inr >= budget_min_inr),
  check (withdrawn_at is null or withdrawn_at >= consented_at),
  check (num_nonnulls(language, size_preferences, shopping_values, budget_min_inr, budget_max_inr)
    = case when withdrawn_at is not null then 0 when purpose = 'budget' then 2 else 1 end),
  check (withdrawn_at is not null or case purpose
    when 'language' then language is not null
    when 'size_and_fit' then size_preferences is not null
    when 'budget' then budget_min_inr is not null and budget_max_inr is not null
    else shopping_values is not null end)
);

create table public.chatbot_support_requests (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references public.chatbot_leads(id) on delete restrict,
  conversation_id uuid,
  contact_id uuid not null,
  channel text not null,
  foreign key (lead_id, contact_id, channel)
    references chatbot_private.verified_contacts(lead_id, id, channel) on delete restrict,
  order_ref text check (char_length(btrim(order_ref)) between 1 and 128),
  product_ref text check (char_length(btrim(product_ref)) between 1 and 128),
  variant_ref text check (char_length(btrim(variant_ref)) between 1 and 128),
  requested_quantity integer check (requested_quantity > 0),
  check (variant_ref is null or product_ref is not null),
  check (kind <> 'bulk_enquiry' or (product_ref is not null and requested_quantity is not null and requested_quantity >= 10)),
  check (kind not in ('return','refund') or order_ref is not null),
  kind text not null check (kind in ('return', 'refund', 'human_support', 'bulk_enquiry')),
  description text not null check (char_length(btrim(description)) between 1 and 4000),
  status text not null default 'open' check (status in ('open', 'in_progress', 'resolved', 'closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now() check (updated_at >= created_at),
  foreign key (lead_id, conversation_id) references public.chatbot_conversations(lead_id, id) on delete set null (conversation_id)
);

create table public.chatbot_feedback (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null,
  conversation_id uuid not null,
  rating smallint not null check (rating between 1 and 5),
  comment text check (char_length(comment) <= 2000),
  created_at timestamptz not null default now(),
  foreign key (lead_id, conversation_id) references public.chatbot_conversations(lead_id, id) on delete cascade,
  unique (lead_id, conversation_id)
);

-- External identifiers remain opaque until the local catalog and cart schemas are verified.
-- A reminder requires its own opt-in. Promotional consent is a separate purpose.
create table public.chatbot_notification_subscriptions (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references public.chatbot_leads(id) on delete cascade,
  purpose text not null check (purpose in ('back_in_stock', 'abandoned_cart', 'promotional')),
  channel text not null check (channel in ('email', 'sms', 'whatsapp')),
  contact_id uuid not null,
  foreign key (lead_id, contact_id, channel)
    references chatbot_private.verified_contacts(lead_id, id, channel) on delete restrict,
  product_ref text check (product_ref = btrim(product_ref) and char_length(product_ref) between 1 and 128),
  variant_ref text check (variant_ref = btrim(variant_ref) and char_length(variant_ref) between 1 and 128),
  cart_ref text check (cart_ref = btrim(cart_ref) and char_length(cart_ref) between 1 and 128),
  consented_at timestamptz not null,
  consent_version text not null check (btrim(consent_version) <> ''),
  withdrawn_at timestamptz,
  sent_at timestamptz,
  check (withdrawn_at is null or withdrawn_at >= consented_at),
  check (sent_at is null or (sent_at >= consented_at and (withdrawn_at is null or sent_at <= withdrawn_at))),
  check (
    (purpose = 'back_in_stock' and nullif(btrim(product_ref), '') is not null and cart_ref is null and variant_ref is not null)
    or (purpose = 'abandoned_cart' and nullif(btrim(cart_ref), '') is not null and product_ref is null and variant_ref is null)
    or (purpose = 'promotional' and product_ref is null and variant_ref is null and cart_ref is null)
  )
);

create unique index chatbot_active_subscriptions
  on public.chatbot_notification_subscriptions (lead_id, purpose, channel, product_ref, variant_ref, cart_ref)
  nulls not distinct where withdrawn_at is null and (sent_at is null or purpose = 'promotional');

create index chatbot_leads_guest_expiry on public.chatbot_leads (guest_expires_at)
  where guest_retired_at is null and guest_expires_at is not null;
create index chatbot_conversations_retention on public.chatbot_conversations (created_at);
create index chatbot_support_contact on public.chatbot_support_requests (lead_id, contact_id);
create index chatbot_subscription_contact on public.chatbot_notification_subscriptions (lead_id, contact_id);
create index chatbot_support_thread on public.chatbot_support_requests (lead_id, conversation_id);
create index chatbot_support_retention on public.chatbot_support_requests (updated_at);
create index chatbot_subscriptions_owner on public.chatbot_notification_subscriptions (lead_id);

-- Guest creation and lookup are server-only. The raw token must never be logged,
-- persisted in a table, sent to Gemini or used as a URL parameter.
-- Two independent UUIDv4 values provide 244 random bits.
create function chatbot_private.create_guest()
returns table (lead_id uuid, token text, expires_at timestamptz)
language plpgsql security definer set search_path = ''
as $$
begin
  token := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  expires_at := now() + interval '24 hours';
  insert into public.chatbot_leads (guest_token_hash, guest_expires_at)
    values (sha256(convert_to(token, 'UTF8')), expires_at)
    returning id into lead_id;
  return next;
end $$;

create function chatbot_private.resolve_guest(token text)
returns uuid language sql volatile security definer set search_path = ''
as $$
  select id from public.chatbot_leads
  where customer_id is null and guest_retired_at is null and token ~ '^[0-9a-f]{64}$'
    and guest_token_hash = sha256(convert_to(token, 'UTF8'))
    and guest_expires_at > clock_timestamp()
$$;

-- Resolve the token for every guest action. Never trust a caller-supplied lead ID.
-- No direct client grants or policies for guest rows. Guest leads are per session.
-- Never merge a guest with a customer via phone or email.
revoke all on function chatbot_private.create_guest(), chatbot_private.resolve_guest(text)
  from public, anon, authenticated, service_role;
grant execute on function chatbot_private.create_guest(), chatbot_private.resolve_guest(text)
  to service_role;

-- Backend contract: use a private database connection, never expose this schema.
-- Derive customer_id from a validated Auth session, never a request field.
-- The service role cannot write directly to the chatbot tables. The trusted
-- migration owner runs the verification worker separately from the chatbot.
-- Do not accept a verified flag, contact value or consent version from Gemini.

alter table public.chatbot_leads enable row level security;
revoke all on public.chatbot_leads from public, anon, authenticated, service_role;

grant select (id, customer_id, display_name, created_at) on public.chatbot_leads to authenticated;
create policy chatbot_owner_read on public.chatbot_leads
  for select to authenticated using (customer_id = (select auth.uid())
    and (select auth.jwt() ->> 'is_anonymous') is distinct from 'true');

alter table public.chatbot_conversations enable row level security;
revoke all on public.chatbot_conversations from public, anon, authenticated, service_role;
grant select on public.chatbot_conversations to authenticated;
create policy chatbot_owner_read on public.chatbot_conversations
  for select to authenticated using (lead_id in (select id from public.chatbot_leads));

alter table public.chatbot_messages enable row level security;
revoke all on public.chatbot_messages from public, anon, authenticated, service_role;
revoke all on sequence public.chatbot_messages_id_seq from public, anon, authenticated, service_role;

grant select on public.chatbot_messages to authenticated;
create policy chatbot_owner_read on public.chatbot_messages
  for select to authenticated using (conversation_id in (select id from public.chatbot_conversations));

alter table public.chatbot_customer_preferences enable row level security;
revoke all on public.chatbot_customer_preferences from public, anon, authenticated, service_role;
grant select on public.chatbot_customer_preferences to authenticated;
create policy chatbot_owner_read on public.chatbot_customer_preferences
  for select to authenticated using (lead_id in (select id from public.chatbot_leads));

alter table public.chatbot_support_requests enable row level security;
revoke all on public.chatbot_support_requests from public, anon, authenticated, service_role;
grant select on public.chatbot_support_requests to authenticated;
create policy chatbot_owner_read on public.chatbot_support_requests
  for select to authenticated using (lead_id in (select id from public.chatbot_leads));

alter table public.chatbot_feedback enable row level security;
revoke all on public.chatbot_feedback from public, anon, authenticated, service_role;
grant select on public.chatbot_feedback to authenticated;
create policy chatbot_owner_read on public.chatbot_feedback
  for select to authenticated using (lead_id in (select id from public.chatbot_leads));

alter table public.chatbot_notification_subscriptions enable row level security;
revoke all on public.chatbot_notification_subscriptions from public, anon, authenticated, service_role;
grant select on public.chatbot_notification_subscriptions to authenticated;
create policy chatbot_owner_read on public.chatbot_notification_subscriptions
  for select to authenticated using (lead_id in (select id from public.chatbot_leads));

-- Verify membership directly, independently of any existing helper.
-- The admin predicate denies access when admin_users is absent.
create function chatbot_private.verified_admin()
returns boolean language plpgsql stable security definer set search_path = ''
as $$
begin
  if auth.uid() is null or (auth.jwt() ->> 'is_anonymous') = 'true'
    or to_regclass('public.admin_users') is null then
    return false;
  end if;
  return exists (
    select 1 from public.admin_users a join auth.users u on u.id = a.user_id
    where u.id = auth.uid() and not u.is_anonymous and u.deleted_at is null
      and (u.email_confirmed_at is not null or u.phone_confirmed_at is not null)
      and (u.banned_until is null or u.banned_until <= now())
  );
end $$;
revoke all on function chatbot_private.verified_admin() from public, anon, authenticated, service_role;
grant usage on schema chatbot_private to authenticated;
grant execute on function chatbot_private.verified_admin() to authenticated;

do $$
declare
  table_name text;
begin
  foreach table_name in array array[
      'chatbot_leads', 'chatbot_conversations', 'chatbot_messages',
      'chatbot_customer_preferences', 'chatbot_support_requests',
      'chatbot_feedback', 'chatbot_notification_subscriptions'
    ] loop
      execute format(
        'create policy chatbot_admin_read on public.%I for select to authenticated using ((select chatbot_private.verified_admin()))',
        table_name
      );
  end loop;
end $$;

-- Service-only customer actions. Each call resolves the principal afresh.
-- For authenticated users, use the verified JWT subject from the server.
-- The guest token and authenticated identity are mutually exclusive.
create function chatbot_private.actor_lead(p_customer uuid, p_token text)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  owner_id uuid;
begin
  if num_nonnulls(p_customer, p_token) <> 1 then
    raise exception 'Invalid identity' using errcode = '42501';
  end if;
  if p_token is not null then
    owner_id := chatbot_private.resolve_guest(p_token);
  else
    select l.id into owner_id from public.chatbot_leads l
      join auth.users u on u.id = l.customer_id
      where l.customer_id = p_customer and not u.is_anonymous and u.deleted_at is null
        and (u.banned_until is null or u.banned_until <= now());
  end if;
  if owner_id is null then
    raise exception 'Access denied' using errcode = '42501';
  end if;
  return owner_id;
end $$;

-- The verification worker alone may call this after validating a fresh,
-- single-use challenge bound to this actor, channel and exact destination.
-- A replacement requires a separate revocation and fresh consent.
create function chatbot_private.record_verified_contact(
  p_customer uuid, p_token text, p_channel text, p_destination text)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  owner_id uuid := chatbot_private.actor_lead(p_customer, p_token);
  contact uuid;
begin
  insert into chatbot_private.verified_contacts (lead_id, channel, destination)
    values (owner_id, p_channel, p_destination) returning id into contact;
  return contact;
end $$;

-- Consent must come from a specific affirmative customer action. The backend
-- supplies the displayed notice version. A withdrawal clears the values atomically.
create function chatbot_private.save_preference(
  p_customer uuid, p_token text, p_purpose text, p_version text,
  p_language text, p_size jsonb, p_values text[], p_min numeric, p_max numeric)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  owner_id uuid := chatbot_private.actor_lead(p_customer, p_token);
begin
  insert into public.chatbot_customer_preferences
    (lead_id, purpose, consented_at, consent_version, language, size_preferences,
     shopping_values, budget_min_inr, budget_max_inr)
  values (owner_id, p_purpose, clock_timestamp(), p_version, p_language, p_size, p_values, p_min, p_max)
  on conflict (lead_id, purpose) do update set
    consented_at = excluded.consented_at, consent_version = excluded.consent_version,
    withdrawn_at = null, language = excluded.language, size_preferences = excluded.size_preferences,
    shopping_values = excluded.shopping_values, budget_min_inr = excluded.budget_min_inr,
    budget_max_inr = excluded.budget_max_inr;
end $$;

create function chatbot_private.withdraw_preference(p_customer uuid, p_token text, p_purpose text)
returns void language sql volatile security definer set search_path = ''
as $$
  update public.chatbot_customer_preferences set withdrawn_at = clock_timestamp(),
    language = null, size_preferences = null, shopping_values = null,
    budget_min_inr = null, budget_max_inr = null
  where lead_id = chatbot_private.actor_lead(p_customer, p_token)
    and purpose = p_purpose and withdrawn_at is null
$$;

-- Contact ownership and channel are also enforced by composite foreign keys.
create function chatbot_private.current_contact(p_lead uuid, p_contact uuid)
returns text language plpgsql security definer set search_path = ''
as $$
declare
  contact_channel text;
begin
  select channel into contact_channel from chatbot_private.verified_contacts
    where lead_id = p_lead and id = p_contact and revoked_at is null for share;
  if contact_channel is null then
    raise exception 'Verified contact required' using errcode = '42501';
  end if;
  return contact_channel;
end $$;

-- Order references are opaque case information. The backend must prove order
-- ownership separately before any order action or disclosure. No order access here.
create function chatbot_private.open_case(
  p_customer uuid, p_token text, p_contact uuid, p_conversation uuid, p_kind text,
  p_description text, p_order text, p_product text, p_variant text, p_quantity integer)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  owner_id uuid := chatbot_private.actor_lead(p_customer, p_token);
  case_id uuid;
begin
  insert into public.chatbot_support_requests
    (lead_id, contact_id, channel, conversation_id, kind, description, order_ref,
     product_ref, variant_ref, requested_quantity)
  values (owner_id, p_contact, chatbot_private.current_contact(owner_id, p_contact),
    p_conversation, p_kind, p_description, p_order, p_product, p_variant, p_quantity)
  returning id into case_id;
  return case_id;
end $$;

-- Require explicit consent for this purpose and exact verified destination.
-- A cart reference must be validated against the authenticated customer's cart.
create function chatbot_private.subscribe(
  p_customer uuid, p_token text, p_contact uuid, p_purpose text, p_version text,
  p_product text, p_variant text, p_cart text)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  owner_id uuid := chatbot_private.actor_lead(p_customer, p_token);
  subscription_id uuid;
begin
  if p_token is not null and p_purpose <> 'back_in_stock' then
    raise exception 'Sign in required' using errcode = '42501';
  end if;
  insert into public.chatbot_notification_subscriptions
    (lead_id, contact_id, channel, purpose, consented_at, consent_version,
     product_ref, variant_ref, cart_ref)
  values (owner_id, p_contact, chatbot_private.current_contact(owner_id, p_contact),
    p_purpose, clock_timestamp(), p_version, p_product, p_variant, p_cart)
  returning id into subscription_id;
  return subscription_id;
end $$;

create function chatbot_private.unsubscribe(p_customer uuid, p_token text, p_subscription uuid)
returns void language sql volatile security definer set search_path = ''
as $$
  update public.chatbot_notification_subscriptions set withdrawn_at = clock_timestamp()
    where lead_id = chatbot_private.actor_lead(p_customer, p_token)
      and id = p_subscription and withdrawn_at is null
$$;

-- A delivery worker is not a guest session. Check consent and the exact verified
-- address again at send time. Never accept a destination from a delivery job.
-- Use a transaction and lock the subscription until the delivery decision is made.
create function chatbot_private.delivery_target(p_subscription uuid, p_purpose text)
returns table (channel text, destination text)
language sql volatile security definer set search_path = ''
as $$
  select v.channel, v.destination
  from public.chatbot_notification_subscriptions n
  join chatbot_private.verified_contacts v
    on (v.lead_id, v.id, v.channel) = (n.lead_id, n.contact_id, n.channel)
  join public.chatbot_leads l on l.id = n.lead_id
  left join auth.users u on u.id = l.customer_id
  where n.id = p_subscription and n.purpose = p_purpose
    and n.consented_at <= clock_timestamp() and n.withdrawn_at is null
    and (n.sent_at is null or n.purpose = 'promotional')
    and v.verified_at <= clock_timestamp() and v.revoked_at is null
    and ((l.customer_id is null and n.purpose = 'back_in_stock')
      or (u.id is not null and not u.is_anonymous and u.deleted_at is null
          and (u.banned_until is null or u.banned_until <= now())))
  for update of n for share of v
$$;

-- Only a trusted delivery worker may mark a send after provider confirmation.
-- The verification worker handles post-expiry opt-outs after fresh destination
-- proof. It must match subscription ID, purpose, channel and exact destination.
create function chatbot_private.verified_opt_out(
  p_subscription uuid, p_channel text, p_destination text)
returns void language sql volatile security definer set search_path = ''
as $$
  update public.chatbot_notification_subscriptions n set withdrawn_at = clock_timestamp()
  from chatbot_private.verified_contacts v
  where n.id = p_subscription and n.withdrawn_at is null
    and (v.lead_id, v.id, v.channel) = (n.lead_id, n.contact_id, n.channel)
    and v.channel = p_channel and v.destination = p_destination and v.revoked_at is null
$$;

-- The authenticated user ID is derived from Auth by the backend. No client
-- can set message roles, timestamps, object keys or attachment ownership.
create function chatbot_private.start_conversation(p_customer uuid, p_token text)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  owner_id uuid;
  thread_id uuid;
begin
  if p_customer is not null and p_token is null then
    insert into public.chatbot_leads (customer_id)
      select id from auth.users where id = p_customer and not is_anonymous and deleted_at is null
        and (banned_until is null or banned_until <= now())
      on conflict (customer_id) do nothing;
  end if;
  owner_id := chatbot_private.actor_lead(p_customer, p_token);
  insert into public.chatbot_conversations (lead_id) values (owner_id) returning id into thread_id;
  return thread_id;
end $$;

-- One private image per customer message. The upload worker validates the
-- actual bytes and writes only the generated object path to chatbot-images.
create function chatbot_private.add_message(
  p_customer uuid, p_token text, p_thread uuid, p_role text, p_body text,
  p_mime text, p_bytes integer)
returns table (message_id bigint, object_path text)
language plpgsql security definer set search_path = ''
as $$
declare
  owner_id uuid := chatbot_private.actor_lead(p_customer, p_token);
  attachment uuid;
begin
  if p_role not in ('customer', 'assistant') or p_role is null then
    raise exception 'Invalid role' using errcode = '42501';
  end if;
  perform 1 from public.chatbot_conversations where id = p_thread and lead_id = owner_id
    and closed_at is null for update;
  if not found then raise exception 'Access denied' using errcode = '42501'; end if;
  if p_mime is not null then
    attachment := gen_random_uuid();
    object_path := owner_id::text || '/' || p_thread::text || '/' || attachment::text;
  end if;
  insert into public.chatbot_messages (conversation_id, role, body, image_id, image_mime, image_bytes)
    values (p_thread, p_role, p_body, attachment, p_mime, p_bytes) returning id into message_id;
  return next;
end $$;

create function chatbot_private.image_path(p_customer uuid, p_token text, p_message bigint)
returns text language sql volatile security definer set search_path = ''
as $$
  select c.lead_id::text || '/' || c.id::text || '/' || m.image_id::text
    from public.chatbot_messages m join public.chatbot_conversations c on c.id = m.conversation_id
    where c.lead_id = chatbot_private.actor_lead(p_customer, p_token)
      and m.id = p_message and m.image_id is not null and m.image_deleted_at is null
$$;

create function chatbot_private.read_messages(p_customer uuid, p_token text, p_thread uuid)
returns setof public.chatbot_messages language sql volatile security definer set search_path = ''
as $$
  select m.* from public.chatbot_messages m join public.chatbot_conversations c on c.id = m.conversation_id
    where c.lead_id = chatbot_private.actor_lead(p_customer, p_token) and c.id = p_thread
    order by m.id
$$;

create function chatbot_private.add_feedback(
  p_customer uuid, p_token text, p_thread uuid, p_rating smallint, p_comment text)
returns void language sql volatile security definer set search_path = ''
as $$
  insert into public.chatbot_feedback (lead_id, conversation_id, rating, comment)
    values (chatbot_private.actor_lead(p_customer, p_token), p_thread, p_rating, p_comment)
$$;

-- No client access to private routines. Keep contact verification, post-expiry
-- opt-outs and delivery separate from the ordinary chatbot service role.
revoke all on all functions in schema chatbot_private from public, anon, authenticated, service_role;
grant execute on function chatbot_private.verified_admin() to authenticated;
grant execute on function chatbot_private.create_guest(), chatbot_private.resolve_guest(text),
  chatbot_private.save_preference(uuid,text,text,text,text,jsonb,text[],numeric,numeric),
  chatbot_private.withdraw_preference(uuid,text,text),
  chatbot_private.open_case(uuid,text,uuid,uuid,text,text,text,text,text,integer),
  chatbot_private.subscribe(uuid,text,uuid,text,text,text,text,text),
  chatbot_private.unsubscribe(uuid,text,uuid),
  chatbot_private.start_conversation(uuid,text),
  chatbot_private.add_message(uuid,text,uuid,text,text,text,integer),
  chatbot_private.image_path(uuid,text,bigint),
  chatbot_private.read_messages(uuid,text,uuid),
  chatbot_private.add_feedback(uuid,text,uuid,smallint,text)
  to service_role;

-- Proposed retention. A trusted daily job must call this explicitly.
-- No scheduler is installed. Guest expiry blocks access even before cleanup.
-- Account removal requires a separate reviewed process. RESTRICT protects cases.
-- Business approval required for all periods below. No active case is purged.
create function chatbot_private.purge_expired()
returns void language plpgsql security definer set search_path = ''
as $$
begin
  -- Preserve support and stock alerts. End guest promotions and cart reminders at expiry.
  update public.chatbot_notification_subscriptions n set withdrawn_at = now()
    where n.withdrawn_at is null and n.purpose <> 'back_in_stock'
      and exists (select 1 from public.chatbot_leads l where l.id = n.lead_id and l.guest_expires_at <= now());
  delete from public.chatbot_support_requests
    where status in ('resolved', 'closed') and updated_at < now() - interval '180 days';
  -- Keep the transcript while a case is active or an image still needs storage cleanup.
  delete from public.chatbot_conversations c where created_at < now() - interval '90 days'
    and not exists (select 1 from public.chatbot_support_requests r
      where r.conversation_id = c.id and r.status in ('open','in_progress'))
    and not exists (select 1 from public.chatbot_messages m
      where m.conversation_id = c.id and m.image_id is not null and m.image_deleted_at is null);
  delete from public.chatbot_customer_preferences
    where withdrawn_at < now() - interval '180 days';
  delete from public.chatbot_notification_subscriptions
    where withdrawn_at < now() - interval '180 days'
       or (purpose <> 'promotional' and sent_at < now() - interval '180 days'
           and withdrawn_at is null);
  -- Expire credentials, never the case or the subscription.
  update public.chatbot_leads set guest_token_hash = null, guest_retired_at = now(), display_name = null
    where guest_expires_at <= now() and guest_retired_at is null;
  delete from public.chatbot_customer_preferences p where exists (
    select 1 from public.chatbot_leads l where l.id = p.lead_id and l.guest_retired_at is not null);
  -- Remove contact details as soon as a retired guest has no case or alert.
  delete from chatbot_private.verified_contacts v
    where exists (select 1 from public.chatbot_leads l
      where l.id = v.lead_id and l.guest_retired_at is not null)
    and not exists (select 1 from public.chatbot_support_requests r where r.contact_id = v.id)
    and not exists (select 1 from public.chatbot_notification_subscriptions n where n.contact_id = v.id);
  -- Remove only empty guest identities. Pending alerts and cases retain their verified contact.
  delete from public.chatbot_leads l where guest_retired_at is not null
    and not exists (select 1 from public.chatbot_support_requests r where r.lead_id = l.id)
    and not exists (select 1 from public.chatbot_notification_subscriptions n where n.lead_id = l.id)
    and not exists (select 1 from public.chatbot_conversations c where c.lead_id = l.id);
end $$;
revoke all on function chatbot_private.purge_expired() from public, anon, authenticated, service_role;
-- Cleanup is reserved for the migration owner or a separately approved maintenance role.
