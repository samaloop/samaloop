export const couponScopes = {
  all: "Semua coach",
  campaign_participants: "Coach dengan tag Campaign Participant",
  non_participants: "Coach tanpa tag Campaign Participant",
} as const;

export type CoachScope = keyof typeof couponScopes;

export type Campaign = {
  id: string;
  name: string;
  max_uses_per_coach: number;
};

export type Coach = {
  id: string;
  name: string;
  status: string | null;
};

export type Coupon = {
  id: string;
  code: string;
  discount_percent: number;
  starts_at: string;
  ends_at: string;
  coach_id: string | null;
  coach_scope: CoachScope;
  campaign_id: string | null;
  max_uses: number | null;
  max_uses_per_account: number;
  active: boolean;
};

export type CouponSettings = {
  coupons: Coupon[];
  campaigns: Campaign[];
  coaches: Coach[];
  pageCount: number;
};
