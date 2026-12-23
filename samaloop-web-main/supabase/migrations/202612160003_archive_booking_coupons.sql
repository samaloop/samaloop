alter table public.booking_coupons
  add column deleted_at timestamptz,
  add constraint booking_coupons_deleted_inactive
    check (deleted_at is null or not active);
