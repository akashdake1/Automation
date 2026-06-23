const BasePage = require('./BasePage');
const { expect } = require('@playwright/test');
const envConfig = require('../config/env.config');
const DevTunnelHelper = require('../utils/devTunnelHelper');
const logger = require('../utils/logger');
const SELECTORS = require('../selectors/userManagement.selectors');

class UserManagementPage extends BasePage {
    constructor(page) {
        super(page);

        this.usersMenu = page.getByRole('link', { name: /^users$/i });
        this.addUserBtn = page.getByRole('button', { name: /add user/i });
        this.nameInput = page.locator('[placeholder="Name"]');
        this.emailInput = page.locator('[placeholder="Email"]');
        this.passwordInput = page.locator('input[type="password"]');
        this.toastRegion = page.locator('[data-toast-position]');

        this.successToastLocator = this.toastRegion
            .getByRole('alert')
            .filter({
                hasText: /user created|user updated|user deleted|de-?active|success message|successfully/i
            })
            .or(page.locator('[class*="toast-success"], [class*="border-toast-success"]'))
            .or(page.getByText(/user (created|updated|deleted) successfully|de-?activated successfully/i))
            .first();
    }

    getUserFormDialog() {
        return this.page
            .getByRole('dialog')
            .filter({ has: this.nameInput })
            .last();
    }

    async navigateToUsersPage() {
        const usersUrlPattern = /\/users(\/?(\?.*)?)?$/;

        await DevTunnelHelper.handleConsentPageIfPresent(this.page, { timeout: 2000 });
        await this.page
            .getByRole('button', { name: /user profile menu/i })
            .waitFor({ state: 'visible', timeout: 30000 })
            .catch(() => {});

        const usersLink = this.page.locator('a[href="/users"]').or(this.usersMenu).first();
        await expect(usersLink).toBeVisible({ timeout: 20000 });

        const addUserVisible = await this.addUserBtn.isVisible().catch(() => false);

        if (!usersUrlPattern.test(this.page.url()) || !addUserVisible) {
            try {
                await usersLink.scrollIntoViewIfNeeded();
                await usersLink.click({ timeout: 10000 });
                await this.page.waitForURL(usersUrlPattern, { timeout: 15000 });
            } catch {
                await this.page.goto(`${envConfig.baseURL}/users`, {
                    waitUntil: 'domcontentloaded'
                });
                await this.page.waitForURL(usersUrlPattern, { timeout: 15000 });
            }
        }

        await this.page.waitForLoadState('domcontentloaded').catch(() => {});
        await expect(this.addUserBtn).toBeVisible({ timeout: 20000 });
        logger.info('Navigated to Users list page');
    }

    async verifyUsersListPage() {
        await expect(this.addUserBtn).toBeVisible({ timeout: 15000 });
        logger.info('Verified Users list page (Add User button visible)');
    }

    getUsersTable() {
        return this.page
            .getByRole('table')
            .filter({
                has: this.page.getByRole('columnheader', {
                    name: SELECTORS.GRID.EMAIL_COLUMN
                })
            })
            .first();
    }

    getUsersListToolbar() {
        return this.addUserBtn.locator(
            'xpath=ancestor::*[.//button[contains(normalize-space(.), "Add User")]][1]'
        );
    }

    getUserSearchInput() {
        const toolbar = this.getUsersListToolbar();

        return toolbar
            .getByPlaceholder(SELECTORS.GRID.SEARCH_PLACEHOLDER)
            .or(toolbar.getByRole('textbox', { name: SELECTORS.GRID.SEARCH_ARIA }))
            .first();
    }

