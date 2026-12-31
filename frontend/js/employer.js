
// Get logged-in employer information
function employerUser() {
    try {
        return JSON.parse(
            localStorage.getItem("jobhub_user") || "null"
        );
    } catch (error) {
        return null;
    }
}


// Safely display text from the database
function esc(value) {
    return String(value ?? "").replace(
        /[&<>"']/g,
        character => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        })[character]
    );
}


// Format dates
function dateText(value) {
    if (!value) return "—";

    const date = new Date(value);

    return isNaN(date)
        ? "—"
        : date.toLocaleDateString(undefined, {
            year: "numeric",
            month: "short",
            day: "numeric"
        });
}


// Display application status
function statusClass(status) {
    return "status-pill status-" +
        String(status || "pending").toLowerCase();
}


// Validate external URLs before rendering links
function safeHttpUrl(value) {
    if (!value) return null;

    try {
        const parsed = new URL(String(value));
        if (parsed.protocol === "http:" || parsed.protocol === "https:") {
            return parsed.href;
        }
    } catch (error) {
        return null;
    }

    return null;
}


// Display empty table rows
function emptyRow(columns, message) {
    return `
        <tr>
            <td colspan="${columns}">
                <div class="app-empty">${message}</div>
            </td>
        </tr>
    `;
}


// Initialize employer header
function initEmployerHeader(user) {
    const name = user.full_name || "Employer";

    const topbar = document.querySelector("#topbar-name");
    const avatar = document.querySelector("#user-avatar");
    const welcome = document.querySelector("#welcome-title");

    if (topbar) {
        topbar.textContent = name;
    }

    if (avatar) {
        avatar.textContent = name
            .split(" ")
            .map(part => part[0])
            .slice(0, 2)
            .join("")
            .toUpperCase();
    }

    if (welcome) {
        welcome.textContent =
            "Welcome back, " + name.split(" ")[0] + "!";
    }

    const settingsName = document.querySelector("#settings-user-name");
    const settingsEmail = document.querySelector("#settings-user-email");

    if (settingsName) {
        settingsName.textContent = name;
    }

    if (settingsEmail) {
        settingsEmail.textContent = user.email || "—";
    }

    if (avatar && !avatar.dataset.popoverReady) {
        avatar.dataset.popoverReady = "1";
        avatar.setAttribute("role", "button");
        avatar.setAttribute("tabindex", "0");
        avatar.setAttribute("aria-haspopup", "true");
        avatar.setAttribute("aria-expanded", "false");
        avatar.setAttribute("title", "View account details");

        const wrapper = document.createElement("div");
        wrapper.className = "app-avatar-menu";
        avatar.parentNode.insertBefore(wrapper, avatar);
        wrapper.appendChild(avatar);

        const popover = document.createElement("div");
        popover.className = "app-avatar-popover";
        popover.hidden = true;
        popover.innerHTML = `
            <p class="app-avatar-popover-title">Account Details</p>
            <p class="app-avatar-popover-row"><small>Name</small>${esc(name)}</p>
            <p class="app-avatar-popover-row"><small>Email</small>${esc(user.email || "—")}</p>
            <p class="app-avatar-popover-row"><small>Phone</small>${esc(user.phone || "Not provided")}</p>
        `;
        wrapper.appendChild(popover);

        const togglePopover = () => {
            const willOpen = popover.hidden;
            popover.hidden = !willOpen;
            avatar.setAttribute("aria-expanded", String(willOpen));
        };

        avatar.addEventListener("click", (e) => {
            e.stopPropagation();
            togglePopover();
        });
        avatar.addEventListener("keydown", (e) => {
            if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                togglePopover();
            }
        });
        document.addEventListener("click", (e) => {
            if (!wrapper.contains(e.target)) {
                popover.hidden = true;
                avatar.setAttribute("aria-expanded", "false");
            }
        });
        document.addEventListener("keydown", (e) => {
            if (e.key === "Escape") {
                popover.hidden = true;
                avatar.setAttribute("aria-expanded", "false");
            }
        });
    }
}


