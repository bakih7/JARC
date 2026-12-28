
const companyService = require('./company.service');

async function createCompany(req, res) {
    try {
        const company = await companyService.createCompany(
            req.user.id,
            req.body
        );

        res.status(201).json({
            message: 'Company profile created successfully',
            company
        });
    } catch (error) {
        const status = error.message.includes('already have') ? 409 : 500;

        res.status(status).json({
            message: error.message
        });
    }
}

async function getMyCompany(req, res) {
    try {
        const company = await companyService.getMyCompany(req.user.id);

        if (!company) {
            return res.status(404).json({
                message: 'Company profile not found'
            });
        }

        res.json({ company });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
}

async function updateCompany(req, res) {
    try {
        const company = await companyService.updateCompany(
            req.user.id,
            req.body
        );

        res.json({
            message: 'Company profile updated successfully',
            company
        });
    } catch (error) {
        const status = error.message === 'Company profile not found' ? 404 : 500;

        res.status(status).json({
            message: error.message
        });
    }
}

module.exports = {
    createCompany,
    getMyCompany,
    updateCompany
};

