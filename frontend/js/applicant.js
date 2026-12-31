function applicantUser() {
  try {
    return JSON.parse(localStorage.getItem("jobhub_user") || "null");
  } catch (e) {
    return null;
  }
}
function esc(v) {
  return String(v ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
}
function dateText(v) {
  if (!v) return "—";
  const d = new Date(v);
  return isNaN(d)
    ? "—"
    : d.toLocaleDateString(undefined, {
        year: "numeric",
        month: "short",
        day: "numeric",
      });
}
function statusClass(s) {
  return "status-pill status-" + String(s || "pending").toLowerCase();
}
function emptyRow(n, t) {
  return `<tr><td colspan="${n}"><div class="app-empty">${t}</div></td></tr>`;
}
function initHeader(u) {
  let n = u.full_name || "Applicant",
    t = document.querySelector("#topbar-name"),
    a = document.querySelector("#user-avatar"),
    w = document.querySelector("#welcome-title");
  if (t) t.textContent = n;
  if (a)
    a.textContent = n
      .split(" ")
      .map((x) => x[0])
      .slice(0, 2)
      .join("")
      .toUpperCase();
  if (w) w.textContent = "Good to see you, " + n.split(" ")[0] + "!";

  if (a && !a.dataset.popoverReady) {
    a.dataset.popoverReady = "1";
    a.setAttribute("role", "button");
    a.setAttribute("tabindex", "0");
    a.setAttribute("aria-haspopup", "true");
    a.setAttribute("aria-expanded", "false");
    a.setAttribute("title", "View account details");

    const wrapper = document.createElement("div");
    wrapper.className = "app-avatar-menu";
    a.parentNode.insertBefore(wrapper, a);
    wrapper.appendChild(a);

    const popover = document.createElement("div");
    popover.className = "app-avatar-popover";
    popover.hidden = true;
    wrapper.appendChild(popover);

    const renderPopover = (info) => {
      popover.innerHTML = `
        <p class="app-avatar-popover-title">Account Details</p>
        <p class="app-avatar-popover-row"><small>Name</small>${esc(info.full_name || n)}</p>
        <p class="app-avatar-popover-row"><small>Email</small>${esc(info.email || "—")}</p>
        <p class="app-avatar-popover-row"><small>Phone</small>${esc(info.phone || "Not provided")}</p>
      `;
    };

    renderPopover(u);
    let profileLoaded = false;

    const togglePopover = async () => {
      const willOpen = popover.hidden;
      popover.hidden = !willOpen;
      a.setAttribute("aria-expanded", String(willOpen));
      if (willOpen && !profileLoaded) {
        profileLoaded = true;
        try {
          const res = await apiRequest("/profile/me");
          if (res?.profile) renderPopover(res.profile);
        } catch (err) {
          // Keep cached user info if profile fetch fails.
        }
      }
    };

    a.addEventListener("click", (e) => {
      e.stopPropagation();
      togglePopover();
    });
    a.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        togglePopover();
      }
    });
    document.addEventListener("click", (e) => {
      if (!wrapper.contains(e.target)) {
        popover.hidden = true;
        a.setAttribute("aria-expanded", "false");
      }
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        popover.hidden = true;
        a.setAttribute("aria-expanded", "false");
      }
    });
  }
}
async function dashboard() {
  let m = document.querySelector("#dashboard-message");
  try {
    let r = await apiRequest("/dashboard/applicant"),
      d = r.dashboard || {},
      s = d.statistics || {};
    for (let [id, k] of [
      ["stat-total", "total_applications"],
      ["stat-pending", "pending_applications"],
      ["stat-shortlisted", "shortlisted_applications"],
      ["stat-hired", "hired_applications"],
    ]) {
      let e = document.getElementById(id);
      if (e) e.textContent = Number(s[k] || 0);
    }
    let b = document.querySelector("#recent-applications");
    if (b) {
      let rows = d.recent_applications || [];
      b.innerHTML = rows.length
        ? rows
            .map(
              (x) =>
                `<tr><td><strong>${esc(x.job_title)}</strong><small>${esc(x.company_name)}</small></td><td>${dateText(x.created_at)}</td><td><span class="${statusClass(x.status)}">${esc(x.status)}</span></td></tr>`,
            )
            .join("")
        : emptyRow(3, "No applications yet. Explore jobs to get started.");
    }
  } catch (e) {
    if (m) m.textContent = e.message;
    let b = document.querySelector("#recent-applications");
    if (b)
      b.innerHTML = emptyRow(
        3,
        "Could not load dashboard. Check that the backend and database are running.",
      );
  }
}
let applicationData = [];
async function getApplications() {
  let b = document.querySelector("#applications-list");
  try {
    let r = await apiRequest("/applications/my-applications");
    applicationData = r.applications || [];
    renderApplications();
  } catch (e) {
    if (b) b.innerHTML = emptyRow(4, esc(e.message));
  }
}
function renderApplications() {
  let b = document.querySelector("#applications-list");
  if (!b) return;
  let q = (
      document.querySelector("#application-search")?.value || ""
    ).toLowerCase(),
    s = document.querySelector("#application-status")?.value || "",
    rows = applicationData.filter(
      (x) =>
        `${x.job_title || ""} ${x.company_name || ""}`
          .toLowerCase()
          .includes(q) &&
        (!s || x.status === s),
    );
  b.innerHTML = rows.length
    ? rows
        .map(
          (x) =>
            `<tr><td><strong>${esc(x.job_title)}</strong><small>${esc(x.location)}</small></td><td>${esc(x.company_name)}</td><td>${dateText(x.created_at)}</td><td><div class="app-actions"><span class="${statusClass(x.status)}">${esc(x.status)}</span>${
              ["rejected", "hired"].includes(x.status)
                ? ""
                : `<button type="button" class="app-btn app-btn-outline withdraw-application" data-id="${Number(x.id)}">Withdraw</button>`
            }</div></td></tr>`,
        )
        .join("")
    : emptyRow(4, "No applications match your search.");
}
async function getJobs(f = {}) {
  let box = document.querySelector("#workspace-jobs");
  if (!box) return;
  box.innerHTML = '<div class="app-empty">Loading opportunities…</div>';
  try {
    let p = new URLSearchParams();
    Object.entries(f).forEach(([k, v]) => {
      if (v) p.set(k, v);
    });
    let r = await apiRequest("/jobs" + (p.toString() ? "?" + p : "")),
      jobs = r.jobs || [];
    box.innerHTML = jobs.length
      ? jobs
          .map(
            (j) =>
              `<article class="app-job"><div class="app-job-logo">${esc((j.company_name || "J")[0].toUpperCase())}</div><div class="app-job-info"><strong>${esc(j.title)}</strong><small>${esc(j.company_name)} · ${esc(j.location)} · ${esc(j.employment_type || "full_time").replaceAll("_", " ")}</small></div><div class="app-actions"><button type="button" class="app-btn app-btn-outline view-job-detail" data-id="${Number(j.id)}">View Details</button><button class="app-btn app-btn-outline save-job" data-id="${Number(j.id)}">Save</button><button class="app-btn app-btn-outline apply-job" data-id="${Number(j.id)}">Apply</button></div></article>`,
          )
          .join("")
      : '<div class="app-empty"><strong>No open jobs found</strong>Try another search.</div>';
    box
      .querySelectorAll(".view-job-detail")
      .forEach((btn) =>
        btn.addEventListener("click", () => openJobDetail(btn.dataset.id)),
      );
    box
      .querySelectorAll(".save-job")
      .forEach((btn) => btn.addEventListener("click", () => saveJob(btn)));
    box
      .querySelectorAll(".apply-job")
      .forEach((btn) => btn.addEventListener("click", () => applyJob(btn)));
  } catch (e) {
    box.innerHTML = `<div class="app-empty">${esc(e.message)}</div>`;
  }
}

