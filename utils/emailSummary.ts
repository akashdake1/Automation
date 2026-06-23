/**
 * Small email-safe summary (avoids 100KB+ inline HTML that gets quarantined).
 */
class EmailSummary {
  static escape(text) {
    return String(text || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  static build(summary: any = {}, tests = []) {
    const fail = (summary.failed || 0) + (summary.broken || 0);
    const failedTests = tests.filter(
      (t) => t.status === 'failed' || t.status === 'broken'
    ).slice(0, 15);

    const failedRows = failedTests.length
      ? failedTests.map((t) => `<tr>
          <td>${this.escape(t.testCaseId || 'N/A')}</td>
          <td>${this.escape(t.name)}</td>
          <td style="color:#b91c1c;">${this.escape((t.failureReason || '').slice(0, 200))}</td>
        </tr>`).join('')
      : '<tr><td colspan="3" style="color:#16a34a;">All tests passed</td></tr>';

    const html = `
<!DOCTYPE html>
<html><body style="font-family:Segoe UI,Arial,sans-serif;font-size:14px;color:#1e293b;">
  <h2 style="color:#1e40af;margin:0 0 12px;">Test Execution Summary</h2>
  <p style="margin:0 0 16px;">Guest Post Links Automation — ${this.escape(new Date().toLocaleString())}</p>
  <table cellpadding="8" cellspacing="0" style="border-collapse:collapse;margin-bottom:20px;">
    <tr style="background:#f1f5f9;"><td><b>Total</b></td><td>${summary.total ?? 0}</td></tr>
    <tr><td style="color:#16a34a;"><b>Passed</b></td><td style="color:#16a34a;">${summary.passed ?? 0}</td></tr>
    <tr><td style="color:#dc2626;"><b>Failed</b></td><td style="color:#dc2626;">${fail}</td></tr>
    <tr><td style="color:#ca8a04;"><b>Skipped</b></td><td>${summary.skipped ?? 0}</td></tr>
    <tr><td><b>Pass rate</b></td><td><b>${summary.passRate ?? 0}%</b></td></tr>
  </table>
  <h3 style="font-size:15px;">Failed tests</h3>
  <table cellpadding="8" cellspacing="0" style="border-collapse:collapse;width:100%;border:1px solid #e2e8f0;">
    <tr style="background:#f8fafc;"><th align="left">ID</th><th align="left">Test</th><th align="left">Reason</th></tr>
    ${failedRows}
  </table>
  <p style="margin-top:20px;color:#64748b;font-size:13px;">
    Full reports are attached: <b>execution-report.html</b> and <b>allure-report.html</b>.
  </p>
  <p style="color:#94a3b8;font-size:12px;">Automation Framework</p>
</body></html>`;

    const text = [
      'Test Execution Summary',
      `Time: ${new Date().toLocaleString()}`,
      `Total: ${summary.total ?? 0}`,
      `Passed: ${summary.passed ?? 0}`,
      `Failed: ${fail}`,
      `Skipped: ${summary.skipped ?? 0}`,
      `Pass rate: ${summary.passRate ?? 0}%`,
      '',
      failedTests.length
        ? 'Failed:\n' + failedTests.map((t) => `- ${t.testCaseId} ${t.name}: ${(t.failureReason || '').slice(0, 120)}`).join('\n')
        : 'All tests passed.',
      '',
      'See attached execution-report.html and allure-report.html for full details.'
    ].join('\n');

    return { html, text };
  }
}

module.exports = EmailSummary;