// Load employer dashboard information
async function employerDashboard() {
    const message = document.querySelector(
        "#dashboard-message"
    );

    try {
        const result = await apiRequest(
            "/dashboard/employer"
        );

        const dashboard = result.dashboard || {};
        const statistics = dashboard.statistics || {};
        const company = dashboard.company || {};

        const companyName = document.querySelector(
            "#company-name"
        );

        const companyDescription = document.querySelector(
            "#company-description"
        );

        if (companyName) {
            companyName.textContent =
                company.name || "Company profile not created";
        }

        if (companyDescription) {
            companyDescription.textContent =
                company.description ||
                "Add a description to introduce your company.";
        }

        const stats = [
            ["stat-total-jobs", "total_jobs"],
            ["stat-open-jobs", "open_jobs"],
            ["stat-total-applications", "total_applications"],
            ["stat-shortlisted", "shortlisted_applications"]
        ];

        stats.forEach(([elementId, key]) => {
            const element = document.getElementById(elementId);

            if (element) {
                element.textContent =
                    Number(statistics[key] || 0);
            }
        });

        const applicantsTable = document.querySelector(
            "#recent-applicants"
        );

        if (applicantsTable) {
            const applicants =
                dashboard.recent_applications || [];

            applicantsTable.innerHTML = applicants.length
                ? applicants.map(applicant => `
                    <tr>
                        <td>
                            <a class="employer-applicant-name" href="applicants.html?applicationId=${esc(applicant.id)}">
                                ${esc(applicant.applicant_name)}
                            </a>
                            <small>
                                ${esc(applicant.applicant_email)}
                            </small>
                        </td>
                        <td>${esc(applicant.job_title)}</td>
                        <td>
                            <span class="${statusClass(applicant.status)}">
                                ${esc(applicant.status)}
                            </span>
                        </td>
                    </tr>
                `).join("")
                : emptyRow(3, "No applicants have applied yet.");
        }

        const jobsBox = document.querySelector("#recent-jobs");

        if (jobsBox) {
            const jobs = dashboard.recent_jobs || [];

            jobsBox.innerHTML = jobs.length
                ? jobs.map(job => `
                    <article class="app-job">
                        <div class="app-job-logo">
                            ${esc((job.title || "J")[0].toUpperCase())}
                        </div>
                        <div class="app-job-info">
                            <strong>${esc(job.title)}</strong>
                            <small>
                                ${esc(job.location)}
                                · ${dateText(job.created_at)}
                            </small>
                        </div>
                        <span class="employer-job-status ${esc(job.status)}">
                            ${esc(job.status)}
                        </span>
                    </article>
                `).join("")
                : `
                    <div class="app-empty">
                        <strong>No jobs posted yet</strong>
                        Create your first job listing.
                    </div>
                `;
        }

    } catch (error) {
        if (message) {
            message.textContent = error.message;
        }

        const applicantsTable = document.querySelector(
            "#recent-applicants"
        );

        if (applicantsTable) {
            applicantsTable.innerHTML = emptyRow(
                3,
                "Could not load applicants."
            );
        }

        const jobsBox = document.querySelector("#recent-jobs");

        if (jobsBox) {
            jobsBox.innerHTML = `
                <div class="app-empty">
                    Could not load recent jobs.
                </div>
            `;
        }
    }
}


// Load, create and update company profile
async function employerCompanyProfile() {
    const form = document.querySelector(
        "#company-profile-form"
    );

    const message = document.querySelector(
        "#company-profile-message"
    );

    if (!form) return;

    const nameInput = document.querySelector(
        "#company-name-input"
    );

    const descriptionInput = document.querySelector(
        "#company-description-input"
    );

    const websiteInput = document.querySelector(
        "#company-website-input"
    );

    let companyExists = false;

    try {
        const result = await apiRequest("/companies/me");
        const company = result.company;

        nameInput.value = company.name || "";
        descriptionInput.value = company.description || "";
        websiteInput.value = company.website || "";

        companyExists = true;

        message.textContent =
            "Your company profile is loaded. You can update it.";

    } catch (error) {
        if (error.message === "Company profile not found") {
            message.textContent =
                "Create your company profile to get started.";
        } else {
            message.textContent = error.message;
            return;
        }
    }

    form.addEventListener("submit", async event => {
        event.preventDefault();

        message.textContent = "Saving company information...";

        const companyData = {
            name: nameInput.value.trim(),
            description: descriptionInput.value.trim(),
            website: websiteInput.value.trim()
        };

        try {
            const result = await apiRequest("/companies", {
                method: companyExists ? "PUT" : "POST",
                body: JSON.stringify(companyData)
            });

            companyExists = true;

            message.textContent =
                result.message || "Company profile saved successfully.";

        } catch (error) {
            message.textContent = error.message;
        }
    });
}


