// @ts-nocheck
const fs = require('fs');
const nodemailer = require('nodemailer');
const { loadEnv } = require('../config/loadEnv');
loadEnv();
const logger = require('./logger');

class EmailSender {
  static getDefaultRecipients() {
    return 'gaurav.p@amrytt.com,binita.g@amrytt.com,akash.d@amrytt.com,manish.s@amrytt.com';
  }

  static parseRecipients(value) {
    const raw = value || process.env.MAIL_TO || this.getDefaultRecipients();
    return raw.split(',').map((e) => e.trim()).filter(Boolean);
  }

  static normalizePassword(pass) {
    return String(pass || '').replace(/\s+/g, '').trim();
  }

  /** True when email reporting is on and SMTP credentials are present. */
  static isEmailConfigured() {
    if (process.env.ENABLE_EMAIL_REPORT !== 'true') {
      return false;
    }
    const config = this.getSmtpConfig();
    return Boolean(config.user && config.pass);
  }

  /** Human-readable status for logs / reports/email-blocked.txt */
  static getConfigurationStatus() {
    if (process.env.ENABLE_EMAIL_REPORT !== 'true') {
      return { ok: false, reason: 'ENABLE_EMAIL_REPORT is not true' };
    }

    if (process.env.SEND_FULL_REPORT_EMAIL !== 'true') {
      return {
        ok: false,
        reason:
          'SEND_FULL_REPORT_EMAIL is not true — run npm run test:website-url-validation:negative or npm run report:email'
      };
    }

    const config = this.getSmtpConfig();
    const recipients = this.parseRecipients();

    if (!config.user) {
      return { ok: false, reason: 'MAIL_USER is missing in .env' };
    }
    if (!config.pass) {
      const hint = config.user.endsWith('@amrytt.com')
        ? 'Google App Password for akash.d@amrytt.com (https://myaccount.google.com/apppasswords)'
        : `app password for ${config.user}`;
      return {
        ok: false,
        reason: `MAIL_APP_PASSWORD is empty. Create a ${hint} and add it to .env (see EMAIL_SETUP.md).`
      };
    }

    return {
      ok: true,
      host: config.host,
      user: config.user,
      recipients
    };
  }

  /**
   * Resolve SMTP settings. Prefer explicit .env; otherwise infer from email domain.
   */
  static getSmtpConfig() {
    const user =
      process.env.MAIL_USER
      || process.env.LOGIN_USERNAME
      || '';

    const pass = this.normalizePassword(
      process.env.MAIL_APP_PASSWORD
      || process.env.MAIL_PASS
      || ''
    );

    const domain = user.includes('@') ? user.split('@')[1].toLowerCase() : '';
    let host = process.env.MAIL_HOST;
    let port = Number(process.env.MAIL_PORT || 587);

    if (!host) {
      if (domain === 'gmail.com' || domain === 'googlemail.com') {
        host = 'smtp.gmail.com';
      } else if (domain === 'amrytt.com') {
        // amrytt.com MX → Google Workspace; use Gmail SMTP with workspace address
        host = 'smtp.gmail.com';
        port = 587;
      } else if (
        domain.endsWith('.onmicrosoft.com')
        || domain.endsWith('.outlook.com')
      ) {
        host = 'smtp.office365.com';
        port = 587;
      } else {
        host = 'smtp.gmail.com';
      }
    }

    const from = process.env.MAIL_FROM
      ? (process.env.MAIL_FROM.includes('<')
        ? process.env.MAIL_FROM
        : `"Playwright Automation" <${process.env.MAIL_FROM}>`)
      : `"Playwright Automation" <${user}>`;

    return {
      host,
      port,
      secure: port === 465,
      user,
      pass,
      from,
      requireTLS: host.includes('office365') || host.includes('outlook')
    };
  }

