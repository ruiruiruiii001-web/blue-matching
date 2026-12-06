// Supabaseからお仕事一覧を取得
document.addEventListener("DOMContentLoaded", () => {
  const prefecture = document.getElementById("jobWorkPrefecture");
  document.getElementById("jobPaymentAll").addEventListener("click", () => {
    setCheckedValues("jobPaymentMethod", PAYMENT_METHOD_KEYS);
  });
  setCheckedValues("jobPaymentMethod", ["cash_on_site"]);
  document.getElementById("jobSimplePayAmount").addEventListener("input", updateMinimumWageNotice);
  document.getElementById("jobSimplePayType").addEventListener("change", updateMinimumWageNotice);
  document.querySelectorAll('input[name="jobLane"]').forEach(input => {
    input.addEventListener("change", updateJobLaneUI);
  });
  ["jobDesiredDateMode", "jobDesiredDate", "jobDesiredStartTime", "jobDesiredEndTime"]
    .forEach(id => document.getElementById(id).addEventListener("change", () => {
      updateDesiredDatetimeFields();
      updateMinimumWageNotice();
    }));
  document.getElementById("jobDesiredDate").min = getJapanDateString();
  document.getElementById("jobDesiredDate").max = "2027-09-30";
  updateDesiredDatetimeFields();
  document.addEventListener("change", event => {
    if (event.target.matches('input[name="jobLocationPrefecture"]')) {
      updateJobWorkPrefecture();
    }
  });

  document.getElementById("jobLocation").addEventListener("input", updateJobWorkPrefecture);
});

function getSelectedJobLane() {
  return document.querySelector('input[name="jobLane"]:checked')?.value || "part_time";
}

function updateJobLaneUI() {
  const outsourcing = getSelectedJobLane() === "outsourcing";
  const payType = document.getElementById("jobSimplePayType");
  [...payType.options].forEach(option => {
    option.disabled = outsourcing ? option.value !== "completion" : option.value === "completion";
  });
  const nextValue = outsourcing
    ? "completion"
    : payType.value === "completion" || !payType.value
      ? "hourly"
      : payType.value;
  payType.value = nextValue;
  document.getElementById("jobOutsourcingNotice").hidden = !outsourcing;
  document.getElementById("jobPartTimeVerification").hidden = outsourcing;
  document.getElementById("jobOutsourcingWorkSetting").hidden = !outsourcing;
  document.getElementById("jobBusinessVerificationUrl").required = !outsourcing;
  document.getElementById("jobLaneConsentText").textContent = outsourcing
    ? "お手伝い依頼は業務委託・請負として扱い、指揮命令を伴う雇用契約ではないこと、テスト運用中は支払いを当事者間で行うことに同意します *"
    : "アルバイト求人では当サイトが雇用契約の当事者ではなく、応募取次・情報掲載のみを行うことに同意します *";
  updateMinimumWageNotice();
}

function updateDesiredDatetimeFields() {
  const consultation = document.getElementById("jobDesiredDateMode").value === "consultation";
  document.getElementById("jobSpecificDatetimeFields").hidden = consultation;
  ["jobDesiredDate", "jobDesiredStartTime", "jobDesiredEndTime"].forEach(id => {
    document.getElementById(id).disabled = consultation;
    document.getElementById(id).required = !consultation;
  });
  document.getElementById("jobDesiredDatetime").value = getDesiredDatetimeValue();
}

function getDesiredDatetimeValue() {
  if (document.getElementById("jobDesiredDateMode").value === "consultation") return "日時は応相談";
  const date = document.getElementById("jobDesiredDate").value;
  const start = document.getElementById("jobDesiredStartTime").value;
  const end = document.getElementById("jobDesiredEndTime").value;
  if (!date || !start || !end) return "";
  const [year, month, day] = date.split("-");
  return `${year}年${month}月${day}日 ${start}〜${end}`;
}

