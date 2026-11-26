import {
  mapIpaymuStatus,
  paymentConfig,
  verifyIpaymuCallbackSignature,
} from '@/lib/payment-server';

export const runtime = 'nodejs';

async function parsePayload(request: Request): Promise<Record<string, unknown> | null> {
  const raw = await request.text();
  if (raw.length > 32000) return null;
  const contentType = request.headers.get('content-type') ?? '';
  if (contentType.includes('application/x-www-form-urlencoded')) {
    const params = new URLSearchParams(raw);
    const obj: Record<string, unknown> = {};
    for (const [k, v] of params.entries()) obj[k] = v;
    return obj;
  }
  try {
    const parsed = JSON.parse(raw) as unknown;
    return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    const params = new URLSearchParams(raw);
    if (!Array.from(params.keys()).length) return null;
    const obj: Record<string, unknown> = {};
    for (const [k, v] of params.entries()) obj[k] = v;
    return obj;
  }
}

export async function POST(request: Request) {
  const config = paymentConfig();
  if (!config) return new Response(null, { status: 503 });

  const payload = await parsePayload(request);
  if (!payload) return new Response(null, { status: 400 });

  const signatureHeader =
    request.headers.get('x-signature') ??
    (typeof payload.signature === 'string' ? payload.signature : null);

  if (!verifyIpaymuCallbackSignature(payload, signatureHeader, config.ipaymu.va)) {
    return new Response(null, { status: 400 });
  }

  const referenceId = typeof payload.reference_id === 'string' ? payload.reference_id.trim() : '';
  const trxId = payload.trx_id !== undefined && payload.trx_id !== null ? String(payload.trx_id) : null;
  if (!referenceId) return new Response(null, { status: 400 });

  const { data: rentalPayment, error: lookupError } = await config.admin
    .from('rental_payments')
    .select('id,amount,status,gateway_transaction_id')
    .eq('order_id', referenceId)
    .maybeSingle();
  if (lookupError) return new Response(null, { status: 500 });

  const { data: premiumPayment, error: premiumError } = rentalPayment
    ? { data: null, error: null }
    : await config.admin
        .from('premium_payments')
        .select('id,amount,status,gateway_transaction_id')
        .eq('order_id', referenceId)
        .maybeSingle();
  if (premiumError) return new Response(null, { status: 500 });

  const payment = rentalPayment ?? premiumPayment;
  if (!payment) return new Response(null, { status: 404 });
  const table = rentalPayment ? 'rental_payments' : 'premium_payments';

  const reportedAmount = Number(payload.sub_total ?? payload.amount ?? payload.total);
  if (Number.isFinite(reportedAmount) && reportedAmount > 0 && Math.round(reportedAmount) !== payment.amount) {
    return new Response(null, { status: 400 });
  }

  const nextStatus = mapIpaymuStatus(
    payload.status_code as number | string | undefined,
    payload.transaction_status_code as number | string | undefined,
    typeof payload.status === 'string' ? payload.status : null,
  );

  if (!nextStatus) return new Response(null, { status: 200 });

  const canTransition =
    nextStatus !== payment.status &&
    payment.status !== 'Dikembalikan' &&
    (payment.status !== 'Dibayar' || nextStatus === 'Dikembalikan') &&
    (!['Kedaluwarsa', 'Gagal'].includes(payment.status) || ['Dibayar', 'Dikembalikan'].includes(nextStatus));

  if (!canTransition) {
    if (trxId && !payment.gateway_transaction_id) {
      await config.admin
        .from(table)
        .update({ gateway_transaction_id: trxId, updated_at: new Date().toISOString() })
        .eq('id', payment.id);
    }
    return new Response(null, { status: 200 });
  }

  const { error: updateError } = await config.admin
    .from(table)
    .update({
      status: nextStatus,
      gateway_transaction_id: trxId ?? payment.gateway_transaction_id,
      paid_at: nextStatus === 'Dibayar' ? new Date().toISOString() : undefined,
      updated_at: new Date().toISOString(),
    })
    .eq('id', payment.id)
    .eq('status', payment.status);
  if (updateError) return new Response(null, { status: 500 });

  return new Response(null, { status: 200 });
}
