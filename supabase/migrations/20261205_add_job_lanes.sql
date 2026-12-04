BEGIN;

ALTER TABLE public.published_jobs
  ADD COLUMN IF NOT EXISTS job_lane text;

ALTER TABLE public.published_jobs DISABLE TRIGGER published_jobs_z_spot_safety;

UPDATE public.published_jobs
SET job_lane = CASE WHEN reward_unit = 'completion' THEN 'outsourcing' ELSE 'part_time' END
WHERE job_lane IS NULL;

ALTER TABLE public.published_jobs
  ALTER COLUMN job_lane SET DEFAULT 'part_time',
  ALTER COLUMN job_lane SET NOT NULL;

ALTER TABLE public.published_jobs
  DROP CONSTRAINT IF EXISTS published_jobs_job_lane_check;
ALTER TABLE public.published_jobs
  ADD CONSTRAINT published_jobs_job_lane_check
  CHECK (job_lane IN ('part_time', 'outsourcing'));

GRANT SELECT (job_lane) ON public.published_jobs TO anon, authenticated;
GRANT INSERT (job_lane) ON public.published_jobs TO authenticated;
GRANT UPDATE (job_lane) ON public.published_jobs TO authenticated;

CREATE OR REPLACE FUNCTION public.validate_spot_job_wage(
  p_prefecture text, p_work_date date, p_pay_type text, p_pay_amount numeric,
  p_start_time time, p_end_time time, p_break_minutes integer,
  p_category text DEFAULT 'event_setup'
)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public, pg_temp AS $$
DECLARE
  minimum_yen integer;
  work_minutes numeric;
  required_yen numeric;
BEGIN
  IF p_work_date IS NULL OR p_work_date < DATE '2026-11-11'
     OR p_work_date > DATE '2027-09-30' THEN
    RETURN jsonb_build_object('valid', false, 'message', '登録済みの最低賃金データの対象期間外です。運営にお問い合わせください。');
  END IF;
  SELECT hourly_yen INTO minimum_yen FROM public.spot_minimum_wages
  WHERE prefecture = p_prefecture AND effective_date <= p_work_date
  ORDER BY effective_date DESC LIMIT 1;
  IF minimum_yen IS NULL THEN
    RETURN jsonb_build_object('valid', false, 'message', '作業場所の都道府県を選択してください。');
  END IF;
  IF p_pay_type IS NULL OR p_pay_type NOT IN ('hourly', 'daily')
     OR p_pay_amount IS NULL OR p_pay_amount <= 0 OR p_pay_amount > 100000000
     OR p_pay_amount <> trunc(p_pay_amount) THEN
    RETURN jsonb_build_object('valid', false, 'message', '報酬額と単位を正しく入力してください。');
  END IF;
  IF p_pay_type = 'daily' THEN
    IF p_start_time IS NULL OR p_end_time IS NULL OR p_start_time = p_end_time THEN
      RETURN jsonb_build_object('valid', false, 'message', '日給の作業時間を入力してください。');
    END IF;
    work_minutes := mod(extract(epoch FROM (p_end_time - p_start_time))::numeric + 86400, 86400) / 60
      - coalesce(p_break_minutes, 0);
    required_yen := ceil(minimum_yen * work_minutes / 60);
  ELSE
    required_yen := minimum_yen;
  END IF;
  IF p_pay_amount < required_yen THEN
    RETURN jsonb_build_object(
      'valid', true, 'below_minimum_wage', true,
      'minimum_hourly_yen', minimum_yen, 'required_yen', required_yen,
      'message', format('最低賃金（時給%s円）を満たすには%s円以上にしてください。', minimum_yen, required_yen)
    );
  END IF;
  RETURN jsonb_build_object('valid', true, 'minimum_hourly_yen', minimum_yen, 'required_yen', required_yen);
