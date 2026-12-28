const express = require('express');
const path = require('path');
const cors = require('cors');
const helmet = require('helmet');

const app = express();
const allowedOrigins = (process.env.FRONTEND_ORIGIN || '')
    .split(',').map(value => value.trim()).filter(Boolean);

app.use(helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' }
}));
app.use(cors({
    origin(origin, callback) {
        if (!origin || allowedOrigins.length === 0 || allowedOrigins.includes(origin)) {
            return callback(null, true);
        }
        return callback(new Error('This origin is not allowed by CORS'));
    }
}));
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
app.use('/uploads', express.static(path.join(__dirname, '..', 'uploads')));

app.get('/', (req, res) => res.json({
    message: 'JobHub API is running successfully',
    version: '1.1.0'
}));
app.get('/api/health', (req, res) => res.json({ status: 'ok' }));

app.use('/api/auth', require('./modules/auth/auth.routes'));
app.use('/api/companies', require('./modules/companies/company.routes'));
app.use('/api/jobs', require('./modules/jobs/job.routes'));
app.use('/api/applications', require('./modules/applications/application.routes'));
app.use('/api/interviews', require('./modules/interviews/interview.routes'));
app.use('/api/dashboard', require('./modules/dashboard/dashboard.routes'));
app.use('/api/profile', require('./modules/profiles/profile.routes'));
app.use('/api/saved-jobs', require('./modules/savedJobs/savedJob.routes'));

app.use((req, res) => res.status(404).json({ message: 'API route not found' }));
app.use((error, req, res, next) => {
    console.error('API error:', error.message);
    if (res.headersSent) return next(error);
    const status = error.status || (error.code === 'ER_DUP_ENTRY' ? 409 : 500);
    res.status(status).json({
        message: status >= 500 ? 'An unexpected server error occurred' : error.message
    });
});

module.exports = app;
