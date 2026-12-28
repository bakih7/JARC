
const dashboardService = require('./dashboard.service');

// APPLICANT DASHBOARD
async function getApplicantDashboard(req, res) {
    try {
        const dashboard =
            await dashboardService.getApplicantDashboard(req.user.id);

        res.status(200).json({
            message: 'Applicant dashboard retrieved successfully',
            dashboard
        });
    } catch (error) {
        console.error('Applicant dashboard error:', error.message);

        res.status(500).json({
            message: 'Failed to retrieve applicant dashboard'
        });
    }
}

// EMPLOYER DASHBOARD
async function getEmployerDashboard(req, res) {
    try {
        const dashboard =
            await dashboardService.getEmployerDashboard(req.user.id);

        res.status(200).json({
            message: 'Employer dashboard retrieved successfully',
            dashboard
        });
    } catch (error) {
        console.error('Employer dashboard error:', error.message);

        res.status(500).json({
            message: 'Failed to retrieve employer dashboard'
        });
    }
}

module.exports = {
    getApplicantDashboard,
    getEmployerDashboard
};