function inferJobWorkPreferences(desiredDatetime, workDate) {
  const values = [];
  if (String(desiredDatetime).includes("応相談")) {
    values.push("employment:consultation", "days:days_flexible", "time:time_flexible");
    return values;
  }
  values.push("employment:scheduled");
  const date = new Date(`${workDate}T12:00:00`);
  if (!Number.isNaN(date.getTime())) {
    const day = date.getDay();
    values.push(day === 0 || day === 6 ? "days:weekend" : "days:weekday");
  }
  const timeMatch = String(desiredDatetime).match(/(\d{1,2}):\d{2}/);
  const hour = timeMatch ? Number(timeMatch[1]) : NaN;
  if (Number.isFinite(hour)) {
    values.push(hour >= 5 && hour < 12
      ? "time:morning"
      : hour >= 12 && hour < 17
        ? "time:afternoon"
        : "time:evening");
  }
  return values;
}

function setDesiredDatetimeValue(value) {
  const text = String(value || "");
  const dateMatch = text.match(/(20\d{2})年(\d{1,2})月(\d{1,2})日/) ||
    text.match(/(20\d{2})[-/](\d{1,2})[-/](\d{1,2})/);
  const timeMatch = text.match(/(\d{2}:\d{2})\s*[〜~-]\s*(\d{2}:\d{2})/);
  const specific = Boolean(dateMatch && timeMatch);
  document.getElementById("jobDesiredDateMode").value = specific ? "specific" : "consultation";
  document.getElementById("jobDesiredDate").value = specific
    ? `${dateMatch[1]}-${dateMatch[2].padStart(2, "0")}-${dateMatch[3].padStart(2, "0")}`
    : "";
  document.getElementById("jobDesiredStartTime").value = specific ? timeMatch[1] : "";
  document.getElementById("jobDesiredEndTime").value = specific ? timeMatch[2] : "";
  updateDesiredDatetimeFields();
}

function getJobLocationPrefectures() {
  const location = getLocationPreferencesFromForm("jobLocationPrefecture", "jobLocation");
  return PREFECTURES.filter(prefecture => location.includes(prefecture));
}

function updateJobWorkPrefecture() {
  const prefectures = getJobLocationPrefectures();
  document.getElementById("jobWorkPrefecture").value =
    prefectures.length === 1 ? prefectures[0] : "";
  updateMinimumWageNotice();
}

function getJapanDateString(date = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Tokyo", year: "numeric", month: "2-digit", day: "2-digit"
  }).format(date);
}

function getJobExpiryDate(desiredDatetime) {
  const text = String(desiredDatetime || "");
  const isoMatch = text.match(/\b(20\d{2})[-/](\d{1,2})[-/](\d{1,2})\b/);
  const japaneseMatch = text.match(/(\d{1,2})月(\d{1,2})日/);
  const now = new Date();
  const today = getJapanDateString(now);
  let candidate = "";
  if (isoMatch) {
    candidate = `${isoMatch[1]}-${isoMatch[2].padStart(2, "0")}-${isoMatch[3].padStart(2, "0")}`;
  } else if (japaneseMatch) {
    let year = now.getFullYear();
    candidate = `${year}-${japaneseMatch[1].padStart(2, "0")}-${japaneseMatch[2].padStart(2, "0")}`;
    if (candidate < today) candidate = `${year + 1}-${japaneseMatch[1].padStart(2, "0")}-${japaneseMatch[2].padStart(2, "0")}`;
  }
  if (candidate && candidate >= today) return candidate;
  const fallback = new Date(now);
  fallback.setDate(fallback.getDate() + 29);
  return getJapanDateString(fallback);
}

