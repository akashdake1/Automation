# Playwright Enterprise Automation Framework

Production-ready **Playwright + JavaScript** test automation framework with Page Object Model (POM), external test data, Allure reporting, Winston logging, and Jenkins CI/CD integration.

## Architecture

```
Guest_PostAutomation/
├── config/                 # Environment & framework constants
│   ├── env.config.js
│   └── constants.js
├── selectors/              # Centralized UI selectors
│   └── login.selectors.js
├── pages/                  # Page Object Model classes
│   ├── BasePage.js
│   └── LoginPage.js
├── tests/
│   ├── smoke/              # @smoke tagged tests
│   └── regression/         # @regression tagged tests
├── test-data/              # External JSON test data (no secrets in tests)
│   ├── users.json
│   ├── login-scenarios.json
│   └── testdata.json
├── utils/                  # Reusable framework utilities
├── fixtures/               # Playwright custom fixtures
├── scripts/                # Post-execution hooks
├── reports/                # Allure & Playwright HTML reports
├── logs/                   # Winston execution logs
├── playwright.config.js
├── global-setup.js
├── Jenkinsfile
├── .env.example
└── package.json
```

## Quick Start

```bash
npm install
npx playwright install
cp .env.example .env
# Edit .env with credentials and BASE_URL
```

### Run Tests

| Command | Description |
|---------|-------------|
| `npm test` | Full suite + post-execution |
| `npm run smoke` | `@smoke` tests only |
| `npm run regression` | `@regression` tests only |
| `npm run test:headed` | Headed browser |
| `npm run test:cross-browser` | Chromium, Firefox, WebKit |
| `npm run test:parallel:cross-browser` | All browsers, 4 workers, full suite + reports |
| `npm run smoke:parallel:cross-browser` | `@smoke` on all browsers in parallel |
| `npm run regression:parallel:cross-browser` | `@regression` on all browsers in parallel |
| `npm run report` | Generate & open Allure report |
| `npm run report:custom` | Generate custom HTML report only |
| `npm run report:email` | Regenerate reports + email team |
| `npm run email:send-team` | Email reports without re-running tests |
| `npm run email:verify` | Check SMTP configuration |

## Application Configuration

| Setting | Value |
|---------|-------|
| Base URL | `https://76vwx787-3001.inc1.devtunnels.ms/login` |
| Username | Set in `.env` as `USERNAME` |
| Password | Set in `.env` as `PASSWORD` |

Credentials are loaded via `utils/credentials.js` (environment first, then `test-data/users.json`).

### Parallel + cross-browser execution

Set in `.env` or pass via npm scripts:

```env
BROWSERS=chromium,firefox,webkit
WORKERS=4
FULLY_PARALLEL=true
```

| Command | What runs |
|---------|-----------|
| `npm run smoke:parallel:cross-browser` | Every `@smoke` test × 3 browsers, up to 4 workers |
| `npm run regression:parallel:cross-browser` | Every `@regression` test × 3 browsers, parallel |
| `npm run test:parallel:cross-browser` | Full suite × all browsers |

Install all browsers once: `npx playwright install chromium firefox webkit`

PowerShell one-liner:

```powershell
$env:BROWSERS="chromium,firefox,webkit"; $env:WORKERS="4"; npx playwright test --grep @smoke
```

Role-management tests that create data may conflict if many workers hit the same account at once; reduce `WORKERS` or run `BROWSERS=chromium` for those suites if you see flaky collisions.

## Login Page Coverage

`LoginPage` implements all required fields:

1. Email  
2. Password  
3. Forgot Password  
4. Remember Me  
5. Captcha  
6. Login Button  

Sample smoke tests: `tests/smoke/login.spec.js`

## Framework Features

- Page Object Model with centralized selectors  
- Cross-browser projects (configurable via `BROWSERS` env)  
- Parallel execution (`FULLY_PARALLEL=true`, `WORKERS=4` by default)  
- Each test runs once per browser project (e.g. 3× when `BROWSERS=chromium,firefox,webkit`)  
- Retries for flaky tests (`RETRIES`)  
- Dynamic waits (`utils/waitHelper.js`)  
- Retry helper (`utils/commonUtils.js`)  
- Winston logging (`logs/execution.log`, `logs/error.log`)  
- Screenshots, video, and trace on failure  
- Allure HTML report auto-generation  
- Smoke / regression tags (`@smoke`, `@regression`)  
- Jenkins pipeline with Allure & HTML Publisher  

## Reporting

After execution:

```bash
npm run allure:generate
npm run allure:open
npm run report:custom    # custom HTML dashboard
npm run report:email     # custom HTML + email
```

Artifacts:

- `reports/allure-results/` — raw Allure data  
- `reports/allure-report/` — HTML report  
- `reports/playwright-html/` — Playwright HTML report  
- `reports/custom-execution-report.html` — **custom HTML summary report**  
- `test-results/` — screenshots, videos, traces  

### Custom HTML report + email

Sender and recipients (`.env`):

```env
ENABLE_EMAIL_REPORT=true
MAIL_HOST=smtp.gmail.com
MAIL_USER=akash.d@amrytt.com
MAIL_FROM=akash.d@amrytt.com
MAIL_APP_PASSWORD=<Google App Password for @amrytt.com>
MAIL_TO=gaurav.p@amrytt.com,binita.g@amrytt.com,akash.d@amrytt.com
```

See `EMAIL_SETUP.md` — **@amrytt.com uses Google Workspace** (`smtp.gmail.com`), not Office365.

After every test run, reports are generated and emailed automatically when `ENABLE_EMAIL_REPORT=true` (`npm run email:verify` to test SMTP).

## Jenkins CI/CD

The `Jenkinsfile` includes:

- Checkout → Install → Browsers → Smoke → Regression → Allure → Email  
- Allure Jenkins Plugin (`reports/allure-results`)  
- HTML Publisher (`reports/playwright-html`)  
- Archive artifacts & email notifications  

Store credentials in Jenkins Credentials (`playwright-login-credentials`).

## Coding Standards

- SOLID & DRY principles  
- Async/await throughout  
- No hardcoded credentials in test files  
- External JSON for scenarios  
- Enterprise naming conventions  

## License

ISC — QA Automation Team
