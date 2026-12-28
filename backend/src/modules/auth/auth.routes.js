
const express = require('express');
const { body, validationResult } = require('express-validator');
const authenticate = require('../../middleware/authenticate');
const authorize = require('../../middleware/authorize');
const {
    register,
    login,
    forgotPassword,
    resetPassword,
    changePassword
} = require('./auth.controller');

const router = express.Router();

const validateRequest = (req, res, next) => {
    const errors = validationResult(req);

    if (!errors.isEmpty()) {
        return res.status(400).json({
            message: 'Validation failed',
            errors: errors.array()
        });
    }

    next();
};

router.post(
    '/register',
    [
        body('full_name').trim().notEmpty().withMessage('Full name is required'),
        body('email').isEmail().withMessage('Enter a valid email'),
        body('password').isLength({ min: 8 }).withMessage('Password must be at least 8 characters'),
        body('role').isIn(['applicant', 'employer']).withMessage('Invalid account role')
    ],
    validateRequest,
    register
);

router.post(
    '/login',
    [
        body('email').isEmail().withMessage('Enter a valid email'),
        body('password').notEmpty().withMessage('Password is required')
    ],
    validateRequest,
    login
);

router.post(
    '/forgot-password',
    [
        body('email').isEmail().withMessage('Enter a valid email')
    ],
    validateRequest,
    forgotPassword
);

router.post(
    '/reset-password',
    [
        body('token').trim().notEmpty().withMessage('Reset token is required'),
        body('new_password').isLength({ min: 8 }).withMessage('New password must be at least 8 characters')
    ],
    validateRequest,
    resetPassword
);

router.post(
    '/change-password',
    authenticate,
    authorize('applicant', 'employer'),
    [
        body('current_password').notEmpty().withMessage('Current password is required'),
        body('new_password').isLength({ min: 8 }).withMessage('New password must be at least 8 characters')
    ],
    validateRequest,
    changePassword
);

module.exports = router;