// Publish a new job
async function postJob() {
    const form = document.querySelector("#post-job-form");
    const message = document.querySelector("#post-job-message");

    if (!form) return;

    form.addEventListener("submit", async event => {
        event.preventDefault();

        message.textContent = "Publishing your job...";

        const salaryMinValue = form.elements.salary_min.value;
        const salaryMaxValue = form.elements.salary_max.value;

        const salaryMin = salaryMinValue === ""
            ? null
            : Number(salaryMinValue);

        const salaryMax = salaryMaxValue === ""
            ? null
            : Number(salaryMaxValue);

        if (
            salaryMin !== null &&
            salaryMax !== null &&
            salaryMin > salaryMax
        ) {
            message.textContent =
                "Minimum salary cannot be greater than maximum salary.";
            return;
        }

        const jobData = {
            title: form.elements.title.value.trim(),
            description: form.elements.description.value.trim(),
            location: form.elements.location.value.trim(),
            employment_type: form.elements.employment_type.value,
            salary_min: salaryMin,
            salary_max: salaryMax,
            currency: form.elements.currency.value,
            deadline: form.elements.deadline.value || null
        };

        const submitButton = form.querySelector(
            'button[type="submit"]'
        );

        submitButton.disabled = true;

        try {
            const result = await apiRequest("/jobs", {
                method: "POST",
                body: JSON.stringify(jobData)
            });

            message.textContent =
                result.message || "Job published successfully!";

            form.reset();

        } catch (error) {
            message.textContent = error.message;

        } finally {
            submitButton.disabled = false;
        }
    });
}


