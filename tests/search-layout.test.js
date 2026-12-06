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

test("sample jobs appear in the normal result list without application actions", () => {
  const listings = fs.readFileSync(path.join(__dirname, "..", "scripts", "listings.js"), "utf8");
  assert.equal((listings.match(/is_sample: true/g) || []).length, 2);
  assert.match(listings, /const listingJobs = \[\.\.\.cachedJobs, \.\.\.SAMPLE_JOBS\]/);
  assert.match(listings, /job\.is_sample \? "見本 応募不可" : ""/);
  assert.match(listings, /jobCount\.innerText = `求人 \$\{filteredJobs\.length\}件\$\{filteredJobs\.some\(job => job\.is_sample\)/);
  assert.match(listings, /aria-label="\$\{escapeHtml\(job\.title\)\}（見本・応募不可）"/);
  assert.match(listings, /見本のため詳細・応募不可/);
  assert.match(listings, /!isSample && !PILOT_MODE/);
  assert.match(listings, /!isSample && activeTab === "employer"/);
});
