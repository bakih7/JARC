
const express = require('express');
const { body, param, validationResult } = require('express-validator');

const authenticate = require('../../middleware/authenticate');
const authorize = require('../../middleware/authorize');

const {
    applyForJob,
    getMyApplications,
    getCompanyApplications,
    getApplicationDetail,
    updateApplicationStatus,
    getApplicationHistory,
    withdrawApplication
} = require('./application.controller');

const router = express.Router();

const validate = (req, res, next) => {
    const errors = validationResult(req);

    if (!errors.isEmpty()) {
        return res.status(400).json({
            message: 'Validation failed',
            errors: errors.array()
        });
    }

    next();
};

// All application routes require login
router.use(authenticate);

// Applicant routes
router.post(
    '/jobs/:jobId',
    authorize('applicant'),
    param('jobId').isInt({ min: 1 }),
    body('cover_letter').optional().isString(),
    validate,
    applyForJob
);

router.get(
    '/my-applications',
    authorize('applicant'),
    getMyApplications
);

router.delete(
    '/:id',
    authorize('applicant'),
    param('id').isInt({ min: 1 }),
    validate,
    withdrawApplication
);

// Employer routes
router.get(
    '/company',
    authorize('employer'),
    getCompanyApplications
);

router.get(
    '/:id',
    authorize('employer'),
    param('id').isInt({ min: 1 }),
    validate,
    getApplicationDetail
);

router.patch(
    '/:id/status',
    authorize('employer'),
    param('id').isInt({ min: 1 }),
    body('status').isIn([
        'reviewed',
        'shortlisted',
        'rejected',
        'hired'
    ]),
    validate,
    updateApplicationStatus
);

// Applicant or employer can view history, subject to ownership
router.get(
    '/:id/history',
    authorize('applicant', 'employer'),
    param('id').isInt({ min: 1 }),
    validate,
    getApplicationHistory
);

module.exports = router;
