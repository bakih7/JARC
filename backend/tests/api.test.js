const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { Readable } = require('node:stream');
const fs = require('node:fs/promises');
const path = require('node:path');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcrypt');
const crypto = require('crypto');

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-jwt-secret-with-at-least-32-chars';

const { pool } = require('../src/config/database');
const { parseSingleFileUpload } = require('../src/utils/multipartUpload');
const app = require('../src/app');

function makeMultipartRequest(boundary, bodyString, headers = {}) {
    const stream = Readable.from([Buffer.from(bodyString, 'utf8')]);
    stream.headers = {
        'content-type': `multipart/form-data; boundary=${boundary}`,
        ...headers
    };
    return stream;
}

describe('parseSingleFileUpload', () => {
    it('parses a valid PDF upload', async () => {
        const boundary = '----JobHubBoundary123';
        const payload =
            `--${boundary}\r\n` +
            `Content-Disposition: form-data; name="resume"; filename="cv.pdf"\r\n` +
            `Content-Type: application/pdf\r\n\r\n` +
            `%PDF-1.4 sample content\r\n` +
            `--${boundary}--\r\n`;

        const req = makeMultipartRequest(boundary, payload);
        const file = await parseSingleFileUpload(req);

        assert.equal(file.originalName, 'cv.pdf');
        assert.equal(file.ext, '.pdf');
        assert.equal(file.buffer.toString('utf8'), '%PDF-1.4 sample content');
    });

    it('rejects unsupported file extensions', async () => {
        const boundary = '----JobHubBoundary123';
        const payload =
            `--${boundary}\r\n` +
            `Content-Disposition: form-data; name="resume"; filename="script.exe"\r\n\r\n` +
            `MZ\r\n` +
            `--${boundary}--\r\n`;

        const req = makeMultipartRequest(boundary, payload);
        await assert.rejects(() => parseSingleFileUpload(req), /Unsupported file type/);
    });

    it('rejects empty files', async () => {
        const boundary = '----JobHubBoundary123';
        const payload =
            `--${boundary}\r\n` +
            `Content-Disposition: form-data; name="resume"; filename="empty.pdf"\r\n\r\n` +
            `\r\n` +
            `--${boundary}--\r\n`;

        const req = makeMultipartRequest(boundary, payload);
        await assert.rejects(() => parseSingleFileUpload(req), /empty/);
    });
});

