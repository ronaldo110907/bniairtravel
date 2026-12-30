-- NULL means a legacy invoice. An empty array explicitly clears prior extras.
ALTER TABLE public.reservation_invoices
  ADD COLUMN IF NOT EXISTS extra_charges jsonb
  CHECK (jsonb_typeof(extra_charges) = 'array');