    async assertUsersListSearchTarget(search) {
        const placeholder = ((await search.getAttribute('placeholder').catch(() => '')) || '').trim();
        const ariaLabel = ((await search.getAttribute('aria-label').catch(() => '')) || '').trim();
        const elementId = ((await search.getAttribute('id').catch(() => '')) || '').trim();

        if (elementId === 'sidebar-menu-search') {
            throw new Error('Users search targeted sidebar search (#sidebar-menu-search) instead of list search');
        }

        const isListSearch =
            SELECTORS.GRID.SEARCH_PLACEHOLDER.test(placeholder) ||
            SELECTORS.GRID.SEARCH_ARIA.test(ariaLabel);

        if (!isListSearch) {
            throw new Error(
                `Users search targeted wrong input — placeholder="${placeholder}", aria-label="${ariaLabel}"`
            );
        }
    }

    async clearSidebarSearchIfNeeded() {
        const sidebar = this.page.getByRole('navigation', { name: /main sidebar/i });
        const sidebarSearch = sidebar
            .locator('#sidebar-menu-search')
            .or(sidebar.getByRole('textbox', { name: /^search$/i }))
            .first();

        if (!(await sidebarSearch.isVisible().catch(() => false))) {
            return;
        }

        const value = ((await sidebarSearch.inputValue().catch(() => '')) || '').trim();
        if (value) {
            await sidebarSearch.fill('');
            await this.page.waitForTimeout(300);
            logger.info('Cleared sidebar search input');
        }
    }

    async waitForUsersGridReady() {
        await expect(this.getUsersTable()).toBeVisible({ timeout: 15000 });
        await this.page
            .locator('.p-datatable-loading-overlay, [class*="loading-overlay"], [class*="skeleton"]')
            .first()
            .waitFor({ state: 'hidden', timeout: 20000 })
            .catch(() => {});
    }

    async verifyUserSearchBox() {
        await this.clearSidebarSearchIfNeeded();
        const search = this.getUserSearchInput();
        await expect(search).toBeVisible({ timeout: 10000 });
        await expect(search).toBeEditable({ timeout: 10000 });
        logger.info('Verified Users list search box (Search all data) is visible and editable');
    }

    async searchUser(query, { waitForRow = true } = {}) {
        await this.clearSidebarSearchIfNeeded();
        await this.waitForUsersGridReady();

        const search = this.getUserSearchInput();
        await expect(search).toBeVisible({ timeout: 10000 });
        await this.assertUsersListSearchTarget(search);
        await search.scrollIntoViewIfNeeded();
        await search.click();
        await search.fill('');
        await search.fill(query);
        await this.page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {});
        await this.page.waitForTimeout(600);

        const appliedValue = ((await search.inputValue().catch(() => '')) || '').trim();
        if (appliedValue !== query) {
            throw new Error(
                `Users list search did not apply query "${query}" — input value is "${appliedValue}"`
            );
        }

        if (waitForRow) {
            await expect(this.getUserRowByEmail(query)).toBeVisible({ timeout: 15000 });
        }

