import { PGlite } from "npm:@electric-sql/pglite@0.5.16";

Deno.test("pilot safety controls reject unsafe jobs and contacts", async () => {
  const db = new PGlite();
  try {
    await db.exec(`
      CREATE ROLE anon; CREATE ROLE authenticated;
      CREATE TABLE public.published_jobs (
        id bigint PRIMARY KEY, title text, duties text, location text, job_lane text,
        category text DEFAULT 'other', work_date date, desired_datetime text,
        pay_type text, pay_amount numeric, reward_unit text, work_prefecture text,
        start_time time, end_time time, break_minutes integer, payment_methods text[],
        payment_method text, salary text, expires_at timestamptz DEFAULT now() + interval '1 day',
        pay_condition_details text DEFAULT '', moderation_status text DEFAULT 'pending',
        moderation_note text, is_hidden boolean DEFAULT false, hidden_reason text,
        hidden_at timestamptz, is_closed boolean DEFAULT false, updated_at timestamptz,
        created_at timestamptz DEFAULT now()
      );
      CREATE TABLE public.spot_minimum_wages (
        prefecture text, effective_date date, hourly_yen integer,
        PRIMARY KEY(prefecture,effective_date)
      );
      INSERT INTO public.spot_minimum_wages VALUES ('東京都','2026-10-01',1280);
      CREATE TABLE public.application_messages (
        id uuid DEFAULT gen_random_uuid(), body text, application_id uuid, sender_id uuid
      );
    `);
    await db.exec(await Deno.readTextFile("supabase/migrations/20261206_pilot_safety_controls.sql"));
    let rejected = false;
    try {
      await db.exec(`INSERT INTO public.published_jobs
        (id,title,duties,location,job_lane,work_date,desired_datetime,payment_methods,pay_type,pay_amount,reward_unit,work_prefecture)
        VALUES (1,'test','test','東京都 町田市','part_time','2027-01-01','指定',ARRAY['cash_on_site'],'hourly',1500,'hourly','東京都')`);
    } catch { rejected = true; }
    if (!rejected) throw new Error("Part-time job without verification URL accepted");
    rejected = false;
    try {
      await db.exec(`INSERT INTO public.published_jobs
        (id,title,duties,location,job_lane,business_verification_url,work_setting,work_date,desired_datetime,payment_methods,pay_type,pay_amount,reward_unit,work_prefecture)
        VALUES (2,'test','test','東京都 町田市','outsourcing',NULL,'private_home','2027-01-01','指定',ARRAY['cash_on_site'],'daily',5000,'completion','東京都')`);
    } catch { rejected = true; }
    if (!rejected) throw new Error("Private-home outsourcing job accepted");
    rejected = false;
    try {
      await db.exec(`INSERT INTO public.application_messages (body) VALUES ('LINE ID @abc123')`);
    } catch { rejected = true; }
    if (!rejected) throw new Error("External contact message accepted");
  } finally {
    await db.close();
  }
});