END;
$$;
REVOKE ALL ON FUNCTION public.validate_spot_job_wage(text,date,text,numeric,time,time,integer,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.validate_spot_job_wage(text,date,text,numeric,time,time,integer,text) TO authenticated;

CREATE OR REPLACE FUNCTION public.guard_spot_job_safety()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  wage_result jsonb;
BEGIN
  IF TG_OP = 'UPDATE'
     AND NEW.job_lane IS DISTINCT FROM OLD.job_lane
     AND current_user NOT IN ('authenticated', 'anon') THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' AND (to_jsonb(NEW) - ARRAY[
       'moderation_status','moderation_note','is_hidden','hidden_reason','hidden_at',
       'updated_at','created_at','expires_at','is_closed'
     ]) IS NOT DISTINCT FROM (to_jsonb(OLD) - ARRAY[
       'moderation_status','moderation_note','is_hidden','hidden_reason','hidden_at',
       'updated_at','created_at','expires_at','is_closed'
     ]) THEN
    IF NEW.expires_at IS DISTINCT FROM OLD.expires_at AND OLD.work_date IS NOT NULL THEN
      RAISE EXCEPTION '作業日から決まる掲載期限は変更できません。' USING ERRCODE = '22023';
    END IF;
    RETURN NEW;
  END IF;
  IF NEW.work_date IS NULL OR NEW.work_date < (now() AT TIME ZONE 'Asia/Tokyo')::date THEN
    RAISE EXCEPTION '作業日は今日以降の日付を選択してください。' USING ERRCODE = '22023';
  END IF;
  IF nullif(btrim(NEW.desired_datetime), '') IS NULL OR char_length(NEW.desired_datetime) > 200 THEN
    RAISE EXCEPTION '希望日時を200文字以内で入力してください。' USING ERRCODE = '22023';
  END IF;
  IF NEW.job_lane = 'part_time' THEN
    wage_result := public.validate_spot_job_wage(NEW.work_prefecture, NEW.work_date, NEW.pay_type,
      NEW.pay_amount, NEW.start_time, NEW.end_time, NEW.break_minutes, NEW.category);
    IF NOT (wage_result->>'valid')::boolean OR (wage_result->>'below_minimum_wage')::boolean THEN
      RAISE EXCEPTION '%', wage_result->>'message' USING ERRCODE = '22023';
    END IF;
    NEW.payment_methods := NEW.payment_methods;
  ELSIF NEW.job_lane = 'outsourcing' THEN
    IF NEW.reward_unit IS DISTINCT FROM 'completion' OR NEW.pay_type IS DISTINCT FROM 'daily' THEN
      RAISE EXCEPTION 'お手伝い依頼は1件あたりの固定報酬で登録してください。' USING ERRCODE = '22023';
    END IF;
  END IF;
  IF NEW.payment_methods IS NULL OR cardinality(NEW.payment_methods) = 0
     OR array_position(NEW.payment_methods, NULL) IS NOT NULL
     OR NOT NEW.payment_methods <@ ARRAY['cash_on_site','bank_transfer','paypay_salary']::text[]
     OR cardinality(NEW.payment_methods) <> (SELECT count(DISTINCT value) FROM unnest(NEW.payment_methods) value) THEN
    RAISE EXCEPTION '支払い方法を1つ以上正しく選択してください。' USING ERRCODE = '22023';
  END IF;
  NEW.payment_method := CASE WHEN NEW.payment_methods[1] = 'paypay_salary'
    THEN 'undecided' ELSE NEW.payment_methods[1] END;
  NEW.salary := CASE
    WHEN NEW.reward_unit = 'completion' THEN '1回あたり（完了払い） ' || to_char(NEW.pay_amount, 'FM999,999,999') || '円'
    WHEN NEW.pay_type = 'hourly' THEN '時給 ' || to_char(NEW.pay_amount, 'FM999,999,999') || '円'
    ELSE '日給 ' || to_char(NEW.pay_amount, 'FM999,999,999') || '円'
  END;
  NEW.expires_at := (NEW.work_date + 1)::timestamp AT TIME ZONE 'Asia/Tokyo';
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.guard_spot_job_safety() FROM PUBLIC, anon, authenticated;

ALTER TABLE public.published_jobs ENABLE TRIGGER published_jobs_z_spot_safety;

COMMIT;
