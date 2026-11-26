'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ArrowLeftRight, ChevronRight, Crown, Gift, Heart, PackagePlus, ShieldAlert, ShieldCheck, UserRound } from 'lucide-react';
import { useAuth } from '@/components/AuthProvider';
import { supabase } from '@/lib/supabase';
import UserAvatar from '@/components/UserAvatar';

type VerificationStatus = { status: string; face_path: string | null } | null;

export default function Profile() {
  const { user, loading, error } = useAuth();
  const [verification, setVerification] = useState<VerificationStatus | undefined>(undefined);

  const permanent = Boolean(user && !user.is_anonymous);
  const isAdmin = user?.app_metadata.seru_role === 'admin';
  const userId = permanent && !isAdmin ? user?.id ?? '' : '';

  useEffect(() => {
    if (!userId) return;
    let active = true;
    void supabase
      .from('student_verifications')
      .select('status,face_path')
      .eq('user_id', userId)
      .maybeSingle()
      .then(({ data }) => {
        if (active) setVerification(data ?? null);
      });
    return () => {
      active = false;
    };
  }, [userId]);

  if (loading) return <div className="page-container" role="status">Memuat profil...</div>;
  if (error) return <div className="page-container" role="alert">{error}</div>;

  const isFullyVerified = verification?.status === 'Disetujui' && Boolean(verification.face_path);
  const verificationBadge =
    verification === undefined
      ? null
      : isFullyVerified
        ? { label: 'Mahasiswa Aktif USU Terverifikasi', style: 'bg-primary text-white' }
        : verification?.status === 'Menunggu' && verification.face_path
          ? { label: 'Verifikasi menunggu validasi admin', style: 'bg-amber-100 text-amber-900' }
          : verification?.status === 'Ditolak'
            ? { label: 'Verifikasi ditolak — ajukan ulang', style: 'bg-red-100 text-red-800' }
            : { label: 'Belum verifikasi KTM, KTP & wajah', style: 'bg-amber-100 text-amber-900' };

  return (
    <div className="page-container">
      <div className="mx-auto max-w-2xl">
        <h1 className="mb-6 text-2xl font-bold">Profil</h1>
        <section className="rounded-2xl border border-primary/10 bg-white p-6 text-center sm:p-8">
          {permanent && user ? (
            <>
              <div className="mx-auto mb-4 w-fit"><UserAvatar user={user} className="size-24 text-2xl" /></div>
              <h2 className="break-words text-xl font-bold">{String(user.user_metadata.full_name || 'Pengguna SERU')}</h2>
              <p className="mt-2 break-all text-sm text-muted-foreground">{user.email}</p>
              <div className="mt-3 flex flex-wrap justify-center gap-2">
                <span className="inline-block rounded-full bg-mint/40 px-3 py-1 text-xs text-primary">
                  {user.email_confirmed_at ? 'Email terverifikasi' : 'Email belum terverifikasi'}
                </span>
                {!isAdmin && verificationBadge && (
                  <span className={`inline-block rounded-full px-3 py-1 text-xs font-semibold ${verificationBadge.style}`}>
                    {verificationBadge.label}
                  </span>
                )}
              </div>
              <p className="mt-4 text-xs text-muted-foreground">Edit profil dan pengaturan akun tersedia lewat foto profil di kanan atas.</p>
            </>
          ) : (
            <>
              <div className="mx-auto mb-4 flex size-18 items-center justify-center rounded-full bg-mint/50 text-primary"><UserRound size={32} /></div>
              <h2 className="text-xl font-bold">Pengguna tamu</h2>
              <p className="mt-4 text-sm leading-relaxed text-muted-foreground">{user ? 'Daftarkan sesi tamu ini agar riwayat sewa dapat diakses dari perangkat lain.' : 'Masuk atau daftar untuk menyewa barang dan menyimpan riwayat transaksi.'}</p>
              <div className="mt-6 flex flex-wrap justify-center gap-3">
                <Link href="/login" className="rounded-full bg-primary px-6 py-3 font-semibold text-white">Masuk</Link>
                <Link href="/register" className="rounded-full border border-primary px-6 py-3 font-semibold text-primary">Daftar</Link>
              </div>
            </>
          )}
        </section>

        {permanent && !isAdmin && verification !== undefined && !isFullyVerified && (
          <div className="mt-4 flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
            <ShieldAlert className="mt-0.5 shrink-0 text-amber-700" size={20} />
            <div className="flex-1">
              <p className="font-semibold">Lengkapi Verifikasi Mahasiswa Aktif USU</p>
              <p className="mt-1 text-xs leading-relaxed text-amber-900">
                Kamu perlu mengisi data KTM, KTP, dan mengambil foto wajah langsung lalu menunggu validasi admin sebelum bisa meminjam atau menyewakan barang.
              </p>
              <Link href="/verification" className="mt-2 inline-block text-xs font-bold text-primary underline">
                Buka halaman verifikasi →
              </Link>
            </div>
          </div>
        )}

        {isAdmin ? (
          <Link href="/admin" className="mt-6 flex items-center gap-3 rounded-2xl bg-white p-5">
            <UserRound className="text-primary" />
            <span className="flex-1 font-semibold">Panel pengelola</span>
            <ChevronRight size={18} />
          </Link>
        ) : (
          <>
            <h2 className="mt-6 mb-2 text-sm font-semibold text-muted-foreground">Sebagai penyewa</h2>
            <Link href="/transactions" className="flex items-center gap-3 rounded-2xl bg-white p-5">
              <ArrowLeftRight className="text-primary" />
              <span className="flex-1 font-semibold">Pesanan saya</span>
              <ChevronRight size={18} />
            </Link>
            {permanent && (
              <>
                <Link href="/loyalty" className="mt-3 flex items-center gap-3 rounded-2xl border border-primary/15 bg-mint/20 p-5">
                  <Gift className="text-primary" />
                  <span className="flex-1 font-semibold text-primary">SERU Rewards, Poin &amp; Voucher Diskon</span>
                  <ChevronRight size={18} className="text-primary" />
                </Link>
                <Link href="/favorites" className="mt-3 flex items-center gap-3 rounded-2xl bg-white p-5">
                  <Heart className="text-primary" />
                  <span className="flex-1 font-semibold">Favorit saya</span>
                  <ChevronRight size={18} />
                </Link>
                <Link href="/verification" className="mt-3 flex items-center gap-3 rounded-2xl bg-white p-5">
                  <ShieldCheck className="text-primary" />
                  <span className="flex-1 font-semibold">Verifikasi mahasiswa (KTM, KTP &amp; Wajah)</span>
                  <ChevronRight size={18} />
                </Link>
                <h2 className="mt-6 mb-2 text-sm font-semibold text-muted-foreground">Sebagai pemilik</h2>
                <Link href="/premium" className="mb-3 flex items-center gap-3 rounded-2xl bg-white p-5">
                  <Crown className="text-primary" />
                  <span className="flex-1 font-semibold">SERU Premium</span>
                  <ChevronRight size={18} />
                </Link>
                <Link href="/lend/items" className="flex items-center gap-3 rounded-2xl bg-white p-5">
                  <PackagePlus className="text-primary" />
                  <span className="flex-1 font-semibold">Barang saya</span>
                  <ChevronRight size={18} />
                </Link>
                <Link href="/lend/requests" className="mt-3 flex items-center gap-3 rounded-2xl bg-white p-5">
                  <ArrowLeftRight className="text-primary" />
                  <span className="flex-1 font-semibold">Permintaan masuk</span>
                  <ChevronRight size={18} />
                </Link>
              </>
            )}
          </>
        )}
        <p className="mt-5 text-sm text-muted-foreground">
          {isAdmin
            ? 'Akun ini khusus untuk mengelola laporan, ulasan, dan validasi verifikasi mahasiswa USU.'
            : permanent
              ? 'Riwayat sewa mengikuti akunmu. Verifikasi email bukan verifikasi identitas mahasiswa aktif USU.'
              : 'Riwayat tamu tetap bisa dilihat selama sesi browser masih tersimpan.'}
        </p>
      </div>
    </div>
  );
}