  static formatSmtpHelp(error) {
    const config = this.getSmtpConfig();
    const isGmail = config.host.includes('gmail');
    const isOffice = config.host.includes('office365') || config.host.includes('outlook');

    let help = `Error: ${error.message}\n\n`;

    if (error.code === 'EAUTH' || /535|BadCredentials|not accepted/i.test(error.message)) {
      help += 'Authentication failed — the mail server rejected your username/password.\n\n';

      if (isGmail) {
        help += 'Gmail fix:\n';
        help += '1. Enable 2-Step Verification on the Gmail account.\n';
        help += '2. Create an App Password: https://myaccount.google.com/apppasswords\n';
        help += '3. Set in .env:\n';
        help += '   MAIL_HOST=smtp.gmail.com\n';
        help += '   MAIL_USER=your@gmail.com\n';
        help += '   MAIL_PASS=16-char-app-password (no spaces)\n';
        help += '   Do NOT use your normal Gmail login password.\n\n';
      }

      if (isOffice && config.user.endsWith('@amrytt.com')) {
        help += '@amrytt.com uses Google Workspace — wrong SMTP host:\n';
        help += '1. Set MAIL_HOST=smtp.gmail.com (NOT smtp.office365.com)\n';
        help += '2. Google App Password: https://myaccount.google.com/apppasswords\n';
        help += '3. MAIL_USER=akash.d@amrytt.com, MAIL_APP_PASSWORD=16-char password\n\n';
      } else if (isOffice) {
        help += 'Microsoft 365 — App Password only:\n';
        help += '1. https://mysignins.microsoft.com/security-info → App password\n';
        help += '2. Paste in .env: MAIL_APP_PASSWORD=your-app-password\n';
        help += '3. Do NOT use LOGIN_PASSWORD for SMTP.\n\n';
      }
    }

    help += 'Then verify: npm run email:verify\n';
    help += 'Send reports: npm run email:send-team\n';

    return help;
  }

  static createTransporter() {
    const config = this.getSmtpConfig();

    if (!config.user) {
      throw new Error('MAIL_USER or LOGIN_USERNAME is missing in .env');
    }
    if (!config.pass) {
      const hint = config.user.endsWith('@amrytt.com')
        ? 'Google App Password for your @amrytt.com account (Google Workspace)'
        : 'app password for your mail account';
      throw new Error(`MAIL_APP_PASSWORD is missing in .env. Create a ${hint} and paste it in MAIL_APP_PASSWORD.`);
    }

    if (config.host.includes('gmail.com')) {
      return nodemailer.createTransport({
        service: 'gmail',
        auth: {
          user: config.user,
          pass: config.pass
        }
      });
    }

    return nodemailer.createTransport({
      host: config.host,
      port: config.port,
      secure: config.secure,
      requireTLS: config.requireTLS,
      auth: {
        user: config.user,
        pass: config.pass
      },
      tls: {
        minVersion: 'TLSv1.2'
      }
    });
  }

  static async verifyConnection() {
    const transporter = this.createTransporter();
    await transporter.verify();
    return true;
  }

  static buildAllureEmailHtml(summary: any = {}) {
    return `
      <div style="font-family:Segoe UI,Arial,sans-serif;max-width:640px;margin:0 auto;padding:16px;">
        <h2 style="color:#1e40af;margin:0 0 12px;">Allure Test Report</h2>
        <p style="color:#475569;font-size:15px;">Please find the <strong>Allure HTML report</strong> attached as a ZIP file.</p>
        <ol style="color:#334155;line-height:1.7;font-size:14px;">
          <li>Download <code>allure-report.zip</code></li>
          <li>Extract the folder</li>
          <li>Open <code>index.html</code> in your browser</li>
        </ol>
        <p style="font-size:14px;color:#64748b;">
          Execution summary: ${summary.passed ?? 0}/${summary.total ?? 0} passed
          (${summary.passRate ?? 0}% pass rate)
        </p>
        <p style="font-size:13px;color:#94a3b8;">Regards,<br/>Automation Framework</p>
      </div>`;
  }

  static logDelivery(entry) {
    const pathMod = require('path');
    const logPath = pathMod.join(process.cwd(), 'reports', 'email-delivery-log.txt');
    const line = `${new Date().toISOString()} | ${entry}\n`;
    try {
      fs.mkdirSync(pathMod.dirname(logPath), { recursive: true });
      fs.appendFileSync(logPath, line, 'utf8');
    } catch (e) {
      logger.warn(`Could not write delivery log: ${e.message}`);
    }
  }

  static buildAllureInlineBody(emailHtmlPath, summary) {
    const reportHtml = fs.readFileSync(emailHtmlPath, 'utf8');
    const intro = `
      <div style="font-family:Segoe UI,Arial,sans-serif;padding:12px 0;border-bottom:2px solid #1e40af;margin-bottom:16px;">
        <p style="margin:0;font-size:16px;color:#1e40af;"><strong>Allure Test Report</strong></p>
        <p style="margin:8px 0 0;color:#475569;font-size:14px;">
          Results: ${summary.passed ?? 0}/${summary.total ?? 0} passed (${summary.passRate ?? 0}%)
          — report is inline below (no attachment required).
        </p>
      </div>`;
    return intro + reportHtml;
  }

