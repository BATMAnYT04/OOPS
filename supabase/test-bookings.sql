-- OOPS test booking sandbox. Run in Supabase SQL Editor.
begin;
create table if not exists public.test_bookings (
 id uuid primary key default gen_random_uuid(),
 request_id uuid not null unique,
 event_id uuid not null references public.events(id),
 ticket_type_id uuid not null references public.ticket_types(id),
 quantity integer not null check(quantity between 1 and 10),
 unit_price numeric not null check(unit_price>=0),
 total numeric generated always as (quantity*unit_price) stored,
 created_at timestamptz not null default now()
);
alter table public.test_bookings enable row level security;
revoke all on public.test_bookings from anon, authenticated;
grant select on public.test_bookings to authenticated;
drop policy if exists test_admin_read on public.test_bookings;
create policy test_admin_read on public.test_bookings for select to authenticated using(public.is_admin());
create or replace function public.create_test_booking(p_event uuid,p_type uuid,p_quantity integer,p_request uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare t public.ticket_types%rowtype; b public.test_bookings%rowtype;
begin
 if not coalesce(public.is_admin(),false) then raise exception 'Administrator access required'; end if;
 if p_quantity is null or p_quantity not between 1 and 10 or p_request is null then raise exception 'Invalid test request'; end if;
 select * into t from public.ticket_types where id=p_type and event_id=p_event and active=true for update;
 if not found then raise exception 'Active pass category not found'; end if;
 if p_quantity>t.capacity then raise exception 'Quantity exceeds category capacity'; end if;
 insert into public.test_bookings(request_id,event_id,ticket_type_id,quantity,unit_price)
 values(p_request,p_event,p_type,p_quantity,t.price)
 on conflict(request_id) do nothing;
 select * into b from public.test_bookings where request_id=p_request;
 if b.event_id<>p_event or b.ticket_type_id<>p_type or b.quantity<>p_quantity then raise exception 'Request ID already used'; end if;
 return jsonb_build_object('reference','TEST-'||b.id::text,'quantity',b.quantity,'total',b.total,'mode','test');
end $$;
revoke all on function public.create_test_booking(uuid,uuid,integer,uuid) from public,anon;
grant execute on function public.create_test_booking(uuid,uuid,integer,uuid) to authenticated;
commit;