async function updateMinimumWageNotice() {
  const notice = document.getElementById("jobMinimumWageNotice");
  const amount = Number(document.getElementById("jobSimplePayAmount").value);
  const prefectures = getJobLocationPrefectures();
  const prefecture = prefectures.length === 1 ? prefectures[0] : "";
  document.getElementById("jobWorkPrefecture").value = prefecture;
  const payType = document.getElementById("jobSimplePayType").value === "hourly" ? "hourly" : "daily";
  if (getSelectedJobLane() === "outsourcing") {
    notice.classList.add("hidden");
    return;
  }
  if (!Number.isInteger(amount) || amount <= 0 || !PREFECTURES.includes(prefecture)) {
    notice.classList.add("hidden");
    notice.textContent = "";
    return;
  }
  const { data, error } = await supabaseClient.rpc("validate_spot_job_wage", {
    p_prefecture: prefecture,
    p_work_date: getJobExpiryDate(document.getElementById("jobDesiredDatetime").value),
    p_pay_type: payType,
    p_pay_amount: amount,
    p_start_time: getSelectedJobLane() === "outsourcing" ? null : document.getElementById("jobDesiredStartTime").value || null,
    p_end_time: getSelectedJobLane() === "outsourcing" ? null : document.getElementById("jobDesiredEndTime").value || null,
    p_break_minutes: getSelectedJobLane() === "outsourcing" ? null : 0,
    p_category: "other"
  });
  if (error) {
    console.error("最低賃金情報を確認できませんでした:", error);
    notice.classList.add("hidden");
    return;
  }
  notice.textContent = data?.below_minimum_wage ? data.message : "";
  notice.classList.toggle("hidden", !data?.below_minimum_wage);
}

async function fetchJobs() {
  const jobColumns = 'id, title, location, salary, duties, desired_datetime, capacity, work_style, work_preferences, start_time, end_time, break_minutes, overtime_details, allowance_details, pay_type, reward_unit, job_lane, business_verification_url, work_setting, pay_amount, pay_amount_max, pay_condition_details, required_licenses, preferred_licenses, experience_requirement, experience_requirement_details, tags, image_url, image_urls, category, work_date, work_prefecture, payment_method, payment_methods, moderation_status, moderation_note, owner_id, is_closed, is_hidden, hidden_reason, expires_at, created_at, updated_at';
  const legacyJobColumns = jobColumns.replace(", image_urls", "");
  const pageSize = 1000;
  const loadPages = async columns => {
    const rows = [];
    for (let from = 0; ; from += pageSize) {
      const result = await supabaseClient
        .from('published_jobs')
        .select(columns)
        .order('id', { ascending: false })
        .range(from, from + pageSize - 1);
      if (result.error) return { rows, error: result.error };
      rows.push(...(result.data || []));
      if ((result.data || []).length < pageSize) break;
    }
    return { rows, error: null };
  };
  let result = await loadPages(jobColumns);
  const missingImageUrlsColumn = result.error &&
    ["42703", "PGRST204"].includes(result.error.code) &&
    result.error.message.includes("image_urls");
  if (missingImageUrlsColumn) {
    jobImagesSchemaReady = false;
    result = await loadPages(legacyJobColumns);
  } else if (!result.error) {
    jobImagesSchemaReady = true;
  }

  if (result.error) {
    console.error("データ取得エラー:", result.error);
    cachedJobs = [];
    const list = document.getElementById("jobList");
    const message = document.createElement("p");
    message.className = "rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800";
    message.setAttribute("role", "alert");
    message.textContent = ["42703", "PGRST204"].includes(result.error.code)
      ? "お仕事一覧を読み込めません。最新のDB移行SQLをSupabaseで実行済みか確認してください。"
      : `お仕事一覧を読み込めませんでした: ${result.error.message}`;
    list.replaceChildren(message);
    return false;
  }
  cachedJobs = result.rows.map(job => ({
    ...job,
    image_urls: Array.isArray(job.image_urls) ? job.image_urls : job.image_url ? [job.image_url] : []
  }));
  await loadEmployerPublicProfiles(cachedJobs.map(job => job.owner_id));
  renderJobList();
  renderEmployerDashboard();
  renderAccountDashboard();
  openSharedJobFromUrl();
  return true;
}

let sharedJobHandled = false;
function openSharedJobFromUrl() {
  if (sharedJobHandled) return;
  sharedJobHandled = true;
  const sharedId = new URLSearchParams(location.search).get("job");
  if (!sharedId) return;
  if (cachedJobs.some(job => String(job.id) === sharedId)) {
    openModal(sharedId);
  } else {
    alert("このお仕事は見つかりませんでした。掲載が終了したか、非公開になっている可能性があります。");
  }
}