function formatSalaryRange(job) {
  const min = job.salary_min != null ? Number(job.salary_min) : null;
  const max = job.salary_max != null ? Number(job.salary_max) : null;
  const cur = esc(job.currency || "USD");
  if (min !== null && max !== null) {
    return `${cur} ${min.toLocaleString()} – ${max.toLocaleString()}`;
  }
  if (min !== null) return `From ${cur} ${min.toLocaleString()}`;
  if (max !== null) return `Up to ${cur} ${max.toLocaleString()}`;
  return "Not specified";
}

function closeJobDetailModal() {
  const modal = document.querySelector("#job-detail-modal");
  if (modal) modal.hidden = true;
}

async function openJobDetail(jobId) {
  const modal = document.querySelector("#job-detail-modal");
  if (!modal) return;

  const titleEl = document.querySelector("#detail-job-title");
  const companyEl = document.querySelector("#detail-company-name");
  const metaEl = document.querySelector("#detail-job-meta");
  const descEl = document.querySelector("#detail-job-description");
  const coverEl = document.querySelector("#detail-cover-letter");
  const msgEl = document.querySelector("#detail-job-message");
  const saveBtn = document.querySelector("#detail-save-btn");
  const applyBtn = document.querySelector("#detail-apply-btn");

  titleEl.textContent = "Loading job details…";
  companyEl.textContent = "";
  metaEl.innerHTML = "";
  descEl.textContent = "";
  if (coverEl) coverEl.value = "";
  if (msgEl) msgEl.textContent = "";
  saveBtn.disabled = true;
  applyBtn.disabled = true;
  applyBtn.textContent = "Apply Now";
  saveBtn.textContent = "Save Job";
  modal.hidden = false;

  try {
    const res = await apiRequest(`/jobs/${Number(jobId)}`);
    const job = res.job || res;

    companyEl.textContent = job.company_name || "Company";
    titleEl.textContent = job.title || "Untitled Position";
    descEl.textContent = job.description || "No description provided.";

    const employmentType = String(job.employment_type || "full_time").replaceAll("_", " ");
    metaEl.innerHTML = `
      <span><strong>Location:</strong> ${esc(job.location || "—")}</span>
      <span><strong>Type:</strong> ${esc(employmentType)}</span>
      <span><strong>Salary:</strong> ${formatSalaryRange(job)}</span>
      <span><strong>Deadline:</strong> ${job.deadline ? dateText(job.deadline) : "Open until filled"}</span>
    `;

    saveBtn.disabled = false;
    applyBtn.disabled = false;

    saveBtn.onclick = async () => {
      saveBtn.disabled = true;
      saveBtn.textContent = "Saving…";
      try {
        const r = await apiRequest(`/saved-jobs/${Number(job.id)}`, {
          method: "POST",
        });
        msgEl.textContent = r.message || "Job saved.";
        saveBtn.textContent = "Saved";
      } catch (err) {
        msgEl.textContent = err.message;
        saveBtn.disabled = false;
        saveBtn.textContent = "Save Job";
      }
    };

    applyBtn.onclick = async () => {
      if (!confirm("Submit an application for this job?")) return;
      applyBtn.disabled = true;
      applyBtn.textContent = "Submitting…";
      try {
        const coverLetter = coverEl ? coverEl.value.trim() : "";
        const r = await apiRequest(`/applications/jobs/${Number(job.id)}`, {
          method: "POST",
          body: JSON.stringify(coverLetter ? { cover_letter: coverLetter } : {}),
        });
        msgEl.textContent = r.message || "Application submitted.";
        applyBtn.textContent = "Applied";
      } catch (err) {
        msgEl.textContent = err.message;
        applyBtn.disabled = false;
        applyBtn.textContent = "Apply Now";
      }
    };
  } catch (err) {
    titleEl.textContent = "Could not load job details";
    if (msgEl) msgEl.textContent = err.message;
  }
}

