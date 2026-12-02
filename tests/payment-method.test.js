const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");

test("employers can select and save each supported payment method", () => {
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  const jobs = fs.readFileSync(path.join(root, "scripts", "jobs.js"), "utf8");
  const shared = fs.readFileSync(path.join(root, "scripts", "shared.js"), "utf8");

  assert.match(html, /id="jobPaymentAll"/);
  for (const method of ["cash_on_site", "bank_transfer", "paypay_salary"]) {
    assert.match(html, new RegExp(`name="jobPaymentMethod" value="${method}"`));
    assert.match(shared, new RegExp(`\\b${method}:`));
  }
  assert.match(jobs, /getCheckedValues\("jobPaymentMethod"\)/);
  assert.match(jobs, /payment_methods: paymentMethods/);
  assert.match(jobs, /setCheckedValues\("jobPaymentMethod", PAYMENT_METHOD_KEYS\)/);
  assert.match(jobs, /job\.payment_methods/);
  assert.match(jobs, /neighborhood_help.*other/);
  assert.match(jobs, /p_category: workCategory/);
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
