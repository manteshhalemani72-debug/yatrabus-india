export interface CouponDef {
  code: string;
  description: string;
  type: 'FLAT' | 'PERCENT';
  value: number;
  minSubtotal: number;
  maxDiscount: number;
}

export const PROMO_COUPONS: CouponDef[] = [
  {
    code: 'YATRA100',
    description: 'Flat ₹100 off on bookings of ₹500+',
    type: 'FLAT',
    value: 100,
    minSubtotal: 500,
    maxDiscount: 100,
  },
  {
    code: 'FIRST10',
    description: '10% off up to ₹250 on any bus',
    type: 'PERCENT',
    value: 10,
    minSubtotal: 200,
    maxDiscount: 250,
  },
  {
    code: 'FESTIVE15',
    description: '15% off up to ₹400 on bookings of ₹1,000+',
    type: 'PERCENT',
    value: 15,
    minSubtotal: 1000,
    maxDiscount: 400,
  },
];

export function evaluateCoupon(
  rawCode: string,
  baseSubtotal: number
): { valid: true; coupon: CouponDef; discountRupees: number } | { valid: false; message: string } {
  const code = rawCode.trim().toUpperCase();
  const coupon = PROMO_COUPONS.find((c) => c.code === code);
  if (!coupon) {
    return { valid: false, message: `Invalid promo code "${code}". Try YATRA100, FIRST10, or FESTIVE15.` };
  }
  if (baseSubtotal < coupon.minSubtotal) {
    return {
      valid: false,
      message: `${coupon.code} requires a minimum base fare of ₹${coupon.minSubtotal}.`,
    };
  }

  const rawDiscount =
    coupon.type === 'FLAT' ? coupon.value : (baseSubtotal * coupon.value) / 100;
  const discountRupees =
    Math.round(Math.min(rawDiscount, coupon.maxDiscount, baseSubtotal - 50) * 100) / 100;

  return {
    valid: true,
    coupon,
    discountRupees: Math.max(0, discountRupees),
  };
}
