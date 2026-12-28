const { pool } = require('../../config/database');

const ALLOWED_TYPES = ['video', 'phone', 'in_person'];
const ALLOWED_STATUSES = ['scheduled', 'completed', 'cancelled'];

function formatMysqlDatetime(value) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) {
        const err = new Error('Invalid interview date and time');
        err.status = 400;
        throw err;
    }
    const pad = (n) => String(n).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ` +
        `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

async function getCompanyInterviews(employerId) {
    const [rows] = await pool.execute(
        `SELECT
            i.*,
            a.status AS application_status,
            u.full_name AS applicant_name,
            u.email AS applicant_email,
            j.id AS job_id,
            j.title AS job_title,
            c.name AS company_name
         FROM interviews i
         JOIN applications a ON i.application_id = a.id
         JOIN jobs j ON a.job_id = j.id
         JOIN companies c ON j.company_id = c.id
         JOIN users u ON a.applicant_id = u.id
         WHERE c.owner_id = ?
         ORDER BY i.scheduled_at ASC, i.id DESC`,
        [employerId]
    );
    return rows;
}

async function getApplicantInterviews(applicantId) {
    const [rows] = await pool.execute(
        `SELECT
            i.*,
            a.status AS application_status,
            j.id AS job_id,
            j.title AS job_title,
            j.location AS job_location,
            c.name AS company_name
         FROM interviews i
         JOIN applications a ON i.application_id = a.id
         JOIN jobs j ON a.job_id = j.id
         JOIN companies c ON j.company_id = c.id
         WHERE a.applicant_id = ?
         ORDER BY i.scheduled_at ASC, i.id DESC`,
        [applicantId]
    );
    return rows;
}

async function getEmployerInterviewById(employerId, interviewId) {
    const [rows] = await pool.execute(
        `SELECT
            i.*,
            a.status AS application_status,
            u.full_name AS applicant_name,
            u.email AS applicant_email,
            j.id AS job_id,
            j.title AS job_title,
            c.name AS company_name
         FROM interviews i
         JOIN applications a ON i.application_id = a.id
         JOIN jobs j ON a.job_id = j.id
         JOIN companies c ON j.company_id = c.id
         JOIN users u ON a.applicant_id = u.id
         WHERE i.id = ? AND c.owner_id = ?`,
        [interviewId, employerId]
    );
    return rows[0] || null;
}

async function scheduleInterview(employerId, data) {
    const {
        application_id: applicationId,
        scheduled_at: scheduledAt,
        interview_type: interviewType = 'video',
        location_or_link: locationOrLink = null,
        notes = null
    } = data;

    if (!ALLOWED_TYPES.includes(interviewType)) {
        const err = new Error('Invalid interview type');
        err.status = 400;
        throw err;
    }

    const mysqlDatetime = formatMysqlDatetime(scheduledAt);

    const [apps] = await pool.execute(
        `SELECT a.id, a.status
         FROM applications a
         JOIN jobs j ON a.job_id = j.id
         JOIN companies c ON j.company_id = c.id
         WHERE a.id = ? AND c.owner_id = ?`,
        [applicationId, employerId]
    );

    if (apps.length === 0) {
        const err = new Error('Application not found or access denied');
        err.status = 404;
        throw err;
    }

    if (apps[0].status === 'rejected') {
        const err = new Error('Cannot schedule an interview for a rejected application');
        err.status = 400;
        throw err;
    }

    const [result] = await pool.execute(
        `INSERT INTO interviews
            (application_id, scheduled_by, scheduled_at, interview_type, location_or_link, notes)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
            applicationId,
            employerId,
            mysqlDatetime,
            interviewType,
            locationOrLink ? String(locationOrLink).trim() : null,
            notes ? String(notes).trim() : null
        ]
    );

    return getEmployerInterviewById(employerId, result.insertId);
}

async function updateInterview(employerId, interviewId, data) {
    const existing = await getEmployerInterviewById(employerId, interviewId);
    if (!existing) {
        const err = new Error('Interview not found or access denied');
        err.status = 404;
        throw err;
    }

    const scheduledAt = Object.hasOwn(data, 'scheduled_at') && data.scheduled_at
        ? formatMysqlDatetime(data.scheduled_at)
        : existing.scheduled_at;

    const interviewType = Object.hasOwn(data, 'interview_type') && data.interview_type
        ? data.interview_type
        : existing.interview_type;

    if (!ALLOWED_TYPES.includes(interviewType)) {
        const err = new Error('Invalid interview type');
        err.status = 400;
        throw err;
    }

    const status = Object.hasOwn(data, 'status') && data.status
        ? data.status
        : existing.status;

    if (!ALLOWED_STATUSES.includes(status)) {
        const err = new Error('Invalid interview status');
        err.status = 400;
        throw err;
    }

    const locationOrLink = Object.hasOwn(data, 'location_or_link')
        ? (data.location_or_link ? String(data.location_or_link).trim() : null)
        : existing.location_or_link;

    const notes = Object.hasOwn(data, 'notes')
        ? (data.notes ? String(data.notes).trim() : null)
        : existing.notes;

    await pool.execute(
        `UPDATE interviews
         SET scheduled_at = ?,
             interview_type = ?,
             location_or_link = ?,
             notes = ?,
             status = ?
         WHERE id = ?`,
        [scheduledAt, interviewType, locationOrLink, notes, status, interviewId]
    );

    return getEmployerInterviewById(employerId, interviewId);
}

module.exports = {
    getCompanyInterviews,
    getApplicantInterviews,
    scheduleInterview,
    updateInterview
};
