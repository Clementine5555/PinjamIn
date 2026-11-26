-- Migrate payment gateway columns for iPaymu API v2 (supports both Production & Sandbox)

alter table public.rental_payments
  add column if not exists session_id text,
  add column if not exists gateway_transaction_id text;

alter table public.premium_payments
  add column if not exists session_id text,
  add column if not exists gateway_transaction_id text;

create or replace function public.finish_refunded_rental()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'Dikembalikan' and old.status is distinct from 'Dikembalikan' then
    update public.rentals
    set status = 'Dibatalkan'
    where id = new.rental_id
      and status = 'Disetujui'
      and handoff_renter_confirmed_at is null
      and handoff_owner_confirmed_at is null;

    update public.rental_cancellations
    set status = 'Selesai',
        resolution_note = 'Pengembalian dana tercatat di iPaymu.',
        resolved_at = now()
    where rental_id = new.rental_id
      and status in ('Menunggu', 'Diproses', 'Perlu manual');
  end if;
  return new;
end;
$$;