  static useCombinedEmail() {
    return process.env.MAIL_COMBINED_EMAIL !== 'false';
  }

  static isAmryttAddress(email) {
    return String(email || '').toLowerCase().endsWith('@amrytt.com');
  }

  static allowTextOnlyFallback() {
    if (process.env.SEND_FULL_REPORT_EMAIL === 'true') {
      return false;
    }
    return process.env.MAIL_ALLOW_TEXT_ONLY_FALLBACK === 'true';
  }

  static requireFullReportAttachments() {
    return process.env.SEND_FULL_REPORT_EMAIL === 'true';
  }

  static isAttachmentBlockedError(error) {
    return /552|BlockedMessage|security issue|message size|too large/i.test(
      String(error?.message || '')
    );
  }

  static readReportFile(filePath) {
    if (!filePath || !fs.existsSync(filePath)) {
      return '';
    }
    return fs.readFileSync(filePath, 'utf8');
  }

  static buildInlineReportsBody(summaryHtml, executionPath, allurePath) {
    const executionHtml = this.readReportFile(executionPath);
    const allureHtml = this.readReportFile(allurePath);
    const sections = [summaryHtml];

    if (executionHtml) {
      sections.push(`
        <hr style="margin:24px 0;border:none;border-top:2px solid #1e40af;"/>
        <h2 style="color:#1e40af;font-family:Segoe UI,Arial,sans-serif;">Execution Report (inline)</h2>
        <div style="border:1px solid #e2e8f0;padding:8px;">${executionHtml}</div>
      `);
    }

    if (allureHtml) {
      sections.push(`
        <hr style="margin:24px 0;border:none;border-top:2px solid #1e40af;"/>
        <h2 style="color:#1e40af;font-family:Segoe UI,Arial,sans-serif;">Allure Report (inline)</h2>
        <div style="border:1px solid #e2e8f0;padding:8px;">${allureHtml}</div>
      `);
    }

    return sections.join('\n');
  }

