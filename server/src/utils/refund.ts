export interface RefundRuleTier {
  minHoursBefore: number;
  percent: number;
}

export const DEFAULT_REFUND_RULES: RefundRuleTier[] = [
  { minHoursBefore: 24, percent: 90 },
  { minHoursBefore: 12, percent: 75 },
  { minHoursBefore: 6, percent: 50 },
  { minHoursBefore: 0, percent: 0 },
];

export function calculateCancellationRefund(
  departureAt: Date,
  totalPaidRupees: number,
  rulesJson: unknown,
  now: Date = new Date()
) {
  const rules: RefundRuleTier[] = Array.isArray(rulesJson) && rulesJson.length > 0
    ? (rulesJson as RefundRuleTier[])
    : DEFAULT_REFUND_RULES;

  const sorted = [...rules].sort((a, b) => b.minHoursBefore - a.minHoursBefore);
  const hoursBefore = (departureAt.getTime() - now.getTime()) / (1000 * 60 * 60);

  let refundPercent = 0;
  if (hoursBefore > 0) {
    const matched = sorted.find((r) => hoursBefore >= r.minHoursBefore);
    refundPercent = matched ? matched.percent : 0;
  }

  const refundAmountRupees =
    Math.round(((totalPaidRupees * refundPercent) / 100) * 100) / 100;
  const refundAmountPaise = Math.round(refundAmountRupees * 100);
  const cancellationFeeRupees =
    Math.round((totalPaidRupees - refundAmountRupees) * 100) / 100;

  return {
    hoursBeforeDeparture: Math.max(0, Math.round(hoursBefore * 10) / 10),
    refundPercent,
    refundAmountRupees,
    refundAmountPaise,
    cancellationFeeRupees,
    rules: sorted,
  };
}
