-- Apply before deploying the multiple-departure poster UI/API.
-- NULL preserves existing departure_id links; [] explicitly means no linked dates.
ALTER TABLE public.partner_posters
  ADD COLUMN IF NOT EXISTS departure_ids uuid[];

COMMENT ON COLUMN public.partner_posters.departure_ids IS
  'Automatic visibility targets. NULL uses legacy departure_id; empty array means manual visibility. Missing/deleted departures are unavailable.';

NOTIFY pgrst, 'reload schema';
