-- Bersihkan seluruh barang dummy (yang tidak memiliki pemilik / owner_id IS NULL)
-- Barang asli milik pengguna terdaftar (mis. gitar yang diunggah lewat akun pemilik) tetap aman.

do $$
declare
  dummy_item_ids bigint[];
  dummy_rental_ids bigint[];
begin
  select coalesce(array_agg(id), '{}') into dummy_item_ids
  from public.items
  where owner_id is null;

  if array_length(dummy_item_ids, 1) is null then
    raise notice 'Tidak ada barang dummy (owner_id IS NULL) yang perlu dihapus.';
    return;
  end if;

  select coalesce(array_agg(id), '{}') into dummy_rental_ids
  from public.rentals
  where item_id = any(dummy_item_ids);

  -- 1. Hapus tabel anak dari transaksi & barang dummy yang tidak punya ON DELETE CASCADE
  if array_length(dummy_rental_ids, 1) is not null then
    delete from public.rental_payments where rental_id = any(dummy_rental_ids);
    delete from public.rental_reviews where rental_id = any(dummy_rental_ids);
    delete from public.rental_condition_reports where rental_id = any(dummy_rental_ids);
    delete from public.rental_cancellations where rental_id = any(dummy_rental_ids);
    delete from public.rental_payouts where rental_id = any(dummy_rental_ids);
    delete from public.rentals where id = any(dummy_rental_ids);
  end if;

  delete from public.rental_reviews where item_id = any(dummy_item_ids);

  -- 2. Hapus barang dummy (item_favorites, item_boosts, item_waitlist ikut terhapus via cascade)
  delete from public.items where id = any(dummy_item_ids);

  raise notice 'Berhasil menghapus % barang dummy tanpa pemilik.', array_length(dummy_item_ids, 1);
end $$;
