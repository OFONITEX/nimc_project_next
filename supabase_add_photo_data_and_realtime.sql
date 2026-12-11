-- Run this in Supabase SQL Editor to:
-- 1. Persist citizen passport photos on verification_history (prevents PGRST204 and survives page reloads)
-- 2. Enable Supabase Realtime streaming on verification_history for live personalization status updates

ALTER TABLE public.verification_history
ADD COLUMN IF NOT EXISTS photo_data TEXT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'verification_history'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.verification_history;
  END IF;
END $$;
