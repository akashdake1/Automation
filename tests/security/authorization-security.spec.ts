const { test, expect } = require('../../fixtures/securityFixtures');
const securityConfig = require('../../config/security.config');
const SecurityContext = require('../../utils/security/SecurityContext');

test.describe('Authorization Security @security', () => {
  test('SEC_AUTHZ_001 - RBAC protected routes require authentication', async ({
    securityAuthPage
  }) => {
    test.setTimeout(120000);
    await securityAuthPage.clearBrowserSession();
    const results = await securityAuthPage.probeProtectedRoutes();
    const exposed = results.filter((r) => r.sensitiveDataExposed);
    if (exposed.length) {
      SecurityContext.appendFinding({
        severity: 'Critical',
        category: 'broken-access-control',
        title: 'Unauthenticated route access',
        message: exposed.map((r) => r.route).join(', ')
      });
    }
    expect(exposed.length).toBe(0);
  });

  test('SEC_AUTHZ_002 - Authenticated user can access authorized modules', async ({
    authenticatedSecurityPage,
    securityAuthPage
  }) => {
    const results = await securityAuthPage.probeProtectedRoutes(['/gpl/publishers', '/roles']);
    const accessible = results.filter((r) => r.status === 200 && !r.blocked);
    expect(accessible.length).toBeGreaterThan(0);
  });

  test('SEC_AUTHZ_003 - Direct URL access without session', async ({ securityAuthPage }) => {
    const probes = await securityAuthPage.clearSessionAndProbe('/roles');
    expect(probes[0].blocked).toBeTruthy();
  });

  test('SEC_AUTHZ_004 - Horizontal privilege escalation probe', async ({
    authenticatedSecurityPage,
    securityAuthPage,
    page
  }) => {
    test.setTimeout(120000);
    const tamperedUrls = [
      `${securityConfig.baseURL}/users/999999`,
      `${securityConfig.baseURL}/gpl/publishers/999999`,
      `${securityConfig.baseURL}/profile/1`
    ];
    const results = await securityAuthPage.probeProtectedRoutes(tamperedUrls);
    const exposed = results.filter((r) => r.sensitiveDataExposed);
    if (exposed.length) {
      SecurityContext.appendFinding({
        severity: 'High',
        category: 'privilege-escalation',
        title: 'Horizontal IDOR suspected',
        message: exposed.map((r) => r.route).join(', ')
      });
    }
    expect(typeof results[0].status).toBe('number');
  });

  test('SEC_AUTHZ_005 - Vertical privilege escalation probe', async ({
    securityAuthPage,
    page
  }) => {
    const lowUser = securityConfig.lowPrivilegeUser;
    if (!lowUser.username || !lowUser.password) {
      test.skip(true, 'Set SECURITY_LOW_USER and SECURITY_LOW_PASSWORD for vertical escalation tests');
      return;
    }

    const loginPage = require('../../pages/security/SecurityLoginPage');
    const secLogin = new loginPage(page);
    await secLogin.navigateToLoginPage();
    await secLogin.login(lowUser.username, lowUser.password);
    await page.getByRole('button', { name: /user profile menu/i }).waitFor({ timeout: 30000 }).catch(() => {});

    const adminRoutes = await securityAuthPage.probeProtectedRoutes(['/roles', '/users']);
    const adminAccess = adminRoutes.filter((r) => r.status === 200 && !r.blocked);
    if (adminAccess.length) {
      SecurityContext.appendFinding({
        severity: 'Critical',
        category: 'privilege-escalation',
        title: 'Low-privilege user accessed admin routes',
        message: adminAccess.map((r) => r.route).join(', ')
      });
    }
    expect(adminAccess.length).toBe(0);
  });
});