// Check authentication and initialize employer workspace
document.addEventListener("DOMContentLoaded", () => {
    const user = employerUser();
    const token = localStorage.getItem("jobhub_token");

    if (!token || !user) {
        location.href = "../login.html";
        return;
    }

    if (user.role !== "employer") {
        location.href = "../login.html";
        return;
    }

    initEmployerHeader(user);

    // Logout
    document.querySelector("#logout-link")
        ?.addEventListener("click", event => {
            event.preventDefault();

            localStorage.removeItem("jobhub_token");
            localStorage.removeItem("jobhub_user");

            location.href = "../login.html";
        });
         
// Load and manage employer job listings
async function employerMyJobs() {
    const table = document.querySelector("#my-jobs-list");
    const message = document.querySelector("#my-jobs-message");
    const searchInput = document.querySelector("#job-search");
    const statusFilter = document.querySelector("#job-status-filter");

    if (!table) return;

    let jobs = [];

    // Display job listings
    function displayJobs() {
        const search = (searchInput?.value || "").toLowerCase();
        const selectedStatus = statusFilter?.value || "all";

        const filteredJobs = jobs.filter(job => {
            const matchesSearch =
                String(job.title || "").toLowerCase().includes(search) ||
                String(job.location || "").toLowerCase().includes(search);

            const matchesStatus =
                selectedStatus === "all" ||
                job.status === selectedStatus;

            return matchesSearch && matchesStatus;
        });

        if (!filteredJobs.length) {
            table.innerHTML = emptyRow(
                6,
                jobs.length
                    ? "No jobs match your search."
                    : "You haven't posted any jobs yet."
            );
            return;
        }

        table.innerHTML = filteredJobs.map(job => `
            <tr>
                <td>
                    <strong>${esc(job.title)}</strong>
                    <small>${dateText(job.created_at)}</small>
                </td>

                <td>${esc(job.location)}</td>

                <td>${esc(
                    String(job.employment_type || "")
                        .replaceAll("_", " ")
                )}</td>

                <td>${Number(job.application_count || 0)}</td>

                <td>
                    <span class="employer-job-status ${esc(job.status)}">
                        ${esc(job.status)}
                    </span>
                </td>

                <td>
                    <div class="app-actions">
                        <select
                            class="job-status-action"
                            data-job-id="${esc(job.id)}"
                            aria-label="Change status for ${esc(job.title)}"
                        >
                            <option value="">Change status</option>
                            <option value="open">Open</option>
                            <option value="closed">Closed</option>
                            <option value="draft">Draft</option>
                        </select>
                        <button
                            type="button"
                            class="app-btn app-btn-danger delete-job-btn"
                            data-job-id="${esc(job.id)}"
                            data-job-title="${esc(job.title)}"
                        >Delete</button>
                    </div>
                </td>
            </tr>
        `).join("");
    }

    // Update job statistics
    function updateStatistics() {
        const totalJobs = jobs.length;

        const openJobs = jobs.filter(
            job => job.status === "open"
        ).length;

        const closedJobs = jobs.filter(
            job => job.status === "closed"
        ).length;

        const totalApplications = jobs.reduce(
            (total, job) =>
                total + Number(job.application_count || 0),
            0
        );

        document.querySelector("#my-total-jobs").textContent =
            totalJobs;

        document.querySelector("#my-open-jobs").textContent =
            openJobs;

        document.querySelector("#my-closed-jobs").textContent =
            closedJobs;

        document.querySelector("#my-total-applications").textContent =
            totalApplications;
    }

    // Retrieve jobs from backend
    async function loadJobs() {
        table.innerHTML = emptyRow(6, "Loading your jobs...");

        try {
            const result = await apiRequest("/jobs/mine");

            jobs = result.jobs || [];

            updateStatistics();
            displayJobs();

            message.textContent = "";

        } catch (error) {
            table.innerHTML = emptyRow(
                6,
                "Could not load your jobs."
            );

            message.textContent = error.message;
        }
    }

    // Search and filter
    searchInput?.addEventListener("input", displayJobs);
    statusFilter?.addEventListener("change", displayJobs);

    // Change job status
    table.addEventListener("change", async event => {
        const select = event.target.closest(".job-status-action");

        if (!select || !select.value) return;

        const jobId = select.dataset.jobId;
        const newStatus = select.value;

        select.disabled = true;
        message.textContent = "Updating job status...";

        try {
            await apiRequest(`/jobs/${jobId}`, {
                method: "PUT",
                body: JSON.stringify({
                    status: newStatus
                })
            });

            message.textContent =
                "Job status updated successfully.";

            // Delete posted job
    table.addEventListener("click", async event => {
        const button = event.target.closest(".delete-job-btn");
        if (!button) return;

        const jobId = button.dataset.jobId;
        const jobTitle = button.dataset.jobTitle || "this job";

        if (!confirm(`Delete "${jobTitle}"? This will also remove all its applications.`)) {
            return;
        }

        button.disabled = true;
        button.textContent = "Deleting...";
        message.textContent = "Deleting job...";

        try {
            const result = await apiRequest(`/jobs/${jobId}`, {
                method: "DELETE"
            });
            message.textContent = result.message || "Job deleted successfully.";
            await loadJobs();
        } catch (error) {
            message.textContent = error.message;
            button.disabled = false;
            button.textContent = "Delete";
        }
    });

    await loadJobs();

        } catch (error) {
            message.textContent = error.message;
            select.disabled = false;
            select.value = "";
        }
    });

    // Delete posted job
    table.addEventListener("click", async event => {
        const button = event.target.closest(".delete-job-btn");
        if (!button) return;

        const jobId = button.dataset.jobId;
        const jobTitle = button.dataset.jobTitle || "this job";

        if (!confirm(`Delete "${jobTitle}"? This will also remove all its applications.`)) {
            return;
        }

        button.disabled = true;
        button.textContent = "Deleting...";
        message.textContent = "Deleting job...";

        try {
            const result = await apiRequest(`/jobs/${jobId}`, {
                method: "DELETE"
            });
            message.textContent = result.message || "Job deleted successfully.";
            await loadJobs();
        } catch (error) {
            message.textContent = error.message;
            button.disabled = false;
            button.textContent = "Delete";
        }
    });

    await loadJobs();
}
       
    // Load employer dashboard
    if (document.querySelector("#recent-applicants")) {
        employerDashboard();
    }

    // Load company profile
    if (document.querySelector("#company-profile-form")) {
        employerCompanyProfile();
    }

    // Initialize job publishing
    if (document.querySelector("#post-job-form")) {
        postJob();
    }
    // Initialize My Jobs page
if (document.querySelector("#my-jobs-list")) {
    employerMyJobs();
}

    // Initialize Applicants page
    if (document.querySelector("#applicants-list")) {
        employerApplicants();
    }

    // Initialize Interviews page
    if (document.querySelector("#interviews-list")) {
        employerInterviews();
    }

    // Initialize Change Password form on Settings page
    if (document.querySelector("#change-password-form")) {
        employerChangePassword();
    }

    // Initialize Delete Account form on Settings page
    if (document.querySelector("#delete-account-form")) {
        employerDeleteAccount();
    }
});

