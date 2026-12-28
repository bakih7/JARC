
const { pool } = require('../../config/database');

async function createCompany(ownerId, data) {
    const { name, description, website, logo_url } = data;

    const [existing] = await pool.execute(
        'SELECT id FROM companies WHERE owner_id = ?',
        [ownerId]
    );

    if (existing.length > 0) {
        throw new Error('You already have a company profile');
    }

    const [result] = await pool.execute(
        `INSERT INTO companies
        (owner_id, name, description, website, logo_url)
        VALUES (?, ?, ?, ?, ?)`,
        [
            ownerId,
            name,
            description || null,
            website || null,
            logo_url || null
        ]
    );

    return {
        id: result.insertId,
        owner_id: ownerId,
        name,
        description,
        website,
        logo_url
    };
}

async function getMyCompany(ownerId) {
    const [companies] = await pool.execute(
        'SELECT * FROM companies WHERE owner_id = ?',
        [ownerId]
    );

    return companies[0] || null;
}

async function updateCompany(ownerId, data) {
    const { name, description, website, logo_url } = data;

    const [result] = await pool.execute(
        `UPDATE companies
         SET name = ?, description = ?, website = ?, logo_url = ?
         WHERE owner_id = ?`,
        [
            name,
            description || null,
            website || null,
            logo_url || null,
            ownerId
        ]
    );

    if (result.affectedRows === 0) {
        throw new Error('Company profile not found');
    }

    return getMyCompany(ownerId);
}

module.exports = {
    createCompany,
    getMyCompany,
    updateCompany
};
