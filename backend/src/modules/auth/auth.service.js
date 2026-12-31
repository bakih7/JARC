const fs = require('fs/promises');
const path = require('path');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { pool } = require('../../config/database');

function createToken(user) {
    if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
        throw new Error('JWT_SECRET must be configured with at least 32 characters.');
    }

    return jwt.sign(
        { id: user.id, role: user.role },
        process.env.JWT_SECRET,
        { expiresIn: '1d' }
    );
}

async function registerUser({ full_name, email, password, role }) {
    const cleanName = String(full_name || '').trim();
    const cleanEmail = String(email || '').trim().toLowerCase();

    const [existingUsers] = await pool.execute(
        'SELECT id FROM users WHERE email = ?',
        [cleanEmail]
    );
    if (existingUsers.length) {
        const error = new Error('Email is already registered');
        error.status = 409;
        throw error;
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const connection = await pool.getConnection();

    try {
        await connection.beginTransaction();
        const [result] = await connection.execute(
            `INSERT INTO users (full_name, email, password_hash, role)
             VALUES (?, ?, ?, ?)`,
            [cleanName, cleanEmail, passwordHash, role]
        );

        // Ensure every applicant has a profile row for the profile editor.
        if (role === 'applicant') {
            await connection.execute(
                'INSERT INTO applicant_profiles (user_id) VALUES (?)',
                [result.insertId]
            );
        }

        await connection.commit();
        return { id: result.insertId, full_name: cleanName, email: cleanEmail, role };
    } catch (error) {
        await connection.rollback();
        if (error.code === 'ER_DUP_ENTRY') {
            const conflict = new Error('Email is already registered');
            conflict.status = 409;
            throw conflict;
        }
        throw error;
    } finally {
        connection.release();
    }
}

async function loginUser({ email, password, role }) {
    const cleanEmail = String(email || '').trim().toLowerCase();
    const [users] = await pool.execute(
        'SELECT id, full_name, email, password_hash, role FROM users WHERE email = ?',
        [cleanEmail]
    );

    if (!users.length || !(await bcrypt.compare(password, users[0].password_hash))) {
        const error = new Error('Invalid email or password');
        error.status = 401;
        throw error;
    }

    const user = users[0];
    if (role && user.role !== role) {
        const error = new Error(`This account is registered as an ${user.role}, not an ${role}`);
        error.status = 403;
        throw error;
    }
    return {
        user: {
            id: user.id,
            full_name: user.full_name,
            email: user.email,
            role: user.role
        },
        token: createToken(user)
    };
}

async function changePassword(userId, { current_password, new_password }) {
    if (current_password === new_password) {
        const error = new Error('New password must be different from your current password');
        error.status = 400;
        throw error;
    }

    const [users] = await pool.execute(
        'SELECT id, password_hash FROM users WHERE id = ?',
        [userId]
    );

    if (!users.length) {
        const error = new Error('User not found');
        error.status = 404;
        throw error;
    }

    const matches = await bcrypt.compare(current_password, users[0].password_hash);
    if (!matches) {
        const error = new Error('Current password is incorrect');
        error.status = 400;
        throw error;
    }

    const passwordHash = await bcrypt.hash(new_password, 12);
    await pool.execute(
        'UPDATE users SET password_hash = ? WHERE id = ?',
        [passwordHash, userId]
    );

    return { message: 'Password updated successfully' };
}

async function deleteAccount(userId, { password }) {
    const [users] = await pool.execute(
        'SELECT id, password_hash FROM users WHERE id = ?',
        [userId]
    );

    if (!users.length) {
        const error = new Error('User not found');
        error.status = 404;
        throw error;
    }

    const matches = await bcrypt.compare(String(password || ''), users[0].password_hash);
    if (!matches) {
        const error = new Error('Incorrect password');
        error.status = 401;
        throw error;
    }

    const [profiles] = await pool.execute(
        'SELECT resume_url FROM applicant_profiles WHERE user_id = ?',
        [userId]
    );
    const resumeUrl = profiles[0]?.resume_url || '';

    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();
        await connection.execute(
            'DELETE FROM interviews WHERE scheduled_by = ?',
            [userId]
        );
        const [result] = await connection.execute(
            'DELETE FROM users WHERE id = ?',
            [userId]
        );
        if (result.affectedRows === 0) {
            const error = new Error('User not found');
            error.status = 404;
            throw error;
        }
        await connection.commit();
    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }

    if (resumeUrl.includes('/uploads/resumes/')) {
        const filename = path.basename(resumeUrl);
        const filePath = path.join(__dirname, '..', '..', '..', 'uploads', 'resumes', filename);
        await fs.unlink(filePath).catch(() => {});
    }

    return { message: 'Account deleted successfully' };
}

module.exports = {
    registerUser,
    loginUser,
    changePassword,
    deleteAccount
};
