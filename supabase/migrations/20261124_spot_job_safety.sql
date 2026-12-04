BEGIN;

ALTER TABLE public.published_jobs
  ADD COLUMN IF NOT EXISTS work_prefecture text,
  ADD COLUMN IF NOT EXISTS payment_methods text[],
  ADD COLUMN IF NOT EXISTS desired_datetime text,
  ADD COLUMN IF NOT EXISTS reward_unit text CHECK (reward_unit IS NULL OR reward_unit IN ('completion', 'hourly', 'daily'));

UPDATE public.published_jobs
SET payment_methods = CASE
  WHEN payment_method IN ('cash_on_site', 'bank_transfer') THEN ARRAY[payment_method]
  ELSE ARRAY[]::text[]
END
WHERE payment_methods IS NULL;

UPDATE public.published_jobs
SET reward_unit = CASE
  WHEN salary ~ '1回あたり|完了払い' THEN 'completion'
  WHEN pay_type = 'hourly' OR salary ~ '時給|時間給' THEN 'hourly'
  WHEN pay_type = 'daily' OR salary ~ '日給|日額' THEN 'daily'
  ELSE reward_unit
END
WHERE reward_unit IS NULL;

UPDATE public.published_jobs
SET expires_at = (work_date + 1)::timestamp AT TIME ZONE 'Asia/Tokyo'
WHERE work_date >= (now() AT TIME ZONE 'Asia/Tokyo')::date
  AND expires_at > now() AND NOT coalesce(is_closed, false);

GRANT SELECT (work_prefecture, payment_methods, desired_datetime, reward_unit) ON public.published_jobs TO anon, authenticated;
GRANT INSERT (work_prefecture, payment_methods, desired_datetime, reward_unit) ON public.published_jobs TO authenticated;
GRANT UPDATE (work_prefecture, payment_methods, desired_datetime, reward_unit) ON public.published_jobs TO authenticated;

CREATE TABLE IF NOT EXISTS public.spot_minimum_wages (
  prefecture text NOT NULL,
  effective_date date NOT NULL,
  hourly_yen integer NOT NULL CHECK (hourly_yen > 0),
  PRIMARY KEY (prefecture, effective_date)
);

-- 厚生労働省「令和8年度 地域別最低賃金 全国一覧」。
INSERT INTO public.spot_minimum_wages (prefecture, effective_date, hourly_yen) VALUES
('北海道','2026-10-01',1131),('青森県','2026-10-29',1090),
('岩手県','2026-10-01',1031),('岩手県','2026-12-01',1090),
('宮城県','2026-10-01',1098),('秋田県','2026-10-14',1090),
('山形県','2026-10-30',1092),('福島県','2026-10-16',1094),
('茨城県','2026-10-18',1136),('栃木県','2026-10-01',1125),
('群馬県','2026-10-03',1120),('埼玉県','2026-10-01',1196),
('千葉県','2026-10-01',1195),('東京都','2026-10-01',1280),
('神奈川県','2026-10-01',1279),('新潟県','2026-10-01',1108),
('富山県','2026-10-01',1119),('石川県','2026-10-03',1113),
('福井県','2026-10-04',1112),('山梨県','2026-11-01',1113),
('長野県','2026-10-02',1117),('岐阜県','2026-10-01',1121),
('静岡県','2026-10-15',1154),('愛知県','2026-10-01',1195),
('三重県','2026-10-01',1143),('滋賀県','2026-10-01',1136),
('京都府','2026-10-01',1122),('京都府','2026-11-16',1180),
('大阪府','2026-10-01',1231),('兵庫県','2026-10-01',1172),
('奈良県','2026-10-04',1107),('和歌山県','2026-10-03',1101),
('鳥取県','2026-10-03',1090),('島根県','2026-10-10',1092),
('岡山県','2026-10-02',1104),('広島県','2026-10-11',1141),
('山口県','2026-10-08',1101),('徳島県','2026-11-01',1103),
('香川県','2026-10-01',1092),('愛媛県','2026-11-01',1093),
('高知県','2026-10-29',1086),('福岡県','2026-10-04',1114),
('佐賀県','2026-10-01',1030),('佐賀県','2026-11-15',1095),
('長崎県','2026-11-02',1087),
('熊本県','2026-10-01',1034),('熊本県','2026-12-01',1092),
('大分県','2026-11-01',1096),('宮崎県','2026-10-24',1085),
('鹿児島県','2026-10-25',1090),
('沖縄県','2026-10-01',1023),('沖縄県','2026-12-02',1086)
ON CONFLICT (prefecture, effective_date) DO UPDATE
SET hourly_yen = EXCLUDED.hourly_yen;

ALTER TABLE public.spot_minimum_wages ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.spot_minimum_wages FROM PUBLIC, anon, authenticated;

