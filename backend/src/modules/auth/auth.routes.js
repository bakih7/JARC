
const express = require('express');
const { body, validationResult } = require('express-validator');
const authenticate = require('../../middleware/authenticate');
const authorize = require('../../middleware/authorize');
const {
    forgotPasswordLimiter,
    resetPasswordLimiter
} = require('../../middleware/rateLimiter');
const { validatePasswordStrength } = require('./passwordReset.service');
const {
    register,
    login,
    forgotPassword,
    resetPassword,
    changePassword,
    deleteAccount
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

const validateStrongPassword = (value) => {
    const strengthError = validatePasswordStrength(value);
    if (strengthError) {
        throw new Error(strengthError);
    }
    return true;
};

router.post(
    '/register',
    [
        body('full_name').trim().notEmpty().withMessage('Full name is required'),
        body('email').isEmail().withMessage('Enter a valid email'),
        body('password')
            .notEmpty()
            .withMessage('Password is required')
            .custom(validateStrongPassword),
        body('role').isIn(['applicant', 'employer']).withMessage('Invalid account role')
    ],
    validateRequest,
    register
);

router.post(
    '/login',
    [
        body('email').isEmail().withMessage('Enter a valid email'),
        body('password').notEmpty().withMessage('Password is required'),
        body('role').optional().isIn(['applicant', 'employer']).withMessage('Invalid account role')
    ],
    validateRequest,
    login
);

router.post(
    '/forgot-password',
    forgotPasswordLimiter,
    [
        body('email')
            .trim()
            .isEmail()
            .withMessage('Enter a valid email')
    ],
    validateRequest,
    forgotPassword
);

router.post(
    '/reset-password',
    resetPasswordLimiter,
    [
        body('token').trim().notEmpty().withMessage('Reset token is required'),
        body('newPassword')
            .notEmpty()
            .withMessage('New password is required')
            .custom((value) => {
                const strengthError = validatePasswordStrength(value);
                if (strengthError) {
                    throw new Error(strengthError);
                }
                return true;
            }),
        body('confirmPassword')
            .notEmpty()
            .withMessage('Password confirmation is required')
            .custom((value, { req }) => {
                if (value !== req.body.newPassword) {
                    throw new Error('New password and confirmation do not match');
                }
                return true;
            })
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
        body('new_password')
            .notEmpty()
            .withMessage('New password is required')
            .custom(validateStrongPassword)
    ],
    validateRequest,
    changePassword
);

router.delete(
    '/account',
    authenticate,
    authorize('applicant', 'employer'),
    [
        body('password').notEmpty().withMessage('Password is required to delete your account')
    ],
    validateRequest,
    deleteAccount
);

module.exports = router;

