function updateNotificationIndicators() {
  const unreadCount = currentUser && !appNotificationsError
    ? getVisibleNotifications().filter(notification => !notification.read_at).length
    : 0;
  updateHeaderAccountButton(unreadCount);
}

function renderLoginNotificationBanner() {
  updateNotificationIndicators();

  const banner = document.getElementById("loginNotificationBanner");
  if (!banner || loginNotificationBannerDismissed || !currentUser || !accountType || appNotificationsError) {
    banner?.classList.add("hidden");
    return;
  }
  const pendingContactCount = accountType === "seeker"
    ? seekerContactRequests.filter(request => request.status === "pending").length
    : 0;
  const unreadCount = getVisibleNotifications().filter(notification => !notification.read_at).length;
  const expiringJobCount = accountType === "employer"
    ? cachedJobs.filter(job => job.owner_id === currentUser.id && !job.is_closed && getJobExpiryStatus(job)?.warning).length
    : 0;
  if (!pendingContactCount && !unreadCount && !expiringJobCount) {
    banner.classList.add("hidden");
    return;
  }
  const messages = [];
  if (pendingContactCount) messages.push(`お仕事を探す方からの連絡が${pendingContactCount}件届いています。`);
  if (unreadCount) messages.push(`新しいお知らせが${unreadCount}件あります。`);
  if (expiringJobCount) messages.push(`掲載期限が近いお仕事が${expiringJobCount}件あります。`);
  document.getElementById("loginNotificationMessage").innerText =
    `${messages.join("")}${PILOT_MODE && !PILOT_APPLICATION_EMAILS_ENABLED ? "テスト運用中は通知メールを送信しません。マイページでご確認ください。" : "メールが届かない場合があるため、マイページでもご確認ください。"}`;
  banner.classList.remove("hidden");
}

function dismissLoginNotificationBanner() {
  loginNotificationBannerDismissed = true;
  document.getElementById("loginNotificationBanner").classList.add("hidden");
}