function employerChangePassword() {
    const form = document.querySelector("#change-password-form");
    const message = document.querySelector("#change-password-message");
    if (!form) return;

    form.querySelectorAll("[data-toggle-password]").forEach(button => {
        button.addEventListener("click", () => {
            const input = document.getElementById(button.getAttribute("data-toggle-password"));
            if (!input) return;
            const isPassword = input.type === "password";
            input.type = isPassword ? "text" : "password";
            button.textContent = isPassword ? "Hide" : "Show";
            button.setAttribute("aria-label", isPassword ? "Hide password" : "Show password");
        });
    });

    form.addEventListener("submit", async event => {
        event.preventDefault();
        const data = new FormData(form);
        const currentPassword = String(data.get("current_password") || "");
        const newPassword = String(data.get("new_password") || "");
        const confirmPassword = String(data.get("confirm_password") || "");

        if (newPassword !== confirmPassword) {
            message.textContent = "New passwords do not match.";
            return;
        }

        const submitButton = form.querySelector('button[type="submit"]');
        submitButton.disabled = true;
        message.textContent = "Updating password...";

        try {
            const result = await apiRequest("/auth/change-password", {
                method: "POST",
                body: JSON.stringify({
                    current_password: currentPassword,
                    new_password: newPassword
                })
            });
            message.textContent = result.message || "Password updated successfully.";
            form.reset();
        } catch (error) {
            message.textContent = error.message;
        } finally {
            submitButton.disabled = false;
        }
    });
}

function employerDeleteAccount() {
    const form = document.querySelector("#delete-account-form");
    const message = document.querySelector("#delete-account-message");
    if (!form) return;

    form.querySelectorAll("[data-toggle-password]").forEach(button => {
        button.addEventListener("click", () => {
            const input = document.getElementById(button.getAttribute("data-toggle-password"));
            if (!input) return;
            const isPassword = input.type === "password";
            input.type = isPassword ? "text" : "password";
            button.textContent = isPassword ? "Hide" : "Show";
            button.setAttribute("aria-label", isPassword ? "Hide password" : "Show password");
        });
    });

    form.addEventListener("submit", async event => {
        event.preventDefault();
        const password = String(new FormData(form).get("password") || "");
        if (!password) {
            message.textContent = "Password is required.";
            return;
        }
        if (!confirm("Are you sure you want to permanently delete your employer account? This action cannot be undone.")) {
            return;
        }

        const submitButton = form.querySelector('button[type="submit"]');
        submitButton.disabled = true;
        message.textContent = "Deleting account...";

        try {
            await apiRequest("/auth/account", {
                method: "DELETE",
                body: JSON.stringify({ password })
            });
            localStorage.removeItem("jobhub_token");
            localStorage.removeItem("jobhub_user");
            window.location.href = "../../index.html";
        } catch (error) {
            message.textContent = error.message;
            submitButton.disabled = false;
        }
    });
}

