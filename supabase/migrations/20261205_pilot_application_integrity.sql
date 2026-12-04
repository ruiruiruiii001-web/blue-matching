BEGIN;

ALTER FUNCTION public.guard_spot_job_safety() SECURITY DEFINER;
REVOKE ALL ON FUNCTION public.guard_spot_job_safety() FROM PUBLIC, anon, authenticated;

GRANT UPDATE (status, dismissal_reason) ON public.job_applications TO authenticated;

CREATE OR REPLACE FUNCTION public.guard_application_status_transition()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF current_user = 'authenticated' AND
     (OLD.status IS DISTINCT FROM 'pending' OR NEW.status NOT IN ('reviewed', 'dismissed')) THEN
    RAISE EXCEPTION 'この応募状態は変更できません。' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.guard_application_status_transition() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS job_applications_status_transition ON public.job_applications;
CREATE TRIGGER job_applications_status_transition
BEFORE UPDATE OF status ON public.job_applications
FOR EACH ROW EXECUTE FUNCTION public.guard_application_status_transition();

CREATE OR REPLACE FUNCTION public.close_job_and_applications(p_job_id bigint)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION '認証が必要です。' USING ERRCODE = '42501';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.published_jobs
    WHERE id = p_job_id AND owner_id = auth.uid()
  ) THEN
    RAISE EXCEPTION 'この募集を終了する権限がありません。' USING ERRCODE = '42501';
  END IF;

  UPDATE public.published_jobs
  SET is_closed = true, hidden_reason = NULL
  WHERE id = p_job_id AND owner_id = auth.uid();

  UPDATE public.job_applications
  SET status = 'dismissed', dismissal_reason = '募集が終了しました'
  WHERE job_id = p_job_id::text AND status IN ('pending', 'reviewed');
END;
$$;

REVOKE ALL ON FUNCTION public.close_job_and_applications(bigint) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.close_job_and_applications(bigint) TO authenticated;

CREATE OR REPLACE FUNCTION public.delete_my_account()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  uid uuid := auth.uid();
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;

  UPDATE public.job_applications
  SET status = 'dismissed', dismissal_reason = '掲載者が退会しました'
  WHERE job_id IN (SELECT id::text FROM public.published_jobs WHERE owner_id = uid)
    AND status IN ('pending', 'reviewed');

  UPDATE public.published_jobs
  SET is_closed = true,
      hidden_reason = '掲載者が退会しました'
  WHERE owner_id = uid;

  DELETE FROM public.job_reports
  WHERE job_id IN (SELECT id::text FROM public.published_jobs WHERE owner_id = uid);
  DELETE FROM public.job_favorites
  WHERE job_id IN (SELECT id::text FROM public.published_jobs WHERE owner_id = uid);

  UPDATE public.job_applications
  SET applicant_name = '退会したユーザー',
      experience = '', licenses = '{}', message = '',
      status = 'dismissed', dismissal_reason = '応募者が退会しました'
  WHERE applicant_id = uid;

  UPDATE public.application_messages
  SET body = '（退会したユーザーのメッセージは削除されました）'
  WHERE sender_id = uid;

  IF to_regclass('public.job_reviews') IS NOT NULL THEN
    EXECUTE 'DELETE FROM public.job_reviews WHERE reviewer_id = $1 OR reviewee_id = $1'
    USING uid;
  END IF;

  DELETE FROM auth.users WHERE id = uid;
END;
$$;

REVOKE ALL ON FUNCTION public.delete_my_account() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_my_account() TO authenticated;

COMMIT;