function getVisibleNotifications() {
  return appNotifications.filter(notification => {
    if (accountType !== "employer" || !["job_application", "application_message"].includes(notification.event_type)) {
      return true;
    }
    const applicationId = notification.event_type === "application_message"
      ? notification.context_id
      : notification.related_id;
    const application = accountApplications.find(item => String(item.id) === String(applicationId));
    return !application || application.status !== "withdrawn";
  });
}

    let applicationNotificationReturnFocus = null;
    let openApplicationNotificationId = null;

    function renderNotifications(containerId, statusId) {
  const container = document.getElementById(containerId);
  const status = document.getElementById(statusId);
  if (!container || !status) return;
  const notificationError = appNotificationsError ||
    (accountType === "seeker" ? seekerContactRequestsError : "");
  const notificationStatusText = [
    appNotificationsError,
    accountType === "seeker" ? seekerContactRequestsError : "",
    accountType === "employer" ? employerContactRequestsError : ""
  ].filter(Boolean).join(" ");
  status.innerText = notificationStatusText;
  status.classList.toggle("hidden", !notificationStatusText);
  const notifications = getVisibleNotifications().sort((left, right) => {
    const readOrder = Number(Boolean(left.read_at)) - Number(Boolean(right.read_at));
    if (readOrder !== 0) return readOrder;
    return new Date(right.created_at).getTime() - new Date(left.created_at).getTime();
  });
  const unreadNotifications = notifications.filter(notification => !notification.read_at);
  const readNotifications = notifications.filter(notification => notification.read_at);
  const renderNotificationGroup = (groupTitle, groupNotifications, isRead) => groupNotifications.length
    ? `<section aria-label="${groupTitle}" class="mb-6 last:mb-0">
      <h3 class="mb-3 text-sm font-bold ${isRead ? "text-gray-500" : "text-blue-800"}">${groupTitle}（${groupNotifications.length}件）</h3>
      ${groupNotifications.map(notification => `
      <article class="p-5 rounded-2xl border border-gray-100 shadow-sm mb-3 transition-all ${notification.read_at ? "bg-white" : "bg-blue-50/40 border-blue-100"}">
        <div class="flex items-start justify-between gap-3">
          <div class="min-w-0">
            <div class="flex flex-wrap items-center gap-2 mb-1">
              <span class="flex h-2 w-2 rounded-full ${notification.read_at ? "bg-gray-300" : "bg-blue-600 animate-pulse"}"></span>
              <p class="font-black text-gray-900">${escapeHtml(String(notification.title || "通知"))}</p>
              <span class="rounded-full px-2 py-0.5 text-[10px] font-bold ${notification.read_at ? "bg-gray-100 text-gray-600" : "bg-blue-100 text-blue-800"}">${notification.read_at ? "通知既読" : "通知未読"}</span>
            </div>
            ${["job_application", "application_message", "application_reviewed"].includes(notification.event_type)
              ? renderApplicationNotificationDetails(notification)
              : `<p class="mt-1 text-sm text-gray-600 leading-relaxed">${escapeHtml(notification.event_type === "contact_reply" ? "応募者から届いた連絡への返信です。" : String(notification.body || ""))}</p>`}
            <p class="mt-2 text-[10px] font-bold text-gray-400 uppercase tracking-widest">${formatDashboardDate(notification.created_at)}</p>
            ${notification.event_type === "contact_request" ? renderContactRequestNotification(notification.related_id) : ""}
            ${notification.event_type === "contact_reply" ? renderContactReplyNotification(notification.related_id) : ""}
            ${["job_application", "application_message", "application_reviewed"].includes(notification.event_type)
              ? `<button type="button" data-application-notification-id="${escapeHtml(String(notification.event_type === "application_message" ? notification.context_id || "" : notification.related_id || ""))}" onclick="openApplicationNotification('${escapeHtml(String(notification.event_type === "application_message" ? notification.context_id || "" : notification.related_id || ""))}', '${escapeHtml(String(notification.id))}', this)" class="mt-3 min-h-10 rounded-lg bg-blue-600 px-3 py-2 text-xs font-bold text-white hover:bg-blue-700">応募内容とメッセージを見る</button>`
              : ""}
          </div>
          ${["job_application", "application_message", "application_reviewed"].includes(notification.event_type)
            ? ""
            : notification.read_at
            ? ""
            : `<button type="button" onclick="markNotificationRead('${escapeHtml(String(notification.id))}')" class="shrink-0 rounded-xl bg-blue-600 px-3 py-1.5 text-[10px] font-bold text-white hover:bg-blue-700 transition-all shadow-md shadow-blue-100">${notification.legacy ? "確認" : "既読にする"}</button>`}
        </div>
      </article>
    `).join("")}
    </section>`
    : "";
  container.innerHTML = notificationError
    ? ""
    : notifications.length
    ? `<p class="mb-4 text-xs text-gray-500">通知を確認したかどうかの表示です。応募のお仕事確定とは別の状態です。</p>
      ${renderNotificationGroup("未読のお知らせ", unreadNotifications, false)}
      ${renderNotificationGroup("既読のお知らせ", readNotifications, true)}`
    : '<div class="text-center py-10 bg-gray-50 rounded-2xl border border-dashed border-gray-200"><p class="text-xs text-gray-400">新しい通知はありません。</p></div>';
}

