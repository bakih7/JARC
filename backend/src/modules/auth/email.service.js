const mailer = require('../../config/mailer');

function escapeHtml(value) {
    return String(value || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function buildPasswordResetEmail({ fullName, resetUrl, expiryMinutes }) {
    const safeName = escapeHtml(fullName || 'there');
    const safeUrl = escapeHtml(resetUrl);
    const minutes = Number(expiryMinutes) || 5;

    const subject = 'Reset your JARC password';
    const text = [
        `Hello ${fullName || 'there'},`,
        '',
        'We received a request to reset the password for your JARC account.',
        `Use the link below within ${minutes} minutes to choose a new password:`,
        resetUrl,
        '',
        `This link expires in ${minutes} minutes and can only be used once.`,
        'If you did not request a password reset, you can safely ignore this email—your password will remain unchanged.',
        '',
        'JARC Recruitment System'
    ].join('\n');

    const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Reset your JARC password</title>
</head>
<body style="margin:0;padding:0;background-color:#f8f8f3;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1f2a24;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f8f8f3;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background-color:#ffffff;border:1px solid #dfe6df;border-radius:12px;overflow:hidden;">
          <tr>
            <td style="background-color:#174b3c;padding:24px 32px;color:#ffffff;">
              <span style="display:inline-block;padding:6px 12px;border-radius:6px;background-color:rgba(255,255,255,0.16);font-weight:800;font-size:16px;letter-spacing:0.5px;">JARC</span>
              <p style="margin:10px 0 0;font-size:12px;color:#d0ded4;letter-spacing:0.8px;text-transform:uppercase;">Account Security</p>
            </td>
          </tr>
          <tr>
            <td style="padding:32px;">
              <h1 style="margin:0 0 12px;font-size:22px;line-height:1.3;color:#174b3c;">Reset your password</h1>
              <p style="margin:0 0 16px;font-size:15px;line-height:1.6;">Hello ${safeName},</p>
              <p style="margin:0 0 24px;font-size:15px;line-height:1.6;">
                We received a request to reset the password for your JARC account. Click the button below to choose a new password.
              </p>
              <p style="margin:0 0 24px;text-align:center;">
                <a href="${safeUrl}" style="display:inline-block;padding:13px 26px;background-color:#174b3c;color:#ffffff;text-decoration:none;font-weight:700;font-size:14px;border-radius:8px;">
                  Reset Password
                </a>
              </p>
              <p style="margin:0 0 12px;font-size:13px;line-height:1.6;color:#546159;">
                <strong>Expiration notice:</strong> This password reset link will expire in <strong>${minutes} minutes</strong> and can only be used once.
              </p>
              <p style="margin:0 0 8px;font-size:13px;line-height:1.6;color:#546159;">
                If the button above does not work, copy and paste this URL into your browser:
              </p>
              <p style="margin:0 0 24px;padding:12px;background-color:#f8f8f3;border:1px solid #dfe6df;border-radius:6px;font-size:12px;word-break:break-all;color:#174b3c;">
                <a href="${safeUrl}" style="color:#174b3c;text-decoration:underline;">${safeUrl}</a>
              </p>
              <hr style="border:none;border-top:1px solid #dfe6df;margin:24px 0;" />
              <p style="margin:0;font-size:12px;line-height:1.6;color:#6c7870;">
                If you did not request a password reset, no further action is needed. Your password has not been changed, and you can safely ignore this email.
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding:16px 32px;background-color:#eff3ed;font-size:12px;color:#546159;text-align:center;">
              JARC Job Application &amp; Recruitment System &mdash; Good work. Better connections.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

    return { subject, text, html };
}

async function sendPasswordResetEmail({ to, fullName, resetUrl, expiryMinutes }) {
    const { subject, text, html } = buildPasswordResetEmail({
        fullName,
        resetUrl,
        expiryMinutes
    });

    return mailer.sendMail({
        to,
        subject,
        text,
        html
    });
}

module.exports = {
    buildPasswordResetEmail,
    sendPasswordResetEmail
};
