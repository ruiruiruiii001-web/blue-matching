let employerPublicSeekers = [];
let employerPublicSeekersError = "";
let employerPublicSeekersUserId = null;
let employerPublicSeekersLoadingUserId = null;
let seekerSearchFilterOptionsUserId = null;
let employerPublicSeekersAvailabilitySchemaReady = null;
let employerPublicSeekersSalarySchemaReady = null;
let displayLimitSeekers = 10;

function updateAccountSearchSurface() {
  const isEmployerTab = activeTab === "employer";
  const canSearchSeekers = isEmployerTab && Boolean(currentUser) && accountType === "employer";
  const isPeopleSearch = canSearchSeekers;
  const mainLayout = document.querySelector("main");
  const jobSearchPanel = document.getElementById("jobSearchPanel");
  const jobSearchControls = document.getElementById("jobSearchControls");
  const seekerSearchPanel = document.getElementById("employerSeekerSearch");
  const seekerSearchResults = document.getElementById("employerSeekerSearchResults");
  const seekerSearchSort = document.getElementById("seekerSearchSort");
  const jobSort = document.getElementById("jobSort");
  const jobList = document.getElementById("jobList");
  const jobCount = document.getElementById("jobCount");
  const jobListTitle = document.getElementById("jobListTitle");
  const jobListDescription = document.getElementById("jobListDescription");
  const jobTrustNotice = document.getElementById("jobTrustNotice");
  if (!jobSearchPanel || !seekerSearchPanel || !jobList || !jobCount || !jobListTitle) return;

  mainLayout?.classList.toggle("md:grid-cols-1", canSearchSeekers);
  mainLayout?.classList.toggle("md:grid-cols-2", !canSearchSeekers);
  document.getElementById("jobListSection")?.classList.toggle("md:col-span-1", canSearchSeekers);
  document.getElementById("jobListSection")?.classList.toggle("md:col-span-2", !canSearchSeekers);

  jobSearchControls?.classList.toggle("hidden", isEmployerTab);
  seekerSearchPanel.classList.toggle("hidden", !isPeopleSearch);
  seekerSearchResults?.classList.toggle("hidden", !isPeopleSearch);
  seekerSearchSort?.classList.toggle("hidden", !isPeopleSearch);
  jobSort?.classList.toggle("hidden", isEmployerTab);
  jobList.classList.toggle("hidden", isEmployerTab);
  jobCount.classList.toggle("hidden", isEmployerTab && !canSearchSeekers);
  jobTrustNotice?.classList.toggle("hidden", isPeopleSearch || isEmployerTab);
  if (isEmployerTab) {
    jobListTitle.innerText = canSearchSeekers ? "働ける人" : "アカウント情報を確認しています";
    jobListDescription?.classList.toggle("hidden", !isPeopleSearch);
    if (jobListDescription && isPeopleSearch) {
      jobListDescription.innerText = PILOT_MODE
        ? "プロフィール公開に同意した方だけが表示されます。"
        : "プロフィール公開に同意した方だけが表示されます。今日働ける人は検索欄の絞り込みから探せます。";
    }
    if (isPeopleSearch) renderEmployerSeekerSearch();
    return;
  }

  jobListTitle.innerText = activeTab === "seeker" ? "あなたに合う仕事を探す" : "お仕事一覧";
  jobListDescription?.classList.toggle("hidden", activeTab !== "seeker");
  if (jobListDescription && activeTab === "seeker") {
    jobListDescription.innerText = "希望する仕事・地域・報酬条件の一致度を目安にお仕事を表示します。検索条件は上のパネルから変更できます。";
  }
}

function setSearchMode(mode) {
  if (mode === "people" && (activeTab !== "employer" || !currentUser || accountType !== "employer")) return;
  activeSearchMode = mode === "people" ? "people" : "jobs";
  if (activeSearchMode === "people") displayLimitSeekers = 10;
  updateAccountSearchSurface();
  if (activeSearchMode === "jobs") renderJobList(true);
}

