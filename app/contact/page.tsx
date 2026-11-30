import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowUpRight, Mail, MapPin, MessageCircle, Phone } from 'lucide-react';

export const metadata: Metadata = {
  title: 'Kontak Admin | SERU',
  description: 'Hubungi Admin SERU melalui WhatsApp, email, media sosial resmi, atau alamat kantor di Medan.',
};

export default function ContactPage() {
  return (
    <div className="page-container">
      <div className="mx-auto max-w-3xl space-y-6">
        <header className="rounded-3xl bg-primary p-6 text-white sm:p-8">
          <p className="text-xs font-bold uppercase tracking-wider text-mint">Contact Person SERU</p>
          <h1 className="mt-2 text-2xl font-extrabold sm:text-3xl">Hubungi Admin SERU</h1>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-white/80">
            Butuh bantuan terkait verifikasi mahasiswa USU, pesanan sewa, pembayaran, pembatalan, atau laporan transaksi? Hubungi kami melalui kontak resmi di bawah ini.
          </p>
        </header>

        <section className="grid gap-4 sm:grid-cols-2">
          <article className="flex flex-col justify-between rounded-2xl border border-primary/10 bg-white p-5 sm:p-6">
            <div>
              <span className="flex size-11 items-center justify-center rounded-2xl bg-mint/45 text-primary">
                <Phone size={22} aria-hidden="true" />
              </span>
              <h2 className="mt-4 text-base font-bold">WhatsApp &amp; Telepon Admin</h2>
              <p className="mt-1 text-lg font-extrabold text-primary">0821-7340-9334</p>
              <p className="mt-1 text-xs text-muted-foreground">Respon cepat untuk bantuan verifikasi, kendala pembayaran, dan mediasi transaksi.</p>
            </div>
            <div className="mt-5 flex flex-wrap gap-2">
              <a
                href="https://wa.me/6282173409334"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-xs font-semibold text-white hover:bg-primary/90"
              >
                <MessageCircle size={14} aria-hidden="true" /> Chat WhatsApp
              </a>
              <a
                href="tel:+6282173409334"
                className="inline-flex items-center gap-1.5 rounded-full border border-primary/20 px-4 py-2 text-xs font-semibold text-primary hover:bg-mint/20"
              >
                Telepon
              </a>
            </div>
          </article>

          <article className="flex flex-col justify-between rounded-2xl border border-primary/10 bg-white p-5 sm:p-6">
            <div>
              <span className="flex size-11 items-center justify-center rounded-2xl bg-mint/45 text-primary">
                <Mail size={22} aria-hidden="true" />
              </span>
              <h2 className="mt-4 text-base font-bold">Email Resmi</h2>
              <p className="mt-1 break-all text-base font-bold text-primary">seru.officialy@gmail.com</p>
              <p className="mt-1 text-xs text-muted-foreground">Untuk laporan resmi, kerja sama kampus, atau pertanyaan terkait kebijakan SERU.</p>
            </div>
            <div className="mt-5">
              <a
                href="mailto:seru.officialy@gmail.com"
                className="inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-xs font-semibold text-white hover:bg-primary/90"
              >
                Kirim Email <ArrowUpRight size={14} aria-hidden="true" />
              </a>
            </div>
          </article>
        </section>

        <section className="rounded-2xl border border-primary/10 bg-white p-5 sm:p-6">
          <div className="flex items-start gap-3">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-mint/45 text-primary">
              <MapPin size={22} aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-base font-bold">Alamat Kantor</h2>
              <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                Gg. Darmo, Jl. Pelajar, Binjai, Medan Denai, Medan, Sumatera Utara
              </p>
              <a
                href="https://www.google.com/maps/search/?api=1&query=Gg.+Darmo,+Jl.+Pelajar,+Binjai,+Medan+Denai,+Medan,+Sumatera+Utara"
                target="_blank"
                rel="noopener noreferrer"
                className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-primary underline"
              >
                Buka di Google Maps <ArrowUpRight size={13} aria-hidden="true" />
              </a>
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-primary/10 bg-white p-5 sm:p-6">
          <h2 className="text-base font-bold">Media Sosial Resmi</h2>
          <p className="mt-1 text-xs text-muted-foreground">Ikuti pembaruan, promo, dan informasi seputar SERU di akun resmi kami:</p>
          <div className="mt-4 flex flex-wrap gap-3">
            <a
              href="https://www.instagram.com/seru.ofc?lqvp=MTR2eWF6amNvc2ozZg=="
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-full border border-primary/20 px-4 py-2 text-sm font-semibold text-primary hover:bg-mint/25"
            >
              Instagram (@seru.ofc) <ArrowUpRight size={15} aria-hidden="true" />
            </a>
            <a
              href="https://www.tiktok.com/@sewabarangusu"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-full border border-primary/20 px-4 py-2 text-sm font-semibold text-primary hover:bg-mint/25"
            >
              TikTok (@sewabarangusu) <ArrowUpRight size={15} aria-hidden="true" />
            </a>
            <a
              href="https://x.com/Seru_ofc"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-full border border-primary/20 px-4 py-2 text-sm font-semibold text-primary hover:bg-mint/25"
            >
              X (@Seru_ofc) <ArrowUpRight size={15} aria-hidden="true" />
            </a>
          </div>
        </section>

        <section className="rounded-2xl bg-mint/20 p-5 text-xs leading-relaxed text-primary">
          <p className="font-bold">Pusat Informasi</p>
          <p className="mt-1">
            Sebelum menghubungi admin, kamu juga bisa membaca{' '}
            <Link href="/faq" className="font-semibold underline">FAQ</Link>,{' '}
            <Link href="/terms" className="font-semibold underline">Syarat &amp; Ketentuan</Link>, atau{' '}
            <Link href="/refund-policy" className="font-semibold underline">Kebijakan Pengembalian</Link>.
          </p>
        </section>
      </div>
    </div>
  );
}
