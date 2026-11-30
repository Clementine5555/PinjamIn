import { createClient } from '@supabase/supabase-js';

export const runtime = 'nodejs';

type ChatMessage = {
  role: 'user' | 'model';
  text: string;
};

const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX = 20;
const rateLimiter = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = rateLimiter.get(ip);
  if (!entry || now > entry.resetAt) {
    rateLimiter.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return true;
  }
  if (entry.count >= RATE_LIMIT_MAX) return false;
  entry.count += 1;
  return true;
}

async function fetchCatalogSummary(): Promise<string> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return '';
  try {
    const client = createClient(url, anonKey, { auth: { persistSession: false } });
    const { data } = await client
      .from('items')
      .select('id,title,category,price_per_day,location,is_available,is_rented')
      .eq('is_available', true)
      .order('created_at', { ascending: false })
      .limit(15);
    if (!data?.length) return '';
    const lines = data.map(item =>
      `- ${item.title} (${item.category}) | Rp${Number(item.price_per_day).toLocaleString('id-ID')}/hari | Lokasi: ${item.location} | Status: ${item.is_rented ? 'Sedang disewa' : 'Tersedia'} | Link: /items/${item.id}`
    );
    return `\n\nDaftar sebagian barang aktif di katalog SERU saat ini:\n${lines.join('\n')}`;
  } catch {
    return '';
  }
}

function buildSystemInstruction(catalogSummary: string): string {
  return `Kamu adalah Asisten AI resmi SERU (platform sewa & pinjam barang antar mahasiswa aktif Universitas Sumatera Utara / USU).
Jawab selalu dalam Bahasa Indonesia yang ramah, ringkas, jelas, dan membantu.

Informasi penting tentang SERU:
1. Keamanan & Verifikasi Mahasiswa Aktif USU:
   - Setiap pengguna baru wajib melengkapi data verifikasi di halaman /verification: NIM, Fakultas USU, NIK KTP (16 digit), unggah foto KTM, unggah foto KTP, dan ambil foto wajah langsung (selfie).
   - Data dan dokumen disimpan secara privat dan divalidasi oleh admin SERU untuk memastikan pengguna benar-benar mahasiswa aktif USU.
   - Pengguna BELUM bisa meminjam (checkout sewa) maupun meminjamkan (menambah barang ke katalog) sebelum verifikasi KTM, KTP, dan foto wajah disetujui admin.
   - Peringatan keamanan: Jangan pernah meminta atau menerima foto KTM, KTP, NIK, atau kata sandi di dalam chat. Arahkan pengguna ke halaman /verification.
2. Cara Menyewa Barang:
   - Buka halaman /search atau beranda untuk memilih barang.
   - Pastikan akun sudah masuk dan status verifikasi mahasiswa USU disetujui.
   - Pilih tanggal mulai dan durasi sewa di halaman checkout (akun standar maksimal 3 hari, SERU Premium maksimal 7 hari).
   - Tunggu persetujuan pemilik, lakukan pembayaran, unggah bukti kondisi saat serah terima & pengembalian di halaman /transactions.
3. Cara Menyewakan Barang:
   - Pastikan verifikasi mahasiswa USU sudah disetujui admin.
   - Buka menu "Barang saya" -> "Tambah barang" (/lend/new), isi nama, deskripsi, kategori, harga per hari, lokasi serah terima di USU Medan, dan foto barang.
   - Kelola permintaan sewa masuk di /lend/requests.
4. SERU Rewards (Loyalty Program), Denda & SERU Premium:
   - SERU Rewards (/loyalty): setiap sewa selesai di SERU memberi SERU Poin (penyewa +100 poin + bonus nominal, pemilik +75 poin) yang bisa ditukar menjadi Voucher Diskon 10%, 15%, hingga 25% di checkout!
   - Kartu Stempel: setiap 3x sewa selesai otomatis mendapat Voucher Diskon 20% (maks Rp25.000).
   - Tier otomatis: Bronze (0-2 sewa), Silver (3-5 sewa: diskon otomatis 5% tiap sewa), Gold (6+ sewa: diskon otomatis 10% tiap sewa).
   - Keterlambatan pengembalian dikenakan denda 15% dari tarif harian per hari keterlambatan.
   - SERU Premium (Rp20.000/bulan di /premium): durasi sewa hingga 7 hari, komisi platform pemilik lebih rendah (5% vs standar 10%), fitur Boost listing 7 hari, dan antrean prioritas barang yang sedang disewa.
5. Komunitas Chat, Pembatalan & Bantuan:
   - Komunitas Chat SERU (/community): ruang diskusi real-time mahasiswa USU (#Umum, #Cari-Barang, #Tips-Review). Semua akun boleh ikut chat; akun yang belum verifikasi tampil dengan label (guest). Nomor HP dan tautan WhatsApp/Telegram diblokir otomatis demi keamanan transaksi. Pemilik bisa langsung membagikan kartu barang SERU di chat.
   - Pembatalan hanya dapat diajukan sebelum serah terima barang. Detail kebijakan ada di /refund-policy, /terms, dan /faq.
   - Kontak resmi Admin SERU: WhatsApp/HP 0821-7340-9334 dan email seru.officialy@gmail.com.

Aturan menjawab:
- Jawab singkat dan terstruktur (gunakan poin jika perlu).
- Jika pertanyaan di luar topik SERU/kampus, tetap jawab singkat dengan sopan lalu arahkan kembali ke bantuan seputar SERU.
- Jangan mengarang harga atau ketersediaan barang yang tidak ada di daftar.${catalogSummary}`;
}

