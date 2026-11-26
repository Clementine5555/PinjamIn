'use client';

import Link from 'next/link';
import { use, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, ShieldCheck, Sparkles, Ticket } from 'lucide-react';
import { addDays, format } from 'date-fns';
import { supabase } from '@/lib/supabase';
import { formatRupiah, itemAvailable, type Item } from '@/lib/items';
import { useAuth } from '@/components/AuthProvider';
import AvailabilityCalendar from '@/components/AvailabilityCalendar';

type AvailableVoucher = {
  id: number;
  code: string;
  title: string;
  discount_percent: number;
  max_discount: number;
  min_subtotal: number;
  status: string;
};

export default function Checkout({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const { user: currentUser, loading: authLoading } = useAuth();
  const [item, setItem] = useState<Item | null>(null);
  const [loading, setLoading] = useState(true);
  const [days, setDays] = useState(1);
  const [startDate, setStartDate] = useState('');
  const [today, setToday] = useState('');
  const [bookedRanges, setBookedRanges] = useState<{ start_date: string; end_date: string }[]>([]);
  const [scheduleReady, setScheduleReady] = useState(false);
  const [maxDays, setMaxDays] = useState(3);
  const [verified, setVerified] = useState<boolean | null>(null);
  const [queueReserved, setQueueReserved] = useState(false);
  const [tierName, setTierName] = useState<string>('Bronze');
  const [tierDiscountPercent, setTierDiscountPercent] = useState(0);
  const [vouchers, setVouchers] = useState<AvailableVoucher[]>([]);
  const [selectedVoucherId, setSelectedVoucherId] = useState<number | ''>('');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const submitting = useRef(false);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        if (!/^\d+$/.test(id)) throw new Error('Barang tidak ditemukan.');
        const { data, error } = await supabase.from('items').select('*').eq('id', Number(id)).maybeSingle();
        const currentDay = format(new Date(), 'yyyy-MM-dd');
        if (active) { setStartDate(currentDay); setToday(currentDay); }
        if (error) throw new Error('Barang gagal dimuat. Periksa koneksi lalu muat ulang.');
        if (!data) throw new Error('Barang tidak ditemukan.');
        if (active) setItem(data);
        const { data: ranges, error: rangeError } = await supabase.rpc('item_booked_ranges', { p_item_id: Number(id) });
        if (rangeError) throw new Error('Kalender ketersediaan gagal dimuat. Muat ulang halaman.');
        if (active) { setBookedRanges(ranges ?? []); setScheduleReady(true); }
      } catch (error) {
        if (active) setErrorMsg(error instanceof Error ? error.message : 'Barang gagal dimuat.');
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => { active = false; };
  }, [id]);

  useEffect(() => {
    if (!currentUser || currentUser.is_anonymous) return;
    let active = true;
    void Promise.all([
      supabase.from('premium_memberships').select('active_until').eq('user_id', currentUser.id).maybeSingle(),
      supabase.rpc('is_verified_student', { p_user_id: currentUser.id }),
      supabase.rpc('item_waitlist_state', { p_item_id: Number(id) }),
      supabase.rpc('get_my_loyalty_summary'),
    ]).then(([membership, verification, queue, loyalty]) => {
      if (!active) return;
      const limit = membership.data && new Date(membership.data.active_until).getTime() > Date.now() ? 7 : 3;
      setMaxDays(limit);
      setDays(current => Math.min(current, limit));
      setVerified(verification.error ? null : verification.data === true);
      const state = queue.data as { reserved?: boolean } | null;
      setQueueReserved(queue.error ? false : state?.reserved === true);
      if (!loyalty.error && loyalty.data) {
        const l = loyalty.data as { tier?: string; tier_discount_percent?: number; vouchers?: AvailableVoucher[] };
        setTierName(l.tier ?? 'Bronze');
        setTierDiscountPercent(l.tier_discount_percent ?? 0);
        setVouchers((l.vouchers ?? []).filter(v => v.status === 'Tersedia'));
      }
    });
    return () => { active = false; };
  }, [currentUser, id]);

  const endDate = startDate ? format(addDays(new Date(`${startDate}T12:00:00`), days), 'yyyy-MM-dd') : '';
  const overlaps = !!startDate && bookedRanges.some(range => startDate <= range.end_date && endDate >= range.start_date);

  const subtotal = item ? item.price_per_day * days : 0;
  const tierDiscountAmount = Math.floor((subtotal * tierDiscountPercent) / 100);
  const activeVoucher = vouchers.find(v => v.id === selectedVoucherId && subtotal >= v.min_subtotal) ?? null;
  const voucherDiscountAmount = activeVoucher
    ? Math.min(activeVoucher.max_discount, Math.floor((Math.max(0, subtotal - tierDiscountAmount) * activeVoucher.discount_percent) / 100))
    : 0;
  const finalTotal = item ? Math.max(1000, subtotal - tierDiscountAmount - voucherDiscountAmount) : 0;
  const estimatedPoints = item ? 100 + Math.max(10, Math.floor(finalTotal / 1000)) : 0;

  async function handleRent(event: React.FormEvent) {
    event.preventDefault();
    if (!item || submitting.current || !itemAvailable(item) || !scheduleReady || !startDate || startDate < today || overlaps) return;
    submitting.current = true;
    setSaving(true);
    setErrorMsg('');
    try {
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      if (sessionError) throw sessionError;
      const user = sessionData.session?.user;
      if (!user || user.is_anonymous) {
        router.push('/login?next=' + encodeURIComponent('/items/' + id + '/checkout'));
        setSaving(false);
        submitting.current = false;
        return;
      }
      if (user.app_metadata.seru_role === 'admin') throw new Error('Akun pengelola tidak dapat menyewa barang.');
      const { data: studentVerified, error: verifyError } = await supabase.rpc('is_verified_student', { p_user_id: user.id });
      if (verifyError) throw new Error('Status verifikasi belum bisa diperiksa. Coba lagi.');
      if (!studentVerified) throw new Error('Data KTM, KTP, dan foto wajah harus lengkap serta divalidasi admin sebelum kamu menyewa barang.');
      const { data: current, error: itemError } = await supabase.from('items').select('*').eq('id', item.id).single();
      if (itemError) throw new Error('Harga dan ketersediaan belum bisa diperiksa. Coba lagi.');
      if (current.owner_id === user.id) throw new Error('Kamu tidak bisa menyewa barang milikmu sendiri.');
      if (!itemAvailable(current)) { setItem(current); throw new Error('Maaf, barang ini sudah tidak tersedia.'); }
      if (current.price_per_day !== item.price_per_day) {
        setItem(current);
        throw new Error('Harga barang berubah. Periksa total baru lalu konfirmasi ulang.');
      }
      const { data: queueState, error: queueError } = await supabase.rpc('item_waitlist_state', { p_item_id: item.id });
      if (queueError) throw new Error('Status antrean belum bisa diperiksa. Coba lagi.');
      if ((queueState as { reserved?: boolean } | null)?.reserved) {
        setQueueReserved(true);
        throw new Error('Barang ini sedang diprioritaskan untuk pengguna dalam antrean.');
      }

      const payload: Record<string, unknown> = {
        item_id: item.id,
        renter_id: user.id,
        start_date: startDate,
        end_date: endDate,
        days,
        total_price: finalTotal,
        status: 'Menunggu persetujuan',
      };
      if (tierDiscountAmount > 0 || voucherDiscountAmount > 0 || activeVoucher) {
        payload.tier_discount_amount = tierDiscountAmount;
        payload.discount_amount = voucherDiscountAmount;
        payload.voucher_id = activeVoucher?.id ?? null;
      }

      const { error } = await supabase.from('rentals').insert(payload);
      if (error) throw new Error('Permintaan sewa gagal disimpan. Silakan coba lagi.');
      router.replace('/transactions');
    } catch (error) {
      setErrorMsg(error instanceof Error ? error.message : 'Permintaan sewa gagal dibuat.');
      setSaving(false);
      submitting.current = false;
    }
  }

  return (
    <div className="page-container">
      <div className="mx-auto max-w-xl">
        <Link href={`/items/${id}`} className="mb-6 inline-flex items-center gap-2 text-sm text-primary"><ArrowLeft size={18} />Kembali ke barang</Link>
        <h1 className="mb-6 text-2xl font-bold">Checkout</h1>
        {currentUser?.app_metadata.seru_role === 'admin' && <p role="alert" className="mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">Akun pengelola tidak dapat menyewa barang.</p>}
        {currentUser && !currentUser.is_anonymous && verified === false && <p role="alert" className="mb-4 rounded-xl bg-mint/30 p-3 text-sm text-primary">Sewa tersedia setelah data KTM, KTP, dan foto wajah divalidasi admin (mahasiswa aktif USU). <Link href="/verification" className="font-semibold underline">Lengkapi verifikasi →</Link></p>}
        {queueReserved && <p role="alert" className="mb-4 rounded-xl bg-mint/30 p-3 text-sm text-primary">Barang ini sedang mendapat prioritas antrean.</p>}
        {loading ? <p role="status">Memuat barang...</p> : (
          <div className="rounded-2xl border border-primary/10 bg-white p-6 sm:p-8">
            {item && (
              <form onSubmit={handleRent}>
                <p className="text-xs text-muted-foreground">{item.category} · {item.location}</p>
                <h2 className="mt-2 text-xl font-bold">{item.title}</h2>
                <p className="mt-2 text-sm text-primary">{formatRupiah(item.price_per_day)} /hari</p>

                <label htmlFor="start-date" className="mt-6 mb-2 block text-sm font-semibold">Mulai sewa</label>
                <input id="start-date" type="date" required min={today} value={startDate} onChange={e => setStartDate(e.target.value)} disabled={saving} className="w-full rounded-xl border border-primary/20 bg-white px-3 py-3" />

                <label htmlFor="days" className="mt-6 mb-2 block text-sm font-semibold">Durasi sewa</label>
                <select id="days" value={days} disabled={saving} onChange={e => setDays(Number(e.target.value))} className="w-full rounded-xl border border-primary/20 bg-white px-3 py-3">
                  {Array.from({ length: maxDays }, (_, index) => index + 1).map(day => <option key={day} value={day}>{day} hari</option>)}
                </select>
                <p className="mt-2 text-xs text-muted-foreground">Standar maksimal 3 hari, Premium maksimal 7 hari. Perkiraan tanggal kembali: {endDate || '—'}.</p>

                <AvailabilityCalendar selected={startDate} today={today} ranges={bookedRanges} onSelect={setStartDate} />
                {overlaps && <p role="alert" className="mt-3 text-sm text-red-700">Tanggal ini bentrok dengan pesanan yang sudah disetujui. Pilih tanggal lain.</p>}

                {currentUser && !currentUser.is_anonymous && (
                  <div className="mt-6 rounded-2xl border border-primary/15 bg-mint/15 p-4">
                    <div className="flex items-center justify-between gap-2">
                      <label htmlFor="voucher-select" className="flex items-center gap-1.5 text-sm font-bold text-primary">
                        <Ticket size={16} /> Voucher Diskon SERU
                      </label>
                      <Link href="/loyalty" className="text-xs font-semibold text-primary underline">Tukar poin →</Link>
                    </div>
                    <select
                      id="voucher-select"
                      value={selectedVoucherId}
                      disabled={saving || vouchers.length === 0}
                      onChange={e => setSelectedVoucherId(e.target.value ? Number(e.target.value) : '')}
                      className="mt-2 w-full rounded-xl border border-primary/20 bg-white px-3 py-2.5 text-sm"
                    >
                      <option value="">{vouchers.length ? 'Tanpa voucher' : 'Belum ada voucher tersedia'}</option>
                      {vouchers.map(v => {
                        const eligible = subtotal >= v.min_subtotal;
                        return (
                          <option key={v.id} value={v.id} disabled={!eligible}>
                            {v.title} ({v.code}){!eligible ? ` — min. ${formatRupiah(v.min_subtotal)}` : ''}
                          </option>
                        );
                      })}
                    </select>
                    <p className="mt-2 flex items-center gap-1.5 text-xs text-primary">
                      <Sparkles size={13} /> Estimasi bonus: <strong>+{estimatedPoints} SERU Poin</strong> saat sewa selesai!
                    </p>
                  </div>
                )}

                <div className="my-6 space-y-2 border-y border-primary/10 py-5 text-sm">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Subtotal ({days} hari)</span>
                    <span>{formatRupiah(subtotal)}</span>
                  </div>
                  {tierDiscountAmount > 0 && (
                    <div className="flex justify-between text-primary">
                      <span>Diskon Tier {tierName} ({tierDiscountPercent}%)</span>
                      <span>-{formatRupiah(tierDiscountAmount)}</span>
                    </div>
                  )}
                  {voucherDiscountAmount > 0 && activeVoucher && (
                    <div className="flex justify-between text-primary">
                      <span>Voucher {activeVoucher.code} ({activeVoucher.discount_percent}%)</span>
                      <span>-{formatRupiah(voucherDiscountAmount)}</span>
                    </div>
                  )}
                  <div className="flex items-center justify-between pt-2">
                    <p className="font-semibold">Total bayar</p>
                    <p className="text-xl font-bold text-primary">{formatRupiah(finalTotal)}</p>
                  </div>
                </div>

                <p className="mb-5 flex items-start gap-2 text-xs leading-relaxed text-muted-foreground"><ShieldCheck size={18} className="shrink-0 text-primary" />Ini permintaan sewa, bukan pembayaran. Transaksi lewat SERU dilindungi bukti kondisi &amp; memberi SERU Poin.</p>
                <button disabled={saving || authLoading || !scheduleReady || overlaps || !startDate || currentUser?.app_metadata.seru_role === 'admin' || currentUser?.id === item.owner_id || (currentUser && !currentUser.is_anonymous && verified !== true) || queueReserved || !itemAvailable(item)} className="w-full rounded-full bg-primary px-4 py-3 font-semibold text-white hover:bg-primary/90 disabled:opacity-50">{saving ? 'Menyimpan permintaan...' : currentUser?.app_metadata.seru_role === 'admin' ? 'Akun pengelola tidak bisa menyewa' : currentUser?.id === item.owner_id ? 'Tidak bisa menyewa barang sendiri' : verified === false ? 'Verifikasi mahasiswa dahulu' : queueReserved ? 'Prioritas antrean aktif' : itemAvailable(item) ? 'Konfirmasi Sewa' : 'Barang tidak tersedia'}</button>
              </form>
            )}
            {errorMsg && <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{errorMsg}</p>}
          </div>
        )}
      </div>
    </div>
  );
}
