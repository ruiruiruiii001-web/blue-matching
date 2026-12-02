DO $$
DECLARE
  result jsonb;
BEGIN
  result := public.validate_spot_job_wage('東京都','2026-11-11','hourly',1280,'09:00','18:00',60,'event_setup');
  IF NOT (result->>'valid')::boolean THEN RAISE EXCEPTION 'Tokyo hourly boundary failed: %', result; END IF;
  result := public.validate_spot_job_wage('東京都','2026-11-11','hourly',1279,'09:00','18:00',60,'event_setup');
  IF (result->>'valid')::boolean THEN RAISE EXCEPTION 'Tokyo below minimum accepted'; END IF;
  result := public.validate_spot_job_wage('神奈川県','2026-11-11','daily',10232,'09:00','18:00',60,'farm_work');
  IF NOT (result->>'valid')::boolean THEN RAISE EXCEPTION 'Kanagawa daily boundary failed: %', result; END IF;
  result := public.validate_spot_job_wage('神奈川県','2026-11-11','daily',10231,'09:00','18:00',60,'farm_work');
  IF (result->>'valid')::boolean THEN RAISE EXCEPTION 'Kanagawa below minimum accepted'; END IF;
  result := public.validate_spot_job_wage('京都府','2026-11-15','hourly',1122,'09:00','10:00',0,'restaurant_help');
  IF NOT (result->>'valid')::boolean THEN RAISE EXCEPTION 'Kyoto old wage failed: %', result; END IF;
  result := public.validate_spot_job_wage('京都府','2026-11-16','hourly',1122,'09:00','10:00',0,'restaurant_help');
  IF (result->>'valid')::boolean THEN RAISE EXCEPTION 'Kyoto new wage not enforced'; END IF;
  result := public.validate_spot_job_wage('東京都','2026-11-11','daily',6400,'22:00','04:00',60,'construction_help');
  IF NOT (result->>'valid')::boolean THEN RAISE EXCEPTION 'Overnight hours failed: %', result; END IF;
  result := public.validate_spot_job_wage('東京都','2026-11-11','hourly',1280,'09:00','10:00',60,'event_setup');
  IF (result->>'valid')::boolean THEN RAISE EXCEPTION 'Zero working time accepted'; END IF;
  result := public.validate_spot_job_wage('東京都','2027-10-01','hourly',99999,'09:00','10:00',0,'event_setup');
  IF (result->>'valid')::boolean THEN RAISE EXCEPTION 'Unverified future wage accepted'; END IF;
  result := public.validate_spot_job_wage('東京都','2026-11-11',NULL,NULL,NULL,NULL,NULL,'neighborhood_help');
  IF NOT ((result->>'valid')::boolean AND (result->>'minimum_wage_exempt')::boolean) THEN RAISE EXCEPTION 'Neighborhood help wage exemption failed'; END IF;
  result := public.validate_spot_job_wage('東京都','2026-11-11',NULL,NULL,NULL,NULL,NULL,'other');
  IF NOT ((result->>'minimum_wage_exempt')::boolean) THEN RAISE EXCEPTION 'Other help wage exemption failed'; END IF;
END;
$$;