document.querySelector("#close-job-detail")?.addEventListener("click", closeJobDetailModal);
document.querySelector("#job-detail-modal")?.addEventListener("click", (e) => {
  if (e.target.id === "job-detail-modal") closeJobDetailModal();
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") closeJobDetailModal();
});
async function saveJob(btn) {
  btn.disabled = true;
  btn.textContent = "Saving…";
  try {
    let r = await apiRequest("/saved-jobs/" + btn.dataset.id, {
      method: "POST",
    });
    document.querySelector("#jobs-message").textContent =
      r.message || "Job saved.";
    btn.textContent = "Saved";
  } catch (e) {
    document.querySelector("#jobs-message").textContent = e.message;
    btn.disabled = false;
    btn.textContent = "Save";
  }
}
async function savedJobs() {
  const box = document.querySelector("#saved-jobs-list");
  const msg = document.querySelector("#saved-jobs-message");
  if (!box) return;
  box.innerHTML = '<div class="app-empty">Loading saved jobs…</div>';
  try {
    const r = await apiRequest("/saved-jobs");
    const jobs = r.jobs || [];
    box.innerHTML = jobs.length
      ? jobs
          .map(
            (j) =>
              `<article class="app-job"><div class="app-job-logo">${esc((j.company_name || "J")[0].toUpperCase())}</div><div class="app-job-info"><strong>${esc(j.title)}</strong><small>${esc(j.company_name)} · ${esc(j.location)} · ${esc(j.employment_type || "full_time").replaceAll("_", " ")}</small></div><div class="app-actions"><button class="app-btn app-btn-outline remove-saved-job" data-id="${Number(j.id)}">Remove</button><button class="app-btn app-btn-outline apply-saved-job" data-id="${Number(j.id)}">Apply</button></div></article>`,
          )
          .join("")
      : '<div class="app-empty"><strong>No saved jobs yet</strong>Save opportunities from Find Jobs to revisit them here.</div>';
    box.querySelectorAll(".remove-saved-job").forEach((btn) =>
      btn.addEventListener("click", async () => {
        btn.disabled = true;
        try {
          const res = await apiRequest("/saved-jobs/" + btn.dataset.id, {
            method: "DELETE",
          });
          if (msg) msg.textContent = res.message || "Saved job removed.";
          await savedJobs();
        } catch (e) {
          if (msg) msg.textContent = e.message;
          btn.disabled = false;
        }
      }),
    );
    box.querySelectorAll(".apply-saved-job").forEach((btn) =>
      btn.addEventListener("click", async () => {
        if (!confirm("Submit an application for this job?")) return;
        btn.disabled = true;
        btn.textContent = "Submitting…";
        try {
          const res = await apiRequest("/applications/jobs/" + btn.dataset.id, {
            method: "POST",
            body: JSON.stringify({}),
          });
          if (msg) msg.textContent = res.message || "Application submitted.";
          btn.textContent = "Applied";
        } catch (e) {
          if (msg) msg.textContent = e.message;
          btn.disabled = false;
          btn.textContent = "Apply";
        }
      }),
    );
  } catch (e) {
    box.innerHTML = `<div class="app-empty">${esc(e.message)}</div>`;
  }
}
async function applyJob(btn) {
  if (!confirm("Submit an application for this job?")) return;
  btn.disabled = true;
  btn.textContent = "Submitting…";
  try {
    let r = await apiRequest("/applications/jobs/" + btn.dataset.id, {
      method: "POST",
      body: JSON.stringify({}),
    });
    document.querySelector("#jobs-message").textContent =
      r.message || "Application submitted.";
    btn.textContent = "Applied";
  } catch (e) {
    document.querySelector("#jobs-message").textContent = e.message;
    btn.disabled = false;
    btn.textContent = "Apply";
  }
}

