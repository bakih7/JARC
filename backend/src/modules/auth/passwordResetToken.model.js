async function invalidateActiveTokensForUser(connection, userId) {
    return connection.execute(
        'UPDATE password_reset_tokens SET used_at = NOW() WHERE user_id = ? AND used_at IS NULL',
        [userId]
    );
}

async function createToken(connection, { userId, tokenHash, expiryMinutes }) {
    return connection.execute(
        `INSERT INTO password_reset_tokens (user_id, token_hash, expires_at)
         VALUES (?, ?, TIMESTAMPADD(MINUTE, ?, NOW()))`,
        [userId, tokenHash, expiryMinutes]
    );
}

async function findByTokenHashForUpdate(connection, tokenHash) {
    const [rows] = await connection.execute(
        `SELECT id, user_id, expires_at, used_at, (expires_at <= NOW()) AS is_expired
         FROM password_reset_tokens
         WHERE token_hash = ?
         LIMIT 1
         FOR UPDATE`,
        [tokenHash]
    );
    return rows[0] || null;
}

module.exports = {
    invalidateActiveTokensForUser,
    createToken,
    findByTokenHashForUpdate
};
