# Email setup — akash.d@amrytt.com (Google Workspace)

**amrytt.com uses Google Workspace** (not Microsoft 365 for email). Use **Gmail SMTP** with your **@amrytt.com** address and a **Google App Password**.

Reports email automatically after each Playwright run to:

- gaurav.p@amrytt.com
- binita.g@amrytt.com
- akash.d@amrytt.com

## 1. Create Google App Password

1. Sign in to Google as **akash.d@amrytt.com**.
2. Enable 2-Step Verification if required.
3. Open https://myaccount.google.com/apppasswords
4. Create app password (e.g. "Playwright Automation") — 16 characters.
5. Paste into `.env` as `MAIL_APP_PASSWORD` (spaces are OK).

Do **not** use your normal login password for SMTP.

## 2. Update `.env`

```env
ENABLE_EMAIL_REPORT=true
MAIL_HOST=smtp.gmail.com
MAIL_PORT=587
MAIL_USER=akash.d@amrytt.com
MAIL_FROM=akash.d@amrytt.com
MAIL_APP_PASSWORD=your-google-app-password
MAIL_TO=gaurav.p@amrytt.com,binita.g@amrytt.com,akash.d@amrytt.com
```

**Wrong:** `MAIL_HOST=smtp.office365.com` — that fails for @amrytt.com mailboxes.

## 3. Verify SMTP

```powershell
cd C:\Guest_PostAutomation
npm run email:verify
```

Expected: `SMTP connection: OK`

## 4. Send test report

```powershell
npm run report:email
```

## 5. Send reports to the team (manual)

```powershell
npm run email:send-team
```

One email per `MAIL_TO` recipient with: `test-summary.txt`, `execution-report.html`, `allure-report.html` (with smaller fallbacks if Gmail blocks attachments).

## 6. Troubleshooting

```powershell
npm run email:diagnose-delivery
```

| Symptom | Fix |
|---------|-----|
| `535 BadCredentials` on Gmail | Regenerate App Password; ensure 2FA on Google account |
| `535 Authentication unsuccessful` on Office365 | You are on wrong host — use `smtp.gmail.com` for @amrytt.com |
| SMTP OK but no inbox | Check spam; confirm recipient addresses |

## Local reports (always created)

| File | Path |
|------|------|
| Custom HTML | `reports/custom-execution-report.html` |
| Allure zip | `reports/allure-report.zip` |
