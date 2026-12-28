
const applicationService = require('./application.service');

async function applyForJob(req, res) {
    try {
        const application = await applicationService.applyForJob(
            req.user.id,
            req.params.jobId,
            req.body.cover_letter
        );

        res.status(201).json({
            message: 'Application submitted successfully',
            application
        });
    } catch (error) {
        let status = error.status || 500;

        if (error.code === 'ER_DUP_ENTRY' ||
            error.message.includes('already applied')) {
            status = 409;
        } else if (error.message.includes('Job not found')) {
            status = 404;
        }

        res.status(status).json({ message: error.message });
    }
}

async function getMyApplications(req, res) {
    try {
        const applications =
            await applicationService.getMyApplications(req.user.id);

        res.json({
            count: applications.length,
            applications
        });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
}

async function getCompanyApplications(req, res) {
    try {
        const applications =
            await applicationService.getCompanyApplications(req.user.id);

        res.json({
            count: applications.length,
            applications
        });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
}

async function getApplicationDetail(req, res) {
    try {
        const application =
            await applicationService.getCompanyApplicationById(
                req.user.id,
                req.params.id
            );

        if (!application) {
            return res.status(404).json({
                message: 'Application not found or access denied'
            });
        }

        res.json({ application });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
}

async function updateApplicationStatus(req, res) {
    try {
        const application =
            await applicationService.updateApplicationStatus(
                req.user.id,
                req.params.id,
                req.body.status
            );

        res.json({
            message: 'Application status updated successfully',
            application
        });
    } catch (error) {
        let status = 500;

        if (error.message.includes('Invalid application status')) {
            status = 400;
        } else if (error.message.includes('not found')) {
            status = 404;
        }

        res.status(status).json({ message: error.message });
    }
}

async function getApplicationHistory(req, res) {
    try {
        const history =
            await applicationService.getApplicationHistory(
                req.params.id,
                req.user.id,
                req.user.role
            );

        if (history.length === 0) {
            return res.status(404).json({
                message: 'Application or history not found'
            });
        }

        res.json({ history });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
}

async function withdrawApplication(req, res) {
    try {
        await applicationService.withdrawApplication(
            req.user.id,
            req.params.id
        );

        res.json({
            message: 'Application withdrawn successfully'
        });
    } catch (error) {
        const status = error.status || 500;
        res.status(status).json({ message: error.message });
    }
}

module.exports = {
    applyForJob,
    getMyApplications,
    getCompanyApplications,
    getApplicationDetail,
    updateApplicationStatus,
    getApplicationHistory,
    withdrawApplication
};