// Load and manage company applicants
async function employerApplicants() {
    const table = document.querySelector("#applicants-list");
    const message = document.querySelector("#applicants-message");
    const searchInput = document.querySelector("#applicant-search");
    const statusFilter = document.querySelector("#applicant-status-filter");
    const modal = document.querySelector("#applicant-detail-modal");
    const modalName = document.querySelector("#applicant-detail-name");
    const modalJob = document.querySelector("#applicant-detail-job");
    const modalBody = document.querySelector("#applicant-detail-body");
    const modalClose = document.querySelector("#applicant-modal-close");

    if (!table) return;

    let applications = [];

    function closeApplicantModal() {
        if (!modal) return;
        modal.hidden = true;
    }

    function renderApplicantDetail(app) {
        const resumeHref = safeHttpUrl(app.applicant_resume_url);
        const history = Array.isArray(app.history) ? app.history : [];
        const employmentType = app.job_employment_type
            ? String(app.job_employment_type).replaceAll("_", " ")
            : "—";

        modalJob.textContent =
            `${app.job_title || "Application"}${app.company_name ? " · " + app.company_name : ""}`;
        modalName.textContent = app.applicant_name || "Applicant";

        modalBody.innerHTML = `
            <div class="applicant-detail-grid">
                <div class="applicant-detail-card">
                    <small>Email</small>
                    <strong>${esc(app.applicant_email || "Not provided")}</strong>
                </div>
                <div class="applicant-detail-card">
                    <small>Phone</small>
                    <strong>${esc(app.applicant_phone || "Not provided")}</strong>
                </div>
                <div class="applicant-detail-card">
                    <small>Applied On</small>
                    <strong>${dateText(app.created_at)}</strong>
                </div>
                <div class="applicant-detail-card">
                    <small>Current Status</small>
                    <span class="${statusClass(app.status)}">${esc(app.status)}</span>
                </div>
                <div class="applicant-detail-card">
                    <small>Job Location &amp; Type</small>
                    <strong>${esc(app.job_location || "—")} · ${esc(employmentType)}</strong>
                </div>
                <div class="applicant-detail-card">
                    <small>Resume</small>
                    ${resumeHref
                        ? `<a href="${esc(resumeHref)}" target="_blank" rel="noopener noreferrer">View Resume ↗</a>`
                        : "<strong>Not provided</strong>"}
                </div>
            </div>

            <div class="applicant-detail-section">
                <h3>Experience</h3>
                <p class="applicant-detail-text">${esc(app.applicant_experience || "No experience details provided.")}</p>
            </div>

            <div class="applicant-detail-section">
                <h3>Cover Letter</h3>
                <p class="applicant-detail-text">${esc(app.cover_letter || "No cover letter submitted.")}</p>
            </div>

            <div class="applicant-detail-section">
                <h3>Status History</h3>
                ${history.length
                    ? `<ul class="applicant-history-list">${history.map(item => `
                        <li>
                            <span>
                                <span class="${statusClass(item.status)}">${esc(item.status)}</span>
                                ${item.changed_by_name ? ` · ${esc(item.changed_by_name)}` : ""}
                            </span>
                            <span>${dateText(item.created_at)}</span>
                        </li>
                    `).join("")}</ul>`
                    : `<p class="applicant-detail-text">No status history recorded.</p>`}
            </div>

            <div class="applicant-detail-footer">
                <select
                    id="modal-status-action"
                    class="application-status-action"
                    data-application-id="${esc(app.id)}"
                    aria-label="Update status for ${esc(app.applicant_name)}"
                >
                    <option value="">Update status</option>
                    <option value="reviewed">Reviewed</option>
                    <option value="shortlisted">Shortlisted</option>
                    <option value="rejected">Rejected</option>
                    <option value="hired">Hired</option>
                </select>
                <button type="button" class="app-btn app-btn-outline" id="applicant-modal-done">Close</button>
            </div>
        `;
    }

    async function openApplicantDetail(applicationId) {
        if (!modal) return;

        modal.hidden = false;
        modalJob.textContent = "Application Details";
        modalName.textContent = "Loading candidate...";
        modalBody.innerHTML = `<p class="app-message">Loading applicant details...</p>`;

        try {
            const result = await apiRequest(`/applications/${applicationId}`);
            if (!result.application) {
                throw new Error("Applicant details not found.");
            }
            renderApplicantDetail(result.application);
        } catch (error) {
            modalName.textContent = "Unable to load details";
            modalBody.innerHTML = `<p class="app-message">${esc(error.message)}</p>`;
        }
    }

    async function updateStatus(applicationId, newStatus) {
        message.textContent = "Updating application status...";
        await apiRequest(`/applications/${applicationId}/status`, {
            method: "PATCH",
            body: JSON.stringify({ status: newStatus })
        });
        message.textContent = "Application status updated.";
        await loadApplicants();
    }

    function displayApplicants() {
        const search = (searchInput?.value || "").toLowerCase();
        const selectedStatus = statusFilter?.value || "all";

        const filtered = applications.filter(app => {
            const matchesSearch =
                String(app.applicant_name || "").toLowerCase().includes(search) ||
                String(app.applicant_email || "").toLowerCase().includes(search) ||
                String(app.job_title || "").toLowerCase().includes(search);

            const matchesStatus =
                selectedStatus === "all" ||
                app.status === selectedStatus;

            return matchesSearch && matchesStatus;
        });

        if (!filtered.length) {
            table.innerHTML = emptyRow(
                5,
                applications.length
                    ? "No applicants match your search."
                    : "No candidates have applied yet."
            );
            return;
        }

        table.innerHTML = filtered.map(app => `
            <tr>
                <td>
                    <strong class="employer-applicant-name">${esc(app.applicant_name)}</strong>
                    <small>${esc(app.applicant_email)}</small>
                </td>
                <td>${esc(app.job_title)}</td>
                <td>${dateText(app.created_at)}</td>
                <td>
                    <span class="${statusClass(app.status)}">
                        ${esc(app.status)}
                    </span>
                </td>
                <td>
                    <div class="employer-actions">
                        <button
                            type="button"
                            class="app-btn app-btn-outline applicant-detail-btn"
                            data-application-id="${esc(app.id)}"
                        >
                            View Details
                        </button>
                        <select
                            class="application-status-action"
                            data-application-id="${esc(app.id)}"
                            aria-label="Update status for ${esc(app.applicant_name)}"
                        >
                            <option value="">Update status</option>
                            <option value="reviewed">Reviewed</option>
                            <option value="shortlisted">Shortlisted</option>
                            <option value="rejected">Rejected</option>
                            <option value="hired">Hired</option>
                        </select>
                    </div>
                </td>
            </tr>
        `).join("");
    }

    async function loadApplicants() {
        table.innerHTML = emptyRow(5, "Loading applicants...");
        try {
            const result = await apiRequest("/applications/company");
            applications = result.applications || [];
            displayApplicants();
            message.textContent = "";
        } catch (error) {
            table.innerHTML = emptyRow(5, "Could not load applicants.");
            message.textContent = error.message;
        }
    }

    searchInput?.addEventListener("input", displayApplicants);
    statusFilter?.addEventListener("change", displayApplicants);

    table.addEventListener("click", event => {
        const button = event.target.closest(".applicant-detail-btn");
        if (!button) return;
        openApplicantDetail(button.dataset.applicationId);
    });

    table.addEventListener("change", async event => {
        const select = event.target.closest(".application-status-action");
        if (!select || !select.value) return;

        const applicationId = select.dataset.applicationId;
        const newStatus = select.value;

        select.disabled = true;

        try {
            await updateStatus(applicationId, newStatus);
        } catch (error) {
            message.textContent = error.message;
            select.disabled = false;
            select.value = "";
        }
    });

    modalClose?.addEventListener("click", closeApplicantModal);

    modal?.addEventListener("click", event => {
        if (event.target === modal || event.target.id === "applicant-modal-done") {
            closeApplicantModal();
        }
    });

    modalBody?.addEventListener("change", async event => {
        const select = event.target.closest("#modal-status-action");
        if (!select || !select.value) return;

        const applicationId = select.dataset.applicationId;
        const newStatus = select.value;
        select.disabled = true;

        try {
            await updateStatus(applicationId, newStatus);
            await openApplicantDetail(applicationId);
        } catch (error) {
            message.textContent = error.message;
            select.disabled = false;
            select.value = "";
        }
    });

    document.addEventListener("keydown", event => {
        if (event.key === "Escape" && modal && !modal.hidden) {
            closeApplicantModal();
        }
    });

    await loadApplicants();

    const initialApplicationId = new URLSearchParams(location.search).get("applicationId");
    if (initialApplicationId && /^\d+$/.test(initialApplicationId)) {
        openApplicantDetail(initialApplicationId);
    }
}