function resetEmployerSeekerSearch() {
  employerPublicSeekers = [];
  employerPublicSeekersError = "";
  employerPublicSeekersUserId = null;
  employerPublicSeekersLoadingUserId = null;
  seekerSearchFilterOptionsUserId = null;
  employerPublicSeekersAvailabilitySchemaReady = null;
  displayLimitSeekers = 10;
  const keyword = document.getElementById("seekerSearchKeyword");
  if (keyword) keyword.value = "";
  const jobSelect = document.getElementById("seekerSearchJob");
  if (jobSelect) jobSelect.value = "";
  const location = document.getElementById("seekerSearchLocation");
  if (location) location.innerHTML = '<option value="">すべての勤務地</option>';
  const licenses = document.getElementById("seekerSearchLicenses");
  if (licenses) licenses.innerHTML = '<p class="text-xs text-gray-400">プロフィールを読み込むと表示されます。</p>';
  const experience = document.getElementById("seekerSearchExperience");
  if (experience) experience.value = "";
  const payType = document.getElementById("seekerSearchPayType");
  if (payType) payType.value = "";
  const sort = document.getElementById("seekerSearchSort");
  if (sort) sort.value = "match";
  const availableOnly = document.getElementById("seekerSearchAvailableOnly");
  if (availableOnly) availableOnly.checked = false;
  const status = document.getElementById("employerSeekerSearchStatus");
  if (status) {
    status.innerText = "";
    status.classList.add("hidden");
  }
  renderEmployerSeekerSearch();
}

async function loadPublicSeekerProfiles(user) {
  if (!user || currentUser?.id !== user.id || accountType !== "employer" ||
      employerPublicSeekersUserId === user.id || employerPublicSeekersLoadingUserId === user.id) return;

  employerPublicSeekersLoadingUserId = user.id;
  employerPublicSeekersError = "";
  employerPublicSeekers = [];
  renderEmployerSeekerSearch();

  const profiles = [];
  const pageSize = 500;
  for (let offset = 0; ; offset += pageSize) {
    const legacyProfileColumns = "user_id, job_type, location, pay_type, minimum_salary, licenses, exp_years, experience_details, stamina, work_preferences, updated_at";
    const profileColumns = employerPublicSeekersSalarySchemaReady === false
      ? legacyProfileColumns
      : `${legacyProfileColumns}, salary_preferences`;
    const availabilityColumns = `${profileColumns}, available_dates`;
    let result = await supabaseClient
      .from("seeker_public_profiles")
      .select(PILOT_MODE || employerPublicSeekersAvailabilitySchemaReady === false ? profileColumns : availabilityColumns)
      .order("updated_at", { ascending: false })
      .range(offset, offset + pageSize - 1);
    if (result.error &&
        ["42703", "PGRST204"].includes(result.error.code) &&
        String(result.error.message || "").includes("available_dates")) {
      employerPublicSeekersAvailabilitySchemaReady = false;
      console.error("今日働ける絞り込みのデータベース移行が未適用です:", result.error);
      result = await supabaseClient
        .from("seeker_public_profiles")
        .select(profileColumns)
        .order("updated_at", { ascending: false })
        .range(offset, offset + pageSize - 1);
    }
    if (result.error &&
        ["42703", "PGRST204"].includes(result.error.code) &&
        String(result.error.message || "").includes("salary_preferences")) {
      employerPublicSeekersSalarySchemaReady = false;
      result = await supabaseClient
        .from("seeker_public_profiles")
        .select(PILOT_MODE || employerPublicSeekersAvailabilitySchemaReady === false
          ? legacyProfileColumns : `${legacyProfileColumns}, available_dates`)
        .order("updated_at", { ascending: false })
        .range(offset, offset + pageSize - 1);
    }
    if (!result.error) {
      if (employerPublicSeekersSalarySchemaReady !== false) employerPublicSeekersSalarySchemaReady = true;
      if (!PILOT_MODE) employerPublicSeekersAvailabilitySchemaReady = true;
    }
    const { data, error } = result;
    if (currentUser?.id !== user.id || accountType !== "employer") return;
    if (error) {
      employerPublicSeekersError = `公開プロフィールを読み込めませんでした: ${error.message}`;
      console.error("公開プロフィール検索エラー:", error);
      break;
    }
    profiles.push(...(data || []));
    if (!data || data.length < pageSize) break;
  }

  if (currentUser?.id !== user.id || accountType !== "employer") return;
  employerPublicSeekers = profiles;
  employerPublicSeekersUserId = user.id;
  employerPublicSeekersLoadingUserId = null;
  renderEmployerSeekerSearch();
}

