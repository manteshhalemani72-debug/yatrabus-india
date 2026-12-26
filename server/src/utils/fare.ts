import { AcType } from '@prisma/client';

export interface FareBreakdown {
  baseSubtotal: number;
  gstPercent: number;
  gstAmount: number;
  totalAmount: number;
  amountPaise: number;
}

/** Server-side fare + configurable GST calculation (never trust client totals) */
export function calculateFareBreakdown(
  seatFares: number[],
  acType: AcType,
  acGstPercent: number,
  nonAcGstPercent: number
): FareBreakdown {
  const baseSubtotal =
    Math.round(seatFares.reduce((sum, f) => sum + f, 0) * 100) / 100;
  const gstPercent = acType === AcType.AC ? acGstPercent : nonAcGstPercent;
  const gstAmount = Math.round(((baseSubtotal * gstPercent) / 100) * 100) / 100;
  const totalAmount = Math.round((baseSubtotal + gstAmount) * 100) / 100;
  const amountPaise = Math.round(totalAmount * 100);

  return { baseSubtotal, gstPercent, gstAmount, totalAmount, amountPaise };
}
