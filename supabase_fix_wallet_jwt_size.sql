-- Fixes wallet balance showing ₦0.00 caused by oversized base64 photos stored inside auth JWT metadata
-- (Photos are already safely backed up in public.verification_history)

UPDATE auth.users
SET raw_user_meta_data = raw_user_meta_data - 'nin_photo' - 'photo'
WHERE raw_user_meta_data ?| array['nin_photo', 'photo'];