async function profile() {
  const box = document.querySelector("#profile-details");
  if (!box) return;

  try {
    const result = await apiRequest("/profile/me");
    const p = result.profile || {};

    box.innerHTML = `
      <form id="profile-edit-form" class="app-form">

        <label>
          Full name
          <input
            type="text"
            value="${esc(p.full_name || "")}"
            readonly
            aria-readonly="true"
          >
        </label>

        <label>
          Email address
          <input
            type="email"
            value="${esc(p.email || "")}"
            readonly
            aria-readonly="true"
          >
        </label>

        <label>
          Phone number
          <input
            type="tel"
            name="phone"
            value="${esc(p.phone || "")}"
            maxlength="30"
          >
        </label>

        <label>
          Experience
          <textarea name="experience" rows="5">${esc(p.experience || "")}</textarea>
        </label>

        <p id="profile-message" aria-live="polite"></p>

        <button type="submit" class="btn btn-primary">
          Save Changes
        </button>

      </form>
    `;

    const form = document.querySelector("#profile-edit-form");
    const message = document.querySelector("#profile-message");

    form.addEventListener("submit", async (event) => {
      event.preventDefault();

      message.textContent = "Saving changes...";

      const data = new FormData(form);

      try {
        const updated = await apiRequest("/profile/me", {
          method: "PUT",
          body: JSON.stringify({
            phone: data.get("phone").trim(),
            experience: data.get("experience").trim()
          })
        });

        message.textContent =
          updated.message || "Profile updated successfully.";

        const user = JSON.parse(
          localStorage.getItem("jobhub_user") || "{}"
        );

        user.full_name = updated.profile.full_name;

        localStorage.setItem(
          "jobhub_user",
          JSON.stringify(user)
        );

        initHeader(user);

      } catch (error) {
        message.textContent = error.message;
      }
    });

  } catch (error) {
    box.textContent = error.message;
  }
}