        logger.info(`Searched Users list search box for: ${query}`);
    }

    getUserRowByEmail(email) {
        return this.getUsersTable()
            .getByRole('row')
            .filter({
                has: this.page.getByRole('cell', {
                    name: email,
                    exact: false
                })
            })
            .first();
    }

    getUserRowByName(name) {
        return this.getUsersTable()
            .getByRole('row')
            .filter({
                has: this.page.getByRole('cell', {
                    name: name,
                    exact: true
                })
            })
            .first();
    }

    getUserActionCell(row) {
        return row.getByRole('cell').last();
    }

    getUserEditButton(row) {
        return this.getUserActionCell(row)
            .getByRole('button', { name: /edit user/i })
            .first();
    }

    getUserActiveSwitch(row) {
        return row.getByRole('switch').first();
    }

    async confirmDeactivateUserIfNeeded() {
        const confirmDialog = this.page
            .getByRole('dialog')
            .filter({
                has: this.page.getByRole('heading', {
                    name: SELECTORS.DIALOG.DEACTIVE_CONFIRMATION
                })
            })
            .last();

        if (!(await confirmDialog.isVisible({ timeout: 3000 }).catch(() => false))) {
            return;
        }

        const confirmBtn = confirmDialog
            .getByRole('button', { name: SELECTORS.BUTTONS.DEACTIVE })
            .first();

        await expect(confirmBtn).toBeVisible({ timeout: 10000 });
        await confirmBtn.click();
        await confirmDialog.waitFor({ state: 'hidden', timeout: 15000 }).catch(() => {});
        logger.info('Confirmed user deactivation dialog');
    }

    async deactivateUser(email) {
        await this.closeUserFormIfOpen().catch(() => {});
        await this.dismissToasts();
        await this.searchUser(email);

        const row = this.getUserRowByEmail(email);
        await expect(row).toBeVisible({ timeout: 15000 });

        const activeSwitch = this.getUserActiveSwitch(row);
        await expect(activeSwitch).toBeVisible({ timeout: 10000 });

        if (await activeSwitch.isChecked().catch(() => false)) {
            await activeSwitch.click();
            await this.confirmDeactivateUserIfNeeded();
            await this.page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {});
        }

        await expect(activeSwitch).not.toBeChecked({ timeout: 10000 });
        logger.info(`Deactivated user via Active switch: ${email}`);
    }

    async clickUserEditButton(row) {
        const editBtn = this.getUserEditButton(row);
        await expect(editBtn).toBeVisible({ timeout: 10000 });
        await editBtn.scrollIntoViewIfNeeded();
        await editBtn.evaluate((element) => {
            element.click();
        });
        logger.info('Clicked Edit User button in Action column');
    }

    async dismissToasts() {
        const toastItems = this.toastRegion.locator(
            '[data-sonner-toast], [class*="toast-success"], [class*="toast-error"]'
        );
        const count = await toastItems.count().catch(() => 0);

        for (let index = 0; index < count; index += 1) {
            const toast = toastItems.nth(index);
            if (!(await toast.isVisible().catch(() => false))) {
                continue;
            }

            const closeBtn = toast.locator('button, [aria-label="Close"]').first();
            if (await closeBtn.isVisible().catch(() => false)) {
                await closeBtn.click({ force: true, timeout: 2000 }).catch(() => {});
            }
        }

        await this.page.keyboard.press('Escape').catch(() => {});
        await this.page.waitForTimeout(200);
    }

    async closeUserFormIfOpen() {
        const dialog = this.getUserFormDialog();
        if (!(await dialog.isVisible().catch(() => false))) {
            return;
        }

        const closeBtn = dialog
            .getByRole('button', { name: /close|cancel/i })
            .or(dialog.locator('button').filter({ has: this.page.locator('svg') }).first())
            .first();

        if (await closeBtn.isVisible().catch(() => false)) {
            await closeBtn.click({ force: true, timeout: 3000 }).catch(() => {});
        } else {
            await this.page.keyboard.press('Escape').catch(() => {});
        }

        await dialog.waitFor({ state: 'hidden', timeout: 10000 }).catch(() => {});
    }

    async openAddUserModal() {
        await this.closeUserFormIfOpen().catch(() => {});
        await this.addUserBtn.click();
        await expect(this.nameInput).toBeVisible({ timeout: 10000 });
        logger.info('Add User form opened');
    }

    async verifyUserCreationFormFields() {
        const dialog = this.getUserFormDialog();
        await expect(dialog).toBeVisible({ timeout: 10000 });
        await expect(this.nameInput).toBeVisible({ timeout: 10000 });
        await expect(this.emailInput).toBeVisible({ timeout: 10000 });
        await expect(this.passwordInput).toBeVisible({ timeout: 10000 });
        await expect(
            dialog.getByRole('button', { name: /add user/i })
        ).toBeVisible({ timeout: 10000 });
        logger.info('Verified User creation form fields and Add User button');
    }

    getUserFormSubmitButton(dialog, { forEdit = false } = {}) {
        if (forEdit) {
            return dialog
                .getByRole('button', { name: /update user|save changes|^update$/i })
                .first();
        }

        return dialog
            .getByRole('button', { name: /add user|create user|^add$/i })
            .first();
    }

    async fillUserForm(user) {
        const dialog = this.getUserFormDialog();
        await expect(dialog).toBeVisible({ timeout: 10000 });

        if (user.name !== undefined) {
            await this.nameInput.fill(user.name);
        }

        if (user.type) {
            await this.selectDropdown('Type', user.type);
        }

        if (user.role) {
            await this.selectDropdown('Role', user.role);
        }

        if (user.email !== undefined && (await this.emailInput.isEditable().catch(() => false))) {
            await this.emailInput.fill(user.email);
        }

        if (user.password) {
            await this.passwordInput.fill(user.password);
        }

        logger.info(`Filled User form for: ${user.email || user.name}`);
    }

    async clickCreateUser() {
        const dialog = this.getUserFormDialog();
        const submitBtn = this.getUserFormSubmitButton(dialog);
        await expect(submitBtn).toBeEnabled({ timeout: 15000 });
        await submitBtn.scrollIntoViewIfNeeded();
        await submitBtn.click({ timeout: 10000 });
        logger.info('Clicked Add User on User form');
    }

    async clickUpdateUser() {
        const dialog = this.getUserFormDialog();
        const submitBtn = this.getUserFormSubmitButton(dialog, { forEdit: true });
        await expect(submitBtn).toBeEnabled({ timeout: 15000 });
        await submitBtn.scrollIntoViewIfNeeded();
        await submitBtn.click({ timeout: 10000 });
        logger.info('Clicked Update on User form');
    }

    async expectSuccessToast(timeout = 20000) {
        await expect(this.successToastLocator).toBeVisible({ timeout });
    }

    async verifyUserCreated(timeout = 20000) {
        await this.expectSuccessToast(timeout);
        await this.getUserFormDialog().waitFor({ state: 'hidden', timeout: 15000 }).catch(() => {});
        logger.info('Verified user creation success');
    }

    async verifyUserUpdated(timeout = 20000) {
        await this.expectSuccessToast(timeout);
        await this.getUserFormDialog().waitFor({ state: 'hidden', timeout: 15000 }).catch(() => {});
        logger.info('Verified user update success');
    }

    async verifyUserDeleted(timeout = 20000) {
        await this.expectSuccessToast(timeout);
        logger.info('Verified user deletion success');
    }

    async verifyUserExistsInList(user) {
        await this.verifyUserSearchBox();
        if (user.email) {
            await this.searchUser(user.email);
            await expect(this.getUserRowByEmail(user.email)).toBeVisible({ timeout: 15000 });
        } else {
            await this.searchUser(user.name);
            await expect(this.getUserRowByName(user.name)).toBeVisible({ timeout: 15000 });
        }
        logger.info(`Verified user exists in list: ${user.email || user.name}`);
    }

    async verifyUserNotInList(email) {
        await this.verifyUserSearchBox();
        await this.searchUser(email, { waitForRow: false });

        const row = this.getUserRowByEmail(email);
        const rowVisible = await row.isVisible().catch(() => false);

        if (!rowVisible) {
            logger.info(`Verified user not in list after search: ${email}`);
            return;
        }

        const activeSwitch = this.getUserActiveSwitch(row);
        await expect(activeSwitch).not.toBeChecked({ timeout: 10000 });
        logger.info(`Verified user is inactive in list after search: ${email}`);
    }

    async verifyUserFormPrefilled(user) {
        if (user.name !== undefined) {
            await expect(this.nameInput).toHaveValue(user.name, { timeout: 10000 });
        }
        if (user.email !== undefined) {
            await expect(this.emailInput).toHaveValue(user.email, { timeout: 10000 });
        }
        logger.info(`Verified edit form shows existing data for: ${user.email || user.name}`);
    }

    async openEditUserForm(email) {
        await this.closeUserFormIfOpen().catch(() => {});
        await this.dismissToasts();
        await this.searchUser(email);

        const row = this.getUserRowByEmail(email);
        await expect(row).toBeVisible({ timeout: 15000 });
        await this.clickUserEditButton(row);

        await expect(this.nameInput).toBeVisible({ timeout: 10000 });
        await expect(
            this.getUserFormSubmitButton(this.getUserFormDialog(), { forEdit: true })
        ).toBeVisible({ timeout: 10000 });

        logger.info(`Opened edit form for user: ${email}`);
    }

    async createUser(user, { verifyFormFields = false } = {}) {
        if (verifyFormFields) {
            await this.openAddUserModal();
            await this.verifyUserCreationFormFields();
        } else {
            await this.openAddUserModal();
        }

        await this.fillUserForm(user);
        await this.clickCreateUser();
        await this.verifyUserCreated();
        await this.closeUserFormIfOpen().catch(() => {});
        await this.dismissToasts();
        await this.verifyUserExistsInList(user);
        logger.info(`Created user: ${user.email}`);
        return user;
    }

    async updateUserData(originalEmail, updateData) {
        await this.openEditUserForm(originalEmail);
        await this.verifyUserFormPrefilled({
            name: updateData.originalName,
            email: originalEmail
        });
        await this.fillUserForm(updateData);
        await this.clickUpdateUser();
        await this.verifyUserUpdated();
        await this.closeUserFormIfOpen().catch(() => {});
        await this.dismissToasts();
        await this.verifyUserExistsInList(updateData);
        logger.info(`Updated user: ${originalEmail} -> ${updateData.email || updateData.name}`);
        return updateData;
    }

    async deleteUser(email) {
        await this.deactivateUser(email);
        await this.verifyUserDeleted().catch(() => {});
        logger.info(`Deleted (deactivated) user: ${email}`);
    }

    async deleteUserAndVerify(email) {
        await this.deleteUser(email);
        await this.verifyUserNotInList(email);
        logger.info(`Deleted and verified user removal: ${email}`);
    }

    async selectDropdown(label, value) {
        const labelLocator = this.page.locator(`label:has-text("${label}")`);
        await expect(labelLocator).toBeVisible({ timeout: 10000 });

        const container = labelLocator.locator(
            'xpath=ancestor::*[self::div or self::form][1]'
        );

        const dropdownTrigger = container
            .locator(
                '[role="combobox"], button.dropdown-toggle, .dropdown-toggle, .form-select, .select__control, .ng-select-container, button'
            )
            .first();

        await expect(dropdownTrigger).toBeVisible({ timeout: 5000 });
        await dropdownTrigger.scrollIntoViewIfNeeded();
        await dropdownTrigger.click({ force: true });
        await this.page.waitForTimeout(1000);

        const normalizedValue = value.trim().toLowerCase();
        let selected = false;

        const optionLocators = [
            this.page.getByRole('option', { name: new RegExp(`^${value}$`, 'i') }),
            this.page.locator(`.dropdown-item:text-is("${value}")`),
            this.page.locator(`.select__option:text-is("${value}")`),
            this.page.locator(`.ng-option:text-is("${value}")`),
            this.page.locator(`li:text-is("${value}")`),
            this.page.locator(`text="${value}"`)
        ];

        for (const locator of optionLocators) {
            if ((await locator.count()) === 0) {
                continue;
            }

            try {
                await locator.first().waitFor({ state: 'visible', timeout: 3000 });
                await locator.first().click({ force: true });
                selected = true;
                break;
            } catch {
                /* try next locator */
            }
        }

        if (!selected) {
            const allOptions = await this.page
                .locator('[role="option"], .dropdown-item, .select__option, .ng-option, li')
                .allTextContents();
            const matchingOption = allOptions.find((option) =>
                option.trim().toLowerCase().includes(normalizedValue)
            );

            if (matchingOption) {
                await this.page.getByText(matchingOption, { exact: false }).first().click({
                    force: true
                });
                selected = true;
            }
        }

        if (!selected) {
            throw new Error(`Option "${value}" not found for "${label}"`);
        }

        await this.page.waitForTimeout(500);
        logger.info(`Selected dropdown "${label}": ${value}`);
    }

    successToast() {
        return this.successToastLocator;
    }

    userRowByEmail(email) {
        return this.getUserRowByEmail(email);
    }
}

module.exports = UserManagementPage;
