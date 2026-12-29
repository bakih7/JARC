const crypto = require('crypto');
const bcrypt = require('bcrypt');
const { pool } = require('../../config/database');
const passwordResetTokenModel = require('./passwordResetToken.model');
const emailService = require('./email.service');

const BCRYPT_ROUNDS = 12;
const DEFAULT_RESET_EXPIRY_MINUTES = 5;
const SUCCESS_FORGOT_MESSAGE =
    'Password reset instructions have been sent to your email.';

function getResetExpiryMinutes() {
    const parsed = Number.parseInt(process.env.PASSWORD_RESET_EXPIRY || '', 10);
    if (Number.isInteger(parsed) && parsed > 0) {
        return parsed;
    }
    return DEFAULT_RESET_EXPIRY_MINUTES;
}

function generateResetToken() {
    return crypto.randomBytes(32).toString('hex');
}

function hashResetToken(token) {
    return crypto.createHash('sha256').update(String(token || '').trim()).digest('hex');
}

function buildResetUrl(rawToken) {
    const baseUrl = (
        process.env.FRONTEND_URL ||
        process.env.FRONTEND_ORIGIN ||
        'http://127.0.0.1:5500'
    ).replace(/\/+$/, '');

    return `${baseUrl}/pages/reset-password.html?token=${encodeURIComponent(rawToken)}`;
}

function validatePasswordStrength(password) {
    const value = String(password || '');
    if (value.length < 8) {
        return 'Password must be at least 8 characters long';
    }
    if (!/[A-Z]/.test(value)) {
        return 'Password must include at least one uppercase letter';
    }
    if (!/[a-z]/.test(value)) {
        return 'Password must include at least one lowercase letter';
    }
    if (!/[0-9]/.test(value)) {
        return 'Password must include at least one number';
    }
    if (!/[^A-Za-z0-9]/.test(value)) {
        return 'Password must include at least one special character';
    }
    return null;
}

async function requestPasswordReset({ email }) {
    const cleanEmail = String(email || '').trim().toLowerCase();
    const [users] = await pool.execute(
        'SELECT id, email, full_name FROM users WHERE email = ?',
        [cleanEmail]
    );

    if (!users.length) {
        const error = new Error('No account found with that email');
        error.status = 404;
        throw error;
    }

    const user = users[0];
    const rawToken = generateResetToken();
    const tokenHash = hashResetToken(rawToken);
    const expiryMinutes = getResetExpiryMinutes();
    const resetUrl = buildResetUrl(rawToken);

    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();
        await passwordResetTokenModel.invalidateActiveTokensForUser(connection, user.id);
        await passwordResetTokenModel.createToken(connection, {
            userId: user.id,
            tokenHash,
            expiryMinutes
        });
        await emailService.sendPasswordResetEmail({
            to: user.email,
            fullName: user.full_name,
            resetUrl,
            expiryMinutes
        });
        await connection.commit();
    } catch (error) {
        await connection.rollback();
        const reason = error.code || (error.message === 'Email service is not configured' ? error.message : 'INTERNAL_ERROR');
        console.error('Password reset request failed:', reason);
        const safeError = new Error('Unable to process password reset request at this time');
        safeError.status = 500;
        throw safeError;
    } finally {
        connection.release();
    }

    return { message: SUCCESS_FORGOT_MESSAGE };
}

async function resetPassword({ token, newPassword, confirmPassword }) {
    const cleanToken = String(token || '').trim();
    if (!cleanToken) {
        const error = new Error('Reset token is required');
        error.status = 400;
        throw error;
    }

    if (newPassword !== confirmPassword) {
        const error = new Error('New password and confirmation do not match');
        error.status = 400;
        throw error;
    }

    const strengthError = validatePasswordStrength(newPassword);
    if (strengthError) {
        const error = new Error(strengthError);
        error.status = 400;
        throw error;
    }

    const tokenHash = hashResetToken(cleanToken);
    const passwordHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
    const connection = await pool.getConnection();

    try {
        await connection.beginTransaction();

        const resetRecord = await passwordResetTokenModel.findByTokenHashForUpdate(
            connection,
            tokenHash
        );

        if (!resetRecord || resetRecord.used_at !== null || Boolean(resetRecord.is_expired)) {
            await connection.rollback();
            const error = new Error('Invalid or expired reset token');
            error.status = 400;
            throw error;
        }

        await connection.execute(
            'UPDATE users SET password_hash = ? WHERE id = ?',
            [passwordHash, resetRecord.user_id]
        );
        await passwordResetTokenModel.invalidateActiveTokensForUser(
            connection,
            resetRecord.user_id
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

module.exports = {
    getResetExpiryMinutes,
    generateResetToken,
    hashResetToken,
    buildResetUrl,
    validatePasswordStrength,
    requestPasswordReset,
    resetPassword
};
