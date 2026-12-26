import { formatDateIST, formatINR, formatTimeIST } from './ist';

export function buildBookingConfirmationEmailHtml(params: {
  pnr: string;
  passengerLead: string;
  fromCity: string;
  toCity: string;
  departureAt: Date;
  operatorName: string;
  seats: string[];
  totalAmount: number;
  gstPercent: number;
}): string {
  return `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 16px; overflow: hidden;">
      <div style="background: linear-gradient(90deg,#6d28d9,#ec4899,#f97316); padding: 24px; color: #ffffff;">
        <h1 style="margin: 0; font-size: 22px;">YatraBus India — Ticket Confirmed!</h1>
        <p style="margin: 6px 0 0; font-size: 13px; opacity: 0.92;">PNR: <strong>${params.pnr}</strong></p>
      </div>
      <div style="padding: 24px; color: #0f172a;">
        <p>Namaste <strong>${params.passengerLead}</strong>,</p>
        <p>Your bus journey is confirmed. Your PDF e-ticket with QR code is attached to this email.</p>
        <table style="width: 100%; border-collapse: collapse; margin: 16px 0; background: #f8fafc; border-radius: 12px;">
          <tr><td style="padding: 10px 14px; color: #64748b;">Route</td><td style="padding: 10px 14px; font-weight: bold;">${params.fromCity} → ${params.toCity}</td></tr>
          <tr><td style="padding: 10px 14px; color: #64748b;">Departure (IST)</td><td style="padding: 10px 14px; font-weight: bold;">${formatDateIST(params.departureAt)} at ${formatTimeIST(params.departureAt)}</td></tr>
          <tr><td style="padding: 10px 14px; color: #64748b;">Operator</td><td style="padding: 10px 14px; font-weight: bold;">${params.operatorName}</td></tr>
          <tr><td style="padding: 10px 14px; color: #64748b;">Seats</td><td style="padding: 10px 14px; font-weight: bold;">${params.seats.join(', ')}</td></tr>
          <tr><td style="padding: 10px 14px; color: #64748b;">Total Paid (incl. ${params.gstPercent}% GST)</td><td style="padding: 10px 14px; font-weight: bold; color: #6d28d9;">${formatINR(params.totalAmount, true)}</td></tr>
        </table>
        <p style="font-size: 12px; color: #64748b;">Please arrive at your boarding point 15 minutes early with a valid photo ID.</p>
      </div>
    </div>
  `;
}

export function buildLatePaymentRefundEmailHtml(params: {
  pnr: string;
  amountRupees: number;
  refundId: string;
}): string {
  return `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #fed7aa; border-radius: 16px; overflow: hidden;">
      <div style="background: #ea580c; padding: 22px; color: #ffffff;">
        <h1 style="margin: 0; font-size: 20px;">Automatic Refund Initiated</h1>
        <p style="margin: 6px 0 0; font-size: 13px;">Booking PNR: <strong>${params.pnr}</strong></p>
      </div>
      <div style="padding: 24px; color: #0f172a;">
        <p>Your payment arrived after your 5-minute seat hold expired, and one or more seats were already booked by another passenger.</p>
        <p>To prevent double-booking, we did <strong>not</strong> confirm those seats and automatically initiated a <strong>100% refund of ${formatINR(params.amountRupees, true)}</strong>.</p>
        <p style="background: #fff7ed; padding: 12px; border-radius: 10px; font-size: 13px;">Refund Reference: <strong>${params.refundId}</strong></p>
        <p style="font-size: 12px; color: #64748b;">You can search and book another seat or bus anytime on YatraBus India.</p>
      </div>
    </div>
  `;
}
