
const express = require('express');
const { body, param, validationResult } = require('express-validator');

const authenticate = require('../../middleware/authenticate');
const authorize = require('../../middleware/authorize');

const {
    createJob,
    getAllJobs,
    getMyJobs,
    getJobById,
    updateJob,
    deleteJob
} = require('./job.controller');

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

const jobValidation = [
    body('title').trim().notEmpty().withMessage('Job title is required'),
    body('description').trim().notEmpty().withMessage('Description is required'),
    body('location').trim().notEmpty().withMessage('Location is required'),
    body('employment_type')
        .optional()
        .isIn(['full_time', 'part_time', 'contract', 'internship', 'remote']),
    body('salary_min').optional({ values: 'null' }).isFloat({ min: 0 }),
    body('salary_max').optional({ values: 'null' }).isFloat({ min: 0 }),
    body('currency').optional().isLength({ min: 3, max: 3 }),
    body('deadline').optional({ values: 'null' }).isDate(),
    body('status').optional().isIn(['draft', 'open', 'closed'])
];

router.get('/', getAllJobs);
router.get('/mine', authenticate, authorize('employer'), getMyJobs);
router.get('/:id', getJobById);

router.post(
    '/',
    authenticate,
    authorize('employer'),
    jobValidation,
    validate,
    createJob
);

const jobUpdateValidation = [
    body('title').optional().trim().notEmpty(),
    body('description').optional().trim().notEmpty(),
    body('location').optional().trim().notEmpty(),
    body('employment_type').optional().isIn(['full_time', 'part_time', 'contract', 'internship', 'remote']),
    body('salary_min').optional({ values: 'null' }).isFloat({ min: 0 }),
    body('salary_max').optional({ values: 'null' }).isFloat({ min: 0 }),
    body('currency').optional().isLength({ min: 3, max: 3 }),
    body('deadline').optional({ values: 'null' }).isDate(),
    body('status').optional().isIn(['draft', 'open', 'closed'])
];

router.put(
    '/:id',
    authenticate,
    authorize('employer'),
    jobUpdateValidation,
    validate,
    updateJob
);

router.delete(
    '/:id',
    authenticate,
    authorize('employer'),
    param('id').isInt({ min: 1 }).withMessage('Invalid job ID'),
    validate,
    deleteJob
);

module.exports = router;

