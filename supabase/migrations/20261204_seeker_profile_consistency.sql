BEGIN;

ALTER TABLE public.seeker_profiles
  DROP CONSTRAINT IF EXISTS seeker_profiles_pay_type_check;
ALTER TABLE public.seeker_profiles
  ADD CONSTRAINT seeker_profiles_pay_type_check
  CHECK (pay_type IS NULL OR pay_type IN ('hourly', 'daily', 'completion', 'monthly'));

ALTER TABLE public.seeker_public_profiles
  DROP CONSTRAINT IF EXISTS seeker_public_profiles_pay_type_check;
ALTER TABLE public.seeker_public_profiles
  ADD CONSTRAINT seeker_public_profiles_pay_type_check
  CHECK (pay_type IS NULL OR pay_type IN ('hourly', 'daily', 'completion', 'monthly'));

CREATE OR REPLACE FUNCTION public.guard_seeker_public_profile_location()
RETURNS trigger LANGUAGE plpgsql
SET search_path = public, pg_temp AS $$
BEGIN
  IF NEW.location ~ '[0-9]{2,}|丁目|番地|号室|号館|マンション|アパート|ビル[0-9０-９]' THEN
    RAISE EXCEPTION '公開希望地域には市区町村・地区までを入力してください。'
      USING ERRCODE = '22023';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS seeker_public_profiles_location_guard ON public.seeker_public_profiles;
CREATE TRIGGER seeker_public_profiles_location_guard
BEFORE INSERT OR UPDATE OF location ON public.seeker_public_profiles
FOR EACH ROW EXECUTE FUNCTION public.guard_seeker_public_profile_location();

COMMIT;
