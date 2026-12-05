BEGIN;

ALTER TABLE public.published_jobs
  ADD COLUMN IF NOT EXISTS business_verification_url text,
  ADD COLUMN IF NOT EXISTS work_setting text DEFAULT 'public_place';

ALTER TABLE public.published_jobs
  DROP CONSTRAINT IF EXISTS published_jobs_work_setting_check,
  ADD CONSTRAINT published_jobs_work_setting_check
    CHECK (work_setting IN ('public_place', 'shop_workplace', 'private_home'));

GRANT SELECT (business_verification_url, work_setting) ON public.published_jobs TO anon, authenticated;
GRANT INSERT (business_verification_url, work_setting) ON public.published_jobs TO authenticated;
GRANT UPDATE (business_verification_url, work_setting) ON public.published_jobs TO authenticated;

CREATE OR REPLACE FUNCTION public.guard_pilot_job_safety()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp AS $$
DECLARE
  content_text text := lower(
    coalesce(NEW.title, '') || ' ' || coalesce(NEW.duties, '') || ' ' ||
    coalesce(NEW.location, '') || ' ' || coalesce(NEW.pay_condition_details, '')
  );
BEGIN
  IF NEW.job_lane = 'part_time' THEN
    IF NEW.business_verification_url IS NULL
       OR NEW.business_verification_url !~* '^https://(www\.)?(google\.(com|co\.jp)|maps\.app\.goo\.gl|goo\.gl|[-a-z0-9]+(\.[-a-z0-9]+)+)\/' THEN
      RAISE EXCEPTION 'アルバイト求人は店舗の公式サイトまたはGoogleマップURLが必要です。'
        USING ERRCODE = '22023';
    END IF;
  END IF;

  IF NEW.job_lane = 'outsourcing' AND NEW.work_setting = 'private_home' THEN
    RAISE EXCEPTION 'テスト運用中は個人宅内での作業を募集できません。公開場所または店舗で行ってください。'
      USING ERRCODE = '22023';
  END IF;

  IF content_text ~* '(荷物を受け取るだけ|受け子|口座名義|現金の受け渡し代行|簡単に高額|先払い|前払い|ギフトカード|暗号資産)' THEN
    RAISE EXCEPTION '危険な取引・勧誘につながる表現が含まれています。運営確認後に内容を修正してください。'
      USING ERRCODE = '22023';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.guard_pilot_job_safety() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS published_jobs_pilot_safety ON public.published_jobs;
CREATE TRIGGER published_jobs_pilot_safety
BEFORE INSERT OR UPDATE OF title, duties, location, job_lane, business_verification_url, work_setting, pay_condition_details
ON public.published_jobs
FOR EACH ROW EXECUTE FUNCTION public.guard_pilot_job_safety();

CREATE OR REPLACE FUNCTION public.guard_application_message_contact()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp AS $$
DECLARE
  normalized text := lower(replace(replace(coalesce(NEW.body, ''), '＠', '@'), '．', '.'));
BEGIN
  IF normalized ~* '(line(\s*id)?|ライン|telegram|テレグラム|@[a-z0-9_.-]{2,}|[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}|0[0-9()-]{8,}|[0-9]{3,4}[- ][0-9]{3,4}[- ][0-9]{4}|口座番号|銀行口座|振込先)' THEN
    RAISE EXCEPTION '外部連絡先・電話番号・メール・口座情報はサイト内で送信できません。'
      USING ERRCODE = '22023';
  END IF;
  IF normalized ~* '(荷物を受け取るだけ|受け子|先払い|前払い|ギフトカード|暗号資産|現金を受け取って渡す)' THEN
    RAISE EXCEPTION '危険な取引に関する内容が含まれているため送信できません。'
      USING ERRCODE = '22023';
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.guard_application_message_contact() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS application_messages_contact_guard ON public.application_messages;
CREATE TRIGGER application_messages_contact_guard
BEFORE INSERT ON public.application_messages
FOR EACH ROW EXECUTE FUNCTION public.guard_application_message_contact();

COMMIT;