async function resume() {
  const box = document.querySelector("#resume-details");
  if (!box) return;

  try {
    const result = await apiRequest("/profile/me");
    let resumeUrl = result.profile?.resume_url || "";

    box.innerHTML = `
      <form id="resume-upload-form" class="app-form" enctype="multipart/form-data">
        <label>
          Upload Resume File (PDF, DOC, DOCX — max 5 MB)
          <input
            type="file"
            name="resume"
            id="resume-file-input"
            accept=".pdf,.doc,.docx"
            required
          >
        </label>

        <p id="resume-upload-message" aria-live="polite"></p>

        <div class="app-actions">
          <button type="submit" class="btn btn-primary">
            Upload Resume
          </button>
        </div>
      </form>

      <hr style="margin: 18px 0; border: 0; border-top: 1px solid #e2e8e3;">

      <form id="resume-form" class="app-form">
        <label>
          Or save an external Resume / CV URL
          <input
            type="url"
            name="resume_url"
            value="${esc(resumeUrl)}"
            placeholder="https://example.com/my-resume.pdf"
          >
        </label>

        <p id="resume-message" aria-live="polite"></p>

        <div class="app-actions">
          <button type="submit" class="btn btn-primary">
            Save Resume URL
          </button>
          <button type="button" id="remove-resume" class="btn">
            Remove Resume
          </button>
        </div>
      </form>

      <div id="resume-preview"></div>
    `;

    const uploadForm = document.querySelector("#resume-upload-form");
    const uploadMessage = document.querySelector("#resume-upload-message");
    const form = document.querySelector("#resume-form");
    const message = document.querySelector("#resume-message");
    const preview = document.querySelector("#resume-preview");
    const removeButton = document.querySelector("#remove-resume");

    function showResume(url) {
      resumeUrl = url || "";
      preview.innerHTML = url
        ? `Saved resume: <a href="${esc(url)}" target="_blank" rel="noopener noreferrer">Open resume ↗</a>`
        : "No resume saved yet.";
    }

    showResume(resumeUrl);

    uploadForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      const fileInput = document.querySelector("#resume-file-input");
      const file = fileInput?.files?.[0];
      if (!file) {
        uploadMessage.textContent = "Please choose a PDF, DOC, or DOCX file.";
        return;
      }

      const submitBtn = uploadForm.querySelector('button[type="submit"]');
      submitBtn.disabled = true;
      uploadMessage.textContent = "Uploading resume...";

      try {
        const formData = new FormData();
        formData.append("resume", file);

        const uploaded = await apiRequest("/profile/resume", {
          method: "POST",
          body: formData
        });

        const newUrl = uploaded.resume_url || uploaded.profile?.resume_url || "";
        form.elements.resume_url.value = newUrl;
        showResume(newUrl);
        uploadForm.reset();
        uploadMessage.textContent = uploaded.message || "Resume uploaded successfully.";
        message.textContent = "";
      } catch (error) {
        uploadMessage.textContent = error.message;
      } finally {
        submitBtn.disabled = false;
      }
    });

    form.addEventListener("submit", async (event) => {
      event.preventDefault();

      const url = new FormData(form).get("resume_url").trim();

      if (url && !/^https?:\/\/.+/i.test(url)) {
        message.textContent = "Please enter a valid HTTP or HTTPS URL.";
        return;
      }

      message.textContent = "Saving resume...";

      try {
        await apiRequest("/profile/me", {
          method: "PUT",
          body: JSON.stringify({ resume_url: url })
        });

        message.textContent = "Resume information saved successfully.";
        showResume(url);
      } catch (error) {
        message.textContent = error.message;
      }
    });

    removeButton.addEventListener("click", async () => {
      if (!resumeUrl && !form.elements.resume_url.value) {
        message.textContent = "There is no saved resume to remove.";
        return;
      }

      message.textContent = "Removing resume...";

      try {
        await apiRequest("/profile/me", {
          method: "PUT",
          body: JSON.stringify({ resume_url: "" })
        });

        form.elements.resume_url.value = "";
        message.textContent = "Resume removed successfully.";
        showResume("");
      } catch (error) {
        message.textContent = error.message;
      }
    });

  } catch (error) {
    box.textContent = error.message;
  }
}

