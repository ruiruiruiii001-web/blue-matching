BEGIN;

ALTER TABLE public.employer_public_profiles
  ADD COLUMN IF NOT EXISTS business_verification_url text;

ALTER TABLE public.employer_public_profiles
  DROP CONSTRAINT IF EXISTS employer_public_profiles_business_url_length_check,
  ADD CONSTRAINT employer_public_profiles_business_url_length_check
    CHECK (business_verification_url IS NULL OR char_length(business_verification_url) <= 500);

GRANT SELECT (business_verification_url) ON public.employer_public_profiles TO anon, authenticated;
GRANT INSERT (business_verification_url) ON public.employer_public_profiles TO authenticated;
GRANT UPDATE (business_verification_url) ON public.employer_public_profiles TO authenticated;

COMMIT;
