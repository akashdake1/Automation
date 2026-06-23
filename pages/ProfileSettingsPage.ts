const BasePage = require('./BasePage');
const { expect } = require('@playwright/test');
const logger = require('../utils/logger');

class ProfileSettingsPage extends BasePage {
  constructor(page) {
    super(page);

    this.userProfileMenuButton = page.getByRole('button', {
      name: /user profile menu/i
    });

    this.userMenu = page.getByRole('menu');

    this.profileSettingsMenuItem = this.userMenu.getByText(/^profile settings$/i);

    this.changePasswordMenuItem = this.userMenu.getByText(/^change password$/i);

    this.signOutMenuItem = this.userMenu.getByText(/^sign out$/i);

    this.profileSettingsDialog = page.getByRole('dialog').filter({
      has: page.locator('#fullName')
    });

    this.fullNameInput = page.locator('#fullName');
    this.emailInput = page.locator('#email');
    this.userRoleInput = page.locator('#role');
    this.userTypeInput = page.locator('#user_type');

    this.profileSaveButton = this.profileSettingsDialog.getByRole('button', {
      name: /save changes/i
    });

    this.changePasswordDialog = page.getByRole('dialog').filter({
      hasText: /change password/i
    });

    this.currentPasswordInput = this.changePasswordDialog.getByRole('textbox', {
      name: /current password/i
    });

    this.newPasswordInput = this.changePasswordDialog.getByRole('textbox', {
      name: /new password/i
    });

    this.confirmPasswordInput = this.changePasswordDialog.getByRole('textbox', {
      name: /confirm password/i
    });

    this.passwordSaveButton = this.changePasswordDialog.getByRole('button', {
      name: /^change$/i
    });

    this.successToast = page
      .getByRole('alert')
      .filter({ hasText: /updated|success|saved|changed/i })
      .or(page.locator('[class*="toast-success"], [class*="border-toast-success"]'))
      .first();
  }

  async openProfileMenu() {
    await expect(this.userProfileMenuButton).toBeVisible({ timeout: 15000 });
    await this.userProfileMenuButton.click();
    logger.info('Clicked profile (user name menu)');
  }

  async getUserMenuDisplayName() {
    const text = (await this.userProfileMenuButton.innerText()).trim();
    const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
    const nameLine = lines.find(
      (line) => !/^user profile menu$/i.test(line) && line.length > 1 && !/^[A-Z]$/.test(line)
    );
    return nameLine || lines[lines.length - 1] || '';
  }

  async openProfileSettings() {
    await this.openProfileMenu();
    await expect(this.profileSettingsMenuItem).toBeVisible({ timeout: 10000 });
    await this.profileSettingsMenuItem.click();
    await this.waitForProfileSettingsForm();
    logger.info('Opened Profile Settings form');
  }

  async waitForProfileSettingsForm() {
    await expect(this.profileSettingsDialog).toBeVisible({ timeout: 15000 });
    await expect(this.fullNameInput).toBeVisible({ timeout: 10000 });
    await expect(this.emailInput).toBeVisible({ timeout: 10000 });
    await expect(this.userRoleInput).toBeVisible({ timeout: 10000 });
    await expect(this.userTypeInput).toBeVisible({ timeout: 10000 });
    await expect(this.profileSaveButton).toBeVisible({ timeout: 10000 });
  }

  async readProfileForm() {
    return {
      fullName: await this.fullNameInput.inputValue(),
      email: await this.emailInput.inputValue(),
      userRole: await this.userRoleInput.inputValue(),
      userType: await this.userTypeInput.inputValue()
    };
  }

  async verifyProfileForm({ fullName, email, userRole, userType }) {
    await expect(this.fullNameInput).toBeVisible();
    await expect(this.fullNameInput).toHaveValue(fullName);
    logger.info(`Verified Full Name: ${fullName}`);

    await expect(this.emailInput).toBeVisible();
    await expect(this.emailInput).toHaveValue(email);
    await expect(this.emailInput).toBeDisabled();
    logger.info(`Verified Email Address: ${email}`);

    await expect(this.userRoleInput).toBeVisible();
    expect(userRole.length).toBeGreaterThan(0);
    await expect(this.userRoleInput).toHaveValue(userRole);
    await expect(this.userRoleInput).toBeDisabled();
    logger.info(`Verified User Role: ${userRole}`);

    await expect(this.userTypeInput).toBeVisible();
    expect(userType.length).toBeGreaterThan(0);
    await expect(this.userTypeInput).toHaveValue(userType);
    await expect(this.userTypeInput).toBeDisabled();
    logger.info(`Verified User Type: ${userType}`);
  }

