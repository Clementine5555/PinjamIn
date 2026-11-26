-- Jalankan script ini di Supabase Dashboard -> SQL Editor
-- untuk menghapus akun test yang sebelumnya gagal dihapus karena foreign key constraint.

do $$
declare
  target_ids uuid[];
  target_item_ids bigint[];
  target_rental_ids bigint[];
begin
  select array_agg(id) into target_ids
  from auth.users
  where email in ('justrizky55@gmail.com', 'ruineonise@gmail.com');

  if target_ids is null or array_length(target_ids, 1) is null then
    raise notice 'Email tidak ditemukan di auth.users.';
    return;
  end if;

  select coalesce(array_agg(id), '{}') into target_item_ids
  from public.items
  where owner_id = any(target_ids);

  select coalesce(array_agg(id), '{}') into target_rental_ids
  from public.rentals
  where renter_id = any(target_ids)
     or item_id = any(target_item_ids);

  -- 1. Bersihkan referensi opsional ke auth.users
  update public.rental_reports set resolved_by = null where resolved_by = any(target_ids);
  update public.rental_payouts set marked_by = null where marked_by = any(target_ids);

  -- 2. Hapus tabel anak dari rentals & items yang tidak punya ON DELETE CASCADE
  delete from public.rental_payments where rental_id = any(target_rental_ids);
  delete from public.rental_reviews where rental_id = any(target_rental_ids) or item_id = any(target_item_ids);
  delete from public.rental_condition_reports where author_id = any(target_ids) or rental_id = any(target_rental_ids);
  delete from public.rental_cancellations where renter_id = any(target_ids) or rental_id = any(target_rental_ids);
  delete from public.rental_payouts where owner_id = any(target_ids) or rental_id = any(target_rental_ids);

  -- 3. Hapus transaksi sewa dan barang milik akun test
  delete from public.rentals where id = any(target_rental_ids);
  delete from public.items where id = any(target_item_ids);

  -- 4. Bersihkan file storage milik akun test
  delete from storage.objects
  where owner = any(target_ids)
     or (storage.foldername(name))[1] = any(select unnest(target_ids)::text);

  -- 5. Hapus user dari auth.users
  delete from auth.users where id = any(target_ids);

  raise notice 'Berhasil menghapus % akun test.', array_length(target_ids, 1);
end $$;
