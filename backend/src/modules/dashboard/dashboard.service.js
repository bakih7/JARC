
const { pool } = require('../../config/database');

// APPLICANT DASHBOARD
async function getApplicantDashboard(applicantId) {
    const [stats] = await pool.execute(
        `SELECT
            COUNT(*) AS total_applications,
            COALESCE(SUM(status = 'pending'), 0) AS pending_applications,
            COALESCE(SUM(status = 'reviewed'), 0) AS reviewed_applications,
            COALESCE(SUM(status = 'shortlisted'), 0) AS shortlisted_applications,
            COALESCE(SUM(status = 'rejected'), 0) AS rejected_applications,
            COALESCE(SUM(status = 'hired'), 0) AS hired_applications
         FROM applications
         WHERE applicant_id = ?`,
        [applicantId]
    );

    const [recentApplications] = await pool.execute(
        `SELECT
            a.id,
            a.status,
            a.created_at,
            j.title AS job_title,
            j.location,
            j.employment_type,
            c.name AS company_name
         FROM applications a
         JOIN jobs j ON a.job_id = j.id
         JOIN companies c ON j.company_id = c.id
         WHERE a.applicant_id = ?
         ORDER BY a.created_at DESC
         LIMIT 5`,
        [applicantId]
    );

    const [profile] = await pool.execute(
        `SELECT
            u.id,
            u.full_name,
            u.email,
            p.phone,
            p.resume_url,
            p.experience
         FROM users u
         LEFT JOIN applicant_profiles p ON u.id = p.user_id
         WHERE u.id = ?`,
        [applicantId]
    );

    return {
        profile: profile[0],
        statistics: stats[0],
        recent_applications: recentApplications
    };
}

// EMPLOYER DASHBOARD
async function getEmployerDashboard(employerId) {
    const [companies] = await pool.execute(
        `SELECT id, name, description, website, logo_url
         FROM companies
         WHERE owner_id = ?
         LIMIT 1`,
        [employerId]
    );

    if (companies.length === 0) {
        return {
            company: null,
            statistics: {
                total_jobs: 0,
                open_jobs: 0,
                closed_jobs: 0,
                draft_jobs: 0,
                total_applications: 0,
                pending_applications: 0,
                reviewed_applications: 0,
                shortlisted_applications: 0,
                rejected_applications: 0,
                hired_applications: 0
            },
            recent_applications: [],
            recent_jobs: []
        };
    }

    const companyId = companies[0].id;

    const [jobStats] = await pool.execute(
        `SELECT
            COUNT(*) AS total_jobs,
            COALESCE(SUM(status = 'open'), 0) AS open_jobs,
            COALESCE(SUM(status = 'closed'), 0) AS closed_jobs,
            COALESCE(SUM(status = 'draft'), 0) AS draft_jobs
         FROM jobs
         WHERE company_id = ?`,
        [companyId]
    );

    const [applicationStats] = await pool.execute(
        `SELECT
            COUNT(*) AS total_applications,
            COALESCE(SUM(a.status = 'pending'), 0) AS pending_applications,
            COALESCE(SUM(a.status = 'reviewed'), 0) AS reviewed_applications,
            COALESCE(SUM(a.status = 'shortlisted'), 0) AS shortlisted_applications,
            COALESCE(SUM(a.status = 'rejected'), 0) AS rejected_applications,
            COALESCE(SUM(a.status = 'hired'), 0) AS hired_applications
         FROM applications a
         JOIN jobs j ON a.job_id = j.id
         WHERE j.company_id = ?`,
        [companyId]
    );

    const [recentApplications] = await pool.execute(
        `SELECT
            a.id,
            a.status,
            a.created_at,
            u.full_name AS applicant_name,
            u.email AS applicant_email,
            j.title AS job_title
         FROM applications a
         JOIN users u ON a.applicant_id = u.id
         JOIN jobs j ON a.job_id = j.id
         WHERE j.company_id = ?
         ORDER BY a.created_at DESC
         LIMIT 5`,
        [companyId]
    );

    const [recentJobs] = await pool.execute(
        `SELECT
            id,
            title,
            location,
            employment_type,
            status,
            created_at
         FROM jobs
         WHERE company_id = ?
         ORDER BY created_at DESC
         LIMIT 5`,
        [companyId]
    );

    return {
        company: companies[0],
        statistics: {
            ...jobStats[0],
            ...applicationStats[0]
        },
        recent_applications: recentApplications,
        recent_jobs: recentJobs
    };
}

module.exports = {
    getApplicantDashboard,
    getEmployerDashboard
};
