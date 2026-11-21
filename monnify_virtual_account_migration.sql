-- =========================================================================
-- Migration: Add Monnify dedicated virtual account fields to public.users table
-- =========================================================================

ALTER TABLE public.users 
ADD COLUMN IF NOT EXISTS monnify_account_number TEXT,
ADD COLUMN IF NOT EXISTS monnify_bank_name TEXT,
ADD COLUMN IF NOT EXISTS monnify_account_reference TEXT,
ADD COLUMN IF NOT EXISTS kyc_status TEXT DEFAULT 'none';

-- Performance and Webhook Lookup Indexes
CREATE INDEX IF NOT EXISTS idx_users_monnify_acc ON public.users(monnify_account_number);
CREATE INDEX IF NOT EXISTS idx_users_monnify_ref ON public.users(monnify_account_reference);

COMMENT ON COLUMN public.users.monnify_account_number IS 'Dedicated Monnify virtual bank account number for 24/7 wallet top-ups';
COMMENT ON COLUMN public.users.monnify_bank_name IS 'Primary bank name for the dedicated virtual account (e.g. Wema Bank, Sterling Bank)';
COMMENT ON COLUMN public.users.monnify_account_reference IS 'Unique Monnify reservation reference string';
COMMENT ON COLUMN public.users.kyc_status IS 'NIN KYC verification status (none, verified, failed)';
