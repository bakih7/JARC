const express = require('express');
const { body, param, validationResult } = require('express-validator');

const authenticate = require('../../middleware/authenticate');
const authorize = require('../../middleware/authorize');
const controller = require('./interview.controller');

const router = express.Router();

function validate(req, res, next) {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({
            message: 'Validation failed',
            errors: errors.array()
        });
    }
    next();
}

router.use(authenticate);

router.get(
    '/company',
    authorize('employer'),
    controller.getCompanyInterviews
);

router.get(
    '/my-interviews',
    authorize('applicant'),
    controller.getApplicantInterviews
);

router.post(
    '/',
    authorize('employer'),
    body('application_id').isInt({ min: 1 }),
    body('scheduled_at').notEmpty().withMessage('Interview date and time is required'),
    body('interview_type').optional().isIn(['video', 'phone', 'in_person']),
    body('location_or_link').optional({ values: 'falsy' }).isLength({ max: 500 }),
    body('notes').optional({ values: 'null' }).isString(),
    validate,
    controller.scheduleInterview
);

router.patch(
    '/:id',
    authorize('employer'),
    param('id').isInt({ min: 1 }),
    body('scheduled_at').optional().notEmpty(),
    body('interview_type').optional().isIn(['video', 'phone', 'in_person']),
    body('location_or_link').optional({ values: 'null' }).isLength({ max: 500 }),
    body('notes').optional({ values: 'null' }).isString(),
    body('status').optional().isIn(['scheduled', 'completed', 'cancelled']),
    validate,
    controller.updateInterview
);

module.exports = router;