function renderApplicationNotificationDetails(notification) {
  const applicationId = notification.event_type === "application_message"
    ? notification.context_id
    : notification.related_id;
  const application = accountApplications.find(item =>
    String(item.id) === String(applicationId)
  );
  if (!application) {
    return `<p class="mt-1 text-sm text-gray-600 leading-relaxed">${escapeHtml(String(notification.body || ""))}</p>`;
  }
  const applicantDetail = accountType === "employer"
    ? `<div><dt class="inline font-medium text-gray-500">応募者：</dt><dd class="inline font-bold text-gray-800">${escapeHtml(String(application.applicant_name || "名前未登録"))}</dd></div>`
    : "";
  return `
    <dl class="mt-2 grid grid-cols-1 gap-1 rounded-lg bg-white/80 p-3 text-sm sm:grid-cols-2">
      ${applicantDetail}
      <div><dt class="inline font-medium text-gray-500">お仕事：</dt><dd class="inline font-bold text-gray-800">${escapeHtml(String(application.job_title || "お仕事"))}</dd></div>
    </dl>
  `;
}

function renderContactReplyNotification(requestId) {
  const request = employerContactRequests.find(item => item.id === requestId);
  if (!request) return '<p class="mt-2 text-xs text-amber-800">返信内容を読み込めませんでした。画面を再読み込みしてください。</p>';
  return request.status === "responded"
    ? `<p class="mt-3 whitespace-pre-wrap break-words rounded-lg bg-white p-3 text-sm text-gray-800">${escapeHtml(String(request.seeker_reply || ""))}</p>`
    : '<p class="mt-3 rounded-lg bg-white p-3 text-sm text-gray-600">応募者は連絡を見送りました。</p>';
}

function openApplicationNotification(applicationId, notificationId, trigger) {
  const application = accountApplications.find(item =>
    String(item.id) === String(applicationId)
  );
  const canAccessApplication = accountType === "employer"
    ? application?.status !== "withdrawn" &&
      cachedJobs.some(job => job.owner_id === currentUser?.id && String(job.id) === String(application?.job_id))
    : accountType === "seeker" && application?.applicant_id === currentUser?.id;
  if (!currentUser || !application || !canAccessApplication) {
    const status = document.getElementById(accountType === "employer" ? "employerApplicationsStatus" : "dashboardApplicationsStatus");
    if (status) {
      status.innerText = "応募内容を確認できませんでした。画面を再読み込みしてください。";
      status.classList.remove("hidden");
    }
    return;
  }
  const overlay = document.getElementById("applicationDetailOverlay");
  const content = document.getElementById("applicationDetailContent");
  if (!overlay || !content) return;
  applicationNotificationReturnFocus = trigger instanceof HTMLElement ? trigger : null;
  openApplicationNotificationId = String(application.id);
  renderApplicationNotificationView(application);
  overlay.classList.remove("hidden");
  overlay.classList.add("flex");
  document.getElementById("applicationDetailClose").focus();
  if (notificationId) markNotificationRead(notificationId);
}