  /**
   * One small summary email + HTML report attachments (best deliverability).
   */
  static async sendCombinedTestEmail(options: any = {}) {
    const pathMod = require('path');
    const EmailSummary = require('./emailSummary');
    const summary = options.summary || {};
    const tests = options.tests || [];
    const { html: summaryHtml, text } = EmailSummary.build(summary, tests);

    const executionPath = options.executionPath
      || pathMod.join(process.cwd(), 'reports', 'execution-report.html');
    const allurePath = options.allurePath
      || pathMod.join(process.cwd(), 'reports', 'allure-email-report.html');

    const recipients = this.parseRecipients(options.to);
    const config = this.getSmtpConfig();
    const fail = (summary.failed || 0) + (summary.broken || 0);
    const status = fail === 0 ? 'PASSED' : 'FAILED';
    const subject = options.subject
      || `[Test Results ${status}] ${summary.passed ?? 0}/${summary.total ?? 0} passed — Guest Post Links`;

    const reportAttachments = [];
    if (fs.existsSync(executionPath)) {
      reportAttachments.push({ filename: 'execution-report.html', path: executionPath });
    }
    if (fs.existsSync(allurePath) && options.includeAllure !== false) {
      reportAttachments.push({ filename: 'allure-report.html', path: allurePath });
    }

    if (!reportAttachments.length) {
      logger.warn(
        'Email reports missing on disk — expected execution-report.html and allure-report.html'
      );
    }

    await this.verifyConnection();
    const transporter = this.createTransporter();

    logger.info(
      `Email attachments prepared: ${reportAttachments.map((a) => a.filename).join(', ') || 'none'}`
    );

    const buildDeliveryPlans = () => {
      const plans = [{ attach: reportAttachments, html: summaryHtml, label: 'full' }];

      if (reportAttachments.length) {
        plans.push({
          attach: reportAttachments,
          html: summaryHtml,
          label: 'html-reports'
        });
      }

      if (process.env.MAIL_ALLURE_INLINE !== 'false') {
        plans.push({
          attach: [],
          html: this.buildInlineReportsBody(summaryHtml, executionPath, allurePath),
          label: 'inline-reports'
        });
      }

      if (this.allowTextOnlyFallback()) {
        plans.push({ attach: [], html: summaryHtml, label: 'summary-html' });
        plans.push({ attach: [], html: false, label: 'text-only' });
      }

      return plans;
    };

    const sendOne = async (to, attachList, htmlBody) => {
      const mailOptions = {
        from: config.from,
        to,
        subject,
        text:
          text +
          '\n\nAttached files: execution-report.html, allure-report.html.',
        attachments: attachList
      };
      if (htmlBody) {
        mailOptions.html = htmlBody;
      }

      const info = await transporter.sendMail(mailOptions);
      const names = attachList.map((a) => a.filename).join(', ') || 'none';
      const msg = `SENT → ${to} | ${info.messageId} | files: ${names}`;
      logger.info(msg);
      this.logDelivery(msg);
      return info;
    };

    const perRecipient = process.env.MAIL_PER_RECIPIENT !== 'false';
    const targets = perRecipient ? recipients : [recipients.join(', ')];
    const results = { sent: [], failed: [] };

    for (const to of targets) {
      const plans = buildDeliveryPlans();

      let delivered = false;
      for (const plan of plans) {
        try {
          await sendOne(to, plan.attach, plan.html);
          results.sent.push({ to, mode: plan.label });
          delivered = true;
          if (plan.label !== 'full') {
            logger.warn(
              `${to}: sent via fallback "${plan.label}" — HTML attachments were blocked by mail server`
            );
          }
          break;
        } catch (err) {
          if (!this.isAttachmentBlockedError(err)) {
            results.failed.push({ to, error: err.message });
            this.logDelivery(`FAIL → ${to} | ${err.message}`);
            break;
          }
          logger.warn(`${to}: blocked (${plan.label}), trying next delivery mode...`);
        }
      }
      if (!delivered && !results.failed.find((f) => f.to === to)) {
        results.failed.push({ to, error: 'All send attempts blocked by mail server' });
      }
    }

    this.writeSentManifest(recipients, subject, results);
    if (results.failed.length) {
      throw new Error(`Email failed for: ${results.failed.map((f) => f.to).join(', ')}`);
    }
    return { subject, recipients, results };
  }

  static writeSentManifest(recipients, subject, results: any = {}) {
    const pathMod = require('path');
    const manifest = {
      sentAt: new Date().toISOString(),
      subject,
      from: this.getSmtpConfig().user,
      to: recipients,
      results,
      attachments: ['execution-report.html', 'allure-report.html'],
      note: 'Attachments: execution-report.html and allure-report.html. Check Spam/Quarantine if missing.'
    };
    const p = pathMod.join(process.cwd(), 'reports', 'email-sent.json');
    fs.writeFileSync(p, JSON.stringify(manifest, null, 2), 'utf8');
    console.log('\n========== EMAIL SENT ==========');
    console.log(`Subject: ${subject}`);
    recipients.forEach((r) => {
      const hit = (results.sent || []).find((s) => s.to === r);
      const mode = hit ? hit.mode : 'see log';
      const hasReports =
        mode === 'full' || mode === 'html-reports' || mode === 'inline-reports';
      console.log(`  ${r} → ${mode}${hasReports ? ' (reports included)' : ' (NO html reports!)'}`);
    });
    console.log('Expected: execution-report.html + allure-report.html');
    console.log('Modes: full > html-reports > inline-reports (embedded in email body)');
    console.log('Log: reports/email-delivery-log.txt');
    console.log('================================\n');
  }

  /** Send both reports to all MAIL_TO recipients (manual + after tests). */
  static async sendReportsToTeam(options: any = {}) {
    return this.sendCombinedTestEmail(options);
  }

  static shouldSendExecutionReport() {
    return false;
  }

  static shouldSendAllureEmail() {
    if (process.env.MAIL_SEND_ALLURE_EMAIL === 'false') return false;
    return process.env.MAIL_ATTACH_ALLURE !== 'false';
  }

  static async sendExecutionReport() {
    throw new Error('Use sendCombinedTestEmail — emails execution-report.html and allure-report.html.');
  }