async function getApplicantInterviews() {
  const tbody = document.querySelector("#applicant-interviews-list");
  const msg = document.querySelector("#applicant-interviews-message");
  if (!tbody) return;

  try {
    const r = await apiRequest("/interviews/my-interviews");
    const interviews = r.interviews || [];
    if (!interviews.length) {
      tbody.innerHTML = emptyRow(4, "No interviews scheduled yet.");
      return;
    }

    tbody.innerHTML = interviews.map((item) => {
      const d = new Date(item.scheduled_at);
      const dt = isNaN(d)
        ? "—"
        : d.toLocaleString(undefined, {
            year: "numeric",
            month: "short",
            day: "numeric",
            hour: "2-digit",
            minute: "2-digit"
          });
      let detail = esc(item.location_or_link || "Details to be confirmed");
      try {
        const parsed = new URL(String(item.location_or_link || ""));
        if (parsed.protocol === "http:" || parsed.protocol === "https:") {
          detail = `<a href="${esc(parsed.href)}" target="_blank" rel="noopener noreferrer">Join Link ↗</a>`;
        }
      } catch (_) {}

      return `<tr>
        <td><strong>${esc(item.job_title)}</strong><small>${esc(item.company_name)}</small></td>
        <td>${dt}</td>
        <td><strong>${esc(String(item.interview_type || "video").replaceAll("_", " "))}</strong><small>${detail}</small></td>
        <td><span class="${statusClass(item.status)}">${esc(item.status)}</span></td>
      </tr>`;
    }).join("");
  } catch (e) {
    tbody.innerHTML = emptyRow(4, esc(e.message));
    if (msg) msg.textContent = e.message;
  }
}

