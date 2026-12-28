
const express = require('express');

const authenticate = require('../../middleware/authenticate');
const authorize = require('../../middleware/authorize');

const {
    getApplicantDashboard,
    getEmployerDashboard
} = require('./dashboard.controller');

const router = express.Router();

// All dashboard routes require authentication
router.use(authenticate);

// Applicant dashboard
router.get(
    '/applicant',
    authorize('applicant'),
    getApplicantDashboard
);

// Employer dashboard
router.get(
    '/employer',
    authorize('employer'),
    getEmployerDashboard
);

module.exports = router;

