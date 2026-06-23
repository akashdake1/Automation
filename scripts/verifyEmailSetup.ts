/**
 * Verify SMTP settings (and optional host mismatch hints).
 * Usage: npm run email:verify
 */
require('dotenv').config({ override: true });

const fs = require('fs');
const path = require('path');
const EmailSender = require('../utils/emailSender');

function warnDuplicateMailTo() {
  const envPath = path.join(process.cwd(), '.env');
  if (!fs.existsSync(envPath)) return;

  const mailToLines = fs
    .readFileSync(envPath, 'utf8')
    .split(/\r?\n/)
    .filter((line) => /^\s*MAIL_TO\s*=/.test(line));

  if (mailToLines.length > 1) {
    console.warn(
      `\nWarning: .env has ${mailToLines.length} MAIL_TO lines — only the LAST one is used.`
    );
    console.warn('Merge into a single line, e.g.:');
    console.warn('MAIL_TO=user1@amrytt.com,user2@amrytt.com\n');
  }
}

function looksLikeGmailAppPassword(pass) {
  const normalized = String(pass || '').replace(/\s+/g, '');
  return /^[a-z]{16}$/i.test(normalized);
}

(async () => {
  try {
    const config = EmailSender.getSmtpConfig();
    const pass = config.pass;

    warnDuplicateMailTo();

    console.log('\n--- SMTP configuration ---');
    console.log(`Host:     ${config.host}`);
    console.log(`Port:     ${config.port}`);
    console.log(`User:     ${config.user}`);
    console.log(`From:     ${config.from}`);
    console.log(`To:       ${EmailSender.parseRecipients().join(', ')}`);
    console.log(`App password: ${pass ? '(set)' : '(missing — add MAIL_APP_PASSWORD in .env)'}\n`);

    if (!pass) {
      console.error(EmailSender.formatSmtpHelp(new Error('MAIL_APP_PASSWORD missing')));
      process.exit(1);
    }

    const isOffice = config.host.includes('office365') || config.host.includes('outlook');
    if (isOffice && looksLikeGmailAppPassword(pass)) {
      console.warn('Hint: @amrytt.com uses Google Workspace — set MAIL_HOST=smtp.gmail.com\n');
    }

    await EmailSender.verifyConnection();
    console.log('SMTP connection: OK\n');
    console.log('Reports email after each run (globalTeardown).');
    console.log('Manual send: npm run email:send-team');
    console.log('Delivery test: npm run email:diagnose-delivery\n');
    process.exit(0);
  } catch (err) {
    console.error('\nSMTP setup FAILED\n');
    console.error(EmailSender.formatSmtpHelp(err));
    process.exit(1);
  }
})();
