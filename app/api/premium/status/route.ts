import { ipaymuRequestHeaders, mapIpaymuStatus, paymentConfig } from '@/lib/payment-server';

export const runtime = 'nodejs';

export async function POST(request: Request) {
  const config = paymentConfig();
  if (!config) return Response.json({ error: 'Pembayaran saat ini tidak tersedia.' }, { status: 503 });
  const token = request.headers.get('authorization')?.match(/^Bearer (.+)$/i)?.[1];
  if (!token) return Response.json({ error: 'Masuk terlebih dahulu.' }, { status: 401 });
  const { data: identity, error: authError } = await config.auth.auth.getUser(token);
  if (authError || !identity.user || identity.user.is_anonymous) return Response.json({ error: 'Sesi tidak valid.' }, { status: 401 });
  if (identity.user.app_metadata.seru_role === 'admin') return Response.json({ error: 'Akun pengelola tidak dapat membeli Premium.' }, { status: 403 });

  const { data: payment, error: paymentError } = await config.admin
    .from('premium_payments')
    .select('id,order_id,amount,status,gateway_transaction_id')
    .eq('user_id', identity.user.id)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (paymentError) return Response.json({ error: 'Pembayaran gagal dimuat.' }, { status: 500 });
  if (!payment) return Response.json({ status: null });
  if (payment.status === 'Dikembalikan' || !payment.gateway_transaction_id) {
    return Response.json({ status: payment.status });
  }

  try {
    const jsonBody = JSON.stringify({ transactionId: payment.gateway_transaction_id });
    const response = await fetch(`${config.ipaymu.baseUrl}/transaction`, {
      method: 'POST',
      headers: ipaymuRequestHeaders('POST', jsonBody, config.ipaymu.va, config.ipaymu.apiKey),
      body: jsonBody,
      cache: 'no-store',
    });
    if (!response.ok) throw new Error('Gateway iPaymu tidak dapat memeriksa transaksi.');

    const result = (await response.json()) as {
      Status?: number;
      Data?: {
        ReferenceId?: string;
        Amount?: number | string;
        Status?: number | string;
        StatusDesc?: string;
      };
    };

    const tx = result.Data;
    if (!tx) return Response.json({ status: payment.status });
    if (tx.ReferenceId && tx.ReferenceId !== payment.order_id) {
      throw new Error('Data pembayaran tidak cocok.');
    }
    const amount = Number(tx.Amount);
    if (Number.isFinite(amount) && amount > 0 && (amount !== 20000 || amount !== payment.amount)) {
      throw new Error('Nominal pembayaran tidak cocok.');
    }

    const nextStatus = mapIpaymuStatus(null, tx.Status, tx.StatusDesc);
    if (
      nextStatus &&
      nextStatus !== payment.status &&
      payment.status !== 'Dikembalikan' &&
      (payment.status !== 'Dibayar' || nextStatus === 'Dikembalikan') &&
      (!['Kedaluwarsa', 'Gagal'].includes(payment.status) || ['Dibayar', 'Dikembalikan'].includes(nextStatus))
    ) {
      const { error: updateError } = await config.admin
        .from('premium_payments')
        .update({
          status: nextStatus,
          paid_at: nextStatus === 'Dibayar' ? new Date().toISOString() : undefined,
          updated_at: new Date().toISOString(),
        })
        .eq('id', payment.id)
        .eq('status', payment.status);
      if (updateError) throw updateError;
    }

    const { data: latest, error: latestError } = await config.admin
      .from('premium_payments')
      .select('status')
      .eq('id', payment.id)
      .single();
    if (latestError) throw latestError;
    return Response.json({ status: latest.status });
  } catch {
    return Response.json({ error: 'Status iPaymu belum dapat diperiksa. Coba lagi sebentar.' }, { status: 502 });
  }
}