function renderApplicationNotificationView(application, messageStatus) {
  const content = document.getElementById("applicationDetailContent");
  if (!content) return;
  document.getElementById("applicationDetailTitle").innerText = "応募内容・メッセージ";
  if (accountType === "employer") {
    content.innerHTML = `${renderEmployerApplicationDetails(application)}
      ${messageStatus ? `<p role="status" aria-live="polite" class="mt-2 text-sm text-emerald-700">${escapeHtml(messageStatus)}</p>` : ""}`;
    hydrateApplicationTracking(content);
    return;
  }
  const employerId = cachedJobs.find(job => String(job.id) === String(application.job_id))?.owner_id;
  content.innerHTML = `
    <article class="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
      <div class="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 pb-4">
        <div>
          <h3 class="text-lg font-black text-gray-900">${escapeHtml(String(application.job_title || "お仕事"))}</h3>
          <p class="mt-1 text-xs text-gray-500">応募日時: ${formatDashboardDate(application.created_at)}</p>
        </div>
        <span class="inline-flex rounded-full px-3 py-1 text-[10px] font-black uppercase tracking-widest ${application.status === "withdrawn" ? "bg-rose-100 text-rose-800" : formatApplicationStatusClass(application.status)}">${application.status === "withdrawn" ? "取り下げ" : escapeHtml(formatApplicationStatus(application.status))}</span>
      </div>
      <p class="mb-4 text-sm text-gray-600">${escapeHtml(formatApplicationStatusDescription(application.status))}</p>
      ${application.dismissal_reason
        ? `<p class="mb-4 whitespace-pre-wrap rounded-xl border border-gray-200 bg-gray-50 p-4 text-sm text-gray-700"><span class="mb-1 block text-xs font-bold text-gray-500">対応不要の理由</span>${escapeHtml(String(application.dismissal_reason))}</p>`
        : ""}
      ${employerId && !blockedUserIds.includes(String(employerId))
        ? `<button type="button" onclick="blockUser('${escapeHtml(String(employerId))}')" class="mb-4 min-h-10 rounded-lg border border-gray-300 bg-white px-3 py-2 text-xs font-bold text-gray-700 hover:bg-gray-50">掲載者をブロック</button>`
        : ""}
      ${application.status === "pending"
        ? `<button type="button" onclick="withdrawApplication('${escapeHtml(String(application.id))}')" class="mb-4 min-h-11 w-full rounded-xl border border-rose-200 bg-white px-4 py-2 text-sm font-bold text-rose-700 hover:bg-rose-50">応募を取り消す</button>`
        : ""}
      ${!PILOT_MODE && application.status === "reviewed" && employerId
        ? `<button type="button" onclick="openReviewModal('${escapeHtml(String(application.id))}', '${escapeHtml(String(employerId))}', 'employer')" class="mb-4 rounded-lg border border-amber-100 bg-amber-50 px-3 py-2 text-xs font-black text-amber-600 hover:bg-amber-100">⭐ 掲載者を評価する</button>`
        : ""}
      ${renderApplicationConversation(application)}
      <p id="applicationDetailMessageStatus" role="status" aria-live="polite" class="mt-2 ${messageStatus ? "text-sm text-emerald-700" : "hidden text-sm"}">${escapeHtml(messageStatus || "")}</p>
    </article>
  `;
}