describe('JobHub API routes (mocked DB)', () => {
    let server;
    let baseUrl;
    let originalExecute;
    let originalGetConnection;
    let uploadedFilesToClean = [];

    const employerToken = jwt.sign({ id: 10, role: 'employer' }, process.env.JWT_SECRET);
    const applicantToken = jwt.sign({ id: 20, role: 'applicant' }, process.env.JWT_SECRET);

    before(async () => {
        originalExecute = pool.execute.bind(pool);
        originalGetConnection = pool.getConnection.bind(pool);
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
        await Promise.all(uploadedFilesToClean.map((p) => fs.unlink(p).catch(() => {})));
        await new Promise((resolve) => server.close(resolve));
    });

    it('GET /api/health returns ok', async () => {
        const res = await fetch(`${baseUrl}/api/health`);
        assert.equal(res.status, 200);
        const data = await res.json();
        assert.equal(data.status, 'ok');
    });

    it('GET /api/interviews/company requires authentication', async () => {
        const res = await fetch(`${baseUrl}/api/interviews/company`);
        assert.equal(res.status, 401);
    });

    it('GET /api/interviews/company forbids applicant role', async () => {
        const res = await fetch(`${baseUrl}/api/interviews/company`, {
            headers: { Authorization: `Bearer ${applicantToken}` }
        });
        assert.equal(res.status, 403);
    });

    it('POST /api/interviews schedules an interview for employer', async () => {
        pool.execute = async (sql) => {
            if (sql.includes('FROM applications a')) {
                return [[{ id: 5, status: 'shortlisted' }]];
            }
            if (sql.includes('INSERT INTO interviews')) {
                return [{ insertId: 42 }];
            }
            if (sql.includes('FROM interviews i')) {
                return [[{
                    id: 42,
                    application_id: 5,
                    scheduled_by: 10,
                    scheduled_at: '2026-12-30 10:00:00',
                    interview_type: 'video',
                    location_or_link: 'https://meet.example.com/abc',
                    notes: 'Technical screen',
                    status: 'scheduled',
                    applicant_name: 'Jane Doe',
                    applicant_email: 'jane@example.com',
                    job_title: 'Frontend Engineer',
                    company_name: 'Acme Corp'
                }]];
            }
            return [[]];
        };

        const res = await fetch(`${baseUrl}/api/interviews`, {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${employerToken}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                application_id: 5,
                scheduled_at: '2026-12-30T10:00:00',
                interview_type: 'video',
                location_or_link: 'https://meet.example.com/abc',
                notes: 'Technical screen'
            })
        });

        assert.equal(res.status, 201);
        const data = await res.json();
        assert.equal(data.interview.id, 42);
        assert.equal(data.interview.status, 'scheduled');
    });

    it('POST /api/profile/resume uploads file and serves it statically', async () => {
        let savedUrl = null;

        pool.execute = async (sql) => {
            if (sql.includes('SELECT u.id, u.full_name')) {
                return [[{
                    id: 20,
                    full_name: 'Jane Doe',
                    email: 'jane@example.com',
                    phone: null,
                    resume_url: savedUrl,
                    experience: null
                }]];
            }
            return [[]];
        };

        pool.getConnection = async () => ({
            beginTransaction: async () => {},
            execute: async (sql, params) => {
                if (sql.includes('INSERT INTO applicant_profiles')) {
                    savedUrl = params[2];
                }
                return [[{ phone: null, resume_url: savedUrl, experience: null }]];
            },
            commit: async () => {},
            rollback: async () => {},
            release: () => {}
        });

        const form = new FormData();
        form.append('resume', new Blob(['%PDF-1.4 hello'], { type: 'application/pdf' }), 'my-resume.pdf');

        const res = await fetch(`${baseUrl}/api/profile/resume`, {
            method: 'POST',
            headers: { Authorization: `Bearer ${applicantToken}` },
            body: form
        });

        assert.equal(res.status, 201);
        const data = await res.json();
        assert.match(data.resume_url, /\/uploads\/resumes\/resume-20-\d+\.pdf$/);

        const filename = path.basename(data.resume_url);
        uploadedFilesToClean.push(path.join(__dirname, '..', 'uploads', 'resumes', filename));

        const downloadRes = await fetch(data.resume_url);
        assert.equal(downloadRes.status, 200);
        const text = await downloadRes.text();
        assert.equal(text, '%PDF-1.4 hello');
    });

    it('POST /api/auth/forgot-password generates reset token for existing user', async () => {
        const mailer = require('../src/config/mailer');
        const originalSendMail = mailer.sendMail;
        let insertedHash = null;
        let sentResetUrl = null;

        mailer.sendMail = async ({ html }) => {
            const match = html.match(/token=([a-f0-9]+)/i);
            sentResetUrl = match ? match[1] : null;
            return { messageId: 'test-id' };
        };

        pool.execute = async (sql) => {
            if (sql.includes('SELECT id, email, full_name FROM users')) {
                return [[{ id: 20, email: 'jane@example.com', full_name: 'Jane Doe' }]];
            }
            return [[]];
        };

        pool.getConnection = async () => ({
            beginTransaction: async () => {},
            execute: async (sql, params) => {
                if (sql.includes('INSERT INTO password_reset_tokens')) {
                    insertedHash = params[1];
                }
                return [{}];
            },
            commit: async () => {},
            rollback: async () => {},
            release: () => {}
        });

        try {
            const res = await fetch(`${baseUrl}/api/auth/forgot-password`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email: 'jane@example.com' })
            });

            assert.equal(res.status, 200);
            const data = await res.json();
            assert.equal(data.reset_token, undefined);
            assert.ok(sentResetUrl);
            const expectedHash = crypto.createHash('sha256').update(sentResetUrl).digest('hex');
            assert.equal(insertedHash, expectedHash);
        } finally {
            mailer.sendMail = originalSendMail;
        }
    });

    it('POST /api/auth/reset-password resets password with valid token', async () => {
        let updatedUserId = null;

        pool.getConnection = async () => ({
            beginTransaction: async () => {},
            execute: async (sql, params) => {
                if (sql.includes('FROM password_reset_tokens')) {
                    return [[{ id: 7, user_id: 20, used_at: null, is_expired: 0 }]];
                }
                if (sql.includes('UPDATE users SET password_hash')) {
                    updatedUserId = params[1];
                }
                return [{}];
            },
            commit: async () => {},
            rollback: async () => {},
            release: () => {}
        });

        const res = await fetch(`${baseUrl}/api/auth/reset-password`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                token: 'valid-sample-token',
                newPassword: 'NewPassword123!',
                confirmPassword: 'NewPassword123!'
            })
        });

        assert.equal(res.status, 200);
        const data = await res.json();
        assert.match(data.message, /reset successfully/i);
        assert.equal(updatedUserId, 20);
    });

    it('POST /api/auth/change-password requires auth and updates password', async () => {
        const unauth = await fetch(`${baseUrl}/api/auth/change-password`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                current_password: 'OldPassword123!',
                new_password: 'NewPassword123!'
            })
        });
        assert.equal(unauth.status, 401);

        const currentHash = await bcrypt.hash('OldPassword123!', 4);
        let updatedHash = null;

        pool.execute = async (sql, params) => {
            if (sql.includes('SELECT id, password_hash FROM users')) {
                return [[{ id: 10, password_hash: currentHash }]];
            }
            if (sql.includes('UPDATE users SET password_hash')) {
                updatedHash = params[0];
                return [{}];
            }
            return [[]];
        };

        const res = await fetch(`${baseUrl}/api/auth/change-password`, {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${employerToken}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                current_password: 'OldPassword123!',
                new_password: 'NewPassword123!'
            })
        });

        assert.equal(res.status, 200);
        const data = await res.json();
        assert.match(data.message, /updated successfully/i);
        assert.ok(await bcrypt.compare('NewPassword123!', updatedHash));
    });

    it('POST /api/applications/jobs/:jobId rejects expired deadline', async () => {
        pool.getConnection = async () => ({
            beginTransaction: async () => {},
            execute: async (sql) => {
                if (sql.includes('FROM jobs')) {
                    return [[{ id: 3, is_expired: 1 }]];
                }
                return [[]];
            },
            commit: async () => {},
            rollback: async () => {},
            release: () => {}
        });

        const res = await fetch(`${baseUrl}/api/applications/jobs/3`, {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${applicantToken}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ cover_letter: 'Interested' })
        });

        assert.equal(res.status, 400);
        const data = await res.json();
        assert.match(data.message, /deadline.*passed/i);
    });

    it('DELETE /api/applications/:id withdraws active application and blocks finalized ones', async () => {
        let deletedId = null;

        pool.execute = async (sql, params) => {
            if (sql.includes('SELECT id, status FROM applications')) {
                if (params[0] === '99') {
                    return [[{ id: 99, status: 'hired' }]];
                }
                return [[{ id: 12, status: 'pending' }]];
            }
            if (sql.includes('DELETE FROM applications')) {
                deletedId = params[0];
                return [{ affectedRows: 1 }];
            }
            return [[]];
        };

        const blocked = await fetch(`${baseUrl}/api/applications/99`, {
            method: 'DELETE',
            headers: { Authorization: `Bearer ${applicantToken}` }
        });
        assert.equal(blocked.status, 400);

        const res = await fetch(`${baseUrl}/api/applications/12`, {
            method: 'DELETE',
            headers: { Authorization: `Bearer ${applicantToken}` }
        });
        assert.equal(res.status, 200);
        const data = await res.json();
        assert.match(data.message, /withdrawn/i);
        assert.equal(deletedId, '12');
    });

    it('DELETE /api/auth/account validates password and deletes registered user', async () => {
        const currentHash = await bcrypt.hash('DeleteMe123!', 4);
        let deletedUserId = null;
        let clearedInterviewsFor = null;

        pool.execute = async (sql) => {
            if (sql.includes('SELECT id, password_hash FROM users')) {
                return [[{ id: 10, password_hash: currentHash }]];
            }
            if (sql.includes('SELECT resume_url FROM applicant_profiles')) {
                return [[]];
            }
            return [[]];
        };

        pool.getConnection = async () => ({
            beginTransaction: async () => {},
            execute: async (sql, params) => {
                if (sql.includes('DELETE FROM interviews WHERE scheduled_by')) {
                    clearedInterviewsFor = params[0];
                    return [{ affectedRows: 1 }];
                }
                if (sql.includes('DELETE FROM users WHERE id')) {
                    deletedUserId = params[0];
                    return [{ affectedRows: 1 }];
                }
                return [{}];
            },
            commit: async () => {},
            rollback: async () => {},
            release: () => {}
        });

        const wrongPass = await fetch(`${baseUrl}/api/auth/account`, {
            method: 'DELETE',
            headers: {
                Authorization: `Bearer ${employerToken}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ password: 'WrongPassword1!' })
        });
        assert.equal(wrongPass.status, 401);

        const res = await fetch(`${baseUrl}/api/auth/account`, {
            method: 'DELETE',
            headers: {
                Authorization: `Bearer ${employerToken}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ password: 'DeleteMe123!' })
        });
        assert.equal(res.status, 200);
        const data = await res.json();
        assert.match(data.message, /deleted successfully/i);
        assert.equal(clearedInterviewsFor, 10);
        assert.equal(deletedUserId, 10);
    });

    it('DELETE /api/jobs/:id allows employer to delete owned job and rejects others', async () => {
        let deletedJob = null;

        pool.execute = async (sql, params) => {
            if (sql.includes('DELETE jobs FROM jobs')) {
                if (params[0] === '999') {
                    return [{ affectedRows: 0 }];
                }
                deletedJob = { jobId: params[0], ownerId: params[1] };
                return [{ affectedRows: 1 }];
            }
            return [[]];
        };

        const forbidden = await fetch(`${baseUrl}/api/jobs/5`, {
            method: 'DELETE',
            headers: { Authorization: `Bearer ${applicantToken}` }
        });
        assert.equal(forbidden.status, 403);

        const notFound = await fetch(`${baseUrl}/api/jobs/999`, {
            method: 'DELETE',
            headers: { Authorization: `Bearer ${employerToken}` }
        });
        assert.equal(notFound.status, 404);

        const res = await fetch(`${baseUrl}/api/jobs/5`, {
            method: 'DELETE',
            headers: { Authorization: `Bearer ${employerToken}` }
        });
        assert.equal(res.status, 200);
        const data = await res.json();
        assert.match(data.message, /deleted successfully/i);
        assert.deepEqual(deletedJob, { jobId: '5', ownerId: 10 });
    });
});
