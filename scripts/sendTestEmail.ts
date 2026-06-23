/**
 * Send a minimal test email (no attachment) to verify delivery.
 * Usage: node scripts/sendTestEmail.js
 */
const { loadEnv } = require('../config/loadEnv');
loadEnv();
const EmailSender = require('../utils/emailSender');
const logger = require('../utils/logger');

(async () => {
  const recipients = EmailSender.parseRecipients();
  const config = EmailSender.getSmtpConfig();

  await EmailSender.verifyConnection();
  const transporter = EmailSender.createTransporter();

  const html = `
    <div style="font-family:Segoe UI,Arial,sans-serif;padding:20px;">
      <h2 style="color:#16a34a;">SMTP Test — OK</h2>
      <p>If you received this, automation report email delivery is working.</p>
      <p><strong>Time:</strong> ${new Date().toLocaleString()}</p>
      <p><strong>To:</strong> ${recipients.join(', ')}</p>
    </div>`;

  const info = await transporter.sendMail({
    from: config.from,
    to: recipients.join(', '),
    subject: '[Automation] SMTP Delivery Test — ' + new Date().toLocaleDateString('en-GB'),
    html
  });

  logger.info(`Test email sent. MessageId: ${info.messageId}`);
  console.log('\nTest email sent to:', recipients.join(', '));
  console.log('Check inbox and Spam/Junk folder.\n');
})().catch((err) => {
  console.error('\nFAILED:', err.message);
  console.error(EmailSender.formatSmtpHelp(err));
  process.exit(1);
});
