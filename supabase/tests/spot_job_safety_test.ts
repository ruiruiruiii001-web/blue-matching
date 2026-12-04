import { PGlite } from "npm:@electric-sql/pglite@0.5.16";

Deno.test("spot safety migration validates wage boundaries and preserves legacy jobs", async () => {
  const db = new PGlite();
  try {
    await db.exec(`
      CREATE ROLE anon; CREATE ROLE authenticated;
      CREATE TABLE public.published_jobs (
        id bigint PRIMARY KEY, title text, location text, salary text,
        category text DEFAULT 'event_setup',
        payment_method text CHECK (payment_method IN ('cash_on_site','bank_transfer','undecided')),
        work_date date, pay_type text, pay_amount numeric, pay_amount_max numeric,
        start_time time, end_time time, break_minutes integer,
        expires_at timestamptz NOT NULL DEFAULT now() + interval '30 days',
        moderation_status text DEFAULT 'approved', moderation_note text, is_hidden boolean DEFAULT false,
        hidden_reason text, hidden_at timestamptz, is_closed boolean DEFAULT false,
        updated_at timestamptz, created_at timestamptz DEFAULT now()
      );
      CREATE TABLE public.job_applications (job_id text);
      ALTER TABLE public.job_applications ENABLE ROW LEVEL SECURITY;
      GRANT SELECT ON public.published_jobs TO authenticated;
      GRANT INSERT ON public.job_applications TO authenticated;
      CREATE POLICY prior_application_access ON public.job_applications FOR INSERT TO authenticated WITH CHECK (true);
      INSERT INTO public.published_jobs (id,title,location,salary,payment_method,work_date,expires_at)
      VALUES (1,'legacy','東京都 町田市','old','undecided','2027-01-01', now() - interval '1 day');
      INSERT INTO public.published_jobs (id,title,location,salary,payment_method,work_date,expires_at)
      VALUES (3,'active legacy','東京都 町田市','old','cash_on_site','2027-01-03', now() + interval '1 day');
    `);
    await db.exec(await Deno.readTextFile("supabase/migrations/20261124_spot_job_safety.sql"));
    await db.exec(await Deno.readTextFile("supabase/migrations/20261124_spot_job_safety.sql"));
    await db.exec(await Deno.readTextFile("supabase/migrations/20261205_add_job_lanes.sql"));
    await db.exec(await Deno.readTextFile("supabase/migrations/20261205_add_job_lanes.sql"));
    await db.exec(await Deno.readTextFile("supabase/tests/spot_job_safety.sql"));
    const legacy = await db.query<{ expiry: string; expired: boolean }>(
      `SELECT to_char(expires_at AT TIME ZONE 'Asia/Tokyo','YYYY-MM-DD HH24:MI:SS') AS expiry,
              expires_at < now() AS expired FROM public.published_jobs WHERE id=3`
    );
    if (legacy.rows[0].expiry !== "2027-01-04 00:00:00" || legacy.rows[0].expired) {
      throw new Error("Active legacy job was not migrated to its work date");
    }
    await db.exec(`
      INSERT INTO public.published_jobs
        (id,title,location,payment_method,payment_methods,work_date,work_prefecture,
         desired_datetime,pay_type,reward_unit,pay_amount,start_time,end_time,break_minutes)
      VALUES (2,'new','東京都 町田市','cash_on_site',ARRAY['cash_on_site','paypay_salary'],
              '2027-01-01','東京都','1月1日 9:00〜18:00','daily','daily',10240,'09:00','18:00',60);
      INSERT INTO public.published_jobs
        (id,title,location,payment_method,payment_methods,work_date,work_prefecture,
         category,desired_datetime,job_lane,pay_type,reward_unit,pay_amount,start_time,end_time,break_minutes)
      VALUES (4,'personal help','東京都 町田市','cash_on_site',ARRAY['cash_on_site'],
              '2027-01-01','東京都','neighborhood_help','応相談','outsourcing','daily','completion',1000,NULL,NULL,NULL);
    `);
    const { rows } = await db.query<{ expiry: string; salary: string; payment_methods: string[] }>(
      `SELECT to_char(expires_at AT TIME ZONE 'Asia/Tokyo','YYYY-MM-DD HH24:MI:SS') AS expiry,salary,payment_methods
       FROM public.published_jobs WHERE id=2`
    );
    if (rows[0].expiry !== "2027-01-02 00:00:00" || rows[0].salary !== "日給 10,240円" ||
        rows[0].payment_methods.length !== 2) throw new Error("Spot job data mismatch");
    const wageCount = await db.query<{ count: number }>(
      "SELECT count(DISTINCT prefecture)::integer AS count FROM public.spot_minimum_wages"
    );
    if (wageCount.rows[0].count !== 47) throw new Error("Missing prefecture wage data");
    const belowMinimum = await db.query<{ result: { below_minimum_wage?: boolean } }>(
      "SELECT public.validate_spot_job_wage('東京都','2027-01-01','daily',10239,'09:00','18:00',60,'event_setup') AS result"
    );
    if (!belowMinimum.rows[0].result.below_minimum_wage) throw new Error(`Wage check did not report below minimum: ${JSON.stringify(belowMinimum.rows[0].result)}`);
    let rejected = false;
    try {
      await db.exec("UPDATE public.published_jobs SET pay_amount=10239 WHERE id=2");
    } catch {
      rejected = true;
    }
    if (!rejected) throw new Error("Part-time lane accepted a below-minimum wage");
    await db.exec("SET ROLE authenticated; INSERT INTO public.job_applications VALUES ('2')");
    rejected = false;
    try {
      await db.exec("INSERT INTO public.job_applications VALUES ('1')");
    } catch {
      rejected = true;
    }
    if (!rejected) throw new Error("Application to expired job was accepted");
    await db.exec("RESET ROLE");
    await db.exec("UPDATE public.published_jobs SET is_closed=true WHERE id=1");
  } finally {
    await db.close();
  }
});
