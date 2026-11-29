import { ipaymuRequestHeaders, mapIpaymuStatus, paymentConfig, paymentConfigDiagnostic } from '@/lib/payment-server';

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

  let rentalId: number;
  try {
    const body = (await request.json()) as { rentalId?: unknown };
    rentalId = typeof body.rentalId === 'number' ? body.rentalId : NaN;
  } catch {
    return Response.json({ error: 'Transaksi tidak valid.' }, { status: 400 });
  }
  if (!Number.isSafeInteger(rentalId) || rentalId <= 0) return Response.json({ error: 'Transaksi tidak valid.' }, { status: 400 });

  const { data: rental, error: rentalError } = await config.admin
    .from('rentals')
    .select('renter_id,total_price')
    .eq('id', rentalId)
    .maybeSingle();
  if (rentalError) return Response.json({ error: 'Transaksi gagal dimuat.' }, { status: 500 });
  if (!rental || rental.renter_id !== identity.user.id) return Response.json({ error: 'Transaksi tidak ditemukan.' }, { status: 404 });

  const { data: payment, error: paymentError } = await config.admin
    .from('rental_payments')
    .select('id,order_id,amount,status,gateway_transaction_id')
    .eq('rental_id', rentalId)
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
        TransactionId?: number | string;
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
    if (Number.isFinite(amount) && amount > 0 && amount !== payment.amount) {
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
        .from('rental_payments')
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
      .from('rental_payments')
      .select('status')
      .eq('id', payment.id)
      .single();
    if (latestError) throw latestError;
    return Response.json({ status: latest.status });
  } catch {
    return Response.json({ error: 'Status iPaymu belum dapat diperiksa. Coba lagi sebentar.' }, { status: 502 });
  }
}