async function openApplicantPublicProfile(applicationId) {
  const application = accountApplications.find(item =>
    String(item.id) === String(applicationId)
  );
  const ownsApplication = application &&
    cachedJobs.some(job =>
      job.owner_id === currentUser?.id &&
      String(job.id) === String(application.job_id)
    );
  const content = document.getElementById("applicationDetailContent");
  if (!currentUser || accountType !== "employer" || !application ||
      application.status === "withdrawn" || !ownsApplication ||
      String(openApplicationNotificationId) !== String(application.id) || !content) return;

  const employerId = currentUser.id;
  const applicantId = application.applicant_id;
  document.getElementById("applicationDetailTitle").innerText = "応募した方のプロフィール";
  content.innerHTML = `
    <button type="button" onclick="returnToApplicationDetails('${escapeHtml(String(application.id))}')" class="mb-4 min-h-10 rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm font-bold text-gray-700 hover:bg-gray-50">← 応募内容に戻る</button>
    <p role="status" aria-live="polite" class="rounded-xl bg-blue-50 p-4 text-sm text-blue-800">公開プロフィールを確認しています...</p>
  `;

  let { data, error } = await supabaseClient
    .from("seeker_public_profiles")
    .select("job_type, location, pay_type, minimum_salary, salary_preferences, licenses, exp_years, experience_details, stamina, work_preferences, updated_at")
    .eq("user_id", applicantId)
    .maybeSingle();
  if (isMissingSalaryPreferencesColumnError(error)) {
    ({ data, error } = await supabaseClient
      .from("seeker_public_profiles")
      .select("job_type, location, pay_type, minimum_salary, licenses, exp_years, experience_details, stamina, work_preferences, updated_at")
      .eq("user_id", applicantId)
      .maybeSingle());
  }

  if (currentUser?.id !== employerId ||
      String(openApplicationNotificationId) !== String(application.id)) return;
  if (error) {
    console.error("応募者公開プロフィール読み込みエラー:", error);
    content.innerHTML = `
      <button type="button" onclick="returnToApplicationDetails('${escapeHtml(String(application.id))}')" class="mb-4 min-h-10 rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm font-bold text-gray-700 hover:bg-gray-50">← 応募内容に戻る</button>
      <div role="alert" class="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
        <p>プロフィールを読み込めませんでした: ${escapeHtml(error.message)}</p>
        <button type="button" onclick="openApplicantPublicProfile('${escapeHtml(String(application.id))}')" class="mt-3 font-bold underline">再読み込み</button>
      </div>
    `;
    return;
  }
  if (!data) {
    content.innerHTML = `
      <button type="button" onclick="returnToApplicationDetails('${escapeHtml(String(application.id))}')" class="mb-4 min-h-10 rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm font-bold text-gray-700 hover:bg-gray-50">← 応募内容に戻る</button>
      <article class="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-amber-950">
        <h3 class="text-lg font-black">掲載者向けプロフィールは公開されていません</h3>
        <p class="mt-2 text-sm leading-relaxed">この方は匿名プロフィールを掲載者向けに公開していないか、公開プロフィールを登録していません。応募時に共有された経験・資格・メッセージは、応募内容に戻って確認できます。</p>
      </article>
    `;
    return;
  }

  const pay = formatSalaryPreferences(data);
  const licenses = Array.isArray(data.licenses) && data.licenses.length
    ? data.licenses.map(license => `<span class="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-800">${escapeHtml(String(license))}</span>`).join("")
    : '<span class="text-sm text-gray-500">登録なし</span>';
  const workPreferences = getWorkPreferenceLabels(data.work_preferences);
  content.innerHTML = `
    <button type="button" onclick="returnToApplicationDetails('${escapeHtml(String(application.id))}')" class="mb-4 min-h-10 rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm font-bold text-gray-700 hover:bg-gray-50">← 応募内容に戻る</button>
    <article class="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
      <div class="border-b border-gray-100 pb-4">
        <h3 class="text-lg font-black text-gray-900">${escapeHtml(String(application.applicant_name || "応募者"))} さんのプロフィール</h3>
        <p class="mt-1 text-xs text-gray-500">本人が掲載者向け公開に同意したプロフィール情報です。氏名・連絡先は公開プロフィールから取得していません。</p>
      </div>
      <dl class="mt-4 grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
        <div><dt class="text-xs font-bold text-gray-500">希望する仕事</dt><dd class="mt-1 font-medium text-gray-800">${escapeHtml(String(data.job_type || "未設定"))}</dd></div>
        <div><dt class="text-xs font-bold text-gray-500">希望勤務地</dt><dd class="mt-1 font-medium text-gray-800">${escapeHtml(String(data.location || "未設定"))}</dd></div>
        <div><dt class="text-xs font-bold text-gray-500">希望給与</dt><dd class="mt-1 font-medium text-gray-800">${escapeHtml(pay)}</dd></div>
        <div><dt class="text-xs font-bold text-gray-500">仕事の経験</dt><dd class="mt-1 font-medium text-gray-800">${escapeHtml(getSeekerExperienceLabel(data.exp_years))}</dd></div>
        <div class="sm:col-span-2"><dt class="text-xs font-bold text-gray-500">経験した作業・できること</dt><dd class="mt-1 whitespace-pre-wrap font-medium text-gray-800">${escapeHtml(String(data.experience_details || "未登録"))}</dd></div>
        <div><dt class="text-xs font-bold text-gray-500">体を使う作業への自信</dt><dd class="mt-1 font-medium text-gray-800">${escapeHtml(getSeekerStaminaLabel(data.stamina))}</dd></div>
        <div><dt class="text-xs font-bold text-gray-500">資格</dt><dd class="mt-1 flex flex-wrap gap-1.5">${licenses}</dd></div>
        <div class="sm:col-span-2"><dt class="text-xs font-bold text-gray-500">希望する働き方</dt><dd class="mt-1 flex flex-wrap gap-1.5">${workPreferences.length
          ? workPreferences.map(value => `<span class="rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-medium text-indigo-800">${escapeHtml(value)}</span>`).join("")
          : '<span class="font-medium text-gray-800">未設定</span>'}</dd></div>
      </dl>
      <p class="mt-4 border-t border-gray-100 pt-3 text-[10px] font-medium text-gray-400">プロフィール更新: ${formatDashboardDate(data.updated_at)}</p>
    </article>
  `;
}

