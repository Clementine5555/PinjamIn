'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Camera, CheckCircle2, RefreshCw, ShieldAlert, ShieldCheck, Upload } from 'lucide-react';
import { useAuth } from '@/components/AuthProvider';
import { supabase } from '@/lib/supabase';

type Verification = {
  student_number: string;
  university: string;
  nik: string | null;
  faculty: string | null;
  ktm_path: string;
  ktp_path: string;
  face_path: string | null;
  status: string;
  reviewer_note: string | null;
};

const USU_FACULTIES = [
  'Fakultas Ilmu Komputer dan Teknologi Informasi (Fasilkom-TI)',
  'Fakultas Teknik',
  'Fakultas Kedokteran',
  'Fakultas Ekonomi dan Bisnis',
  'Fakultas Hukum',
  'Fakultas Ilmu Budaya',
  'Fakultas Ilmu Sosial dan Ilmu Politik',
  'Fakultas Matematika dan Ilmu Pengetahuan Alam',
  'Fakultas Pertanian',
  'Fakultas Kesehatan Masyarakat',
  'Fakultas Kedokteran Gigi',
  'Fakultas Farmasi',
  'Fakultas Psikologi',
  'Fakultas Keperawatan',
  'Fakultas Kehutanan',
  'Fakultas Vokasi',
  'Sekolah Pascasarjana',
];

const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_FILE_SIZE = 5 * 1024 * 1024;

function fileSuffix(file: File): string {
  return file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg';
}

