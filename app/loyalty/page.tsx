'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Award, CheckCircle2, Gift, ShieldCheck, Sparkles, Ticket } from 'lucide-react';
import { useAuth } from '@/components/AuthProvider';
import { supabase } from '@/lib/supabase';
import { formatRupiah } from '@/lib/items';

type Voucher = {
  id: number;
  code: string;
  title: string;
  discount_percent: number;
  max_discount: number;
  min_subtotal: number;
  status: string;
  expires_at: string;
  created_at?: string;
};

type LedgerEntry = {
  id: number;
  points: number;
  reason: string;
  created_at: string;
};

type LoyaltySummary = {
  points_balance: number;
  completed_renter_count: number;
  completed_owner_count: number;
  tier: 'Bronze' | 'Silver' | 'Gold';
  tier_discount_percent: number;
  next_tier_remaining: number;
  stamp_progress: number;
  stamp_target: number;
  vouchers: Voucher[];
  ledger: LedgerEntry[];
};

const REDEEM_PACKS = [
  {
    id: 'hemat10',
    title: 'Voucher Diskon 10%',
    subtitle: 'Potongan hingga Rp10.000 · Min. sewa Rp5.000 · Berlaku 30 hari',
    cost: 150,
  },
  {
    id: 'hemat15',
    title: 'Voucher Diskon 15%',
    subtitle: 'Potongan hingga Rp20.000 · Min. sewa Rp10.000 · Berlaku 30 hari',
    cost: 300,
  },
  {
    id: 'hemat25',
    title: 'Voucher Diskon 25%',
    subtitle: 'Potongan hingga Rp35.000 · Min. sewa Rp15.000 · Berlaku 45 hari',
    cost: 500,
  },
] as const;

