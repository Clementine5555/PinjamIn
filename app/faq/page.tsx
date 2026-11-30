import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'FAQ — Pertanyaan Umum | SERU',
  description: 'Jawaban atas pertanyaan yang sering diajukan seputar SERU, verifikasi mahasiswa USU, pembayaran, denda, SERU Rewards, dan komunitas.',
};

const FAQ_ITEMS: { q: string; a: string }[] = [
  {
    q: 'Apa itu SERU?',
    a: 'SERU adalah platform sewa dan pinjam barang antar mahasiswa aktif Universitas Sumatera Utara (USU)—mulai dari alat lab, kamera, buku, hingga perlengkapan kegiatan kampus—yang dilengkapi verifikasi identitas, bukti kondisi barang, dan sistem poin reward.',
  },
  {
    q: 'Kenapa saya harus verifikasi KTM, KTP, dan foto wajah sebelum menyewa atau menyewakan?',
    a: 'Untuk memastikan seluruh penyewa dan pemilik adalah mahasiswa aktif USU yang terpercaya. Dokumen KTM, KTP, dan foto wajah langsung (selfie) disimpan secara privat dan divalidasi langsung oleh Admin SERU. Tanpa validasi admin, fitur meminjam dan meminjamkan barang belum bisa digunakan.',
  },
  {
    q: 'Apakah saya harus membayar uang deposit untuk menyewa barang?',
    a: 'Tidak. SERU tidak meminta uang deposit untuk pesanan sewa. Penyewa hanya membayar total sewa (harga per hari × durasi) dikurangi diskon tier atau voucher jika ada.',
  },
  {
    q: 'Berapa lama maksimal durasi sewa barang?',
    a: 'Akun Standar dapat menyewa maksimal 3 hari per transaksi, sedangkan anggota SERU Premium (Rp20.000/bulan) dapat menyewa hingga 7 hari, mendapat komisi pemilik lebih ringan (5% vs standar 10%), boost listing 7 hari, dan antrean prioritas.',
  },
  {
    q: 'Bagaimana cara kerja SERU Rewards (Poin, Kartu Stempel, dan Tier)?',
    a: 'Setiap sewa yang selesai di SERU otomatis memberi SERU Poin (penyewa +100 poin + bonus nominal, pemilik +75 poin) yang bisa ditukar jadi Voucher Diskon 10%, 15%, hingga 25% di halaman SERU Rewards. Setiap 3x sewa selesai juga membuka Voucher Diskon 20% otomatis, dan tier Silver (3–5 sewa) serta Gold (6+ sewa) langsung mendapat diskon otomatis 5% dan 10% di checkout.',
  },
  {
    q: 'Bagaimana sistem pembayaran dan pembagian hasil pemilik?',
    a: 'Pembayaran sewa dilakukan melalui halaman pembayaran resmi SERU (iPaymu) setelah pemilik menyetujui pesanan. Komisi platform (10% untuk Standar, 5% untuk Premium) dipotong dari bagian pemilik, bukan ditambahkan ke tagihan penyewa.',
  },
  {
    q: 'Bagaimana aturan keterlambatan, kerusakan, atau barang hilang?',
    a: 'Keterlambatan pengembalian dicatat dengan denda 15% dari tarif harian per hari keterlambatan. Untuk barang rusak atau tidak sesuai, gunakan fitur Bukti Kondisi dan Laporan Masalah agar Admin dapat memediasi. Jika barang hilang, penyewa bertanggung jawab atas penggantian sesuai harga pasar wajar yang disepakati bersama pemilik melalui jalur laporan SERU.',
  },
  {
    q: 'Apakah saya boleh membagikan nomor HP atau mengajak transaksi di WhatsApp lewat Komunitas SERU?',
    a: 'Tidak. Demi keamanan bersama, nomor HP dan tautan WhatsApp/Telegram diblokir otomatis di Komunitas SERU maupun chat pesanan. Pemilik bisa langsung memakai tombol Bagikan Barang di Komunitas agar transaksi tetap aman, tercatat, dan mendapat SERU Poin.',
  },
  {
    q: 'Bagaimana cara membatalkan pesanan dan mengajukan refund?',
    a: 'Pesanan yang belum disetujui pemilik bisa dibatalkan langsung dari halaman Pesanan. Setelah disetujui tetapi sebelum serah terima, pembatalan dapat diajukan dan akan ditinjau Admin untuk proses pengembalian dana penuh. Setelah serah terima dimulai, pembatalan otomatis tidak tersedia—lihat detail lengkap di Kebijakan Pengembalian.',
  },
  {
    q: 'Bagaimana cara menghubungi Admin SERU jika butuh bantuan?',
    a: 'Kamu bisa menghubungi Admin SERU melalui WhatsApp/Telepon di 0821-7340-9334 atau email seru.officialy@gmail.com dengan menyertakan nomor pesanan atau kendala yang dialami.',
  },
];

export default function FaqPage() {
  return (
    <div className="page-container">
      <article className="mx-auto max-w-3xl space-y-6 rounded-2xl bg-white p-6 text-sm leading-7 sm:p-10">
        <div>
          <h1 className="text-2xl font-bold text-foreground sm:text-3xl">FAQ — Pertanyaan yang Sering Diajukan</h1>
          <p className="mt-2 text-muted-foreground">
            Panduan singkat penggunaan platform SERU. Baca juga{' '}
            <Link href="/terms" className="font-semibold text-primary underline">Syarat dan Ketentuan</Link>{' '}
            serta{' '}
            <Link href="/refund-policy" className="font-semibold text-primary underline">Kebijakan Pengembalian</Link>.
          </p>
        </div>

        <div className="divide-y divide-primary/10">
          {FAQ_ITEMS.map(item => (
            <details key={item.q} className="group py-4" open={item.q === FAQ_ITEMS[0].q}>
              <summary className="cursor-pointer list-none font-bold text-foreground transition-colors hover:text-primary">
                <span className="flex items-center justify-between gap-4">
                  {item.q}
                  <span className="shrink-0 text-lg text-primary transition-transform group-open:rotate-45">+</span>
                </span>
              </summary>
              <p className="mt-2.5 text-muted-foreground">{item.a}</p>
            </details>
          ))}
        </div>

        <div className="rounded-2xl bg-mint/25 p-5 text-sm">
          <p className="font-bold text-primary">Masih ada pertanyaan lain?</p>
          <p className="mt-1 text-muted-foreground">
            Hubungi Admin SERU via WhatsApp/Telepon di{' '}
            <a href="https://wa.me/6282173409334" target="_blank" rel="noopener noreferrer" className="font-semibold text-primary underline">
              0821-7340-9334
            </a>{' '}
            atau email{' '}
            <a href="mailto:seru.officialy@gmail.com" className="font-semibold text-primary underline">
              seru.officialy@gmail.com
            </a>
            , atau gunakan tombol <strong>Tanya AI</strong> di pojok kanan bawah.
          </p>
        </div>
      </article>
    </div>
  );
}