DROP FUNCTION IF EXISTS public.validate_spot_job_wage(text,date,text,numeric,time,time,integer);
DROP FUNCTION IF EXISTS public.validate_spot_job_wage(text,date,text,numeric,time,time,integer,text);
CREATE FUNCTION public.validate_spot_job_wage(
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
      'valid', true,
      'below_minimum_wage', true,
      'minimum_hourly_yen', minimum_yen,
      'required_yen', required_yen,
      'message', format('※時間を指定して指示を出す働き方の場合は、最低賃金（%s円）以上にする必要があります', minimum_yen)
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
  IF nullif(btrim(NEW.desired_datetime), '') IS NULL
     OR char_length(NEW.desired_datetime) > 200 THEN
    RAISE EXCEPTION '希望日時を200文字以内で入力してください。' USING ERRCODE = '22023';
  END IF;
  IF NEW.payment_methods IS NULL OR cardinality(NEW.payment_methods) = 0
     OR array_position(NEW.payment_methods, NULL) IS NOT NULL
     OR NOT NEW.payment_methods <@ ARRAY['cash_on_site','bank_transfer','paypay_salary']::text[]
     OR cardinality(NEW.payment_methods) <> (SELECT count(DISTINCT value) FROM unnest(NEW.payment_methods) value) THEN
    RAISE EXCEPTION '支払い方法を1つ以上正しく選択してください。' USING ERRCODE = '22023';
  END IF;
  IF EXISTS (SELECT 1 FROM public.spot_minimum_wages w
             WHERE w.prefecture <> NEW.work_prefecture AND position(w.prefecture IN NEW.location) > 0) THEN
    RAISE EXCEPTION '勤務地と作業場所の都道府県を一致させてください。' USING ERRCODE = '22023';
  END IF;
  wage_result := public.validate_spot_job_wage(NEW.work_prefecture, NEW.work_date, NEW.pay_type,
    NEW.pay_amount, NEW.start_time, NEW.end_time, NEW.break_minutes, NEW.category);
  IF NOT (wage_result->>'valid')::boolean THEN
    RAISE EXCEPTION '%', wage_result->>'message' USING ERRCODE = '22023';
  END IF;
  IF NEW.pay_amount_max IS NOT NULL AND
     (NEW.pay_amount_max < NEW.pay_amount OR NEW.pay_amount_max > 100000000
      OR NEW.pay_amount_max <> trunc(NEW.pay_amount_max)) THEN
    RAISE EXCEPTION '給与上限を下限以上の整数で入力してください。' USING ERRCODE = '22023';
  END IF;
  NEW.payment_method := CASE WHEN NEW.payment_methods[1] = 'paypay_salary'
    THEN 'undecided' ELSE NEW.payment_methods[1] END;
  NEW.salary := CASE
    WHEN NEW.category IN ('neighborhood_help', 'other') AND NEW.pay_amount IS NULL THEN '報酬は相談'
    WHEN NEW.pay_type = 'hourly' THEN '時給 ' ||
      to_char(NEW.pay_amount, 'FM999,999,999') || '円' ||
      CASE WHEN NEW.pay_amount_max IS NULL THEN '' ELSE '〜' || to_char(NEW.pay_amount_max, 'FM999,999,999') || '円' END
    WHEN NEW.pay_type = 'daily' THEN CASE
        WHEN NEW.reward_unit = 'completion' THEN '1回あたり（完了払い） '
        ELSE '日給 '
      END ||
      to_char(NEW.pay_amount, 'FM999,999,999') || '円' ||
      CASE WHEN NEW.pay_amount_max IS NULL THEN '' ELSE '〜' || to_char(NEW.pay_amount_max, 'FM999,999,999') || '円' END
    ELSE '報酬は相談'
  END;
  NEW.expires_at := (NEW.work_date + 1)::timestamp AT TIME ZONE 'Asia/Tokyo';
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.guard_spot_job_safety() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS published_jobs_z_spot_safety ON public.published_jobs;
CREATE TRIGGER published_jobs_z_spot_safety
BEFORE INSERT OR UPDATE ON public.published_jobs
FOR EACH ROW EXECUTE FUNCTION public.guard_spot_job_safety();

DROP POLICY IF EXISTS spot_application_open_only ON public.job_applications;
CREATE POLICY spot_application_open_only ON public.job_applications
AS RESTRICTIVE FOR INSERT TO authenticated
WITH CHECK (EXISTS (
  SELECT 1 FROM public.published_jobs job
  WHERE job.id::text = job_applications.job_id AND job.moderation_status = 'approved'
    AND NOT coalesce(job.is_hidden, false) AND NOT coalesce(job.is_closed, false) AND job.expires_at > now()
));

COMMIT;
