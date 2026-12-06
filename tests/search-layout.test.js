const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

test("job search keeps keywords simple and moves location and sorting", () => {
  const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
  const sortPosition = html.indexOf('id="jobSort"');
  const listPosition = html.indexOf('id="jobList"');
  const locationPosition = html.indexOf('id="locationFilter"');
  const advancedPosition = html.indexOf('id="advancedJobFilters"');

  assert.match(html, />キーワード検索<\/h3>/);
  assert.match(html, /🙈 応募中・応募済みを隠す/);
  assert.match(html, /<summary[^>]*>絞り込み条件<\/summary>/);
  assert.ok(locationPosition > advancedPosition);
  assert.ok(sortPosition < listPosition);
  const checkboxPosition = html.indexOf('id="openJobsOnly"');
  assert.doesNotMatch(html, /data-quick-job-tag/);
  assert.ok(checkboxPosition > html.indexOf('id="capacityFilter"'));

  const listings = fs.readFileSync(path.join(__dirname, "..", "scripts", "listings.js"), "utf8");
  assert.match(listings, /normalize\("NFKC"\)/);
  assert.match(listings, /tokens\.every\(token => searchableText\.includes\(token\)\)/);
  assert.match(listings, /getJobRewardUnit\(job\) === salaryTypeFilter/);
  assert.match(listings, /getJobSearchDates\(a\)\[0\]/);
  assert.match(listings, /matchesJobWorkTime\(job, workTimeFilter\)/);
  assert.match(html, /id="workTimeFilter"/);
  assert.ok(html.indexOf('id="workTimeFilter"') < html.indexOf('id="salaryTypeFilter"'));
});

test("guide and pilot notices stay accessible before search results without dropping safety advice", () => {
  const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
  const position = id => {
    const result = html.indexOf(`id="${id}"`);
    assert.notEqual(result, -1, `${id} must exist`);
    return result;
  };
  assert.ok(position("onboardingGuide") < position("jobSearchPanel"));
  assert.ok(position("pilotEmailNotice") < position("employerSeekerSearchResults"));
  assert.match(html, /<summary[^>]*>使い方・お知らせ<\/summary>/);
  assert.ok(position("jobTrustNotice") < position("jobList"));
  assert.match(html, /掲載者の本人確認は行っていません/);
  assert.match(html, /公式LINEからお問い合わせください/);
  assert.match(html, /テスト運用中も、ご利用・お仕事の掲載・応募を受け付けています/);
  assert.match(html, /<title>スキマチ！｜町田市周辺のお助け仕事掲示板<\/title>/);
  assert.match(html, /rel="canonical" href="https:\/\/suki-machi\.com\/"/);
  assert.match(html, /property="og:site_name" content="スキマチ！"/);
  assert.match(html, /"@type": "WebSite"/);
});

test("job posting CTA guides visitors to employer signup and existing employers to the form", () => {
  const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
  assert.match(html, /id="jobPostingCta"/);
  assert.match(html, /href="signup\.html\?accountType=employer"/);
  assert.match(html, /onclick="handleJobPostingCta\(event\)"/);

  const signup = fs.readFileSync(path.join(__dirname, "..", "scripts", "signup.js"), "utf8");
  assert.match(signup, /get\("accountType"\) === "employer"/);

  const jobs = fs.readFileSync(path.join(__dirname, "..", "scripts", "jobs.js"), "utf8");
  assert.match(jobs, /function handleJobPostingCta\(event\)/);
  assert.match(jobs, /openEmployerJobForm\(\);/);

  const listings = fs.readFileSync(path.join(__dirname, "..", "scripts", "listings.js"), "utf8");
  assert.doesNotMatch(listings, /SAMPLE_JOBS|is_sample/);
});

test("ended jobs are kept in a collapsed employer archive and excluded from the public list", () => {
  const listings = fs.readFileSync(path.join(__dirname, "..", "scripts", "listings.js"), "utf8");
  assert.match(listings, /!isJobClosed\(job\) &&\s+!job\.is_hidden/);

  const dashboard = fs.readFileSync(path.join(__dirname, "..", "scripts", "employer-dashboard.js"), "utf8");
  assert.match(dashboard, /const activeJobs = ownedJobs\.filter\(job => !isJobClosed\(job\)\)/);
  assert.match(dashboard, /const endedJobs = ownedJobs\.filter\(job => isJobClosed\(job\)\)/);
  assert.match(dashboard, /<details class="mt-5[^"]*">/);
  assert.match(dashboard, /終了した募集（\$\{endedJobs\.length\}件）/);
});

test("employer people search uses the same panel and card-list structure as job search", () => {
  const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
  const searchPanelClose = html.indexOf('id="jobSearchPanel"') + html.slice(html.indexOf('id="jobSearchPanel"')).indexOf("</div>");
  assert.ok(html.indexOf('id="employerSeekerSearch"') > html.indexOf('id="jobSearchPanel"'));
  assert.ok(html.indexOf('id="employerSeekerSearchResults"') > searchPanelClose);
  assert.ok(html.indexOf('id="employerSeekerSearchResults"') < html.indexOf('id="jobList"'));
  assert.equal((html.match(/id="jobLaneFilter"/g) || []).length, 1);
  const seekerPanel = html.slice(html.indexOf('id="employerSeekerSearch"'), html.indexOf('id="jobSearchControls"'));
  const filtersStart = seekerPanel.indexOf("<details");
  assert.ok(filtersStart > seekerPanel.indexOf('id="seekerSearchKeyword"'));
  assert.ok(seekerPanel.indexOf('id="seekerSearchJob"') > filtersStart);
  assert.ok(seekerPanel.indexOf('id="seekerSearchLocation"') > filtersStart);
  assert.ok(seekerPanel.indexOf('id="seekerSearchAvailableOnly"') > filtersStart);
  assert.ok(seekerPanel.indexOf('id="seekerSearchExperience"') > filtersStart);
  assert.ok(seekerPanel.indexOf('id="seekerSearchPayType"') > filtersStart);

  const seekerSearch = fs.readFileSync(path.join(__dirname, "..", "scripts", "employer-seeker-search.js"), "utf8");
  assert.match(seekerSearch, /seekerSearchResults\?\.classList\.toggle\("hidden", !isPeopleSearch\)/);
  assert.match(seekerSearch, /プロフィールの詳細を見る/);
});
