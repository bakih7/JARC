const express = require('express');
const fs = require('fs/promises');
const path = require('path');
const { body, validationResult } = require('express-validator');
const authenticate = require('../../middleware/authenticate');
const authorize = require('../../middleware/authorize');
const { parseSingleFileUpload } = require('../../utils/multipartUpload');
const service = require('./profile.service');

const RESUME_UPLOAD_DIR = path.join(__dirname, '..', '..', '..', 'uploads', 'resumes');
const router = express.Router();
router.use(authenticate, authorize('applicant'));

function validate(req, res, next) {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ message: 'Validation failed', errors: errors.array() });
    next();
}
router.get('/me', async (req, res, next) => {
    try {
        const profile = await service.getApplicantProfile(req.user.id);
        if (!profile) return res.status(404).json({ message: 'Applicant profile not found' });
        res.json({ profile });
    } catch (error) { next(error); }
});
router.put('/me', [
    body('full_name').optional().trim().isLength({ min: 2, max: 120 }),
    body('phone').optional({ values: 'falsy' }).isLength({ max: 30 }),
    body('resume_url').optional({ values: 'falsy' }).isURL({ require_protocol: true, require_tld: false }),
    body('experience').optional({ values: 'null' }).isString()
], validate, async (req, res, next) => {
    try {
        const profile = await service.updateApplicantProfile(req.user.id, req.body);
        res.json({ message: 'Applicant profile updated successfully', profile });
    } catch (error) { next(error); }
});

router.post('/resume', async (req, res, next) => {
    try {
        const file = await parseSingleFileUpload(req, {
            fieldName: 'resume',
            maxBytes: 5 * 1024 * 1024,
            allowedExtensions: ['.pdf', '.doc', '.docx']
        });

        await fs.mkdir(RESUME_UPLOAD_DIR, { recursive: true });

        const existing = await service.getApplicantProfile(req.user.id);
        const filename = `resume-${req.user.id}-${Date.now()}${file.ext}`;
        const filePath = path.join(RESUME_UPLOAD_DIR, filename);

        await fs.writeFile(filePath, file.buffer);

        const resumeUrl = `${req.protocol}://${req.get('host')}/uploads/resumes/${filename}`;
        const profile = await service.updateApplicantProfile(req.user.id, { resume_url: resumeUrl });

        if (existing?.resume_url && existing.resume_url.includes('/uploads/resumes/')) {
            const oldName = path.basename(existing.resume_url);
            if (oldName !== filename) {
                await fs.unlink(path.join(RESUME_UPLOAD_DIR, oldName)).catch(() => {});
            }
        }

        res.status(201).json({
            message: 'Resume uploaded successfully',
            resume_url: resumeUrl,
            profile
        });
    } catch (error) {
        next(error);
    }
});

module.exports = router;
