ALTER TABLE public.reservation_settlements
  ADD COLUMN IF NOT EXISTS extra_sales_items jsonb
  CHECK (jsonb_typeof(extra_sales_items) = 'array');