// お仕事投稿・編集（Supabaseへ保存）
async function publishJob() {
  if (!currentUser || accountType !== "employer") {
    setAuthMessage("お仕事を管理するには「お仕事をお願いする方」アカウントでログインしてください。", true);
    return;
  }

  const title = document.getElementById("jobTitle").value.trim();
  const existingJob = jobMetadataSource || (editingJobId === null
    ? null
    : cachedJobs.find(job => String(job.id) === String(editingJobId)));
  const workCategory = existingJob?.category || "other";
  const jobLane = getSelectedJobLane();
  const businessVerificationUrl = document.getElementById("jobBusinessVerificationUrl").value.trim();
  const workSetting = document.querySelector('input[name="jobWorkSetting"]:checked')?.value || "public_place";
  updateDesiredDatetimeFields();
  const desiredDatetime = document.getElementById("jobDesiredDatetime").value.trim();
  const workDate = getJobExpiryDate(desiredDatetime);
  const paymentMethods = ["cash_on_site"];
  const location = getLocationPreferencesFromForm("jobLocationPrefecture", "jobLocation").trim();
  const workPrefectures = getJobLocationPrefectures();
  const workPrefecture = workPrefectures.length === 1 ? workPrefectures[0] : "";
  const duties = document.getElementById("jobDuties").value.trim();
  const capacity = existingJob?.capacity || 1;
  const simplePayType = document.getElementById("jobSimplePayType").value;
  if (jobLane === "outsourcing" && simplePayType !== "completion") {
    alert("お手伝い依頼は1件あたり（完了払い）で登録してください。");
    return;
  }
  if (jobLane === "part_time" && (!businessVerificationUrl || !/^https:\/\//i.test(businessVerificationUrl))) {
    alert("アルバイト求人には店舗・企業の公式サイトまたはGoogleマップURLを入力してください。");
    return;
  }
  const riskyJobWarnings = getBlockedContentWarnings(`${title} ${duties}`);
  if (riskyJobWarnings.length) {
    alert(`危険な取引につながる表現（${riskyJobWarnings.join("・")}）があります。内容を修正してください。`);
    return;
  }
  const payType = simplePayType === "hourly" ? "hourly" : "daily";
  const payAmountValue = document.getElementById("jobSimplePayAmount").value;
  const payAmount = payAmountValue ? Number(payAmountValue) : null;
  const payAmountMax = null;
  const startTime = jobLane === "outsourcing" ? null : document.getElementById("jobDesiredStartTime").value || null;
  const endTime = jobLane === "outsourcing" ? null : document.getElementById("jobDesiredEndTime").value || null;
  const breakMinutes = jobLane === "outsourcing" ? null : 0;
  if (!title) {
    alert("募集タイトルは必須項目です。");
    return;
  }

  if (!duties) {
    alert("依頼内容・条件は必須項目です。");
    return;
  }
  if (!desiredDatetime) {
    alert("希望日時は必須項目です。");
    return;
  }
  if (document.getElementById("jobDesiredDateMode").value === "specific" &&
      document.getElementById("jobDesiredStartTime").value === document.getElementById("jobDesiredEndTime").value) {
    alert("開始時刻と終了時刻を正しく選択してください。");
    return;
  }

  if (!PREFECTURES.includes(workPrefecture)) {
    alert("作業場所は1つの都道府県内で選択してください。都道府県をまたぐ場合は募集を分けてください。");
    return;
  }

  if (!["completion", "hourly", "daily"].includes(simplePayType) ||
      !Number.isInteger(payAmount) || payAmount <= 0 || payAmount > 100000000) {
    alert("報酬額を1〜100,000,000円の整数で入力してください。");
    return;
  }
  if (!document.getElementById("jobTermsConsent").checked) {
    alert("規約・最低賃金法およびトラブル対応への同意が必要です。");
    return;
  }

  if (!location) {
    alert("勤務地を入力してください。番地など個人宅を特定できる情報は入力しないでください。");
    return;
  }
  if (PREFECTURES.some(prefecture => prefecture !== workPrefecture && location.includes(prefecture))) {
    alert("勤務地と作業場所の都道府県を一致させてください。");
    return;
  }

  if (title.length > 80 || location.length > 500 || duties.length > 2000 ||
      desiredDatetime.length > 200) {
    alert("入力欄の文字数上限を超えています。お仕事情報を短くして再度お試しください。");
    return;
  }

  if (!jobImagesSchemaReady && pendingJobImageFiles.length) {
    alert("写真を登録するには、README記載の写真用SQLをSupabaseで実行してください。");
    return;
  }

  const { data: wageCheck, error: wageError } = jobLane === "part_time"
    ? await supabaseClient.rpc("validate_spot_job_wage", {
        p_prefecture: workPrefecture, p_work_date: workDate, p_pay_type: payType,
        p_pay_amount: payAmount,
        p_start_time: startTime,
        p_end_time: endTime,
        p_break_minutes: breakMinutes,
        p_category: workCategory
      })
    : { data: { valid: true }, error: null };
  if (wageError || !wageCheck?.valid) {
    alert(`給与条件を確認できませんでした: ${wageError?.message || wageCheck?.message || "最低賃金の設定を確認してください。"}`);
    return;
  }
  if (jobLane === "part_time" && wageCheck?.below_minimum_wage) {
    alert(`アルバイト求人は最低賃金以上で投稿してください。\n${wageCheck.message}`);
    return;
  }

  const rewardUnitLabel = {
    completion: "1回あたり（完了払い）",
    hourly: "時給",
    daily: "日給"
  }[simplePayType];
  const salary = `${rewardUnitLabel} ${payAmount.toLocaleString("ja-JP")}円`;
  let uploadedImages;
  try {
    uploadedImages = jobImagesSchemaReady
      ? await uploadPendingJobImages()
      : { urls: [], paths: [] };
  } catch (error) {
    alert(`写真をアップロードできませんでした: ${error.message}`);
    return;
  }
  const oldImages = editingJobId === null
    ? []
    : getJobImages(cachedJobs.find(job => String(job.id) === String(editingJobId)) || {});
  const imageUrls = [...retainedJobImageUrls, ...uploadedImages.urls];

  const jobData = {
    title, location, salary, duties, desired_datetime: desiredDatetime, capacity,
    category: workCategory,
    work_date: workDate,
    work_prefecture: workPrefecture,
    payment_method: paymentMethods[0],
    payment_methods: paymentMethods,
    pay_type: payType,
    reward_unit: simplePayType,
    job_lane: jobLane,
    business_verification_url: jobLane === "part_time" ? businessVerificationUrl : null,
    work_setting: jobLane === "outsourcing" ? workSetting : "shop_workplace",
    pay_amount: payAmount,
    pay_amount_max: null,
    start_time: startTime,
    end_time: endTime,
    break_minutes: breakMinutes,
    work_style: existingJob?.work_style || "regular",
    work_preferences: inferJobWorkPreferences(desiredDatetime, workDate),
    overtime_details: existingJob?.overtime_details || "",
    allowance_details: existingJob?.allowance_details || "",
    pay_condition_details: existingJob?.pay_condition_details || "",
    required_licenses: existingJob?.required_licenses || [],
    preferred_licenses: existingJob?.preferred_licenses || [],
    experience_requirement: existingJob?.experience_requirement || "none",
    experience_requirement_details: existingJob?.experience_requirement_details || "",
    tags: existingJob?.tags || [],
    image_url: imageUrls[0] || null,
    ...(jobImagesSchemaReady && { image_urls: imageUrls }),
    ...(!editingJobId && { owner_id: currentUser.id })
  };

  const query = supabaseClient.from('published_jobs');
  const result = editingJobId
    ? await query.update(jobData).eq('id', editingJobId).eq('owner_id', currentUser.id).select("id").maybeSingle()
    : await query.insert([jobData]).select("id").single();

  if (result.error || !result.data) {
    const cleanupError = uploadedImages.paths.length
      ? (await supabaseClient.storage.from("job-media").remove(uploadedImages.paths)).error
      : null;
    if (cleanupError) console.error("保存に失敗したお仕事の写真の後片付けに失敗しました:", cleanupError);
    alert(`${editingJobId ? "更新" : "投稿"}に失敗しました: ${result.error?.message || "対象のお仕事を更新できませんでした。"}`);
    return;
  }

  const wasEditing = editingJobId !== null;
  const removedImages = oldImages.filter(url => !imageUrls.includes(url));
  const cleanupFailures = await deleteUnreferencedJobImages(removedImages, wasEditing ? editingJobId : null);
  cancelJobEdit();

  const refreshed = await fetchJobs();
  const savedJob = cachedJobs.find(job => String(job.id) === String(result.data.id));
  const saveMessage = !refreshed
    ? "保存しましたが、状態を確認できませんでした。画面を再読み込みしてください。"
    : savedJob?.moderation_status === "pending"
      ? "審査申請を受け付けました。確認後に一覧へ公開されます。"
      : savedJob?.moderation_status === "rejected"
        ? "保存しました。再審査に出すには、却下理由を確認して内容を修正してください。"
        : "お仕事情報を保存しました。";
  alert(`${saveMessage}${cleanupFailures.length ? "\n一部の不要な写真を整理できませんでした。時間をおいて再度お試しください。" : ""}`);
  if (!wasEditing) {
    if (PILOT_MODE) await showPilotLinePrompt();
    confetti({
      particleCount: 150,
      spread: 70,
      origin: { y: 0.6 },
      colors: ['#2563eb', '#3b82f6', '#60a5fa', '#ffffff']
    });
  }
  document.getElementById("myPageOverlayContent").scrollTop = 0;
  window.scrollTo({ top: 0, behavior: "instant" });
}

function editJob(id) {
  const job = cachedJobs.find(item => item.id === id);
  if (!currentUser || accountType !== "employer" || !job || job.owner_id !== currentUser.id) return;

  if (!dashboardOpen) openAccountPanel();
  showEmployerDashboardView("job-editor");
  document.getElementById("jobAdvancedDetails").open = true;
  document.getElementById("jobLocationPreferences").open = true;
  editingJobId = id;
  jobMetadataSource = null;
  document.getElementById("jobTitle").value = job.title || "";
  document.getElementById("jobWorkCategory").value = job.category || "other";
  const lane = job.job_lane === "outsourcing" || (!job.job_lane && job.reward_unit === "completion")
    ? "outsourcing"
    : "part_time";
  document.querySelector(`input[name="jobLane"][value="${lane}"]`).checked = true;
  updateJobLaneUI();
  document.getElementById("jobBusinessVerificationUrl").value = job.business_verification_url || "";
  document.querySelector(`input[name="jobWorkSetting"][value="${job.work_setting || "public_place"}"]`)?.click();
  setDesiredDatetimeValue(job.desired_datetime ||
    (job.work_date ? `${job.work_date} 00:00〜23:59` : ""));
  setCheckedValues("jobPaymentMethod", Array.isArray(job.payment_methods) && job.payment_methods.length
    ? job.payment_methods
    : PAYMENT_METHOD_KEYS.includes(job.payment_method) ? [job.payment_method] : []);
  document.getElementById("jobWorkPrefecture").value = job.work_prefecture || "";
  setCheckedValues("jobWorkPreference", job.work_preferences);
  setJobImagesForEdit(job);

  setLocationPreferences(
    job.location || "",
    "jobLocationPrefecture",
    "jobLocation",
    "jobLocationPrefectureOptions",
    "jobLocationPrefecture"
  );
  updateJobWorkPrefecture();
  document.getElementById("jobStartTime").value = job.start_time || "";
  document.getElementById("jobEndTime").value = job.end_time || "";
  document.getElementById("jobBreakMinutes").value = job.break_minutes ?? "";
  document.getElementById("jobOvertimeDetails").value = job.overtime_details || "";
  document.getElementById("jobAllowanceDetails").value = job.allowance_details || "";
  const payTypeSelect = document.getElementById("jobPayType");
  const payType = getJobPayType(job);
  if (payType === "monthly" && !Array.from(payTypeSelect.options).some(option => option.value === "monthly")) {
    const legacyMonthlyOption = new Option("月給（既存募集）", "monthly");
    legacyMonthlyOption.dataset.legacy = "true";
    payTypeSelect.add(legacyMonthlyOption);
  }
  payTypeSelect.value = payType;
  const payAmount = getJobPayAmount(job);
  document.getElementById("jobPayAmount").value = payAmount > 0 ? String(payAmount) : "";
  document.getElementById("jobSimplePayAmount").value = payAmount > 0 ? String(payAmount) : "";
  document.getElementById("jobSimplePayType").value =
    ["completion", "hourly", "daily"].includes(job.reward_unit)
      ? job.reward_unit
      : getJobRewardUnit(job);
  document.getElementById("jobTermsConsent").checked = false;
  document.getElementById("jobPayAmountMax").value = job.pay_amount_max ?? "";
  document.getElementById("jobPayConditionDetails").value = job.pay_condition_details || "";
  const requiredLicenses = Array.isArray(job.required_licenses) ? [...new Set(job.required_licenses)] : [];
  const requiredLicenseSet = new Set(requiredLicenses);
  const preferredLicenses = (Array.isArray(job.preferred_licenses) ? [...new Set(job.preferred_licenses)] : [])
    .filter(license => !requiredLicenseSet.has(license));
  setCheckedValues("jobRequiredLicense", requiredLicenses);
  setCheckedValues("jobPreferredLicense", preferredLicenses);
  document.getElementById("jobExperienceRequirement").value = job.experience_requirement || "none";
  document.getElementById("jobExperienceRequirementDetails").value = job.experience_requirement_details || "";
  document.getElementById("jobDuties").value = job.duties || "";
  document.getElementById("jobCapacity").value = getCapacityOptionValue(job.capacity);
  const legacyLocation = parseLocationPreferences(job.location || "").otherLocations.length > 0;
  document.getElementById("jobLocationLegacyNotice").classList.toggle("hidden", !legacyLocation);
  const jobTags = getNormalizedJobTags(job.tags);
  setCheckedValues("jobTag", jobTags);
  document.getElementById("jobFormHeading").innerText = "お仕事情報を編集";
  document.getElementById("jobSubmitButton").innerText = "再審査に出す";
  document.getElementById("cancelEditButton").classList.remove("hidden");
  document.getElementById("cancelEditButton").innerText = "編集をキャンセル";
  document.getElementById("employerJobForm").classList.remove("hidden");
  updateMinimumWageNotice();
  document.getElementById("myPageOverlayContent").scrollTop = 0;
  document.getElementById("jobTitle").focus({ preventScroll: true });
}

function duplicateJob(id) {
  if (PILOT_MODE) {
    alert("テスト運用中は募集の複製を利用できません。");
    return;
  }
  const job = cachedJobs.find(item => item.id === id);
  if (!currentUser || accountType !== "employer" || !job || job.owner_id !== currentUser.id) return;
  editJob(id);
  editingJobId = null;
  jobMetadataSource = job;
  document.getElementById("jobFormHeading").innerText = "お仕事を複製して新規投稿";
  document.getElementById("jobSubmitButton").innerText = "🔥 この内容で新しく掲載する";
  document.getElementById("cancelEditButton").innerText = "キャンセル";
}

function openEmployerJobForm() {
  if (!currentUser || accountType !== "employer") return;
  if (!dashboardOpen) openAccountPanel();
  cancelJobEdit();
  showEmployerDashboardView("job-editor");
  document.getElementById("jobLocationPreferences").open = true;
  document.getElementById("cancelEditButton").classList.remove("hidden");
  document.getElementById("cancelEditButton").innerText = "キャンセル";
  document.getElementById("employerJobForm").classList.remove("hidden");
  const employerProfile = getEmployerPublicProfile(currentUser.id);
  document.getElementById("jobBusinessVerificationUrl").value =
    employerProfile?.business_verification_url || "";
  document.getElementById("myPageOverlayContent").scrollTop = 0;
  document.getElementById("jobTitle").focus({ preventScroll: true });
}

function handleJobPostingCta(event) {
  if (!currentUser || accountType !== "employer") return;
  event.preventDefault();
  openEmployerJobForm();
}

function cancelJobEdit() {
  editingJobId = null;
  jobMetadataSource = null;
  document.getElementById("employerJobForm").classList.add("hidden");
  document.getElementById("cancelEditButton").classList.add("hidden");
  document.getElementById("jobTitle").value = "";
  document.getElementById("jobWorkCategory").value = "";
  document.querySelector('input[name="jobLane"][value="part_time"]').checked = true;
  document.getElementById("jobBusinessVerificationUrl").value = "";
  document.querySelector('input[name="jobWorkSetting"][value="public_place"]').checked = true;
  updateJobLaneUI();
  document.getElementById("jobDesiredDateMode").value = "specific";
  document.getElementById("jobDesiredDate").value = "";
  document.getElementById("jobDesiredStartTime").value = "";
  document.getElementById("jobDesiredEndTime").value = "";
  updateDesiredDatetimeFields();
  setCheckedValues("jobPaymentMethod", ["cash_on_site"]);
  document.getElementById("jobWorkPrefecture").value = "";
  setCheckedValues("jobWorkPreference", []);
  resetJobImages();

  setLocationPreferences(
    "",
    "jobLocationPrefecture",
    "jobLocation",
    "jobLocationPrefectureOptions",
    "jobLocationPrefecture"
  );
  document.getElementById("jobStartTime").value = "";
  document.getElementById("jobEndTime").value = "";
  document.getElementById("jobBreakMinutes").value = "";
  document.getElementById("jobOvertimeDetails").value = "";
  document.getElementById("jobAllowanceDetails").value = "";
  const payTypeSelect = document.getElementById("jobPayType");
  const legacyMonthlyOption = payTypeSelect.querySelector('option[data-legacy="true"]');
  if (legacyMonthlyOption) legacyMonthlyOption.remove();
  payTypeSelect.value = "";
  document.getElementById("jobPayAmount").value = "";
  document.getElementById("jobSimplePayAmount").value = "";
  document.getElementById("jobSimplePayType").value = "hourly";
  updateJobLaneUI();
  document.getElementById("jobTermsConsent").checked = false;
  document.getElementById("jobMinimumWageNotice").classList.add("hidden");
  document.getElementById("jobPayAmountMax").value = "";
  document.getElementById("jobPayConditionDetails").value = "";
  setCheckedValues("jobRequiredLicense", []);
  setCheckedValues("jobPreferredLicense", []);
  document.getElementById("jobExperienceRequirement").value = "none";
  document.getElementById("jobExperienceRequirementDetails").value = "";
  document.getElementById("jobDuties").value = "";
  document.getElementById("jobCapacity").value = "1";
  document.getElementById("jobLocationLegacyNotice").classList.add("hidden");
  document.querySelectorAll('input[name="jobTag"]').forEach(cb => cb.checked = false);
  document.getElementById("jobFormHeading").innerText = "地域のお手伝いを募集";
  document.getElementById("jobSubmitButton").innerText = "審査に出す";
  document.getElementById("jobAdvancedDetails").open = true;
  document.getElementById("jobLocationPreferences").open = false;
  if (dashboardOpen) showEmployerDashboardView("jobs");
}

async function toggleJobClosed(id) {
  const job = cachedJobs.find(item => item.id === id);
  if (!currentUser || accountType !== "employer" || !job || job.owner_id !== currentUser.id) return;

  const isClosed = Boolean(job.is_closed);
  const action = isClosed ? "募集を再開" : "募集を終了";
  if (!confirm(`「${job.title}」の${action}をしますか？`)) return;

  const { error } = await supabaseClient
    .from('published_jobs')
    .update({ is_closed: !isClosed })
    .eq('id', id)
    .eq('owner_id', currentUser.id);

  if (error) {
    alert(`${action}に失敗しました: ${error.message}`);
    return;
  }

  await fetchJobs();
  if (selectedJob && selectedJob.id === id) openModal(id);
}

// プロフィール保存

async function deleteJob(id) {
  const job = cachedJobs.find(item => item.id === id);
  if (!currentUser || accountType !== "employer" || !job || job.owner_id !== currentUser.id) return;
  if (!confirm("この募集を終了しますか？応募履歴とメッセージは相手側に残ります。")) return;

  const { error } = await supabaseClient
    .rpc('close_job_and_applications', { p_job_id: id });

  if (error) {
    alert("募集の終了に失敗しました: " + error.message);
    return;
  }

  await fetchJobs();
  closeModal();
}
