
const { pool } = require('../../config/database');

async function createJob(ownerId, data) {
    const {
        title,
        description,
        location,
        employment_type,
        salary_min,
        salary_max,
        currency,
        deadline
    } = data;

    const [companies] = await pool.execute(
        'SELECT id FROM companies WHERE owner_id = ?',
        [ownerId]
    );

    if (companies.length === 0) {
        throw new Error('Create a company profile before posting jobs');
    }

    const companyId = companies[0].id;

    const [result] = await pool.execute(
        `INSERT INTO jobs
        (company_id, title, description, location, employment_type,
         salary_min, salary_max, currency, deadline, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'open')`,
        [
            companyId,
            title,
            description,
            location,
            employment_type || 'full_time',
            salary_min ?? null,
            salary_max ?? null,
            currency || 'USD',
            deadline || null
        ]
    );

    return getJobById(result.insertId);
}

async function getJobById(jobId) {
    const [jobs] = await pool.execute(
        `SELECT jobs.*, companies.name AS company_name
         FROM jobs
         JOIN companies ON jobs.company_id = companies.id
         WHERE jobs.id = ?`,
        [jobId]
    );

    return jobs[0] || null;
}

async function getEmployerJobs(ownerId) {
    const [jobs] = await pool.execute(
        `SELECT j.*, c.name AS company_name,
                (SELECT COUNT(*) FROM applications a WHERE a.job_id = j.id) AS application_count
         FROM jobs j
         JOIN companies c ON c.id = j.company_id
         WHERE c.owner_id = ?
         ORDER BY j.created_at DESC`,
        [ownerId]
    );
    return jobs;
}

const CATEGORY_KEYWORDS = {
    technology: ['developer', 'engineer', 'software', 'tech', 'data', 'it', 'web', 'cloud', 'devops'],
    design: ['design', 'ui', 'ux', 'creative', 'graphic', 'product designer', 'figma'],
    business: ['business', 'analyst', 'finance', 'operations', 'manager', 'accounting', 'sales'],
    marketing: ['marketing', 'seo', 'content', 'social media', 'brand', 'growth']
};

async function getAllJobs(filters = {}) {
    let query = `
        SELECT jobs.*, companies.name AS company_name
        FROM jobs
        JOIN companies ON jobs.company_id = companies.id
        WHERE jobs.status = 'open'
    `;

    const params = [];

    if (filters.title) {
        query += ' AND jobs.title LIKE ?';
        params.push(`%${filters.title}%`);
    }

    if (filters.location) {
        query += ' AND jobs.location LIKE ?';
        params.push(`%${filters.location}%`);
    }

    if (filters.employment_type) {
        query += ' AND jobs.employment_type = ?';
        params.push(filters.employment_type);
    }

    const categoryKey = String(filters.category || '').trim().toLowerCase();
    const keywords = CATEGORY_KEYWORDS[categoryKey];
    if (keywords) {
        const clauses = keywords.map(() => '(jobs.title LIKE ? OR jobs.description LIKE ?)');
        query += ` AND (${clauses.join(' OR ')})`;
        keywords.forEach((kw) => {
            const pattern = `%${kw}%`;
            params.push(pattern, pattern);
        });
    }

    query += ' ORDER BY jobs.created_at DESC';

    const [jobs] = await pool.execute(query, params);

    return jobs;
}

async function updateJob(ownerId, jobId, data) {
    const allowed = ['title', 'description', 'location', 'employment_type',
        'salary_min', 'salary_max', 'currency', 'deadline', 'status'];
    const fields = [];
    const values = [];

    for (const key of allowed) {
        if (Object.prototype.hasOwnProperty.call(data, key)) {
            fields.push(`jobs.${key} = ?`);
            values.push(data[key] === '' ? null : data[key]);
        }
    }
    if (!fields.length) {
        const error = new Error('Provide at least one field to update');
        error.status = 400;
        throw error;
    }

    await pool.execute(
        `UPDATE jobs
         JOIN companies ON jobs.company_id = companies.id
         SET ${fields.join(', ')}
         WHERE jobs.id = ? AND companies.owner_id = ?`,
        [...values, jobId, ownerId]
    );

    const [owned] = await pool.execute(
        `SELECT jobs.id FROM jobs
         JOIN companies ON jobs.company_id = companies.id
         WHERE jobs.id = ? AND companies.owner_id = ?`,
        [jobId, ownerId]
    );
    if (!owned.length) {
        const error = new Error('Job not found or you do not own this job');
        error.status = 404;
        throw error;
    }
    return getJobById(jobId);
}

async function deleteJob(ownerId, jobId) {
    const [result] = await pool.execute(
        `DELETE jobs FROM jobs
         JOIN companies ON jobs.company_id = companies.id
         WHERE jobs.id = ? AND companies.owner_id = ?`,
        [jobId, ownerId]
    );

    if (result.affectedRows === 0) {
        const error = new Error('Job not found or you do not own this job');
        error.status = 404;
        throw error;
    }

    return { message: 'Job deleted successfully' };
}

module.exports = {
    createJob,
    getJobById,
    getAllJobs,
    getEmployerJobs,
    updateJob,
    deleteJob
};