document.addEventListener("DOMContentLoaded", () => {
  let u = applicantUser();
  if (!localStorage.getItem("jobhub_token") || !u) {
    location.href = "../login.html";
    return;
  }
  if (u.role !== "applicant") {
    location.href = "../login.html";
    return;
  }
  initHeader(u);
  document.querySelector("#logout-link")?.addEventListener("click", (e) => {
    e.preventDefault();
    localStorage.removeItem("jobhub_token");
    localStorage.removeItem("jobhub_user");
    location.href = "../login.html";
  });
  if (document.querySelector("#recent-applications")) dashboard();
  if (document.querySelector("#applications-list")) {
    getApplications();
    getApplicantInterviews();
    document
      .querySelector("#applications-list")
      .addEventListener("click", async (e) => {
        const btn = e.target.closest(".withdraw-application");
        if (!btn) return;
        if (!confirm("Withdraw this application?")) return;
        const msg = document.querySelector("#applications-message");
        btn.disabled = true;
        btn.textContent = "Withdrawing…";
        try {
          const res = await apiRequest("/applications/" + btn.dataset.id, {
            method: "DELETE",
          });
          if (msg) msg.textContent = res.message || "Application withdrawn.";
          await getApplications();
        } catch (err) {
          if (msg) msg.textContent = err.message;
          btn.disabled = false;
          btn.textContent = "Withdraw";
        }
      });
    document
      .querySelector("#application-search")
      .addEventListener("input", renderApplications);
    document
      .querySelector("#application-status")
      .addEventListener("change", renderApplications);
  }
  if (document.querySelector("#workspace-jobs")) {
    let p = new URLSearchParams(location.search),
      title = p.get("title") || "",
      loc = p.get("location") || "";
    document.querySelector("#job-keyword").value = title;
    document.querySelector("#job-location").value = loc;
    getJobs({ title, location: loc });
    document
      .querySelector("#workspace-job-search")
      .addEventListener("submit", (e) => {
        e.preventDefault();
        let f = new FormData(e.currentTarget);
        getJobs({
          title: f.get("title"),
          location: f.get("location"),
          employment_type: f.get("employment_type"),
        });
      });
  }
  if (document.querySelector("#profile-details")) profile();
  if (document.querySelector("#change-password-form")) initChangePassword();
  if (document.querySelector("#delete-account-form")) initDeleteAccount();
  if (document.querySelector("#resume-details")) resume();
  if (document.querySelector("#saved-jobs-list")) savedJobs();
});

function initChangePassword() {
  const form = document.querySelector("#change-password-form");
  const message = document.querySelector("#change-password-message");
  if (!form) return;

  form.querySelectorAll("[data-toggle-password]").forEach((button) => {
    button.addEventListener("click", () => {
      const input = document.getElementById(button.getAttribute("data-toggle-password"));
      if (!input) return;
      const isPassword = input.type === "password";
      input.type = isPassword ? "text" : "password";
      button.textContent = isPassword ? "Hide" : "Show";
      button.setAttribute("aria-label", isPassword ? "Hide password" : "Show password");
    });
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const data = new FormData(form);
    const currentPassword = String(data.get("current_password") || "");
    const newPassword = String(data.get("new_password") || "");
    const confirmPassword = String(data.get("confirm_password") || "");

    if (newPassword !== confirmPassword) {
      message.textContent = "New passwords do not match.";
      return;
    }

    const submitBtn = form.querySelector('button[type="submit"]');
    submitBtn.disabled = true;
    message.textContent = "Updating password...";

    try {
      const result = await apiRequest("/auth/change-password", {
        method: "POST",
        body: JSON.stringify({
          current_password: currentPassword,
          new_password: newPassword,
        }),
      });
      message.textContent = result.message || "Password updated successfully.";
      form.reset();
    } catch (error) {
      message.textContent = error.message;
    } finally {
      submitBtn.disabled = false;
    }
  });
}

function initDeleteAccount() {
  const form = document.querySelector("#delete-account-form");
  const message = document.querySelector("#delete-account-message");
  if (!form) return;

  form.querySelectorAll("[data-toggle-password]").forEach((button) => {
    button.addEventListener("click", () => {
      const input = document.getElementById(button.getAttribute("data-toggle-password"));
      if (!input) return;
      const isPassword = input.type === "password";
      input.type = isPassword ? "text" : "password";
      button.textContent = isPassword ? "Hide" : "Show";
      button.setAttribute("aria-label", isPassword ? "Hide password" : "Show password");
    });
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const password = String(new FormData(form).get("password") || "");
    if (!password) {
      message.textContent = "Password is required.";
      return;
    }
    if (!confirm("Are you sure you want to permanently delete your account? This action cannot be undone.")) {
      return;
    }

    const submitBtn = form.querySelector('button[type="submit"]');
    submitBtn.disabled = true;
    message.textContent = "Deleting account...";

    try {
      await apiRequest("/auth/account", {
        method: "DELETE",
        body: JSON.stringify({ password }),
      });
      localStorage.removeItem("jobhub_token");
      localStorage.removeItem("jobhub_user");
      window.location.href = "../../index.html";
    } catch (error) {
      message.textContent = error.message;
      submitBtn.disabled = false;
    }
  });
}
