begin;
create table if not exists public.promo_codes (
 id uuid primary key default gen_random_uuid(),
 code text not null unique check(code ~ '^[A-Z0-9_-]{3,32}$'),
 event_id uuid references public.events(id),
 kind text not null check(kind in ('percent','fixed')),
 amount numeric not null check(amount>0),
 expires_at timestamptz,
 max_uses integer check(max_uses>0),
 used_count integer not null default 0 check(used_count>=0),
 active boolean not null default true,
 check(kind<>'percent' or amount<=100)
);
alter table public.promo_codes enable row level security;
revoke all on public.promo_codes from anon,authenticated;
grant select,insert,update on public.promo_codes to authenticated;
drop policy if exists promo_admin on public.promo_codes;
create policy promo_admin on public.promo_codes for all to authenticated using(public.is_admin()) with check(public.is_admin());
create or replace function public.preview_promo(p_code text,p_event uuid,p_type uuid,p_quantity integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare p public.promo_codes%rowtype; subtotal numeric; discount numeric;
begin
 if p_quantity is null or p_quantity not between 1 and 10 then raise exception 'Invalid quantity'; end if;
 select t.price*p_quantity into subtotal from public.ticket_types t join public.events e on e.id=t.event_id where t.id=p_type and e.id=p_event and t.active and e.status='published' and e.sales_status='open' and t.capacity>=p_quantity;
 if not found then raise exception 'Pass unavailable'; end if;
 select * into p from public.promo_codes where code=upper(trim(p_code)) and active and (event_id is null or event_id=p_event) and (expires_at is null or expires_at>now()) and (max_uses is null or used_count<max_uses);
 if not found then raise exception 'Promo code unavailable'; end if;
 discount=least(subtotal,round(case when p.kind='percent' then subtotal*p.amount/100 else p.amount end,2));
 return jsonb_build_object('subtotal',subtotal,'discount',discount,'total',subtotal-discount);
end $$;
revoke all on function public.preview_promo(text,uuid,uuid,integer) from public;
grant execute on function public.preview_promo(text,uuid,uuid,integer) to anon,authenticated;
commit;