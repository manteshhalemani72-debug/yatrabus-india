import crypto from 'crypto';
import { env } from '../config/env';

const PNR_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** Generates a readable Indian bus PNR, e.g., YB261226A7K9 */
export function generatePnr(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: '2-digit',
    year: '2-digit',
  }).formatToParts(now);

  const dd = parts.find((p) => p.type === 'day')?.value ?? '01';
  const mm = parts.find((p) => p.type === 'month')?.value ?? '01';
  const yy = parts.find((p) => p.type === 'year')?.value ?? '26';

  const bytes = crypto.randomBytes(4);
  let suffix = '';
  for (let i = 0; i < 4; i++) {
    suffix += PNR_ALPHABET[bytes[i] % PNR_ALPHABET.length];
  }

  return `YB${yy}${mm}${dd}${suffix}`;
}

/** Creates an HMAC-SHA256 signature for QR payloads so tickets cannot be forged */
export function signQrPayload(pnr: string, bookingId: string, scheduleId: string): string {
  const data = `${pnr}|${bookingId}|${scheduleId}`;
  const sig = crypto.createHmac('sha256', env.QR_SECRET).update(data).digest('hex').slice(0, 24);
  return JSON.stringify({ pnr, bid: bookingId, sid: scheduleId, sig });
}

export function verifyQrPayload(raw: string): { valid: boolean; pnr?: string; bookingId?: string; scheduleId?: string } {
  try {
    const parsed = JSON.parse(raw) as { pnr?: string; bid?: string; sid?: string; sig?: string };
    if (!parsed.pnr || !parsed.bid || !parsed.sid || !parsed.sig) {
      return { valid: false };
    }
    const expected = crypto
      .createHmac('sha256', env.QR_SECRET)
      .update(`${parsed.pnr}|${parsed.bid}|${parsed.sid}`)
      .digest('hex')
      .slice(0, 24);

    const a = Buffer.from(parsed.sig, 'utf8');
    const b = Buffer.from(expected, 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return { valid: false };
    }
    return { valid: true, pnr: parsed.pnr, bookingId: parsed.bid, scheduleId: parsed.sid };
  } catch {
    return { valid: false };
  }
}
