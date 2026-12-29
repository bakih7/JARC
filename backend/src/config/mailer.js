const nodemailer = require('nodemailer');

let cachedTransporter = null;

function getEmailConfig() {
    const host = process.env.EMAIL_HOST;
    const port = Number(process.env.EMAIL_PORT || 587);
    const user = process.env.EMAIL_USER;
    const pass = process.env.EMAIL_PASSWORD;
    const from = process.env.EMAIL_FROM || user;

    if (!host || !user || !pass || !from) {
        const error = new Error('Email service is not configured');
        error.status = 500;
        throw error;
    }

    return {
        host,
        port,
        secure: port === 465,
        auth: { user, pass },
        from
    };
}

function getTransporter() {
    if (!cachedTransporter) {
        const config = getEmailConfig();
        cachedTransporter = nodemailer.createTransport({
            host: config.host,
            port: config.port,
            secure: config.secure,
            auth: config.auth
        });
    }
    return cachedTransporter;
}

async function sendMail({ to, subject, html, text }) {
    const config = getEmailConfig();
    const transporter = getTransporter();
    return transporter.sendMail({
        from: config.from,
        to,
        subject,
        text,
        html
    });
}

module.exports = {
    getTransporter,
    sendMail
};
