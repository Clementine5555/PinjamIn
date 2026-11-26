import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

export type IpaymuEnv = 'production' | 'sandbox';

export function paymentConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const va = (process.env.IPAYMU_VA ?? process.env.IPAYMU_SANDBOX_VA ?? '').trim();
  const apiKey = (process.env.IPAYMU_API_KEY ?? process.env.IPAYMU_SANDBOX_API_KEY ?? '').trim();
  const siteUrl = (process.env.SERU_SITE_URL ?? '').trim();
  const enabled =
    process.env.NEXT_PUBLIC_PAYMENT_ENABLED === 'true' ||
    process.env.NEXT_PUBLIC_PAYMENT_SANDBOX_ENABLED === 'true';

  if (!enabled || !url || !anonKey || !serviceKey || !va || !apiKey || !siteUrl) return null;

  let site: URL;
  try {
    site = new URL(siteUrl);
  } catch {
    return null;
  }
  if (site.protocol !== 'https:' && site.hostname !== 'localhost') return null;

  const env: IpaymuEnv = process.env.IPAYMU_ENV === 'production' ? 'production' : 'sandbox';
  const baseUrl = env === 'production' ? 'https://my.ipaymu.com/api/v2' : 'https://sandbox.ipaymu.com/api/v2';

  return {
    auth: createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } }),
    admin: createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } }),
    ipaymu: { env, va, apiKey, baseUrl },
    site,
  };
}

export function isAllowedIpaymuRedirect(urlString: string): boolean {
  try {
    const parsed = new URL(urlString);
    return (
      parsed.protocol === 'https:' &&
      (parsed.hostname === 'my.ipaymu.com' ||
        parsed.hostname === 'sandbox.ipaymu.com' ||
        parsed.hostname.endsWith('.ipaymu.com'))
    );
  } catch {
    return false;
  }
}

function ipaymuTimestamp(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    String(date.getFullYear()) +
    pad(date.getMonth() + 1) +
    pad(date.getDate()) +
    pad(date.getHours()) +
    pad(date.getMinutes()) +
    pad(date.getSeconds())
  );
}

export function ipaymuRequestHeaders(method: 'POST' | 'GET', jsonBody: string, va: string, apiKey: string) {
  const bodyHash = createHash('sha256').update(jsonBody).digest('hex').toLowerCase();
  const stringToSign = `${method.toUpperCase()}:${va}:${bodyHash}:${apiKey}`;
  const signature = createHmac('sha256', apiKey).update(stringToSign).digest('hex');
  return {
    Accept: 'application/json',
    'Content-Type': 'application/json',
    va,
    signature,
    timestamp: ipaymuTimestamp(),
  };
}

function normalizeCallbackValue(key: string, value: unknown): unknown {
  if (['trx_id', 'status_code', 'transaction_status_code', 'paid_off'].includes(key)) {
    const num = Number(value);
    return Number.isFinite(num) ? Math.trunc(num) : value;
  }
  if (key === 'is_escrow') {
    if (typeof value === 'boolean') return value;
    if (value === 'true' || value === '1' || value === 1) return true;
    return false;
  }
  if (key === 'additional_info') {
    return Array.isArray(value) ? value : [];
  }
  return value;
}

export function verifyIpaymuCallbackSignature(
  payload: Record<string, unknown>,
  signatureHeader: string | null,
  va: string,
): boolean {
  if (!signatureHeader) return false;
  const actual = signatureHeader.trim().toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(actual)) return false;

  const sorted: Record<string, unknown> = {};
  for (const key of Object.keys(payload).sort()) {
    if (key === 'signature') continue;
    sorted[key] = normalizeCallbackValue(key, payload[key]);
  }
  const serialized = JSON.stringify(sorted).replace(/\//g, '\\/');
  const expected = createHmac('sha256', va).update(serialized).digest('hex').toLowerCase();

  if (actual.length !== expected.length) return false;
  return timingSafeEqual(Buffer.from(actual), Buffer.from(expected));
}

export function mapIpaymuStatus(
  statusCode?: number | string | null,
  txStatusCode?: number | string | null,
  statusText?: string | null,
): 'Dibayar' | 'Menunggu' | 'Kedaluwarsa' | 'Gagal' | 'Dikembalikan' | null {
  const code = statusCode !== undefined && statusCode !== null ? Number(statusCode) : NaN;
  const txCode = txStatusCode !== undefined && txStatusCode !== null ? Number(txStatusCode) : NaN;
  const text = (statusText ?? '').toLowerCase();

  if (txCode === 3 || code === 3 || text === 'refund' || text === 'refunded') return 'Dikembalikan';
  if (txCode === 1 || txCode === 6 || code === 1 || text === 'berhasil' || text === 'success') return 'Dibayar';
  if (txCode === -2 || code === -2 || text === 'expired') return 'Kedaluwarsa';
  if (txCode === 2 || txCode === 5 || code === 2 || code === 5 || text === 'cancelled' || text === 'failed') return 'Gagal';
  if (txCode === 0 || code === 0 || text === 'pending') return 'Menunggu';
  return null;
}
