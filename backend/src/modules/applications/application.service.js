
const { pool } = require('../../config/database');

const allowedStatuses = [
    'reviewed',
    'shortlisted',
    'rejected',
    'hired'
];

// Applicant submits an application
async function applyForJob(applicantId, jobId, coverLetter) {
    const connection = await pool.getConnection();

    try {
        await connection.beginTransaction();

        const [jobs] = await connection.execute(
            `SELECT id, (deadline IS NOT NULL AND deadline < CURDATE()) AS is_expired
             FROM jobs
             WHERE id = ? AND status = ?`,
            [jobId, 'open']
        );

        if (jobs.length === 0) {
            const error = new Error('Job not found or no longer accepting applications');
            error.status = 404;
            throw error;
        }

        if (jobs[0].is_expired) {
            const error = new Error('The application deadline for this job has passed');
            error.status = 400;
            throw error;
        }

        const [result] = await connection.execute(
            `INSERT INTO applications
             (job_id, applicant_id, cover_letter)
             VALUES (?, ?, ?)`,
            [jobId, applicantId, coverLetter || null]
        );

        await connection.execute(
            `INSERT INTO application_status_history
             (application_id, status, changed_by)
             VALUES (?, 'pending', ?)`,
            [result.insertId, applicantId]
        );

        await connection.commit();

        return {
            id: result.insertId,
            job_id: Number(jobId),
            applicant_id: applicantId,
            status: 'pending',
            cover_letter: coverLetter || null
        };
    } catch (error) {
        await connection.rollback();

        if (error.code === 'ER_DUP_ENTRY') {
            throw new Error('You have already applied for this job');
        }

        throw error;
    } finally {
        connection.release();
    }
}

// Applicant views their own applications
async function getMyApplications(applicantId) {
    const [applications] = await pool.execute(
        `SELECT
            a.*,
            j.title AS job_title,
            j.location,
            j.employment_type,
            c.name AS company_name
         FROM applications a
         JOIN jobs j ON a.job_id = j.id
         JOIN companies c ON j.company_id = c.id
         WHERE a.applicant_id = ?
         ORDER BY a.created_at DESC`,
        [applicantId]
    );

    return applications;
}

// Employer views applications for their own company's jobs
async function getCompanyApplications(employerId) {
    const [applications] = await pool.execute(
        `SELECT
            a.*,
            u.full_name AS applicant_name,
            u.email AS applicant_email,
            ap.phone AS applicant_phone,
            ap.resume_url AS applicant_resume_url,
            ap.experience AS applicant_experience,
            j.title AS job_title,
            c.name AS company_name
         FROM applications a
         JOIN jobs j ON a.job_id = j.id
         JOIN companies c ON j.company_id = c.id
         JOIN users u ON a.applicant_id = u.id
         LEFT JOIN applicant_profiles ap ON u.id = ap.user_id
         WHERE c.owner_id = ?
         ORDER BY a.created_at DESC`,
        [employerId]
    );

    return applications;
}

// Employer views full details of a single application for their company
async function getCompanyApplicationById(employerId, applicationId) {
    const [applications] = await pool.execute(
        `SELECT
            a.*,
            u.full_name AS applicant_name,
            u.email AS applicant_email,
            ap.phone AS applicant_phone,
            ap.resume_url AS applicant_resume_url,
            ap.experience AS applicant_experience,
            j.title AS job_title,
            j.location AS job_location,
            j.employment_type AS job_employment_type,
            c.name AS company_name
         FROM applications a
         JOIN jobs j ON a.job_id = j.id
         JOIN companies c ON j.company_id = c.id
         JOIN users u ON a.applicant_id = u.id
         LEFT JOIN applicant_profiles ap ON u.id = ap.user_id
         WHERE a.id = ? AND c.owner_id = ?`,
        [applicationId, employerId]
    );

    if (applications.length === 0) {
        return null;
    }

    const [history] = await pool.execute(
        `SELECT
            h.id,
            h.application_id,
            h.status,
            h.changed_by,
            u.full_name AS changed_by_name,
            h.created_at
         FROM application_status_history h
         LEFT JOIN users u ON h.changed_by = u.id
         WHERE h.application_id = ?
         ORDER BY h.created_at ASC, h.id ASC`,
        [applicationId]
    );

    return {
        ...applications[0],
        history
    };
}

// Employer updates an application's status
async function updateApplicationStatus(
    employerId,
    applicationId,
    newStatus
) {
    if (!allowedStatuses.includes(newStatus)) {
        throw new Error('Invalid application status');
    }

    const connection = await pool.getConnection();

    try {
        await connection.beginTransaction();

        const [applications] = await connection.execute(
            `SELECT a.id
             FROM applications a
             JOIN jobs j ON a.job_id = j.id
             JOIN companies c ON j.company_id = c.id
             WHERE a.id = ? AND c.owner_id = ?
             FOR UPDATE`,
            [applicationId, employerId]
        );

        if (applications.length === 0) {
            throw new Error('Application not found or access denied');
        }

        await connection.execute(
            'UPDATE applications SET status = ? WHERE id = ?',
            [newStatus, applicationId]
        );

        await connection.execute(
            `INSERT INTO application_status_history
             (application_id, status, changed_by)
             VALUES (?, ?, ?)`,
            [applicationId, newStatus, employerId]
        );

        await connection.commit();

        return {
            id: Number(applicationId),
            status: newStatus
        };
    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }
}

// View status history of an application
async function getApplicationHistory(applicationId, userId, role) {
    let query = `
        SELECT h.id, h.application_id, h.status,
               h.changed_by, h.created_at
        FROM application_status_history h
        JOIN applications a ON h.application_id = a.id
        JOIN jobs j ON a.job_id = j.id
        JOIN companies c ON j.company_id = c.id
        WHERE a.id = ?
    `;

    const params = [applicationId];

    if (role === 'applicant') {
        query += ' AND a.applicant_id = ?';
        params.push(userId);
    } else if (role === 'employer') {
        query += ' AND c.owner_id = ?';
        params.push(userId);
    }

    query += ' ORDER BY h.created_at ASC, h.id ASC';

    const [history] = await pool.execute(query, params);

    return history;
}

// Applicant withdraws an application
async function withdrawApplication(applicantId, applicationId) {
    const [applications] = await pool.execute(
        'SELECT id, status FROM applications WHERE id = ? AND applicant_id = ?',
        [applicationId, applicantId]
    );

    if (applications.length === 0) {
        const error = new Error('Application not found or access denied');
        error.status = 404;
        throw error;
    }

    if (['rejected', 'hired'].includes(applications[0].status)) {
        const error = new Error('Cannot withdraw an application that is already rejected or hired');
        error.status = 400;
        throw error;
    }

    await pool.execute(
        'DELETE FROM applications WHERE id = ? AND applicant_id = ?',
        [applicationId, applicantId]
    );

    return { id: Number(applicationId) };
}

module.exports = {
    applyForJob,
    getMyApplications,
    getCompanyApplications,
    getCompanyApplicationById,
    updateApplicationStatus,
    getApplicationHistory,
    withdrawApplication
};
