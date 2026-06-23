/**
 * Centralized selectors for the Login page.
 * LoginPage prefers getByRole locators; CSS strings are fallbacks.
 */
const LoginSelectors = {
  emailInput: 'input[aria-label="Email"], input[placeholder*="Email" i], [name="email"]',
  passwordInput: 'input[aria-label="Password"], input[placeholder*="Password" i], [name="password"]',
  rememberMeCheckbox: 'input[type="checkbox"]',
  rememberMeLabel: 'text=Remember Me',
  forgotPasswordLink: 'a[href*="forgot" i], a:has-text("Forgot password")',
  captcha: '#captcha, .captcha, .g-recaptcha, iframe[src*="recaptcha"], iframe[title*="reCAPTCHA" i]',
  loginButton: 'button:has-text("Login"), button[aria-label="Login"], button[type="submit"]',
  errorMessage: '.error-message, .alert-danger, [role="alert"], .text-red-500, .invalid-feedback',
  successMessage: '.success-message, .alert-success, .Toastify__toast--success',
  loginForm: 'form, [data-testid="login-form"]'
};

module.exports = LoginSelectors;
