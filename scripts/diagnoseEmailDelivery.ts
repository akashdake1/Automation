/**
 * Send a plain-text test to EACH recipient separately and log results.
 * Usage: node scripts/diagnoseEmailDelivery.js
 */
const { loadEnv } = require('../config/loadEnv');
loadEnv();
const fs = require('fs');
const path = require('path');
const EmailSender = require('../utils/emailSender');

const LOG_PATH = path.join(process.cwd(), 'reports', 'email-delivery-log.txt');

(async () => {
  const lines = [`\n=== Email delivery diagnostic ${new Date().toISOString()} ===\n`];
  const config = EmailSender.getSmtpConfig();
  const recipients = EmailSender.parseRecipients();

  lines.push(`SMTP host: ${config.host}`);
  lines.push(`SMTP user (sender): ${config.user}`);
  lines.push(`Recipients (${recipients.length}): ${recipients.join(', ')}\n`);

  try {
    await EmailSender.verifyConnection();
    lines.push('SMTP verify: OK\n');
  } catch (e) {
    lines.push(`SMTP verify: FAILED — ${e.message}\n`);
    console.error(lines.join('\n'));
    process.exit(1);
  }

  const transporter = EmailSender.createTransporter();

  for (const to of recipients) {
    try {
      const info = await transporter.sendMail({
        from: config.from,
        to,
        subject: `[Automation Diagnostic] Delivery test to ${to}`,
        text: [
          'This is a plain-text delivery test (no attachments).',
          `Time: ${new Date().toLocaleString()}`,
          `Sender: ${config.user}`,
          'If you see this, SMTP delivery to this address works.',
          'Search your Spam/Junk folder if the automation report is missing.'
        ].join('\n')
      });
      const ok = `OK → ${to} | MessageId: ${info.messageId}`;
      lines.push(ok);
      console.log(ok);
    } catch (err) {
      const fail = `FAIL → ${to} | ${err.message}`;
      lines.push(fail);
      console.error(fail);
    }
  }

  lines.push('\nTips if mail not visible:');
  lines.push('1. Check Spam/Junk in ALL inboxes (sender is akash.d@amrytt.com)');
  lines.push('2. Search: "Automation Report" or "Playwright Automation"');
  lines.push('3. Gmail Promotions / Updates tabs');
  lines.push('4. IT may quarantine external mail to @amrytt.com — ask admin');
  lines.push('5. Confirm MAIL_APP_PASSWORD is for akash.d@amrytt.com Google account\n');

  fs.mkdirSync(path.dirname(LOG_PATH), { recursive: true });
  fs.appendFileSync(LOG_PATH, lines.join('\n'), 'utf8');
  console.log(`\nLog saved: ${LOG_PATH}\n`);
})();