function returnToApplicationDetails(applicationId) {
  if (String(openApplicationNotificationId) !== String(applicationId)) return;
  const application = accountApplications.find(item =>
    String(item.id) === String(applicationId)
  );
  if (!application) return;
  renderApplicationNotificationView(application);
  document.getElementById("applicationDetailTitle").innerText = "応募内容・メッセージ";
}

function openApplicationDismissalForm(applicationId) {
  if (!currentUser || accountType !== "employer") return;
  const application = accountApplications.find(item =>
    String(item.id) === String(applicationId) &&
    item.status === "pending" &&
    cachedJobs.some(job => job.owner_id === currentUser.id && String(job.id) === String(item.job_id))
  );
  const content = document.getElementById("applicationDetailContent");
  if (!application || String(openApplicationNotificationId) !== String(applicationId) || !content) return;
  document.getElementById("applicationDetailTitle").innerText = "対応不要の理由を入力";
  content.innerHTML = `
    <section class="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
      <p class="mb-1 text-sm font-bold text-gray-900">${escapeHtml(String(application.applicant_name || "応募者"))} さんへの対応</p>
      <p class="mb-4 text-sm text-gray-600">対応不要にする理由を入力してください。理由は応募者の応募履歴に表示されます。</p>
      <form onsubmit="submitApplicationDismissal(event, '${escapeHtml(String(application.id))}')">
        <label for="applicationDismissalReason" class="block text-sm font-medium text-gray-800">対応不要の理由（必須）</label>
        <textarea id="applicationDismissalReason" required maxlength="500" rows="5" class="mt-2 w-full rounded-lg border border-gray-200 px-3 py-2 text-sm" placeholder="例：募集条件との兼ね合いにより、今回はご希望に沿えません。"></textarea>
        <p class="mt-1 text-xs text-gray-500">1〜500文字で入力してください。</p>
        <div class="mt-5 flex flex-wrap justify-end gap-2">
          <button type="button" onclick="refreshApplicationNotificationView('${escapeHtml(String(application.id))}')" class="min-h-11 rounded-lg border border-gray-200 px-4 py-2 text-sm font-bold text-gray-700 hover:bg-gray-50">戻る</button>
          <button type="submit" class="min-h-11 rounded-lg bg-gray-700 px-4 py-2 text-sm font-bold text-white hover:bg-gray-800">理由を送って対応不要にする</button>
        </div>
      </form>
    </section>
  `;
  document.getElementById("applicationDismissalReason").focus();
}

async function submitApplicationDismissal(event, applicationId) {
  event.preventDefault();
  const reason = document.getElementById("applicationDismissalReason").value.trim();
  if (!reason || reason.length > 500) {
    document.getElementById("applicationDismissalReason").focus();
    return;
  }
  await updateApplicationStatus(applicationId, "dismissed", reason);
}

function refreshApplicationNotificationView(applicationId, messageStatus) {
  if (String(openApplicationNotificationId) !== String(applicationId)) return;
  const application = accountApplications.find(item => String(item.id) === String(applicationId));
  if (application) renderApplicationNotificationView(application, messageStatus);
}

