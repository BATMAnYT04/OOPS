begin;
create table if not exists public.booking_email_outbox (
 order_id uuid primary key references public.orders(id),
 created_at timestamptz not null default now(),
 sent_at timestamptz,
 attempts integer not null default 0,
 last_error text
);
alter table public.booking_email_outbox enable row level security;
revoke all on public.booking_email_outbox from anon,authenticated;
create or replace function public.queue_booking_confirmation()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.payment_status='paid' then
  insert into public.booking_email_outbox(order_id) values(new.id)
  on conflict(order_id) do nothing;
 end if;
 return new;
end;
$$;
revoke all on function public.queue_booking_confirmation() from public,anon,authenticated;
drop trigger if exists queue_booking_confirmation on public.orders;
create trigger queue_booking_confirmation after insert or update of payment_status on public.orders
for each row execute function public.queue_booking_confirmation();
commit;