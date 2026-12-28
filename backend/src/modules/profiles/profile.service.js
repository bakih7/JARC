const { pool } = require('../../config/database');

async function getApplicantProfile(userId) {
    const [rows] = await pool.execute(
        `SELECT u.id, u.full_name, u.email, p.phone, p.resume_url, p.experience
         FROM users u
         LEFT JOIN applicant_profiles p ON p.user_id = u.id
         WHERE u.id = ? AND u.role = 'applicant'`,
        [userId]
    );
    return rows[0] || null;
}


async function updateApplicantProfile(userId, data) {
    const connection = await pool.getConnection();

    try {
        await connection.beginTransaction();

        // Get the applicant's existing information
        const [rows] = await connection.execute(
            `SELECT phone, resume_url, experience
             FROM applicant_profiles
             WHERE user_id = ?`,
            [userId]
        );

        const existing = rows[0] || {};

        // Keep existing values when a field is not submitted
        const phone = Object.hasOwn(data, 'phone')
            ? (data.phone || null)
            : (existing.phone || null);

        const resumeUrl = Object.hasOwn(data, 'resume_url')
            ? (data.resume_url || null)
            : (existing.resume_url || null);

        const experience = Object.hasOwn(data, 'experience')
            ? (data.experience || null)
            : (existing.experience || null);

        await connection.execute(
            `INSERT INTO applicant_profiles
                (user_id, phone, resume_url, experience)
             VALUES (?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE
                phone = VALUES(phone),
                resume_url = VALUES(resume_url),
                experience = VALUES(experience)`,
            [userId, phone, resumeUrl, experience]
        );

        if (Object.hasOwn(data, 'full_name') && data.full_name) {
            await connection.execute(
                'UPDATE users SET full_name = ? WHERE id = ? AND role = ?',
                [data.full_name.trim(), userId, 'applicant']
            );
        }

        await connection.commit();

        return getApplicantProfile(userId);

    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }
}

module.exports = { getApplicantProfile, updateApplicantProfile };
