const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");

test("pilot application integrity preserves chat history and state transitions", () => {
  const migration = fs.readFileSync(path.join(root, "supabase", "migrations", "20261205_pilot_application_integrity.sql"), "utf8");
  const jobs = fs.readFileSync(path.join(root, "scripts", "jobs.js"), "utf8");
  const employer = fs.readFileSync(path.join(root, "scripts", "employer-dashboard.js"), "utf8");
  const notifications = fs.readFileSync(path.join(root, "scripts", "notifications.js"), "utf8");
  const listings = fs.readFileSync(path.join(root, "scripts", "listings.js"), "utf8");

  assert.match(migration, /GRANT UPDATE \(status, dismissal_reason\)/);
  assert.match(migration, /guard_application_status_transition/);
  assert.match(migration, /close_job_and_applications/);
  assert.match(jobs, /rpc\('close_job_and_applications'/);
  assert.match(employer, /blockUser/);
  assert.match(notifications, /blockUser/);
  assert.match(listings, /salarySortOption\.disabled = !salaryTypeFilter/);
  const accountData = fs.readFileSync(path.join(root, "scripts", "account-data.js"), "utf8");
  assert.match(accountData, /getBlockedContentWarnings\(body\)/);
});

test("seeker profile uses consistent pay types and protects public location", () => {
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  const profile = fs.readFileSync(path.join(root, "scripts", "profile.js"), "utf8");
  const migration = fs.readFileSync(path.join(root, "supabase", "migrations", "20261204_seeker_profile_consistency.sql"), "utf8");

  assert.match(html, /id="seekerHourlySalary"/);
  assert.match(html, /id="seekerDailySalary"/);
  assert.match(html, /id="seekerCompletionSalary"/);
  assert.match(html, /id="seekerSearchPayType"[\s\S]*?<option value="completion">1回あたり（完了払い）<\/option>/);
  assert.match(profile, /jobType\.length > 100/);
  assert.match(profile, /location: getCheckedLocationPreferences\("seekerLocationPrefecture"\)/);
  assert.match(profile, /seekerProfileFormDirty = false/);
  assert.match(migration, /'completion'/);
  assert.match(migration, /guard_seeker_public_profile_location/);
  const shared = fs.readFileSync(path.join(root, "scripts", "shared.js"), "utf8");
  assert.match(shared, /label: "お願いの受け方"/);
  assert.match(shared, /label: "対応しやすい日"/);
  assert.match(shared, /label: "対応しやすい時間帯"/);
  assert.doesNotMatch(shared, /長期・常用|正社員/);
  assert.match(shared, /renderGroupedCheckboxOptions\("seekerJobTypeOptions"/);
  assert.match(shared, /normalizeSalaryPreferences/);
  assert.match(profile, /seekerHourlySalary/);
  assert.match(profile, /seekerDailySalary/);
  assert.match(profile, /seekerCompletionSalary/);
  assert.match(profile, /JOB_TYPE_GROUPS\.flatMap/);
  const jobScript = fs.readFileSync(path.join(root, "scripts", "jobs.js"), "utf8");
  assert.match(jobScript, /inferJobWorkPreferences\(desiredDatetime, workDate\)/);
});

test("job form shows six required items and supports completion, hourly, or daily pay", () => {
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  const jobs = fs.readFileSync(path.join(root, "scripts", "jobs.js"), "utf8");
  const migration = fs.readFileSync(path.join(root, "supabase", "migrations", "20261124_spot_job_safety.sql"), "utf8");

  for (const id of [
    "jobTitle",
    "jobLocationPreferences",
    "jobDuties",
    "jobDesiredDatetime",
    "jobSimplePayAmount",
    "jobTermsConsent"
  ]) {
    assert.match(html, new RegExp(`id="${id}"`));
  }
  assert.match(html, /<option value="completion">1回あたり（完了払い）<\/option>/);
  assert.match(html, /<option value="hourly">時給<\/option>/);
  assert.match(html, /<option value="daily">日給<\/option>/);
  assert.match(html, /id="jobDesiredDateMode"/);
  assert.match(html, /id="jobDesiredStartTime"/);
  assert.match(html, /id="jobDesiredEndTime"/);
  assert.match(html, /日時は応相談/);
  assert.match(html, /id="jobSpecificDatetimeFields" class="[^"]*min-w-0/);
  assert.match(html, /id="jobDesiredDate"[^>]*class="[^"]*max-w-full[^"]*"/);
  assert.match(html, /id="workDateFilter"[^>]*class="[^"]*max-w-full[^"]*"/);
  assert.match(html, /id="jobAdvancedDetails" hidden/);
  assert.match(html, /<input id="jobWorkPrefecture" type="hidden">/);
  assert.doesNotMatch(html, /<label[^>]*>実際の作業場所の都道府県/);
  assert.match(html, /店舗の商品を棚へ補充してください/);
  assert.match(migration, /時間を指定して指示を出す働き方の場合は、最低賃金/);
  assert.match(jobs, /desired_datetime: desiredDatetime/);
  assert.match(jobs, /below_minimum_wage/);
  assert.match(jobs, /jobTermsConsent/);
  assert.match(jobs, /\nfunction updateDesiredDatetimeFields\(/);
  assert.match(jobs, /existingJob\?\.tags \|\| \[\]/);
  assert.match(jobs, /existingJob\?\.category \|\| "other"/);
  assert.match(jobs, /jobMetadataSource \|\|/);
  assert.match(jobs, /jobMetadataSource = job/);
  assert.match(jobs, /\nfunction getSelectedJobLane\(/);
  assert.match(jobs, /job_lane: jobLane/);
  assert.match(jobs, /jobLane === "part_time" && wageCheck\?\.below_minimum_wage/);
  assert.match(html, /name="jobLane" value="part_time"/);
  assert.match(html, /name="jobLane" value="outsourcing"/);
  assert.match(html, /id="jobLaneFilter"/);
  assert.match(html, /id="employerProfileVerificationUrl"/);
  assert.match(jobs, /business_verification_url \\|\\| ""/);
});

test("desired date text is searchable without treating flexible text as an exact date", () => {
  const listings = fs.readFileSync(path.join(root, "scripts", "listings.js"), "utf8");
  const savedSearches = fs.readFileSync(path.join(root, "scripts", "saved-searches.js"), "utf8");

  assert.match(listings, /job\.desired_datetime/);
  assert.match(listings, /function getJobSearchDates/);
  assert.match(listings, /matchesJobWorkDate\(job, workDateFilter\)/);
  assert.match(savedSearches, /matchesJobWorkDate\(job, filters\.workDate/);
});

test("notification delivery is disabled by default and server-allowlisted", () => {
  const email = fs.readFileSync(path.join(root, "supabase", "functions", "send-notification", "index.ts"), "utf8");
  const line = fs.readFileSync(path.join(root, "supabase", "functions", "line-delivery", "index.ts"), "utf8");
  const clientConfig = fs.readFileSync(path.join(root, "scripts", "shared.js"), "utf8");

  assert.match(clientConfig, /const PILOT_APPLICATION_EMAILS_ENABLED = false;/);
  assert.match(email, /Deno\.env\.get\("NOTIFICATION_EMAILS_ENABLED"\) === "true"/);
  assert.match(email, /Deno\.env\.get\("NOTIFICATION_EMAIL_ALLOWLIST"\)/);
  assert.match(email, /emailAllowlist\.has\(recipientData\.user\.email\.trim\(\)\.toLowerCase\(\)\)/);
  assert.match(line, /Deno\.env\.get\("LINE_APPLICATION_NOTIFICATIONS_ENABLED"\) === "true"/);
  assert.match(line, /Deno\.env\.get\("LINE_APPLICATION_NOTIFICATION_ALLOWLIST"\)/);
  assert.match(line, /lineEmployerAllowlist\.has\(delivery\.user_id\.toLowerCase\(\)\)/);
  assert.match(line, /LINE application notifications are disabled/);
});