function renderEmployerSeekerSearch(resetLimit = false) {
  const results = document.getElementById("employerSeekerSearchResults");
  const status = document.getElementById("employerSeekerSearchStatus");
  const count = document.getElementById("jobCount");
  if (!results || !status || !count) return;
  if (resetLimit) displayLimitSeekers = 10;
  if (activeTab !== "employer" || activeSearchMode !== "people") return;

  if (!currentUser || accountType !== "employer") {
    results.innerHTML = "";
    count.innerText = "公開プロフィール 0人";
    return;
  }

  if (employerPublicSeekersError) {
    status.innerHTML = `${escapeHtml(employerPublicSeekersError)} <button type="button" onclick="retryPublicSeekerSearch()" class="ml-2 font-bold underline">再読み込み</button>`;
  } else if (employerPublicSeekersAvailabilitySchemaReady === false) {
    status.innerHTML = '「今日働ける方」の絞り込みを有効にするには、README記載の <code>20261116_add_seeker_availability_dates.sql</code> をSupabaseで実行してください。適用後に「再読み込み」してください。 <button type="button" onclick="retryPublicSeekerSearch()" class="ml-2 font-bold underline">再読み込み</button>';
  } else {
    status.innerText = employerPublicSeekersLoadingUserId === currentUser.id
      ? "公開プロフィールを読み込んでいます..."
      : "";
  }
  status.classList.toggle("hidden", !employerPublicSeekersError &&
    employerPublicSeekersAvailabilitySchemaReady !== false &&
    employerPublicSeekersLoadingUserId !== currentUser.id);

  const keyword = (document.getElementById("seekerSearchKeyword")?.value || "").trim().toLocaleLowerCase();
  const location = document.getElementById("seekerSearchLocation")?.value || "";
  const experience = document.getElementById("seekerSearchExperience")?.value || "";
  const payType = document.getElementById("seekerSearchPayType")?.value || "";
  const availabilityDate = getLocalDateISO();
  const availableOnly = document.getElementById("seekerSearchAvailableOnly")?.checked || false;
  const sortBy = document.getElementById("seekerSearchSort")?.value || "match";
  const selectedLicenses = Array.from(document.querySelectorAll('input[name="seekerSearchLicense"]:checked'))
    .map(input => input.value);
  const ownedJobs = cachedJobs.filter(job =>
    job.owner_id === currentUser.id && !isJobClosed(job)
  );
  const jobSelect = document.getElementById("seekerSearchJob");
  const selectedJobId = jobSelect.value;
  const selectedJob = ownedJobs.find(job => String(job.id) === selectedJobId);
  const previousJobId = selectedJob ? String(selectedJob.id) : "";
  jobSelect.innerHTML = `<option value="">${ownedJobs.length ? "募集を選ぶと条件の一致度を表示" : "募集中の募集がありません"}</option>`;
  ownedJobs.forEach(job => {
    jobSelect.add(new Option(`${job.title || "お仕事"} ・ ${job.location || "勤務地未設定"}`, String(job.id)));
  });
  jobSelect.value = previousJobId;
  const matchedJob = ownedJobs.find(job => String(job.id) === jobSelect.value);

  if (seekerSearchFilterOptionsUserId !== currentUser.id &&
      employerPublicSeekersUserId === currentUser.id) {
    const selectedLocation = location;
    const locations = [...new Set(employerPublicSeekers.flatMap(profile =>
      getLocationPreferenceEntries(profile.location)
    ))]
      .sort((left, right) => left.localeCompare(right, "ja"));
    const locationSelect = document.getElementById("seekerSearchLocation");
    populateLocationFilter(locationSelect, locations, selectedLocation);

    const licenseOptions = [...new Set(employerPublicSeekers.flatMap(profile =>
      Array.isArray(profile.licenses) ? profile.licenses.map(String) : []
    ))].sort((left, right) => left.localeCompare(right, "ja"));
    document.getElementById("seekerSearchLicenses").innerHTML = licenseOptions.length
      ? licenseOptions.map(license => `
        <label class="flex min-h-9 items-center gap-2 rounded px-2 text-sm hover:bg-blue-50">
          <input type="checkbox" name="seekerSearchLicense" value="${escapeHtml(license)}" onchange="renderEmployerSeekerSearch(true)" class="h-4 w-4 rounded text-blue-600 focus:ring-blue-500">
          ${escapeHtml(license)}
        </label>
      `).join("")
      : '<p class="text-xs text-gray-400">公開中の資格情報はありません。</p>';
    seekerSearchFilterOptionsUserId = currentUser.id;
  }

  const filteredProfiles = employerPublicSeekers
    .filter(profile => {
      const searchableText = [
        profile.job_type,
        profile.location,
        profile.exp_years,
        profile.experience_details,
        profile.stamina,
        ...getWorkPreferenceLabels(profile.work_preferences),
        ...(Array.isArray(profile.licenses) ? profile.licenses : [])
      ].join(" ").toLocaleLowerCase();
      return !blockedUserIds.includes(String(profile.user_id)) &&
        (!keyword || searchableText.includes(keyword)) &&
        (!location || jobMatchesLocationFilter(profile.location, location)) &&
        (!experience || profile.exp_years === experience) &&
        (!payType || normalizeSalaryPreferences(profile.salary_preferences, profile.pay_type, profile.minimum_salary)[payType]) &&
        (!availableOnly || (employerPublicSeekersAvailabilitySchemaReady !== false &&
          Array.isArray(profile.available_dates) && profile.available_dates.includes(availabilityDate))) &&
        (!selectedLicenses.length ||
          selectedLicenses.some(license => Array.isArray(profile.licenses) && profile.licenses.includes(license)));
    })
    .sort((left, right) => {
      if (sortBy === "match" && matchedJob) {
        const leftMatch = getSeekerJobMatch(matchedJob, left);
        const rightMatch = getSeekerJobMatch(matchedJob, right);
        const scoreDifference = rightMatch.score - leftMatch.score;
        if (scoreDifference !== 0) return scoreDifference;
      }
      if (sortBy === "salary" && matchedJob) {
        const rewardUnit = getJobRewardUnit(matchedJob);
        const salaryDifference = (normalizeSalaryPreferences(right.salary_preferences, right.pay_type, right.minimum_salary)[rewardUnit] || 0) -
          (normalizeSalaryPreferences(left.salary_preferences, left.pay_type, left.minimum_salary)[rewardUnit] || 0);
        if (salaryDifference !== 0) return salaryDifference;
      }
      return new Date(right.updated_at).getTime() - new Date(left.updated_at).getTime();
    });

  count.innerText = `公開プロフィール ${filteredProfiles.length}人`;
  const salarySort = document.getElementById("seekerSearchSort");
  const salarySortOption = salarySort.querySelector('option[value="salary"]');
  salarySortOption.disabled = !matchedJob;
  salarySortOption.textContent = matchedJob ? "希望最低額が高い順" : "希望最低額が高い順（募集選択後）";
  if (sortBy === "salary" && !matchedJob) salarySort.value = "match";
  const activeFilters = [
    keyword && `キーワード: ${keyword}`,
    location && `勤務地: ${location}`,
    experience && `経験: ${experience}`,
    payType && `希望給与区分: ${document.getElementById("seekerSearchPayType").selectedOptions[0].text}`,
    availableOnly && "今日働ける",
    ...selectedLicenses.map(license => `資格: ${license}`)
  ].filter(Boolean);
  const activeFiltersContainer = document.getElementById("activeSeekerFilters");
  activeFiltersContainer.classList.toggle("hidden", activeFilters.length === 0);
  activeFiltersContainer.classList.toggle("flex", activeFilters.length > 0);
  document.getElementById("activeSeekerFilterSummary").innerText = activeFilters.length
    ? `${activeFilters.length}件の条件で絞り込み中`
    : "";

  if (employerPublicSeekersLoadingUserId === currentUser.id || employerPublicSeekersError) {
    results.innerHTML = "";
    return;
  }
  if (filteredProfiles.length === 0) {
    results.innerHTML = `<div class="rounded-2xl border border-dashed border-gray-300 bg-white px-4 py-12 text-center shadow-sm">
      <div class="mb-3 text-3xl">🔍</div>
      <p class="text-base font-bold text-gray-800">${activeFilters.length ? "条件に合うお仕事探しの方が見つかりませんでした" : "公開中のプロフィールはありません"}</p>
      <p class="mt-2 text-sm text-gray-500">${activeFilters.length ? "条件をリセットして、ほかのプロフィールも見てみましょう。" : "お仕事探しの方がプロフィールの公開を許可すると、ここに表示されます。"}</p>
      ${activeFilters.length ? '<button type="button" onclick="resetEmployerSeekerFilters()" class="mt-6 min-h-11 rounded-xl bg-blue-600 px-6 py-2.5 font-bold text-white hover:bg-blue-700">検索条件をリセット</button>' : ""}
    </div>`;
    return;
  }

  const visibleProfiles = filteredProfiles.slice(0, displayLimitSeekers);
  results.innerHTML = visibleProfiles.map(profile => {
    const pay = formatSalaryPreferences(profile);
    const licenses = Array.isArray(profile.licenses) && profile.licenses.length
      ? profile.licenses.map(license => `<span class="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-800">${escapeHtml(String(license))}</span>`).join("")
      : '<span class="text-sm text-gray-500">登録なし</span>';
    const workPreferences = getWorkPreferenceLabels(profile.work_preferences);
    const isAvailableToday = Array.isArray(profile.available_dates) &&
      profile.available_dates.includes(getLocalDateISO());
    const availableTodayBadge = isAvailableToday
      ? '<span class="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-800">今日は働けます</span>'
      : '<span class="text-sm text-gray-500">未設定</span>';
    const match = matchedJob ? getSeekerJobMatch(matchedJob, profile) : null;
    const matchLabel = match && match.maximumScore > 0
      ? `<div class="mt-4 rounded-lg ${match.score >= 11 ? "bg-emerald-50 text-emerald-900" : match.score >= 6 ? "bg-amber-50 text-amber-900" : "bg-gray-50 text-gray-700"} p-3">
          <div class="flex items-center justify-between gap-3">
            <span class="text-sm font-bold">条件一致スコア</span>
            <span class="text-lg font-black">${match.score}点</span>
          </div>
          <p class="mt-1 text-xs">${match.reasons.length ? `一致: ${escapeHtml(match.reasons.join("・"))}` : "登録済みの希望条件と一致する項目はありません"}</p>
          <p class="mt-1 text-[10px] opacity-75">最大14点。登録済みの希望条件だけで算出する目安です。</p>
        </div>`
      : matchedJob
        ? '<p class="mt-4 rounded-lg bg-gray-50 p-3 text-xs text-gray-600">比較できる希望条件が未登録です。プロフィール内容を参考にしてください。</p>'
        : "";
    return `<article class="group rounded-2xl border border-gray-100 bg-white p-5 shadow-sm transition-all hover:border-blue-200 hover:shadow-md sm:p-6">
      <div class="flex items-start justify-between gap-3">
        <div class="min-w-0 flex-1">
          <div class="mb-3 flex flex-wrap gap-2">
            <span class="inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700">🟢 公開中</span>
            ${!PILOT_MODE && isAvailableToday ? '<span class="inline-flex items-center rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-bold text-emerald-900">今日は働けます</span>' : ""}
            <span class="inline-flex items-center rounded-full bg-blue-50 px-2.5 py-0.5 text-[10px] font-bold text-blue-800">${escapeHtml(getSeekerExperienceLabel(profile.exp_years))}</span>
          </div>
          <h3 class="break-words text-lg font-extrabold leading-tight text-gray-900 sm:text-xl group-hover:text-blue-700 transition-colors">${escapeHtml(String(profile.job_type || "希望する仕事は未設定"))}</h3>
          <p class="mt-2 line-clamp-2 text-sm leading-6 text-gray-600">${escapeHtml(String(profile.experience_details || "経験した作業・できることは未登録です。"))}</p>
        </div>
      </div>
      <div class="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div class="flex items-center gap-3">
          <div class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gray-50 text-gray-500 text-sm">📍</div>
          <div class="min-w-0"><p class="text-[10px] font-bold text-gray-400 uppercase">希望勤務地</p><p class="truncate text-sm font-bold text-gray-700">${escapeHtml(String(profile.location || "未設定"))}</p></div>
        </div>
        <div class="flex items-center gap-3">
          <div class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600 text-sm">💰</div>
          <div class="min-w-0"><p class="text-[10px] font-bold text-emerald-600/50 uppercase">希望給与</p><p class="truncate text-base font-black text-emerald-700">${escapeHtml(pay)}</p></div>
        </div>
      </div>
      ${matchLabel}
      <div class="mt-4 flex flex-wrap gap-1.5">${workPreferences.slice(0, 3).map(value => `<span class="rounded-full bg-indigo-50 px-2.5 py-1 text-[10px] font-bold text-indigo-800">${escapeHtml(value)}</span>`).join("")}${workPreferences.length > 3 ? `<span class="self-center text-[10px] text-gray-500">ほか${workPreferences.length - 3}件</span>` : ""}</div>
      <details class="mt-5 border-t border-gray-100 pt-4">
        <summary class="cursor-pointer text-sm font-bold text-blue-600">プロフィールの詳細を見る</summary>
        <dl class="mt-4 grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
          <div><dt class="text-xs font-bold text-gray-500">経験した作業・できること</dt><dd class="mt-1 whitespace-pre-wrap font-medium text-gray-800">${escapeHtml(String(profile.experience_details || "未登録"))}</dd></div>
          <div><dt class="text-xs font-bold text-gray-500">体を使う作業への自信</dt><dd class="mt-1 font-medium text-gray-800">${escapeHtml(getSeekerStaminaLabel(profile.stamina))}</dd></div>
          ${!PILOT_MODE ? `<div class="sm:col-span-2"><dt class="text-xs font-bold text-gray-500">今日の状況</dt><dd class="mt-1 flex flex-wrap gap-1.5">${availableTodayBadge}</dd></div>` : ""}
          <div><dt class="text-xs font-bold text-gray-500">資格</dt><dd class="mt-1 flex flex-wrap gap-1.5">${licenses}</dd></div>
          <div class="sm:col-span-2"><dt class="text-xs font-bold text-gray-500">希望する働き方</dt><dd class="mt-1 flex flex-wrap gap-1.5">${workPreferences.length ? workPreferences.map(value => `<span class="rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-medium text-indigo-800">${escapeHtml(value)}</span>`).join("") : '<span class="text-sm text-gray-500">未設定</span>'}</dd></div>
        </dl>
      </details>
      <p class="mt-4 text-[10px] font-medium text-gray-400">プロフィール更新: ${formatDashboardDate(profile.updated_at)}</p>
    </article>`;
  }).join("");

  if (filteredProfiles.length > visibleProfiles.length) {
    results.insertAdjacentHTML("beforeend", `<button type="button" onclick="showMoreSeekerProfiles()" class="min-h-12 w-full rounded-xl border border-blue-200 bg-white px-4 py-3 font-bold text-blue-700 hover:bg-blue-50">さらに表示（残り${filteredProfiles.length - visibleProfiles.length}件）</button>`);
  }
}