  async saveProfileChanges() {
    await expect(this.profileSaveButton).toBeEnabled({ timeout: 10000 });
    await this.profileSaveButton.click();
    logger.info('Clicked Save Changes on profile settings');
    await this.profileSettingsDialog
      .waitFor({ state: 'hidden', timeout: 15000 })
      .catch(() => {});
  }

  async openChangePassword() {
    const profileOpen = await this.profileSettingsDialog.isVisible().catch(() => false);
    if (profileOpen) {
      await this.page.keyboard.press('Escape').catch(() => {});
      await this.profileSettingsDialog.waitFor({ state: 'hidden', timeout: 5000 }).catch(() => {});
    }

    await this.openProfileMenu();
    await expect(this.changePasswordMenuItem).toBeVisible({ timeout: 10000 });
    await this.changePasswordMenuItem.click();
    await this.waitForChangePasswordForm();
    logger.info('Opened Change Password dialog');
  }

  async waitForChangePasswordForm() {
    await expect(this.changePasswordDialog).toBeVisible({ timeout: 15000 });
    await expect(this.changePasswordDialog.getByText(/user name:/i)).toBeVisible();
    await expect(this.currentPasswordInput).toBeVisible();
    await expect(this.newPasswordInput).toBeVisible();
    await expect(this.confirmPasswordInput).toBeVisible();
  }

  /** Builds a different password from the current one (for new + confirm fields). */
  static getDifferentPassword(currentPassword) {
    const current = String(currentPassword || '');
    if (current.endsWith('4')) return current.replace(/4$/, '5');
    if (current.endsWith('5')) return current.replace(/5$/, '4');
    return `${current}9`;
  }

  async fillAndVerifyPasswordChange({ currentPassword, newPassword }) {
    expect(currentPassword).not.toEqual(newPassword);

    await this.currentPasswordInput.fill(currentPassword);
    await this.newPasswordInput.fill(newPassword);
    await this.confirmPasswordInput.fill(newPassword);

    await expect(this.currentPasswordInput).toHaveValue(currentPassword);
    await expect(this.newPasswordInput).toHaveValue(newPassword);
    await expect(this.confirmPasswordInput).toHaveValue(newPassword);
    logger.info('Change password: current = existing, new/confirm = different password');
  }

  async savePasswordChanges() {
    await expect(this.passwordSaveButton).toBeEnabled({ timeout: 10000 });
    await this.passwordSaveButton.click();
    logger.info('Clicked Change on password form');
    await this.changePasswordDialog
      .waitFor({ state: 'hidden', timeout: 15000 })
      .catch(() => {});
  }

  async signOut() {
    for (const dialog of [this.changePasswordDialog, this.profileSettingsDialog]) {
      if (await dialog.isVisible().catch(() => false)) {
        await this.page.keyboard.press('Escape').catch(() => {});
        await dialog.waitFor({ state: 'hidden', timeout: 5000 }).catch(() => {});
      }
    }

    await expect(this.userProfileMenuButton).toBeVisible({ timeout: 15000 });
    await this.openProfileMenu();
    await expect(this.signOutMenuItem).toBeVisible({ timeout: 10000 });
    await this.signOutMenuItem.click();
    logger.info('Clicked Sign out');

    await Promise.race([
      this.page.waitForURL(/\/login/i, { timeout: 25000 }),
      expect(this.userProfileMenuButton).toBeHidden({ timeout: 25000 })
    ]);

    const onLogin = this.page.url().includes('/login')
      || await this.page.getByRole('textbox', { name: /^email$/i }).isVisible().catch(() => false);

    expect(onLogin).toBeTruthy();
    logger.info('Signed out — login page displayed');
  }
}

module.exports = ProfileSettingsPage;