function closeApplicationNotification() {
  const overlay = document.getElementById("applicationDetailOverlay");
  if (!overlay || overlay.classList.contains("hidden")) return;
  overlay.classList.add("hidden");
  overlay.classList.remove("flex");
  document.getElementById("applicationDetailContent").innerHTML = "";
  const applicationId = openApplicationNotificationId;
  openApplicationNotificationId = null;
  const returnFocus = applicationNotificationReturnFocus;
  applicationNotificationReturnFocus = null;
  if (returnFocus?.isConnected) returnFocus.focus();
  else {
    const notificationButton = Array.from(document.querySelectorAll("[data-application-notification-id]"))
      .find(button => button.dataset.applicationNotificationId === applicationId);
    if (notificationButton) notificationButton.focus();
    else if (dashboardOpen) document.getElementById("myPageOverlayClose")?.focus();
    else document.getElementById("headerAccountButton")?.focus();
  }
}

function handleApplicationDetailOverlayClick(event) {
  if (event.target === document.getElementById("applicationDetailOverlay")) closeApplicationNotification();
}

function renderContactRequestNotification(requestId) {
  const request = seekerContactRequests.find(item => item.id === requestId);
  if (!request) return '<p class="mt-2 text-xs text-amber-800">連絡内容を読み込めませんでした。画面を再読み込みしてください。</p>';
  return `
    <div class="mt-3 rounded-lg bg-white p-3">
      <div class="mb-2 flex flex-wrap items-center justify-between gap-2">
        <p class="font-bold">掲載者からの連絡</p>
        <span class="rounded-full px-2.5 py-1 text-xs font-bold ${request.status === "pending" ? "bg-amber-100 text-amber-900" : request.status === "responded" ? "bg-emerald-100 text-emerald-900" : "bg-gray-100 text-gray-700"}">${request.status === "pending" ? "未返信" : request.status === "responded" ? "返信済み" : "見送り済み"}</span>
      </div>
      <p class="whitespace-pre-wrap break-words text-sm">${escapeHtml(String(request.employer_message || ""))}</p>
      ${request.status === "pending" ? `
        <label class="mt-3 block text-sm font-medium">返信メッセージ
          <textarea id="contactReply-${escapeHtml(String(request.id))}" maxlength="1000" rows="3" class="mt-1 w-full rounded border px-3 py-2 text-sm" placeholder="掲載者への返信を入力"></textarea>
        </label>
        <div class="mt-2 flex flex-wrap gap-2">
          <button type="button" onclick="respondToContactRequest('${escapeHtml(String(request.id))}', 'responded')" class="min-h-10 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-800">返信する</button>
          <button type="button" onclick="respondToContactRequest('${escapeHtml(String(request.id))}', 'declined')" class="min-h-10 rounded-lg border border-gray-300 px-3 py-2 text-xs font-bold text-gray-700 hover:bg-gray-50">見送る</button>
        </div>
      ` : request.seeker_reply
        ? `<p class="mt-3 whitespace-pre-wrap break-words rounded bg-emerald-50 p-2 text-sm"><span class="font-bold">あなたの返信:</span><br>${escapeHtml(String(request.seeker_reply))}</p>`
        : ""}
    </div>`;
}

