const express = require('express');
const { param, validationResult } = require('express-validator');
const authenticate = require('../../middleware/authenticate');
const authorize = require('../../middleware/authorize');
const { pool } = require('../../config/database');

const router = express.Router();
router.use(authenticate, authorize('applicant'));
function validate(req, res, next) {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ message: 'Validation failed', errors: errors.array() });
    next();
}
router.get('/', async (req, res, next) => {
    try {
        const [jobs] = await pool.execute(
            `SELECT j.*, c.name AS company_name, s.created_at AS saved_at
             FROM saved_jobs s
             JOIN jobs j ON j.id = s.job_id
             JOIN companies c ON c.id = j.company_id
             WHERE s.applicant_id = ?
             ORDER BY s.created_at DESC`,
            [req.user.id]
        );
        res.json({ count: jobs.length, jobs });
    } catch (error) { next(error); }
});
router.post('/:jobId', param('jobId').isInt({ min: 1 }), validate, async (req, res, next) => {
    try {
        const [jobs] = await pool.execute('SELECT id FROM jobs WHERE id = ? AND status = ?', [req.params.jobId, 'open']);
        if (!jobs.length) return res.status(404).json({ message: 'Open job not found' });
        await pool.execute('INSERT IGNORE INTO saved_jobs (applicant_id, job_id) VALUES (?, ?)', [req.user.id, req.params.jobId]);
        res.status(201).json({ message: 'Job saved successfully' });
    } catch (error) { next(error); }
});
router.delete('/:jobId', param('jobId').isInt({ min: 1 }), validate, async (req, res, next) => {
    try {
        await pool.execute('DELETE FROM saved_jobs WHERE applicant_id = ? AND job_id = ?', [req.user.id, req.params.jobId]);
        res.json({ message: 'Saved job removed' });
    } catch (error) { next(error); }
});
module.exports = router;