export default function LoyaltyPage() {
  const { user, loading: authLoading } = useAuth();
  const [summary, setSummary] = useState<LoyaltySummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [redeeming, setRedeeming] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const userId = user && !user.is_anonymous && user.app_metadata.seru_role !== 'admin' ? user.id : '';

  async function refreshSummary() {
    const { data, error: loadError } = await supabase.rpc('get_my_loyalty_summary');
    if (loadError) {
      setError('Data SERU Rewards gagal dimuat. Pastikan migrasi database sudah dijalankan lalu muat ulang.');
      return;
    }
    setSummary(data as LoyaltySummary);
  }

  useEffect(() => {
    if (!userId) return;
    let active = true;
    void supabase.rpc('get_my_loyalty_summary').then(({ data, error: loadError }) => {
      if (!active) return;
      if (loadError) setError('Data SERU Rewards gagal dimuat. Pastikan migrasi database sudah dijalankan.');
      else setSummary(data as LoyaltySummary);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [userId]);

  async function handleRedeem(packId: string) {
    if (redeeming) return;
    setRedeeming(packId);
    setError('');
    setMessage('');
    const { data, error: redeemError } = await supabase.rpc('redeem_loyalty_voucher', { p_pack: packId });
    if (redeemError) {
      setError(redeemError.message || 'Penukaran poin gagal diproses.');
    } else {
      const created = data as Voucher;
      setMessage(`Berhasil menukar voucher ${created.code}! Gunakan langsung di halaman Checkout.`);
      await refreshSummary();
    }
    setRedeeming(null);
  }

  if (authLoading) return <div className="page-container" role="status">Memuat sesi...</div>;
  if (!userId) {
    return (
      <div className="page-container">
        <h1 className="text-2xl font-bold">SERU Rewards &amp; Voucher Diskon</h1>
        <p className="mt-2 text-sm text-muted-foreground">Masuk dengan akun pengguna untuk mengumpulkan SERU Poin, naik tier, dan menukar voucher diskon sewa.</p>
        <Link href="/login?next=%2Floyalty" className="mt-4 inline-block rounded-full bg-primary px-6 py-3 text-sm font-semibold text-white">Masuk</Link>
      </div>
    );
  }

  const tierStyle =
    summary?.tier === 'Gold'
      ? 'bg-amber-300 text-amber-950'
      : summary?.tier === 'Silver'
        ? 'bg-slate-200 text-slate-900'
        : 'bg-mint text-primary';

  return (
    <div className="page-container">
      <div className="mx-auto max-w-3xl space-y-6">
        <Link href="/profile" className="text-sm font-semibold text-primary">← Kembali ke profil</Link>

        <section className="rounded-3xl bg-primary p-6 text-white sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-mint">
                <Sparkles size={14} /> SERU Rewards
              </p>
              <h1 className="mt-2 text-2xl font-extrabold sm:text-3xl">
                {loading ? '...' : `${(summary?.points_balance ?? 0).toLocaleString('id-ID')} SERU Poin`}
              </h1>
              <p className="mt-2 max-w-md text-sm text-white/80">
                Makin sering transaksi lewat SERU, makin murah harga sewamu—plus tetap dilindungi verifikasi USU, bukti kondisi, dan mediasi admin.
              </p>
            </div>
            {summary && (
              <div className="rounded-2xl bg-white/10 p-4 text-right backdrop-blur">
                <span className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-bold ${tierStyle}`}>
                  <Award size={14} /> Tier {summary.tier}
                </span>
                <p className="mt-2 text-lg font-bold">
                  {summary.tier_discount_percent > 0 ? `Diskon otomatis ${summary.tier_discount_percent}%` : 'Diskon otomatis 0%'}
                </p>
                <p className="text-xs text-white/75">
                  {summary.next_tier_remaining > 0
                    ? `${summary.next_tier_remaining} sewa selesai lagi untuk naik tier`
                    : 'Tier tertinggi aktif!'}
                </p>
              </div>
            )}
          </div>
        </section>

        {message && <p role="status" className="rounded-2xl bg-mint/30 p-4 text-sm font-semibold text-primary">{message}</p>}
        {error && <p role="alert" className="rounded-2xl bg-red-50 p-4 text-sm text-red-700">{error}</p>}

        {loading ? (
          <p role="status">Memuat data SERU Rewards...</p>
        ) : summary && (
          <>
            <section className="rounded-2xl border border-primary/10 bg-white p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="flex items-center gap-2 text-lg font-bold">
                    <Gift size={20} className="text-primary" /> Kartu Stempel Sewa (3x = Diskon 20%)
                  </h2>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Setiap 3 transaksi sewa selesai di SERU, kamu otomatis dapat Voucher Diskon 20% (maks Rp25.000).
                  </p>
                </div>
                <span className="rounded-full bg-mint/40 px-3 py-1 text-xs font-bold text-primary">
                  {summary.stamp_progress} / {summary.stamp_target} Stempel
                </span>
              </div>
              <div className="mt-4 grid grid-cols-3 gap-3">
                {[1, 2, 3].map(slot => {
                  const filled = slot <= summary.stamp_progress;
                  return (
                    <div
                      key={slot}
                      className={`flex flex-col items-center justify-center rounded-2xl border-2 p-4 text-center ${
                        filled
                          ? 'border-primary bg-mint/25 text-primary'
                          : 'border-dashed border-primary/20 bg-background/50 text-muted-foreground'
                      }`}
                    >
                      <CheckCircle2 size={24} className={filled ? 'text-primary' : 'opacity-30'} />
                      <span className="mt-1.5 text-xs font-semibold">
                        {slot === 3 ? 'Sewa ke-3 (Bonus 20%!)' : `Sewa ke-${slot}`}
                      </span>
                    </div>
                  );
                })}
              </div>
              <div className="mt-4 grid gap-2 border-t border-primary/10 pt-4 text-xs text-muted-foreground sm:grid-cols-3">
                <p><strong>Bronze (0–2 sewa):</strong> +100 poin per sewa selesai</p>
                <p><strong>Silver (3–5 sewa):</strong> Diskon otomatis 5% tiap checkout</p>
                <p><strong>Gold (6+ sewa):</strong> Diskon otomatis 10% tiap checkout</p>
              </div>
            </section>

            <section className="rounded-2xl border border-primary/10 bg-white p-5 sm:p-6">
              <h2 className="flex items-center gap-2 text-lg font-bold">
                <Ticket size={20} className="text-primary" /> Tukar SERU Poin jadi Voucher Diskon
              </h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Pemilik barang juga mendapat +75 poin setiap transaksi selesai di SERU. Poin bisa ditukar kapan saja.
              </p>
              <div className="mt-4 grid gap-3 sm:grid-cols-3">
                {REDEEM_PACKS.map(pack => {
                  const affordable = summary.points_balance >= pack.cost;
                  return (
                    <article key={pack.id} className="flex flex-col justify-between rounded-2xl border border-primary/15 bg-background/40 p-4">
                      <div>
                        <p className="font-bold text-primary">{pack.title}</p>
                        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{pack.subtitle}</p>
                      </div>
                      <div className="mt-4">
                        <p className="text-sm font-bold">{pack.cost} Poin</p>
                        <button
                          type="button"
                          disabled={!affordable || redeeming !== null}
                          onClick={() => void handleRedeem(pack.id)}
                          className="mt-2 w-full rounded-full bg-primary px-4 py-2 text-xs font-semibold text-white hover:bg-primary/90 disabled:opacity-40"
                        >
                          {redeeming === pack.id ? 'Menukar...' : affordable ? 'Tukar Voucher' : 'Poin belum cukup'}
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>

            <section className="rounded-2xl border border-primary/10 bg-white p-5 sm:p-6">
              <h2 className="text-lg font-bold">Voucher Saya</h2>
              {summary.vouchers.length ? (
                <div className="mt-4 space-y-3">
                  {summary.vouchers.map(voucher => (
                    <article key={voucher.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-primary/15 p-4">
                      <div>
                        <p className="font-bold text-primary">{voucher.title}</p>
                        <p className="mt-1 text-xs text-muted-foreground">
                          Kode: <strong className="text-foreground">{voucher.code}</strong> · Maks {formatRupiah(voucher.max_discount)} · Min. sewa {formatRupiah(voucher.min_subtotal)}
                        </p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          Berlaku hingga {new Date(voucher.expires_at).toLocaleDateString('id-ID')}
                        </p>
                      </div>
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-semibold ${
                          voucher.status === 'Tersedia'
                            ? 'bg-mint/50 text-primary'
                            : 'bg-background text-muted-foreground'
                        }`}
                      >
                        {voucher.status}
                      </span>
                    </article>
                  ))}
                </div>
              ) : (
                <p className="mt-3 text-sm text-muted-foreground">
                  Belum ada voucher. Selesaikan sewa di SERU untuk mengumpulkan poin dan stempel hadiah!
                </p>
              )}
            </section>

            <section className="rounded-2xl border border-primary/10 bg-white p-5 sm:p-6">
              <h2 className="text-lg font-bold">Riwayat Poin</h2>
              {summary.ledger.length ? (
                <div className="mt-3 divide-y divide-primary/10">
                  {summary.ledger.map(entry => (
                    <div key={entry.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                      <div>
                        <p className="font-medium">{entry.reason}</p>
                        <p className="text-xs text-muted-foreground">{new Date(entry.created_at).toLocaleDateString('id-ID')}</p>
                      </div>
                      <strong className={entry.points > 0 ? 'text-primary' : 'text-red-700'}>
                        {entry.points > 0 ? `+${entry.points}` : entry.points} poin
                      </strong>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="mt-3 text-sm text-muted-foreground">Belum ada riwayat poin.</p>
              )}
            </section>

            <div className="flex items-start gap-3 rounded-2xl bg-mint/20 p-4 text-xs leading-relaxed text-primary">
              <ShieldCheck size={18} className="mt-0.5 shrink-0" />
              <p>
                <strong>Kenapa tetap transaksi di SERU?</strong> Selain mendapat diskon tier otomatis, kartu stempel 20%, dan voucher poin, transaksi di SERU selalu dilindungi bukti foto kondisi barang, denda keterlambatan transparan, dan mediasi admin—hal yang tidak tersedia jika bertransaksi di luar aplikasi.
              </p>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