async function markNotificationRead(notificationId) {
  if (!currentUser) return;
  const userId = currentUser.id;
  const notification = appNotifications.find(item =>
    item.id === notificationId && item.recipient_id === userId && !item.read_at
  );
  if (!notification) return;
  if (notification.legacy) {
    appNotifications = appNotifications.map(item =>
      item.id === notificationId ? { ...item, read_at: new Date().toISOString() } : item
    );
    renderAccountDashboard();
    return;
  }
  const { data, error } = await supabaseClient
    .from("app_notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("id", notificationId)
    .eq("recipient_id", userId)
    .is("read_at", null)
    .select()
    .maybeSingle();
  if (currentUser?.id !== userId) return;
  if (error) {
    const statusId = accountType === "employer" ? "employerNotificationsStatus" : "seekerNotificationsStatus";
    const status = document.getElementById(statusId);
    status.innerText = `通知を既読にできませんでした: ${error.message}`;
    status.classList.remove("hidden");
    console.error("通知既読更新エラー:", error);
    return;
  }
  if (!data) return;
  appNotifications = appNotifications.map(item => item.id === data.id ? data : item);
  if (accountType === "employer") renderEmployerDashboard();
  else renderAccountDashboard();
}

async function sendNotificationEmail(eventType, recordId) {
  try {
    const { error } = await supabaseClient.functions.invoke("send-notification", {
      body: { event_type: eventType, record_id: recordId }
    });
    if (!error) return "";
    console.error("メール通知の送信エラー:", error);
    let errorDetail = error.message;
    const context = error.context;
    if (typeof context?.status === "number") {
      errorDetail = `HTTP ${context.status}: ${error.message}`;
      if (typeof context.clone === "function") {
        const responseText = await context.clone().text().catch(() => "");
        try {
          const responseBody = JSON.parse(responseText);
          if (typeof responseBody.error === "string") {
            errorDetail = `HTTP ${context.status}: ${responseBody.error}`;
          }
        } catch {
          if (responseText) {
            errorDetail = `HTTP ${context.status}: ${responseText.slice(0, 300)}`;
          }
        }
      }
    }
    return `操作は保存されましたが、通知メールを送信できませんでした。通知用SQL移行とメール設定を確認してください (${errorDetail})`;
  } catch (error) {
    console.error("メール通知への接続エラー:", error);
    return "操作は保存されましたが、通知メールサービスに接続できませんでした。通知用SQL移行とメール設定を確認してください。";
  }
}

async function respondToContactRequest(requestId, status) {
  if (!currentUser || accountType !== "seeker" || !["responded", "declined"].includes(status)) return;
  const seekerId = currentUser.id;
  const request = seekerContactRequests.find(item => item.id === requestId && item.seeker_id === seekerId);
  if (!request || request.status !== "pending") return;
  const reply = status === "responded"
    ? document.getElementById(`contactReply-${requestId}`).value.trim()
    : "";
  if (status === "responded" && !reply) {
    const dashboardStatus = document.getElementById("accountDashboardStatus");
    dashboardStatus.innerText = "返信メッセージを入力してください。";
    dashboardStatus.classList.remove("hidden");
    document.getElementById(`contactReply-${requestId}`).focus();
    return;
  }
  document.getElementById("accountDashboardStatus").classList.add("hidden");
  const { data, error } = await supabaseClient
    .from("seeker_contact_requests")
    .update({
      status,
      seeker_reply: reply || null,
      responded_at: new Date().toISOString()
    })
    .eq("id", requestId)
    .eq("seeker_id", seekerId)
    .eq("status", "pending")
    .select()
    .maybeSingle();
  if (currentUser?.id !== seekerId || accountType !== "seeker") return;
  if (error) {
    document.getElementById("accountDashboardStatus").innerText = `連絡リクエストに返信できませんでした: ${error.message}`;
    document.getElementById("accountDashboardStatus").classList.remove("hidden");
    console.error("掲載者への返信エラー:", error);
    return;
  }
  if (!data) {
    document.getElementById("accountDashboardStatus").innerText = "この連絡リクエストはすでに処理されています。表示を更新してください。";
    document.getElementById("accountDashboardStatus").classList.remove("hidden");
    return;
  }
  appNotifications = appNotifications.map(notification =>
    notification.event_type === "contact_request" && notification.related_id === data.id
      ? { ...notification, read_at: notification.read_at || new Date().toISOString() }
      : notification
  );
  const emailWarning = PILOT_MODE ? "" : await sendNotificationEmail("contact_reply", requestId);
  if (currentUser?.id !== seekerId || accountType !== "seeker") return;
  seekerContactRequests = seekerContactRequests.map(item => item.id === data.id ? data : item);
  renderAccountDashboard();
  if (emailWarning) {
    const dashboardStatus = document.getElementById("accountDashboardStatus");
    dashboardStatus.innerText = emailWarning;
    dashboardStatus.classList.remove("hidden");
  }
}
