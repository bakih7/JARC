const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcrypt');
const crypto = require('crypto');

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-jwt-secret-with-at-least-32-chars';
process.env.PASSWORD_RESET_EXPIRY = '5';
process.env.FRONTEND_URL = 'https://jarc.example.com';

const { pool } = require('../src/config/database');
const mailer = require('../src/config/mailer');
const passwordResetService = require('../src/modules/auth/passwordReset.service');
const app = require('../src/app');

describe('Password Reset System (all 15 security & functional scenarios)', () => {
    let server;
    let baseUrl;
    let originalExecute;
    let originalGetConnection;
    let originalSendMail;

    let usersTable;
    let tokensTable;
    let nextTokenId;
    let sentEmails;
    let lockChain;

    function resetState() {
        const oldHash = bcrypt.hashSync('OldPassword123!', 4);
        usersTable = [
            {
                id: 1,
                full_name: 'Alice Applicant',
                email: 'alice@example.com',
                password_hash: oldHash,
                role: 'applicant'
            }
        ];
        tokensTable = [];
        nextTokenId = 1;
        sentEmails = [];
        lockChain = Promise.resolve();
    }

    function setupMockDb() {
        pool.execute = async (sql, params = []) => {
            if (sql.includes('SELECT id, email, full_name FROM users WHERE email = ?')) {
                const found = usersTable.filter((u) => u.email === params[0]);
                return [found.map(({ id, email, full_name }) => ({ id, email, full_name }))];
            }
            if (sql.includes('SELECT id, full_name, email, password_hash, role FROM users WHERE email = ?')) {
                const found = usersTable.filter((u) => u.email === params[0]);
                return [found];
            }
            return [[]];
        };

        pool.getConnection = async () => {
            let snapshotUsers = null;
            let snapshotTokens = null;
            let releaseLock = null;

            return {
                beginTransaction: async () => {
                    snapshotUsers = usersTable.map((u) => ({ ...u }));
                    snapshotTokens = tokensTable.map((t) => ({ ...t }));
                },
                execute: async (sql, params = []) => {
                    if (sql.includes('UPDATE password_reset_tokens SET used_at = NOW() WHERE user_id = ?')) {
                        const userId = params[0];
                        tokensTable.forEach((t) => {
                            if (t.user_id === userId && t.used_at === null) {
                                t.used_at = new Date().toISOString();
                            }
                        });
                        return [{}];
                    }

                    if (sql.includes('INSERT INTO password_reset_tokens')) {
                        const [userId, tokenHash, expiryMinutes] = params;
                        tokensTable.push({
                            id: nextTokenId++,
                            user_id: userId,
                            token_hash: tokenHash,
                            expires_at: Date.now() + Number(expiryMinutes) * 60 * 1000,
                            used_at: null
                        });
                        return [{}];
                    }

                    if (sql.includes('FROM password_reset_tokens') && sql.includes('FOR UPDATE')) {
                        // Simulate InnoDB row-level lock serialization across concurrent transactions
                        let prev = lockChain;
                        let resolveLock;
                        lockChain = new Promise((r) => {
                            resolveLock = r;
                        });
                        releaseLock = resolveLock;
                        await prev;

                        const tokenHash = params[0];
                        const row = tokensTable.find((t) => t.token_hash === tokenHash);
                        if (!row) {
                            return [[]];
                        }
                        return [[{
                            id: row.id,
                            user_id: row.user_id,
                            expires_at: row.expires_at,
                            used_at: row.used_at,
                            is_expired: row.expires_at <= Date.now() ? 1 : 0
                        }]];
                    }

                    if (sql.includes('UPDATE users SET password_hash = ? WHERE id = ?')) {
                        const [hash, userId] = params;
                        const user = usersTable.find((u) => u.id === userId);
                        if (user) user.password_hash = hash;
                        return [{}];
                    }

                    return [{}];
                },
                commit: async () => {
                    if (releaseLock) {
                        releaseLock();
                        releaseLock = null;
                    }
                },
                rollback: async () => {
                    if (snapshotUsers && snapshotTokens) {
                        usersTable = snapshotUsers;
                        tokensTable = snapshotTokens;
                    }
                    if (releaseLock) {
                        releaseLock();
                        releaseLock = null;
                    }
                },
                release: () => {
                    if (releaseLock) {
                        releaseLock();
                        releaseLock = null;
                    }
                }
            };
        };
    }

    before(async () => {
        originalExecute = pool.execute.bind(pool);
        originalGetConnection = pool.getConnection.bind(pool);
        originalSendMail = mailer.sendMail;

        await new Promise((resolve) => {
            server = app.listen(0, () => {
                const { port } = server.address();
                baseUrl = `http://127.0.0.1:${port}`;
                resolve();
            });
        });
    });

    after(async () => {
        pool.execute = originalExecute;
        pool.getConnection = originalGetConnection;
        mailer.sendMail = originalSendMail;
        await new Promise((resolve) => server.close(resolve));
    });

    beforeEach(() => {
        resetState();
        setupMockDb();
        mailer.sendMail = async (mail) => {
            sentEmails.push(mail);
            return { messageId: `msg-${sentEmails.length}` };
        };
    });

    function extractTokenFromEmail(mail) {
        const match = mail.html.match(/token=([a-f0-9]+)/i);
        return match ? match[1] : null;
    }

    it('1 & 2. Existing and non-existing emails return identical generic response; only existing receives email with hashed token stored', async () => {
        const existingRes = await fetch(`${baseUrl}/api/auth/forgot-password`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email: 'alice@example.com' })
        });
        assert.equal(existingRes.status, 200);
        const existingData = await existingRes.json();

        assert.equal(sentEmails.length, 1);
        assert.equal(tokensTable.length, 1);
        const rawToken = extractTokenFromEmail(sentEmails[0]);
        assert.ok(rawToken && rawToken.length >= 64);
        assert.equal(
            tokensTable[0].token_hash,
            crypto.createHash('sha256').update(rawToken).digest('hex')
        );
        assert.match(sentEmails[0].html, /5 minutes/i);

        const missingRes = await fetch(`${baseUrl}/api/auth/forgot-password`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email: 'nobody@example.com' })
        });
        assert.equal(missingRes.status, 200);
        const missingData = await missingRes.json();

        assert.equal(existingData.message, missingData.message);
        assert.equal(sentEmails.length, 1);
        assert.equal(tokensTable.length, 1);
    });

    it('3. Email delivery failure rolls back token and does not expose credentials or token', async () => {
        mailer.sendMail = async () => {
            throw new Error('SMTP auth failed for secret_user');
        };

        const res = await fetch(`${baseUrl}/api/auth/forgot-password`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email: 'alice@example.com' })
        });

        assert.equal(res.status, 500);
        const data = await res.json();
        assert.doesNotMatch(data.message, /secret_user|SMTP/i);
        assert.equal(tokensTable.length, 0);
    });

    it('12. Multiple reset requests invalidate previous tokens and enforce rate limiting', async () => {
        // Request #4 and #5 (within 5-request rate limit window)
        const r1 = await fetch(`${baseUrl}/api/auth/forgot-password`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email: 'alice@example.com' })
        });
        assert.equal(r1.status, 200);

        const r2 = await fetch(`${baseUrl}/api/auth/forgot-password`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email: 'alice@example.com' })
        });
        assert.equal(r2.status, 200);
        assert.equal(tokensTable.length, 2);
        assert.notEqual(tokensTable[0].used_at, null);
        assert.equal(tokensTable[1].used_at, null);

        // Request #6 exceeds forgotPasswordLimiter (max: 5)
        const r3 = await fetch(`${baseUrl}/api/auth/forgot-password`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email: 'alice@example.com' })
        });
        assert.equal(r3.status, 429);
    });

    it('4, 7, 10, 14, 15. Valid token resets password, blocks reuse, allows new login, blocks old login', async () => {
        await passwordResetService.requestPasswordReset({ email: 'alice@example.com' });
        const rawToken = extractTokenFromEmail(sentEmails[0]);

        const resetRes = await fetch(`${baseUrl}/api/auth/reset-password`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                token: rawToken,
                newPassword: 'NewSecurePassword123!',
                confirmPassword: 'NewSecurePassword123!'
            })
        });
        assert.equal(resetRes.status, 200);

        // 7. Previously used token is rejected
        const reuseRes = await fetch(`${baseUrl}/api/auth/reset-password`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                token: rawToken,
                newPassword: 'AnotherPassword123!',
                confirmPassword: 'AnotherPassword123!'
            })
        });
        assert.equal(reuseRes.status, 400);

        // 15. Cannot log in with old password
        const oldLogin = await fetch(`${baseUrl}/api/auth/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                email: 'alice@example.com',
                password: 'OldPassword123!'
            })
        });
        assert.equal(oldLogin.status, 401);

        // 14. Can log in with new password
        const newLogin = await fetch(`${baseUrl}/api/auth/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                email: 'alice@example.com',
                password: 'NewSecurePassword123!'
            })
        });
        assert.equal(newLogin.status, 200);
        const loginData = await newLogin.json();
        assert.ok(loginData.token);
    });

    it('5 & 6. Invalid and expired tokens are rejected', async () => {
        const invalidRes = await fetch(`${baseUrl}/api/auth/reset-password`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                token: 'non-existent-token-value',
                newPassword: 'NewSecurePassword123!',
                confirmPassword: 'NewSecurePassword123!'
            })
        });
        assert.equal(invalidRes.status, 400);

        await passwordResetService.requestPasswordReset({ email: 'alice@example.com' });
        const rawToken = extractTokenFromEmail(sentEmails[0]);
        tokensTable[0].expires_at = Date.now() - 1000;

        const expiredRes = await fetch(`${baseUrl}/api/auth/reset-password`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                token: rawToken,
                newPassword: 'NewSecurePassword123!',
                confirmPassword: 'NewSecurePassword123!'
            })
        });
        assert.equal(expiredRes.status, 400);
    });

    it('8 & 9. Mismatched confirmation and weak passwords are rejected', async () => {
        const mismatchRes = await fetch(`${baseUrl}/api/auth/reset-password`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                token: 'some-token',
                newPassword: 'NewSecurePassword123!',
                confirmPassword: 'DifferentPassword123!'
            })
        });
        assert.equal(mismatchRes.status, 400);

        const weakRes = await fetch(`${baseUrl}/api/auth/reset-password`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                token: 'some-token',
                newPassword: 'weak',
                confirmPassword: 'weak'
            })
        });
        assert.equal(weakRes.status, 400);
    });

    it('11. Previous reset token cannot be reused after a newer request invalidates it', async () => {
        await passwordResetService.requestPasswordReset({ email: 'alice@example.com' });
        const firstToken = extractTokenFromEmail(sentEmails[0]);

        await passwordResetService.requestPasswordReset({ email: 'alice@example.com' });

        const res = await fetch(`${baseUrl}/api/auth/reset-password`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                token: firstToken,
                newPassword: 'NewSecurePassword123!',
                confirmPassword: 'NewSecurePassword123!'
            })
        });
        assert.equal(res.status, 400);
    });

    it('13. Concurrent reset attempts with the same token allow only one to succeed', async () => {
        await passwordResetService.requestPasswordReset({ email: 'alice@example.com' });
        const rawToken = extractTokenFromEmail(sentEmails[0]);

        const [attempt1, attempt2] = await Promise.all([
            fetch(`${baseUrl}/api/auth/reset-password`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    token: rawToken,
                    newPassword: 'ConcurrentPassword1!',
                    confirmPassword: 'ConcurrentPassword1!'
                })
            }),
            fetch(`${baseUrl}/api/auth/reset-password`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    token: rawToken,
                    newPassword: 'ConcurrentPassword2!',
                    confirmPassword: 'ConcurrentPassword2!'
                })
            })
        ]);

        const statuses = [attempt1.status, attempt2.status].sort();
        assert.deepEqual(statuses, [200, 400]);
    });
});
