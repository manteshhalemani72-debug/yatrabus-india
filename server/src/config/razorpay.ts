import Razorpay from 'razorpay';
import { env } from './env';

export function isRazorpayConfigured(): boolean {
  return Boolean(
    env.RAZORPAY_KEY_ID &&
      env.RAZORPAY_KEY_ID.startsWith('rzp_test_') &&
      env.RAZORPAY_KEY_SECRET &&
      env.RAZORPAY_KEY_SECRET.length >= 8
  );
}

let razorpayInstance: Razorpay | null = null;

export function getRazorpayClient(): Razorpay | null {
  if (!isRazorpayConfigured()) return null;
  if (!razorpayInstance) {
    razorpayInstance = new Razorpay({
      key_id: env.RAZORPAY_KEY_ID,
      key_secret: env.RAZORPAY_KEY_SECRET,
    });
  }
  return razorpayInstance;
}

/** Signing secret used for HMAC verification (falls back to QR_SECRET only in dev simulator mode) */
export function getPaymentSigningSecret(): string {
  return isRazorpayConfigured() ? env.RAZORPAY_KEY_SECRET : env.QR_SECRET;
}

export function getWebhookSigningSecret(): string {
  return env.RAZORPAY_WEBHOOK_SECRET || env.QR_SECRET;
}
