
const express = require('express');
const { body, validationResult } = require('express-validator');

const authenticate = require('../../middleware/authenticate');
const authorize = require('../../middleware/authorize');

const {
    createCompany,
    getMyCompany,
    updateCompany
} = require('./company.controller');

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

const companyValidation = [
    body('name').trim().notEmpty().withMessage('Company name is required'),
    body('website').optional({ values: 'falsy' }).isURL(),
    body('logo_url').optional({ values: 'falsy' }).isURL()
];

router.use(authenticate, authorize('employer'));

router.post('/', companyValidation, validate, createCompany);
router.get('/me', getMyCompany);
router.put('/', companyValidation, validate, updateCompany);

module.exports = router;
