const interviewService = require('./interview.service');

async function getCompanyInterviews(req, res, next) {
    try {
        const interviews = await interviewService.getCompanyInterviews(req.user.id);
        res.json({ count: interviews.length, interviews });
    } catch (error) {
        next(error);
    }
}

async function getApplicantInterviews(req, res, next) {
    try {
        const interviews = await interviewService.getApplicantInterviews(req.user.id);
        res.json({ count: interviews.length, interviews });
    } catch (error) {
        next(error);
    }
}

async function scheduleInterview(req, res, next) {
    try {
        const interview = await interviewService.scheduleInterview(req.user.id, req.body);
        res.status(201).json({
            message: 'Interview scheduled successfully',
            interview
        });
    } catch (error) {
        next(error);
    }
}

async function updateInterview(req, res, next) {
    try {
        const interview = await interviewService.updateInterview(
            req.user.id,
            req.params.id,
            req.body
        );
        res.json({
            message: 'Interview updated successfully',
            interview
        });
    } catch (error) {
        next(error);
    }
}

module.exports = {
    getCompanyInterviews,
    getApplicantInterviews,
    scheduleInterview,
    updateInterview
};
