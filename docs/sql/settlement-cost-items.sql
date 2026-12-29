-- NULL keeps the original airfare-based guide calculation and legacy other_cost.
ALTER TABLE public.reservation_settlements
  ADD COLUMN IF NOT EXISTS guide_fee bigint CHECK (guide_fee >= 0),
  ADD COLUMN IF NOT EXISTS other_cost_items jsonb CHECK (jsonb_typeof(other_cost_items) = 'array');
