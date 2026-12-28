const crypto = require('crypto');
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

async function loginUser({ email, password }) {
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

async function requestPasswordReset({ email }) {
    const cleanEmail = String(email || '').trim().toLowerCase();
    const [users] = await pool.execute(
        'SELECT id, email, full_name FROM users WHERE email = ?',
        [cleanEmail]
    );

    const response = {
        message: 'If an account with that email exists, password reset instructions have been generated.'
    };

    if (!users.length) {
        return response;
    }

    const user = users[0];
    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');

    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();
        await connection.execute(
            'UPDATE password_resets SET used_at = NOW() WHERE user_id = ? AND used_at IS NULL',
            [user.id]
        );
        await connection.execute(
            `INSERT INTO password_resets (user_id, token_hash, expires_at)
             VALUES (?, ?, DATE_ADD(NOW(), INTERVAL 30 MINUTE))`,
            [user.id, tokenHash]
        );
        await connection.commit();
    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }

    console.log(`Password reset requested for ${user.email}. Token: ${rawToken}`);

    if (process.env.NODE_ENV !== 'production') {
        response.reset_token = rawToken;
    }

    return response;
}

async function resetPassword({ token, new_password }) {
    const cleanToken = String(token || '').trim();
    const tokenHash = crypto.createHash('sha256').update(cleanToken).digest('hex');

    const [rows] = await pool.execute(
        `SELECT id, user_id
         FROM password_resets
         WHERE token_hash = ? AND used_at IS NULL AND expires_at > NOW()
         LIMIT 1`,
        [tokenHash]
    );

    if (!rows.length) {
        const error = new Error('Invalid or expired reset token');
        error.status = 400;
        throw error;
    }

    const resetRecord = rows[0];
    const passwordHash = await bcrypt.hash(new_password, 12);
    const connection = await pool.getConnection();

    try {
        await connection.beginTransaction();
        await connection.execute(
            'UPDATE users SET password_hash = ? WHERE id = ?',
            [passwordHash, resetRecord.user_id]
        );
        await connection.execute(
            'UPDATE password_resets SET used_at = NOW() WHERE user_id = ? AND used_at IS NULL',
            [resetRecord.user_id]
        );
        await connection.commit();
    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }

    return { message: 'Password has been reset successfully. You can now sign in.' };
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

module.exports = {
    registerUser,
    loginUser,
    requestPasswordReset,
    resetPassword,
    changePassword
};
