
const jobService = require('./job.service');

async function createJob(req, res) {
    try {
        const job = await jobService.createJob(req.user.id, req.body);

        res.status(201).json({
            message: 'Job created successfully',
            job
        });
    } catch (error) {
        const status = error.status || (error.message.includes('company profile') ? 400 : 500);
        res.status(status).json({ message: error.message });
    }
}

async function getMyJobs(req, res) {
    try {
        const jobs = await jobService.getEmployerJobs(req.user.id);
        res.json({ count: jobs.length, jobs });
    } catch (error) {
        res.status(500).json({ message: 'Failed to retrieve your jobs' });
    }
}

async function getAllJobs(req, res) {
    try {
        const jobs = await jobService.getAllJobs(req.query);

        res.json({
            count: jobs.length,
            jobs
        });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
}

async function getJobById(req, res) {
    try {
        const job = await jobService.getJobById(req.params.id);

        if (!job || job.status !== 'open') {
            return res.status(404).json({
                message: 'Job not found'
            });
        }

        res.json({ job });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
}

async function updateJob(req, res) {
    try {
        const job = await jobService.updateJob(
            req.user.id,
            req.params.id,
            req.body
        );

        res.json({
            message: 'Job updated successfully',
            job
        });
    } catch (error) {
        const status = error.status || (error.message.includes('not found') ? 404 : 500);
        res.status(status).json({ message: error.message });
    }
}

async function deleteJob(req, res) {
    try {
        const result = await jobService.deleteJob(req.user.id, req.params.id);
        res.json(result);
    } catch (error) {
        const status = error.status || (error.message.includes('not found') ? 404 : 500);
        res.status(status).json({ message: error.message });
    }
}

module.exports = {
    createJob,
    getAllJobs,
    getMyJobs,
    getJobById,
    updateJob,
    deleteJob
};
