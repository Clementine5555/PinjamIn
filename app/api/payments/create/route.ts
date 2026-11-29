import { randomUUID } from 'node:crypto';
import {
  ipaymuRequestHeaders,
  isAllowedIpaymuRedirect,
  paymentConfig,
  paymentConfigDiagnostic,
} from '@/lib/payment-server';

export const runtime = 'nodejs';

export async function POST(request: Request) {
  const config = paymentConfig();
  if (!config) {
    const missing = paymentConfigDiagnostic();
    return Response.json(
      { error: missing.length ? `Konfigurasi pembayaran belum lengkap: ${missing.join(', ')}` : 'Pembayaran saat ini tidak tersedia.' },
      { status: 503 },
    );
  }
  const token = request.headers.get('authorization')?.match(/^Bearer (.+)$/i)?.[1];
  if (!token) return Response.json({ error: 'Masuk terlebih dahulu.' }, { status: 401 });
  const { data: identity, error: authError } = await config.auth.auth.getUser(token);
  if (authError || !identity.user || identity.user.is_anonymous) return Response.json({ error: 'Sesi tidak valid.' }, { status: 401 });
  if (identity.user.app_metadata.seru_role === 'admin') return Response.json({ error: 'Akun pengelola tidak dapat membuat pembayaran sewa.' }, { status: 403 });

  let rentalId: number;
  try {
    const body = (await request.json()) as { rentalId?: unknown };
    rentalId = typeof body.rentalId === 'number' ? body.rentalId : NaN;
  } catch {
    return Response.json({ error: 'Data pembayaran tidak valid.' }, { status: 400 });
  }
  if (!Number.isSafeInteger(rentalId) || rentalId <= 0) return Response.json({ error: 'Transaksi tidak valid.' }, { status: 400 });

  const { data: rental, error: rentalError } = await config.admin
    .from('rentals')
    .select('id,item_id,renter_id,status,total_price,days')
    .eq('id', rentalId)
    .maybeSingle();
  if (rentalError) return Response.json({ error: 'Transaksi gagal dimuat.' }, { status: 500 });
  if (!rental || rental.renter_id !== identity.user.id) return Response.json({ error: 'Transaksi tidak ditemukan.' }, { status: 404 });
  if (rental.status !== 'Disetujui') return Response.json({ error: 'Pembayaran hanya tersedia setelah pemilik menyetujui sewa.' }, { status: 409 });

  const { data: item } = await config.admin.from('items').select('title').eq('id', rental.item_id).maybeSingle();

  const { data: cancellation, error: cancellationError } = await config.admin
    .from('rental_cancellations')
    .select('status')
    .eq('rental_id', rentalId)
    .maybeSingle();
  if (cancellationError) return Response.json({ error: 'Status pembatalan gagal diperiksa.' }, { status: 500 });
  if (cancellation && ['Menunggu', 'Diproses', 'Perlu manual'].includes(cancellation.status)) {
    return Response.json({ error: 'Pembatalan sedang ditinjau. Pembayaran ditunda.' }, { status: 409 });
  }

  const { data: previous, error: previousError } = await config.admin
    .from('rental_payments')
    .select('id,order_id,amount,status,redirect_url,created_at')
    .eq('rental_id', rentalId)
    .maybeSingle();
  if (previousError) return Response.json({ error: 'Pembayaran gagal diperiksa.' }, { status: 500 });
  if (previous?.status === 'Dibayar') return Response.json({ error: 'Pembayaran sudah tercatat.' }, { status: 409 });
  if (previous?.redirect_url && previous.status === 'Menunggu') return Response.json({ redirect_url: previous.redirect_url });
  if (previous && previous.status !== 'Mempersiapkan') return Response.json({ error: 'Pembayaran sebelumnya perlu ditinjau pengelola.' }, { status: 409 });
  if (previous && Date.now() - new Date(previous.created_at).getTime() < 120000) {
    return Response.json({ error: 'Pembayaran sedang dipersiapkan. Coba lagi sebentar.' }, { status: 409 });
  }

  const orderId = previous?.order_id ?? `seru-${rentalId}-${randomUUID().replace(/-/g, '').slice(0, 16)}`;
  const amount = previous?.amount ?? rental.total_price;
  if (!previous) {
    const { error: insertError } = await config.admin
      .from('rental_payments')
      .insert({ rental_id: rentalId, order_id: orderId, amount });
    if (insertError) return Response.json({ error: 'Pembayaran sedang dipersiapkan atau gagal dibuat. Coba lagi.' }, { status: 409 });
  }

  try {
    const returnUrl = new URL(`/transactions/${rentalId}/payment`, config.site).toString();
    const notifyUrl = new URL('/api/payments/notification', config.site).toString();
    const buyerName = String(identity.user.user_metadata.full_name || 'Pengguna SERU').slice(0, 60);
    const buyerEmail = identity.user.email || 'user@seru.local';

    const payload = {
      product: [`Sewa ${item?.title ?? `Barang #${rental.item_id}`} (${rental.days} hari)`],
      qty: ['1'],
      price: [String(amount)],
      description: [`Transaksi sewa SERU #${rentalId}`],
      returnUrl,
      notifyUrl,
      cancelUrl: returnUrl,
      referenceId: orderId,
      buyerName,
      buyerEmail,
      feeDirection: 'MERCHANT',
      expired: 24,
    };

    const jsonBody = JSON.stringify(payload);
    const response = await fetch(`${config.ipaymu.baseUrl}/payment`, {
      method: 'POST',
      headers: ipaymuRequestHeaders('POST', jsonBody, config.ipaymu.va, config.ipaymu.apiKey),
      body: jsonBody,
      cache: 'no-store',
    });

    const result = (await response.json()) as {
      Status?: number;
      Message?: string;
      Data?: { SessionID?: string; Url?: string };
    };
    const redirectUrl = result.Data?.Url;
    const sessionId = result.Data?.SessionID ?? null;

    if (!response.ok || result.Status !== 200 || !redirectUrl || !isAllowedIpaymuRedirect(redirectUrl)) {
      throw new Error(result.Message || 'Gateway iPaymu tidak menerima permintaan.');
    }

    const { error: saveError } = await config.admin
      .from('rental_payments')
      .update({
        redirect_url: redirectUrl,
        session_id: sessionId,
        status: 'Menunggu',
        updated_at: new Date().toISOString(),
      })
      .eq('order_id', orderId)
      .eq('status', 'Mempersiapkan');
    if (saveError) throw saveError;

    return Response.json({ redirect_url: redirectUrl });
  } catch {
    return Response.json({ error: 'Pembayaran iPaymu belum dapat dibuat. Coba lagi nanti.' }, { status: 502 });
  }
}