export default function VerificationPage() {
  const { user, loading: authLoading } = useAuth();
  const [record, setRecord] = useState<Verification | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const [ktmPreview, setKtmPreview] = useState<string | null>(null);
  const [ktpPreview, setKtpPreview] = useState<string | null>(null);
  const [faceFile, setFaceFile] = useState<File | null>(null);
  const [facePreview, setFacePreview] = useState<string | null>(null);

  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const userId = user && !user.is_anonymous && user.app_metadata.seru_role !== 'admin' ? user.id : '';

  useEffect(() => {
    if (!userId) return;
    let active = true;
    void supabase
      .from('student_verifications')
      .select('student_number,university,nik,faculty,ktm_path,ktp_path,face_path,status,reviewer_note')
      .eq('user_id', userId)
      .maybeSingle()
      .then(({ data, error: loadError }) => {
        if (!active) return;
        if (loadError) setError('Status verifikasi gagal dimuat. Coba muat ulang halaman.');
        else setRecord(data);
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [userId]);

  useEffect(() => {
    return () => {
      streamRef.current?.getTracks().forEach(track => track.stop());
      if (ktmPreview) URL.revokeObjectURL(ktmPreview);
      if (ktpPreview) URL.revokeObjectURL(ktpPreview);
      if (facePreview) URL.revokeObjectURL(facePreview);
    };
  }, [ktmPreview, ktpPreview, facePreview]);

  function stopCamera() {
    streamRef.current?.getTracks().forEach(track => track.stop());
    streamRef.current = null;
    setCameraOpen(false);
  }

  async function startCamera() {
    setCameraError('');
    setError('');
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setCameraError('Browser atau perangkat ini tidak mendukung kamera langsung. Gunakan unggah foto wajah di bawah.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 720 }, height: { ideal: 720 } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraOpen(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play();
        }
      });
    } catch {
      setCameraError('Izin kamera ditolak atau kamera tidak ditemukan. Izinkan akses kamera atau unggah foto wajah lewat tombol alternatif di bawah.');
    }
  }

  function captureFacePhoto() {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;
    const canvas = document.createElement('canvas');
    const size = Math.min(video.videoWidth, video.videoHeight, 960);
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const sx = (video.videoWidth - size) / 2;
    const sy = (video.videoHeight - size) / 2;
    ctx.translate(size, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(video, sx, sy, size, size, 0, 0, size, size);

    canvas.toBlob(
      blob => {
        if (!blob) {
          setCameraError('Foto wajah gagal diambil. Coba lagi.');
          return;
        }
        const captured = new File([blob], `face-${Date.now()}.jpg`, { type: 'image/jpeg' });
        if (facePreview) URL.revokeObjectURL(facePreview);
        setFaceFile(captured);
        setFacePreview(URL.createObjectURL(captured));
        stopCamera();
      },
      'image/jpeg',
      0.9,
    );
  }

  function handleDocPreview(event: ChangeEvent<HTMLInputElement>, setter: (url: string | null) => void, currentUrl: string | null) {
    const file = event.target.files?.[0];
    if (currentUrl) URL.revokeObjectURL(currentUrl);
    if (file && ALLOWED_TYPES.includes(file.type)) {
      setter(URL.createObjectURL(file));
    } else {
      setter(null);
    }
  }

  function handleFallbackFaceChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!ALLOWED_TYPES.includes(file.type) || file.size > MAX_FILE_SIZE) {
      setError('Foto wajah harus JPG, PNG, atau WebP, maksimal 5 MB.');
      return;
    }
    if (facePreview) URL.revokeObjectURL(facePreview);
    setFaceFile(file);
    setFacePreview(URL.createObjectURL(file));
    setCameraError('');
    setError('');
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!userId || busy) return;
    const values = new FormData(event.currentTarget);
    const ktm = values.get('ktm');
    const ktp = values.get('ktp');
    const nik = String(values.get('nik') ?? '').replace(/\s+/g, '');
    const studentNumber = String(values.get('studentNumber') ?? '').trim();
    const faculty = String(values.get('faculty') ?? '').trim();
    const university = 'Universitas Sumatera Utara';

    if (!/^[0-9]{16}$/.test(nik)) {
      setError('NIK KTP harus terdiri dari tepat 16 digit angka.');
      return;
    }
    if (studentNumber.length < 4 || studentNumber.length > 30) {
      setError('NIM USU harus 4 sampai 30 karakter.');
      return;
    }
    if (!faculty) {
      setError('Pilih fakultas USU kamu.');
      return;
    }
    if (!(ktm instanceof File) || !(ktp instanceof File) || !ktm.size || !ktp.size) {
      setError('Foto KTM dan foto KTP wajib diunggah.');
      return;
    }
    if (!faceFile || !faceFile.size) {
      setError('Foto wajah langsung (selfie) wajib diambil sebelum mengirim pengajuan.');
      return;
    }
    for (const file of [ktm, ktp, faceFile]) {
      if (!ALLOWED_TYPES.includes(file.type) || file.size > MAX_FILE_SIZE) {
        setError('KTM, KTP, dan foto wajah harus berformat JPG, PNG, atau WebP, masing-masing maksimal 5 MB.');
        return;
      }
    }

    setBusy(true);
    setError('');
    setMessage('');

    const ktmPath = `${userId}/ktm-${crypto.randomUUID()}.${fileSuffix(ktm)}`;
    const ktpPath = `${userId}/ktp-${crypto.randomUUID()}.${fileSuffix(ktp)}`;
    const facePath = `${userId}/face-${crypto.randomUUID()}.${fileSuffix(faceFile)}`;

    try {
      const [first, second, third] = await Promise.all([
        supabase.storage.from('student-verifications').upload(ktmPath, ktm, { contentType: ktm.type }),
        supabase.storage.from('student-verifications').upload(ktpPath, ktp, { contentType: ktp.type }),
        supabase.storage.from('student-verifications').upload(facePath, faceFile, { contentType: faceFile.type }),
      ]);
      if (first.error) throw first.error;
      if (second.error) throw second.error;
      if (third.error) throw third.error;

      const result = await supabase.rpc('submit_student_verification', {
        p_student_number: studentNumber,
        p_university: university,
        p_ktm_path: ktmPath,
        p_ktp_path: ktpPath,
        p_face_path: facePath,
        p_nik: nik,
        p_faculty: faculty,
      });
      if (result.error) throw result.error;

      if (record) {
        const oldPaths = [record.ktm_path, record.ktp_path, record.face_path].filter((p): p is string => Boolean(p));
        if (oldPaths.length) void supabase.storage.from('student-verifications').remove(oldPaths);
      }

      setRecord({
        student_number: studentNumber,
        university,
        nik,
        faculty,
        ktm_path: ktmPath,
        ktp_path: ktpPath,
        face_path: facePath,
        status: 'Menunggu',
        reviewer_note: null,
      });
      setMessage('Data KTM, KTP, dan foto wajah berhasil dikirim. Admin SERU akan memvalidasi status mahasiswa aktif USU kamu.');
    } catch {
      void supabase.storage.from('student-verifications').remove([ktmPath, ktpPath, facePath]);
      setError('Pengajuan gagal disimpan. Pastikan semua data lengkap dan coba lagi.');
    } finally {
      setBusy(false);
    }
  }

  if (authLoading) return <div className="page-container" role="status">Memuat sesi...</div>;
  if (!userId) {
    return (
      <div className="page-container">
        <h1 className="text-2xl font-bold">Verifikasi Mahasiswa Aktif USU</h1>
        <p className="mt-2 text-sm text-muted-foreground">Masuk dengan akun pengguna terlebih dahulu untuk melengkapi data KTM, KTP, dan foto wajah.</p>
        <Link href="/login?next=%2Fverification" className="mt-4 inline-block font-semibold text-primary">Masuk dengan akun pengguna →</Link>
      </div>
    );
  }

  const isFullyVerified = record?.status === 'Disetujui' && Boolean(record.face_path);
  const needsFaceUpgrade = Boolean(record && record.status !== 'Ditolak' && !record.face_path);
  const canSubmit = !record || record.status === 'Ditolak' || needsFaceUpgrade;

  return (
    <div className="page-container">
      <div className="mx-auto max-w-2xl space-y-5">
        <div>
          <h1 className="text-2xl font-bold">Verifikasi Mahasiswa Aktif USU</h1>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            Demi keamanan bersama di SERU, setiap akun wajib melengkapi <strong>KTM, KTP, dan foto wajah langsung (selfie)</strong> untuk divalidasi oleh admin sebelum dapat <strong>meminjam</strong> maupun <strong>meminjamkan barang</strong>. Dokumen disimpan secara privat dan hanya dapat diakses oleh kamu dan admin SERU.
          </p>
        </div>

        {loading ? (
          <p role="status">Memuat status verifikasi...</p>
        ) : (
          <>
            {record && (
              <div className={`rounded-2xl border p-5 ${isFullyVerified ? 'border-primary/20 bg-mint/20' : record.status === 'Ditolak' ? 'border-red-200 bg-red-50/70' : 'border-primary/15 bg-white'}`}>
                <div className="flex items-start gap-3">
                  {isFullyVerified ? (
                    <ShieldCheck className="mt-0.5 shrink-0 text-primary" size={22} />
                  ) : (
                    <ShieldAlert className="mt-0.5 shrink-0 text-primary" size={22} />
                  )}
                  <div className="space-y-1">
                    <p className="font-bold">
                      Status: {isFullyVerified ? 'Terverifikasi (Mahasiswa Aktif USU)' : needsFaceUpgrade ? 'Perlu Lengkapi Foto Wajah' : record.status}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {record.university}
                      {record.faculty ? ` · ${record.faculty}` : ''} · NIM {record.student_number}
                      {record.nik ? ` · NIK ${record.nik.slice(0, 4)}••••••••${record.nik.slice(-4)}` : ''}
                    </p>
                    {isFullyVerified && (
                      <p className="pt-1 text-sm text-primary">
                        Akunmu sudah divalidasi admin. Kamu bisa langsung <Link href="/search" className="font-semibold underline">menyewa barang</Link> atau <Link href="/lend/new" className="font-semibold underline">menyewakan barang</Link>.
                      </p>
                    )}
                    {record.status === 'Menunggu' && !needsFaceUpgrade && (
                      <p className="pt-1 text-sm text-muted-foreground">
                        Dokumen KTM, KTP, dan foto wajahmu sedang dalam antrean validasi admin. Kamu akan mendapat notifikasi setelah disetujui.
                      </p>
                    )}
                    {needsFaceUpgrade && (
                      <p className="pt-1 text-sm text-amber-900">
                        Sistem keamanan SERU kini mewajibkan <strong>foto wajah langsung (selfie)</strong> serta data KTP/Fakultas. Lengkapi ulang formulir di bawah agar akunmu divalidasi kembali oleh admin.
                      </p>
                    )}
                    {record.reviewer_note && (
                      <p className="pt-1 text-sm font-medium">Catatan admin: {record.reviewer_note}</p>
                    )}
                  </div>
                </div>
              </div>
            )}

            {canSubmit && (
              <form onSubmit={event => void submit(event)} className="space-y-5 rounded-2xl border border-primary/10 bg-white p-5 sm:p-7">
                <h2 className="text-lg font-bold">Lengkapi Data Identitas &amp; Foto Wajah</h2>

                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="block text-sm font-semibold">
                    Universitas
                    <input
                      name="university"
                      readOnly
                      value="Universitas Sumatera Utara"
                      className="mt-2 w-full rounded-xl border border-primary/15 bg-background/70 p-3 text-sm text-muted-foreground"
                    />
                  </label>

                  <label className="block text-sm font-semibold">
                    Fakultas (USU)
                    <select
                      name="faculty"
                      required
                      defaultValue={record?.faculty ?? ''}
                      className="mt-2 w-full rounded-xl border border-primary/20 bg-white p-3 text-sm"
                    >
                      <option value="" disabled>Pilih fakultas USU</option>
                      {USU_FACULTIES.map(fac => (
                        <option key={fac} value={fac}>{fac}</option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="block text-sm font-semibold">
                    NIM (Nomor Induk Mahasiswa)
                    <input
                      name="studentNumber"
                      required
                      minLength={4}
                      maxLength={30}
                      placeholder="Contoh: 231401001"
                      defaultValue={record?.student_number ?? ''}
                      className="mt-2 w-full rounded-xl border border-primary/20 p-3 text-sm"
                    />
                  </label>

                  <label className="block text-sm font-semibold">
                    NIK (16 Digit KTP)
                    <input
                      name="nik"
                      required
                      inputMode="numeric"
                      pattern="[0-9]{16}"
                      minLength={16}
                      maxLength={16}
                      placeholder="16 digit angka sesuai KTP"
                      defaultValue={record?.nik ?? ''}
                      className="mt-2 w-full rounded-xl border border-primary/20 p-3 text-sm"
                    />
                  </label>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="rounded-xl border border-primary/15 p-4">
                    <label className="block text-sm font-semibold">
                      1. Foto KTM (Kartu Tanda Mahasiswa)
                      <input
                        name="ktm"
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        required
                        onChange={e => handleDocPreview(e, setKtmPreview, ktmPreview)}
                        className="mt-2 block w-full text-xs"
                      />
                    </label>
                    <p className="mt-1.5 text-xs text-muted-foreground">Pastikan foto, nama, dan NIM di KTM terbaca jelas.</p>
                    {ktmPreview && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={ktmPreview} alt="Pratinjau KTM" className="mt-3 h-32 w-full rounded-lg object-cover" />
                    )}
                  </div>

                  <div className="rounded-xl border border-primary/15 p-4">
                    <label className="block text-sm font-semibold">
                      2. Foto KTP
                      <input
                        name="ktp"
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        required
                        onChange={e => handleDocPreview(e, setKtpPreview, ktpPreview)}
                        className="mt-2 block w-full text-xs"
                      />
                    </label>
                    <p className="mt-1.5 text-xs text-muted-foreground">Pastikan NIK, nama, dan foto wajah di KTP terlihat jelas.</p>
                    {ktpPreview && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={ktpPreview} alt="Pratinjau KTP" className="mt-3 h-32 w-full rounded-lg object-cover" />
                    )}
                  </div>
                </div>

                <div className="rounded-2xl border border-primary/20 bg-mint/10 p-4 sm:p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold">3. Foto Wajah Langsung (Selfie Verifikasi)</p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Ambil foto wajahmu secara langsung dengan pencahayaan terang tanpa masker/kacamata gelap agar admin bisa mencocokkan wajah dengan KTM &amp; KTP.
                      </p>
                    </div>
                    {faceFile && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-mint/60 px-3 py-1 text-xs font-semibold text-primary">
                        <CheckCircle2 size={14} /> Siap dikirim
                      </span>
                    )}
                  </div>

                  {cameraOpen && (
                    <div className="mt-4 space-y-3">
                      <div className="relative mx-auto aspect-square w-full max-w-xs overflow-hidden rounded-2xl bg-black">
                        <video
                          ref={videoRef}
                          autoPlay
                          playsInline
                          muted
                          className="h-full w-full -scale-x-100 object-cover"
                        />
                        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                          <div className="h-52 w-40 rounded-full border-2 border-dashed border-mint/90" />
                        </div>
                      </div>
                      <div className="flex flex-wrap justify-center gap-2">
                        <button
                          type="button"
                          onClick={captureFacePhoto}
                          className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-white hover:bg-primary/90"
                        >
                          <Camera size={16} /> Ambil Foto Wajah
                        </button>
                        <button
                          type="button"
                          onClick={stopCamera}
                          className="rounded-full border border-primary/20 bg-white px-4 py-2.5 text-sm font-semibold text-muted-foreground"
                        >
                          Batal
                        </button>
                      </div>
                    </div>
                  )}

                  {!cameraOpen && facePreview && (
                    <div className="mt-4 flex flex-col items-center gap-3">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={facePreview}
                        alt="Pratinjau foto wajah"
                        className="size-48 rounded-2xl border-2 border-primary/20 object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => void startCamera()}
                        className="inline-flex items-center gap-1.5 rounded-full border border-primary/25 bg-white px-4 py-2 text-xs font-semibold text-primary hover:bg-mint/20"
                      >
                        <RefreshCw size={14} /> Foto Ulang dengan Kamera
                      </button>
                    </div>
                  )}

                  {!cameraOpen && !facePreview && (
                    <div className="mt-4 flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        onClick={() => void startCamera()}
                        className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-white hover:bg-primary/90"
                      >
                        <Camera size={17} /> Buka Kamera &amp; Foto Wajah
                      </button>
                      <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-primary/25 bg-white px-4 py-2.5 text-xs font-semibold text-primary hover:bg-mint/20">
                        <Upload size={14} />
                        Unggah Foto Selfie
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          capture="user"
                          onChange={handleFallbackFaceChange}
                          className="sr-only"
                        />
                      </label>
                    </div>
                  )}

                  {cameraError && (
                    <p role="alert" className="mt-3 rounded-xl bg-amber-50 p-3 text-xs text-amber-900">
                      {cameraError}
                    </p>
                  )}
                </div>

                <p className="text-xs text-muted-foreground">
                  Masing-masing file maksimal 5 MB (JPG/PNG/WebP). Jangan pernah mengirim KTM, KTP, atau foto wajah melalui chat.
                </p>

                <button
                  disabled={busy}
                  className="w-full rounded-full bg-primary px-4 py-3 font-semibold text-white hover:bg-primary/90 disabled:opacity-50"
                >
                  {busy ? 'Mengirim dokumen...' : 'Kirim Verifikasi untuk Divalidasi Admin'}
                </button>
              </form>
            )}
          </>
        )}

        {message && <p role="status" className="rounded-xl bg-mint/30 p-4 text-sm font-medium text-primary">{message}</p>}
        {error && <p role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-700">{error}</p>}
      </div>
    </div>
  );
}