function dateTimeText(value) {
    if (!value) return "—";
    const date = new Date(value);
    return isNaN(date)
        ? "—"
        : date.toLocaleString(undefined, {
            year: "numeric",
            month: "short",
            day: "numeric",
            hour: "2-digit",
            minute: "2-digit"
        });
}

// Load and manage employer interviews
async function employerInterviews() {
    const form = document.querySelector("#schedule-interview-form");
    const appSelect = document.querySelector("#interview-application");
    const formMessage = document.querySelector("#schedule-interview-message");
    const table = document.querySelector("#interviews-list");
    const tableMessage = document.querySelector("#interviews-message");
    const searchInput = document.querySelector("#interview-search");
    const statusFilter = document.querySelector("#interview-status-filter");

    if (!table) return;

    let interviews = [];

    async function loadCandidateOptions() {
        if (!appSelect) return;
        try {
            const result = await apiRequest("/applications/company");
            const eligible = (result.applications || []).filter(
                app => app.status !== "rejected"
            );

            if (!eligible.length) {
                appSelect.innerHTML = `<option value="">No eligible applications available</option>`;
                return;
            }

            appSelect.innerHTML = `<option value="">Select a candidate...</option>` +
                eligible.map(app => `
                    <option value="${esc(app.id)}">
                        ${esc(app.applicant_name)} — ${esc(app.job_title)} (${esc(app.status)})
                    </option>
                `).join("");
        } catch (error) {
            appSelect.innerHTML = `<option value="">Could not load applications</option>`;
            if (formMessage) formMessage.textContent = error.message;
        }
    }

    function displayInterviews() {
        const search = (searchInput?.value || "").toLowerCase();
        const selectedStatus = statusFilter?.value || "all";

        const filtered = interviews.filter(item => {
            const matchesSearch =
                String(item.applicant_name || "").toLowerCase().includes(search) ||
                String(item.job_title || "").toLowerCase().includes(search);
            const matchesStatus =
                selectedStatus === "all" || item.status === selectedStatus;
            return matchesSearch && matchesStatus;
        });

        if (!filtered.length) {
            table.innerHTML = emptyRow(
                6,
                interviews.length
                    ? "No interviews match your search."
                    : "No interviews scheduled yet."
            );
            return;
        }

        table.innerHTML = filtered.map(item => {
            const linkHref = safeHttpUrl(item.location_or_link);
            const detailHtml = linkHref
                ? `<a href="${esc(linkHref)}" target="_blank" rel="noopener noreferrer">Join Link ↗</a>`
                : esc(item.location_or_link || "No link/location specified");

            return `
                <tr>
                    <td>
                        <strong class="employer-applicant-name">${esc(item.applicant_name)}</strong>
                        <small>${esc(item.applicant_email)}</small>
                    </td>
                    <td>${esc(item.job_title)}</td>
                    <td>${dateTimeText(item.scheduled_at)}</td>
                    <td>
                        <strong>${esc(String(item.interview_type || "video").replaceAll("_", " "))}</strong>
                        <small>${detailHtml}</small>
                    </td>
                    <td>
                        <span class="${statusClass(item.status)}">
                            ${esc(item.status)}
                        </span>
                    </td>
                    <td>
                        <select
                            class="interview-status-action job-status-action"
                            data-interview-id="${esc(item.id)}"
                            aria-label="Update interview status for ${esc(item.applicant_name)}"
                        >
                            <option value="">Update status</option>
                            <option value="scheduled">Scheduled</option>
                            <option value="completed">Completed</option>
                            <option value="cancelled">Cancelled</option>
                        </select>
                    </td>
                </tr>
            `;
        }).join("");
    }

    async function loadInterviews() {
        table.innerHTML = emptyRow(6, "Loading interviews...");
        try {
            const result = await apiRequest("/interviews/company");
            interviews = result.interviews || [];
            displayInterviews();
            if (tableMessage) tableMessage.textContent = "";
        } catch (error) {
            table.innerHTML = emptyRow(6, "Could not load interviews.");
            if (tableMessage) tableMessage.textContent = error.message;
        }
    }

    if (form) {
        form.addEventListener("submit", async event => {
            event.preventDefault();
            const applicationId = Number(form.elements.application_id.value);
            const scheduledAt = form.elements.scheduled_at.value;
            const interviewType = form.elements.interview_type.value;
            const locationOrLink = form.elements.location_or_link.value.trim();
            const notes = form.elements.notes.value.trim();

            if (!applicationId || !scheduledAt) {
                formMessage.textContent = "Please select a candidate and interview date/time.";
                return;
            }

            const submitButton = form.querySelector('button[type="submit"]');
            submitButton.disabled = true;
            formMessage.textContent = "Scheduling interview...";

            try {
                const result = await apiRequest("/interviews", {
                    method: "POST",
                    body: JSON.stringify({
                        application_id: applicationId,
                        scheduled_at: scheduledAt,
                        interview_type: interviewType,
                        location_or_link: locationOrLink || null,
                        notes: notes || null
                    })
                });
                formMessage.textContent = result.message || "Interview scheduled successfully.";
                form.reset();
                await loadInterviews();
            } catch (error) {
                formMessage.textContent = error.message;
            } finally {
                submitButton.disabled = false;
            }
        });
    }

    searchInput?.addEventListener("input", displayInterviews);
    statusFilter?.addEventListener("change", displayInterviews);

    table.addEventListener("change", async event => {
        const select = event.target.closest(".interview-status-action");
        if (!select || !select.value) return;

        const interviewId = select.dataset.interviewId;
        const newStatus = select.value;
        select.disabled = true;
        if (tableMessage) tableMessage.textContent = "Updating interview status...";

        try {
            await apiRequest(`/interviews/${interviewId}`, {
                method: "PATCH",
                body: JSON.stringify({ status: newStatus })
            });
            if (tableMessage) tableMessage.textContent = "Interview status updated.";
            await loadInterviews();
        } catch (error) {
            if (tableMessage) tableMessage.textContent = error.message;
            select.disabled = false;
            select.value = "";
        }
    });

    await Promise.all([loadCandidateOptions(), loadInterviews()]);
}
