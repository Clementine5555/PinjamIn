import { randomUUID } from 'node:crypto';
import {
  ipaymuRequestHeaders,
  isAllowedIpaymuRedirect,
  paymentConfig,
} from '@/lib/payment-server';

export const runtime = 'nodejs';

export async function POST(request: Request) {
  const config = paymentConfig();
  if (!config) return Response.json({ error: 'Pembayaran saat ini tidak tersedia.' }, { status: 503 });
  const token = request.headers.get('authorization')?.match(/^Bearer (.+)$/i)?.[1];
  if (!token) return Response.json({ error: 'Masuk terlebih dahulu.' }, { status: 401 });
  const { data: identity, error: authError } = await config.auth.auth.getUser(token);
  if (authError || !identity.user || identity.user.is_anonymous) return Response.json({ error: 'Sesi tidak valid.' }, { status: 401 });
  if (identity.user.app_metadata.seru_role === 'admin') return Response.json({ error: 'Akun pengelola tidak dapat membeli Premium.' }, { status: 403 });

  const { data: pending, error: pendingError } = await config.admin
    .from('premium_payments')
    .select('id,status,redirect_url,created_at')
    .eq('user_id', identity.user.id)
    .in('status', ['Mempersiapkan', 'Menunggu'])
    .maybeSingle();
  if (pendingError) return Response.json({ error: 'Status pembayaran gagal diperiksa.' }, { status: 500 });
  if (pending?.status === 'Menunggu' && pending.redirect_url) return Response.json({ redirect_url: pending.redirect_url });
  if (pending && Date.now() - new Date(pending.created_at).getTime() < 120000) {
    return Response.json({ error: 'Pembayaran sedang disiapkan. Coba lagi sebentar.' }, { status: 409 });
  }
  if (pending) {
    const { data: closed, error: staleError } = await config.admin
      .from('premium_payments')
      .update({ status: 'Gagal', updated_at: new Date().toISOString() })
      .eq('id', pending.id)
      .eq('status', pending.status)
      .select('id');
    if (staleError || !closed?.length) return Response.json({ error: 'Status pembayaran berubah. Muat ulang halaman lalu coba lagi.' }, { status: 409 });
  }

  const orderId = `seru-premium-${randomUUID().replace(/-/g, '')}`;
  const { data: payment, error: insertError } = await config.admin
    .from('premium_payments')
    .insert({ user_id: identity.user.id, order_id: orderId, amount: 20000 })
    .select('id')
    .single();
  if (insertError || !payment) return Response.json({ error: 'Pembayaran sedang diproses atau gagal dibuat. Coba lagi.' }, { status: 409 });

  try {
    const returnUrl = new URL('/premium', config.site).toString();
    const notifyUrl = new URL('/api/payments/notification', config.site).toString();
    const buyerName = String(identity.user.user_metadata.full_name || 'Pengguna SERU').slice(0, 60);
    const buyerEmail = identity.user.email || 'user@seru.local';

    const payload = {
      product: ['SERU Premium 1 Bulan'],
      qty: ['1'],
      price: ['20000'],
      description: ['Keanggotaan SERU Premium selama 1 bulan'],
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
      .from('premium_payments')
      .update({
        redirect_url: redirectUrl,
        session_id: sessionId,
        status: 'Menunggu',
        updated_at: new Date().toISOString(),
      })
      .eq('id', payment.id)
      .eq('status', 'Mempersiapkan');
    if (saveError) throw saveError;

    return Response.json({ redirect_url: redirectUrl });
  } catch {
    await config.admin
      .from('premium_payments')
      .update({ status: 'Gagal', updated_at: new Date().toISOString() })
      .eq('id', payment.id)
      .eq('status', 'Mempersiapkan');
    return Response.json({ error: 'Pembayaran iPaymu belum dapat dibuat. Coba lagi nanti.' }, { status: 502 });
  }
}