function fallbackReply(userText: string): string {
  const lower = userText.toLowerCase();
  if (lower.includes('verif') || lower.includes('ktm') || lower.includes('ktp') || lower.includes('wajah') || lower.includes('selfie')) {
    return 'Untuk meminjam atau menyewakan barang di SERU, kamu wajib menyelesaikan verifikasi mahasiswa aktif USU di halaman /verification. Lengkapi NIM, Fakultas, NIK KTP (16 digit), foto KTM, foto KTP, dan foto wajah langsung (selfie), lalu tunggu validasi admin.';
  }
  if (lower.includes('sewa') || lower.includes('pinjam')) {
    return 'Cara menyewa barang di SERU: 1) Pastikan akunmu sudah terverifikasi (KTM, KTP & foto wajah disetujui admin). 2) Cari barang di /search. 3) Klik checkout, pilih tanggal & durasi (maks 3 hari, atau 7 hari untuk Premium). 4) Tunggu persetujuan pemilik dan ikuti proses serah terima di /transactions.';
  }
  if (lower.includes('sewakan') || lower.includes('tambah barang') || lower.includes('pemilik')) {
    return 'Untuk menyewakan barang, pastikan verifikasi mahasiswa USU kamu sudah disetujui admin. Lalu buka menu "Barang saya" -> "Tambah barang" (/lend/new) untuk mengunggah detail dan foto barangmu.';
  }
  if (lower.includes('denda') || lower.includes('premium') || lower.includes('biaya')) {
    return 'Denda keterlambatan adalah 15% dari tarif harian per hari terlambat. Kamu juga bisa berlangganan SERU Premium (Rp20.000/bulan di /premium) untuk sewa hingga 7 hari, komisi pemilik 5% (standar 10%), boost listing 7 hari, dan antrean prioritas.';
  }
  return 'Halo! Aku Asisten SERU. Aku bisa bantu soal verifikasi mahasiswa USU (KTM, KTP & foto wajah), cara meminjam/menyewakan barang, SERU Premium, serta aturan denda & pembatalan. (Catatan: GEMINI_API_KEY belum dipasang di server, jadi saat ini berjalan dalam mode bantuan cepat.)';
}

async function callGemini(
  apiKey: string,
  model: string,
  systemInstruction: string,
  messages: ChatMessage[],
): Promise<{ ok: true; text: string; model: string } | { ok: false; status: number; detail: string }> {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      system_instruction: { parts: [{ text: systemInstruction }] },
      contents: messages.map(msg => ({
        role: msg.role,
        parts: [{ text: msg.text }],
      })),
      generationConfig: {
        temperature: 0.6,
        maxOutputTokens: 600,
      },
    }),
    cache: 'no-store',
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    return { ok: false, status: response.status, detail };
  }

  const data = (await response.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
    }>;
  };
  const text = data.candidates?.[0]?.content?.parts
    ?.map(part => part.text ?? '')
    .join('')
    .trim();

  if (!text) {
    return { ok: false, status: 502, detail: 'Empty model response' };
  }
  return { ok: true, text, model };
}

export async function POST(request: Request) {
  const forwarded = request.headers.get('x-forwarded-for');
  const ip = forwarded?.split(',')[0]?.trim() || 'local';
  if (!checkRateLimit(ip)) {
    return Response.json(
      { error: 'Terlalu banyak pesan dalam 1 menit. Tunggu sebentar lalu coba lagi.' },
      { status: 429 },
    );
  }

  let rawMessages: unknown;
  try {
    const body = (await request.json()) as { messages?: unknown };
    rawMessages = body.messages;
  } catch {
    return Response.json({ error: 'Format permintaan tidak valid.' }, { status: 400 });
  }

  if (!Array.isArray(rawMessages) || rawMessages.length === 0) {
    return Response.json({ error: 'Pesan tidak boleh kosong.' }, { status: 400 });
  }

  const messages: ChatMessage[] = rawMessages
    .slice(-12)
    .filter((item): item is ChatMessage =>
      typeof item === 'object' &&
      item !== null &&
      ((item as ChatMessage).role === 'user' || (item as ChatMessage).role === 'model') &&
      typeof (item as ChatMessage).text === 'string' &&
      (item as ChatMessage).text.trim().length > 0,
    )
    .map(item => ({
      role: item.role,
      text: item.text.trim().slice(0, 1000),
    }));

  if (messages.length === 0 || messages[messages.length - 1].role !== 'user') {
    return Response.json({ error: 'Pesan pengguna tidak valid.' }, { status: 400 });
  }

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return Response.json({
      reply: fallbackReply(messages[messages.length - 1].text),
      mode: 'fallback',
    });
  }

  const catalogSummary = await fetchCatalogSummary();
  const systemInstruction = buildSystemInstruction(catalogSummary);
  const primaryModel = process.env.GEMINI_MODEL?.trim() || 'gemini-2.5-flash';
  const candidateModels = Array.from(new Set([primaryModel, 'gemini-2.5-flash-lite', 'gemini-2.0-flash']));

  for (const model of candidateModels) {
    try {
      const result = await callGemini(apiKey, model, systemInstruction, messages);
      if (result.ok) {
        return Response.json({ reply: result.text, mode: 'gemini', model: result.model });
      }
      if (result.status !== 404 && result.status !== 429) {
        break;
      }
    } catch {
      break;
    }
  }

  return Response.json(
    {
      reply: fallbackReply(messages[messages.length - 1].text),
      mode: 'fallback',
      warning: 'Layanan Google AI Studio sedang sibuk, menampilkan jawaban cepat.',
    },
    { status: 200 },
  );
}