function getSeekerJobMatch(job, profile) {
  let score = 0;
  let maximumScore = 0;
  const reasons = [];
  const preferredJobTypes = String(profile.job_type || "")
    .split(/[,、，]/)
    .map(value => value.trim().toLocaleLowerCase())
    .filter(Boolean);
  if (preferredJobTypes.length) {
    maximumScore += 4;
    const jobDescription = `${job.title || ""} ${job.duties || ""}`.toLocaleLowerCase();
    if (preferredJobTypes.some(jobType => jobDescription.includes(jobType))) {
      score += 4;
      reasons.push("希望する仕事が一致");
    }
  }

  if (String(profile.location || "").trim() && String(job.location || "").trim()) {
    maximumScore += 4;
    const locationScore = getLocationMatchScore(job.location, profile.location);
    score += locationScore * 2;
    if (locationScore === 2) reasons.push("希望勤務地が一致");
    else if (locationScore === 1) reasons.push("希望都道府県が一致");
  }

  const jobPayType = getJobRewardUnit(job);
  const salaryPreferences = normalizeSalaryPreferences(
    profile.salary_preferences, profile.pay_type, profile.minimum_salary
  );
  if (Object.keys(salaryPreferences).length && jobPayType) {
    maximumScore += 1;
    if (salaryPreferences[jobPayType]) {
      score += 1;
      reasons.push("希望給与区分が一致");
    }
  }

  const minimumSalary = salaryPreferences[jobPayType] || 0;
  const jobSalary = getJobPayAmount(job);
  if (minimumSalary &&
      minimumSalary > 0 &&
      jobSalary > 0) {
    maximumScore += 1;
    if (jobSalary >= minimumSalary) {
      score += 1;
      reasons.push("お仕事の給与が希望最低額以上");
    }
  }

  const workMatch = getWorkPreferenceMatch(job.work_preferences, profile.work_preferences);
  score += workMatch.score;
  maximumScore += workMatch.maximumScore;
  reasons.push(...workMatch.reasons);

  return {
    score,
    maximumScore,
    reasons
  };
}

function showMoreSeekerProfiles() {
  displayLimitSeekers += 10;
  renderEmployerSeekerSearch();
}

function retryPublicSeekerSearch() {
  if (!currentUser || accountType !== "employer") return;
  employerPublicSeekersError = "";
  employerPublicSeekersAvailabilitySchemaReady = null;
  employerPublicSeekersUserId = null;
  loadPublicSeekerProfiles(currentUser);
}

function resetEmployerSeekerFilters() {
  document.getElementById("seekerSearchJob").value = "";
  document.getElementById("seekerSearchKeyword").value = "";
  document.getElementById("seekerSearchLocation").value = "";
  document.getElementById("seekerSearchExperience").value = "";
  document.getElementById("seekerSearchPayType").value = "";
  document.getElementById("seekerSearchAvailableOnly").checked = false;
  document.getElementById("seekerSearchSort").value = "match";
  document.querySelectorAll('input[name="seekerSearchLicense"]').forEach(input => {
    input.checked = false;
  });
  renderEmployerSeekerSearch(true);
}