  static async sendAllureReport(options: any = {}) {
    const pathMod = require('path');
    const emailHtmlPath = options.emailHtmlPath
      || pathMod.join(process.cwd(), 'reports', 'allure-email-report.html');
    const liteZipPath = options.liteZipPath
      || pathMod.join(process.cwd(), 'reports', 'allure-report-lite.zip');
    const fullZipPath = options.zipPath
      || pathMod.join(process.cwd(), 'reports', 'allure-report.zip');

    if (!fs.existsSync(emailHtmlPath)) {
      throw new Error(
        'Allure email report not found. Run tests first or: npm run report:email'
      );
    }

    const recipients = this.parseRecipients(options.to);
    const config = this.getSmtpConfig();
    const summary = options.summary || {};
    const project = process.env.PROJECT_NAME || 'Guest Post Links';
    const build = process.env.BUILD_NUMBER || 'LOCAL';
    const date = new Date().toLocaleDateString('en-GB');
    const subject = options.subject || `[Allure Report] ${project} - Build ${build} - ${date}`;

    const inlineBody = process.env.MAIL_ALLURE_INLINE !== 'false';
    const attachZip = process.env.MAIL_ALLURE_ATTACH_ZIP === 'true';

    const attachments = [];
    if (!inlineBody) {
      attachments.push({ filename: 'allure-email-report.html', path: emailHtmlPath });
    }
    if (attachZip && fs.existsSync(liteZipPath)) {
      attachments.push({ filename: 'allure-report-lite.zip', path: liteZipPath });
    }
    if (process.env.MAIL_ALLURE_FULL_ZIP === 'true' && fs.existsSync(fullZipPath)) {
      attachments.push({ filename: 'allure-report.zip', path: fullZipPath });
    }

    const html = inlineBody
      ? this.buildAllureInlineBody(emailHtmlPath, summary)
      : this.buildAllureEmailHtml(summary);

    const text = [
      'Allure Test Report',
      `Passed: ${summary.passed ?? 0}/${summary.total ?? 0} (${summary.passRate ?? 0}%)`,
      inlineBody
        ? 'Open this email in HTML view — full report is in the message body.'
        : 'See attached allure-email-report.html'
    ].join('\n');

    await this.verifyConnection();
    const transporter = this.createTransporter();

    const sendOne = async (to) => {
      const mailOptions = {
        from: config.from,
        to,
        subject,
        text,
        html,
        attachments: [...attachments]
      };

      try {
        const info = await transporter.sendMail(mailOptions);
        const msg = `SENT → ${to} | ${info.messageId} | inline=${inlineBody} | files=${attachments.length}`;
        logger.info(msg);
        this.logDelivery(msg);
        return info;
      } catch (err) {
        if (/552|BlockedMessage|security issue/i.test(err.message)) {
          logger.warn(`Gmail blocked (${to}) — retry inline only, no attachments.`);
          const info = await transporter.sendMail({
            from: config.from,
            to,
            subject,
            text,
            html: this.buildAllureInlineBody(emailHtmlPath, summary),
            attachments: []
          });
          const msg = `SENT (inline fallback) → ${to} | ${info.messageId}`;
          logger.info(msg);
          this.logDelivery(msg);
          return info;
        }
        const fail = `FAIL → ${to} | ${err.message}`;
        logger.error(fail);
        this.logDelivery(fail);
        throw err;
      }
    };

    const perRecipient = process.env.MAIL_PER_RECIPIENT !== 'false';
    logger.info(
      `Sending Allure email (inline=${inlineBody}, attachments=${attachments.length}) `
      + `to ${recipients.length} recipient(s), per-recipient=${perRecipient}`
    );

    if (perRecipient) {
      for (const to of recipients) {
        await sendOne(to);
      }
      return { accepted: recipients };
    }

    return sendOne(recipients.join(', '));
  }

  static buildEmailBody(summary, recipients = [], emailHtml) {
    if (emailHtml) return emailHtml;

    const failed = (summary?.failed || 0) + (summary?.broken || 0);
    const recipientLine = recipients.length
      ? recipients.join(', ')
      : this.getDefaultRecipients();

    return `
      <div style="font-family:Segoe UI,Arial,sans-serif;max-width:640px;margin:0 auto;">
        <p>Automation report — see attached HTML for full details.</p>
        <p style="font-size:13px;color:#64748b;"><strong>Recipients:</strong> ${recipientLine}</p>
        <p>Total: ${summary?.total ?? 0} | Passed: ${summary?.passed ?? 0} | Failed: ${failed} | Pass rate: ${summary?.passRate ?? 0}%</p>
      </div>`;
  }
}

module.exports = EmailSender;
