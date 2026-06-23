const BasePage = require('./BasePage');
const { expect } = require('@playwright/test');
const envConfig = require('../config/env.config');
const DevTunnelHelper = require('../utils/devTunnelHelper');
const { CommonUtils } = require('../utils/commonUtils');
const logger = require('../utils/logger');

class RoleManagementPage extends BasePage {

    /** Sidebar label in Add Role dialog (UI uses shortened group names). */
    static MODULE_SIDEBAR_ALIASES = {
        'KPI Dashboard': 'KPI',
        'Lead Client Dashboard': 'Clients Lead',
        'Order Processing Dashboard': 'Order Processing',
        'Outreach Dashboard': 'Outreach'
    };

    static escapeRegex(value) {
        return CommonUtils.escapeRegex(value);
    }

    constructor(page) {
        super(page);

        this.rolesMenu =
            page.getByRole('link', { name: /roles/i });

        this.addRoleBtn =
            page.getByRole('button', { name: /add role/i });

        this.roleCodeInput =
            page.getByRole('textbox', { name: /role code/i });

        this.nameInput =
            page.getByRole('textbox', { name: /role name/i });

        this.roleFormDialog = page
            .getByRole('dialog')
            .filter({ has: this.nameInput });

        this.successToastLocator = page
            .getByRole('alert')
            .filter({ hasText: /role created|role updated|success message|successfully|permission updated|role deleted|saved successfully/i })
            .or(page.locator('[class*="toast-success"], [class*="border-toast-success"]'))
            .or(page.getByText(/role (created|updated|deleted) successfully/i))
            .first();
    }

    async navigateToRolesPage() {
        const rolesUrlPattern = /\/roles(\/?(\?.*)?)?$/;

        await DevTunnelHelper.handleConsentPageIfPresent(this.page, { timeout: 2000 });
        await this.page
            .getByRole('button', { name: /user profile menu/i })
            .waitFor({ state: 'visible', timeout: 30000 })
            .catch(() => {});

        const rolesLink = this.page.locator('a[href="/roles"]').or(this.rolesMenu).first();
        await expect(rolesLink).toBeVisible({ timeout: 20000 });

        const addRoleVisible = await this.addRoleBtn.isVisible().catch(() => false);

        if (!rolesUrlPattern.test(this.page.url()) || !addRoleVisible) {
            try {
                await rolesLink.scrollIntoViewIfNeeded();
                await rolesLink.click({ timeout: 10000 });
                await this.page.waitForURL(rolesUrlPattern, { timeout: 15000 });
            } catch {
                await this.page.goto(`${envConfig.baseURL}/roles`, {
                    waitUntil: 'domcontentloaded'
                });
                await this.page.waitForURL(rolesUrlPattern, { timeout: 15000 });
            }
        }

        await this.page.waitForLoadState('domcontentloaded').catch(() => {});
        await expect(this.addRoleBtn).toBeVisible({ timeout: 20000 });
    }

    async openAddRoleModal() {
        await this.dismissBlockingOverlays();
        try {
            await this.addRoleBtn.click({ timeout: 10000 });
        } catch {
            await this.addRoleBtn.click({ force: true, timeout: 10000 });
        }

        await expect(this.roleCodeInput).toBeVisible({
            timeout: 10000
        });

        await expect(this.nameInput).toBeVisible({
            timeout: 10000
        });
    }

    getSaveRoleButton() {
        return this.roleFormDialog.getByRole('button', {
            name: /add role|create role|save changes|^save$|update role|^update$/i
        }).last();
    }

    async dismissBlockingOverlays() {
        const dialogOpen = await this.roleFormDialog.isVisible().catch(() => false);

        if (!dialogOpen) {
            try {
                await this.page.waitForSelector('div[role="presentation"]', { state: 'hidden', timeout: 2000 });
            } catch {
                await this.page.evaluate(() => {
                    document.querySelectorAll('div[role="presentation"]').forEach((el) => {
                        try {
                            (el as HTMLElement).style.pointerEvents = 'none';
                        } catch (e) {
                            /* ignore */
                        }
                    });
                });
            }
            return;
        }

        await this.page.evaluate(() => {
            const dialog = document.querySelector('[role="dialog"]');
            if (!dialog) return;

            const candidates = document.querySelectorAll(
                '#__next [class*="sticky"], #__next header, #__next .tw\\:flex.tw\\:flex-1'
            );
            candidates.forEach((el) => {
                if (dialog.contains(el) || !(el instanceof HTMLElement)) return;
                const rect = el.getBoundingClientRect();
                if (rect.top < 150 && rect.height < 250) {
                    el.style.pointerEvents = 'none';
                }
            });
        });
    }

    async scrollDialogFooterIntoView() {
        const dialog = this.roleFormDialog;
        await dialog.evaluate((el) => {
            const scrollables = [];
            let node = el;
            while (node) {
                const { overflowY } = window.getComputedStyle(node);
                if (/(auto|scroll)/.test(overflowY)) scrollables.push(node);
                node = node.parentElement;
            }
            const target = scrollables[scrollables.length - 1] || el;
            target.scrollTop = target.scrollHeight;
        });
    }

    async saveRole() {
        await this.dismissBlockingOverlays();

        const saveButton = this.getSaveRoleButton();
        await expect(saveButton).toBeVisible({ timeout: 10000 });
        await this.scrollDialogFooterIntoView();
        await saveButton.scrollIntoViewIfNeeded();

        try {
            await saveButton.click({ timeout: 5000 });
        } catch {
            await saveButton.focus();
            await this.page.keyboard.press('Enter');
            const stillOpen = await this.roleFormDialog.isVisible().catch(() => false);
            if (stillOpen) {
                await saveButton.click({ force: true });
            }
        }

        await this.roleFormDialog.waitFor({ state: 'hidden', timeout: 20000 }).catch(() => {});
        await this.page.waitForLoadState('domcontentloaded').catch(() => {});
        await this.page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
    }

    getPermissionScope() {
        return this.roleFormDialog;
    }

    async selectRoleModule(moduleName) {
        const dialog = this.roleFormDialog;
        await expect(dialog).toBeVisible({ timeout: 10000 });

        const sidebarNames = [
            moduleName,
            RoleManagementPage.MODULE_SIDEBAR_ALIASES[moduleName]
        ].filter(Boolean);

        const moduleList = dialog.getByRole('list').first();

        for (const sidebarName of sidebarNames) {
            const pattern = new RegExp(
                `^${RoleManagementPage.escapeRegex(sidebarName)}$`,
                'i'
            );
            const listItem = dialog.getByRole('listitem', { name: pattern });

            if (await listItem.count() > 0) {
                await listItem.first().scrollIntoViewIfNeeded();
                await listItem.first().click({ timeout: 10000 });
                await this.page.waitForTimeout(400);

                if (sidebarName !== moduleName) {
                    const subModule = dialog.getByText(moduleName, { exact: true });
                    if (await subModule.count() > 0) {
                        await subModule.first().click({ timeout: 3000 }).catch(() => {});
                        await this.page.waitForTimeout(300);
                    }
                }
                return;
            }

            const textInList = moduleList.getByText(sidebarName, { exact: true });
            if (await textInList.count() > 0) {
                await textInList.first().scrollIntoViewIfNeeded();
                await textInList.first().click({ timeout: 10000 });
                await this.page.waitForTimeout(400);
                return;
            }
        }

        throw new Error(
            `Module "${moduleName}" not found in role permission sidebar (tried: ${sidebarNames.join(', ')})`
        );
    }

    async getPermissionCheckbox(moduleName, permissionType) {

        await this.selectRoleModule(moduleName);

        const scope = this.getPermissionScope();
        const permissionPattern = new RegExp(
            `^${RoleManagementPage.escapeRegex(permissionType)}$`,
            'i'
        );

        const candidates = [
            scope.getByRole('checkbox', { name: permissionPattern }),
            scope.locator(`label:has-text("${permissionType}") input[type="checkbox"]`),
            scope.locator(`input[type="checkbox"][aria-label*="${permissionType}" i]`),
            scope.locator(`input[type="checkbox"][title*="${permissionType}" i]`),
            scope.locator(`xpath=.//label[contains(normalize-space(.), "${permissionType}")]/preceding::input[@type="checkbox"][1]`),
            scope.locator(`xpath=.//label[contains(normalize-space(.), "${permissionType}")]/following::input[@type="checkbox"][1]`)
        ];

        for (const loc of candidates) {

            const count = await loc.count();

            if (count === 0) continue;

            const candidate = loc.first();

            // ensure the resolved element is actually an input[type=checkbox]
            const isCheckbox = await candidate.evaluate(el => {
                try {
                    return !!el && el.tagName && el.tagName.toLowerCase() === 'input' && el.type === 'checkbox';
                } catch (e) {
                    return false;
                }
            }).catch(() => false);

            if (isCheckbox) {
                await expect(candidate).toBeVisible({ timeout: 10000 });
                return candidate;
            }

            // if candidate is not input, try to find an input inside it (e.g., locator pointed to a label)
            const inner = candidate.locator('input[type="checkbox"]').first();
            if (await inner.count() > 0) {
                await expect(inner).toBeVisible({ timeout: 10000 });
                return inner;
            }
        }

        throw new Error(`Checkbox for permission \"${permissionType}\" in module \"${moduleName}\" not found`);
    }

    async isPermissionChecked(moduleName, permissionType) {
        const checkbox = await this.getPermissionCheckbox(
            moduleName,
            permissionType
        );

        return await checkbox.isChecked();
    }

    async selectPermission(moduleName, permissionType) {
        const checkbox = await this.getPermissionCheckbox(
            moduleName,
            permissionType
        );

        await checkbox.scrollIntoViewIfNeeded();
        if (!await checkbox.isChecked()) {
            // Prefer clicking the visible label associated with the checkbox
            try {
                const id = await checkbox.getAttribute('id');

                if (id) {
                    const labelByFor = this.getPermissionScope().locator(`label[for="${id}"]`).first();
                    if (await labelByFor.count() > 0) {
                        await labelByFor.click({ force: true, timeout: 10000 });
                        return;
                    }
                }

                // If checkbox is wrapped inside a label, click the ancestor label
                const ancestorLabel = checkbox.locator('xpath=ancestor::label[1]');
                if (await ancestorLabel.count() > 0) {
                    await ancestorLabel.click({ force: true, timeout: 10000 });
                    return;
                }

                // Fallback: use check with force to bypass overlaying elements
                await checkbox.check({ force: true });

            } catch (error) {
                // As a last resort attempt a forced check
                try {
                    await checkbox.check({ force: true });
                } catch (err) {
                    throw new Error(`Failed to select permission "${permissionType}" for module "${moduleName}": ${err.message}`);
                }
            }
        }
    }

    async deselectPermission(moduleName, permissionType) {
        const checkbox = await this.getPermissionCheckbox(
            moduleName,
            permissionType
        );

        await checkbox.scrollIntoViewIfNeeded();
        if (await checkbox.isChecked()) {
            // Prefer clicking the visible label associated with the checkbox to avoid pointer interception
            try {
                const id = await checkbox.getAttribute('id');

                if (id) {
                    const labelByFor = this.getPermissionScope().locator(`label[for="${id}"]`).first();
                    if (await labelByFor.count() > 0) {
                        await labelByFor.click({ force: true, timeout: 10000 });
                        return;
                    }
                }

                // If checkbox is wrapped inside a label, click the ancestor label
                const ancestorLabel = checkbox.locator('xpath=ancestor::label[1]');
                if (await ancestorLabel.count() > 0) {
                    await ancestorLabel.click({ force: true, timeout: 10000 });
                    return;
                }

                // Fallback: use uncheck with force to bypass overlaying elements
                await checkbox.uncheck({ force: true });

            } catch (error) {
                // As a last resort attempt a forced uncheck
                try {
                    await checkbox.uncheck({ force: true });
                } catch (err) {
                    throw new Error(`Failed to deselect permission "${permissionType}" for module "${moduleName}": ${err.message}`);
                }
            }
        }
    }

    async selectFirstNPermissions(moduleName, count) {
        const permissionOrder = [
            'Read',
            'Add',
            'Edit',
            'Delete',
            'Select All'
        ];

        for (let index = 0; index < count && index < permissionOrder.length; index++) {
            await this.selectPermission(
                moduleName,
                permissionOrder[index]
            );
        }
    }

    async selectAllPermissions(moduleName) {
        await this.selectPermission(moduleName, 'Select All');
    }

    getRoleByName(roleName) {
        return this.page
            .getByRole('row')
            .filter({
                has: this.page.getByRole('cell', {
                    name: roleName,
                    exact: true
                })
            })
            .first();
    }

    getRoleActionCell(row) {
        return row.getByRole('cell').last();
    }

    getRoleEditButton(row) {
        return this.getRoleActionCell(row)
            .getByRole('button', { name: /edit role/i })
            .or(this.getRoleActionCell(row).getByRole('button').first())
            .first();
    }

    getRoleDeleteButton(row) {
        return this.getRoleActionCell(row)
            .getByRole('button', { name: /delete role/i })
            .or(this.getRoleActionCell(row).getByRole('button').last())
            .first();
    }

    async clickRoleEditButton(row) {
        const editBtn = this.getRoleEditButton(row);
        await expect(editBtn).toBeVisible({ timeout: 10000 });
        await editBtn.scrollIntoViewIfNeeded();
        await editBtn.evaluate((element) => {
            element.click();
        });
        logger.info('Clicked pen (edit) button in Action column');
    }

    async clickRoleDeleteButton(row) {
        const deleteBtn = this.getRoleDeleteButton(row);
        await expect(deleteBtn).toBeVisible({ timeout: 10000 });
        await deleteBtn.scrollIntoViewIfNeeded();
        await deleteBtn.evaluate((element) => {
            element.click();
        });
        logger.info('Clicked delete button in Action column');
    }

    async verifyRolesListPage() {
        await expect(this.addRoleBtn).toBeVisible({ timeout: 15000 });
        logger.info('Verified Roles list page (Add Role button visible)');
    }

    async verifyRoleExistsInList(roleName) {
        const row = this.getRoleByName(roleName);
        await expect(row).toBeVisible({ timeout: 15000 });
        logger.info(`Verified role exists in list: ${roleName}`);
    }

    async verifyRoleNotInList(roleName) {
        await expect
            .poll(
                async () => !(await this.getRoleByName(roleName).isVisible().catch(() => false)),
                { timeout: 15000, message: `Role ${roleName} should not appear in list` }
            )
            .toBe(true);
        logger.info(`Verified role not in list: ${roleName}`);
    }

    async verifyRoleFormPrefilled({ name }) {
        await expect(this.nameInput).toHaveValue(name, { timeout: 10000 });
        logger.info(`Verified edit form shows existing data for: ${name}`);
    }

    async fillRoleForm(data) {
        await this.nameInput.fill(data.name);
        if (data.module && data.permissionCount) {
            await this.selectFirstNPermissions(data.module, data.permissionCount);
        }
        if (data.module && data.permission) {
            await this.selectPermission(data.module, data.permission);
        }
        logger.info(`Filled role form for: ${data.name}`);
    }

    async openEditRoleForm(roleName) {
        const row = this.getRoleByName(roleName);
        await expect(row).toBeVisible({ timeout: 15000 });
        await this.clickRoleEditButton(row);
        await expect(this.nameInput).toBeVisible({ timeout: 10000 });
        logger.info(`Opened edit form for role: ${roleName}`);
    }

    async createRole(data, { verifyFormFields = false } = {}) {
        await this.openAddRoleModal();
        if (verifyFormFields) {
            await expect(this.roleCodeInput).toBeVisible({ timeout: 10000 });
            await expect(this.nameInput).toBeVisible({ timeout: 10000 });
        }
        await this.fillRoleForm(data);
        await this.saveRole();
        await this.expectSuccessToast();
        await this.verifyRoleExistsInList(data.name);
        logger.info(`Created role: ${data.name}`);
        return data;
    }

    async updateRoleData(originalName, updateData) {
        await this.openEditRoleForm(originalName);
        await this.verifyRoleFormPrefilled({ name: originalName });
        await this.fillRoleForm(updateData);
        await this.saveRole();
        await this.expectSuccessToast();
        await this.verifyRoleExistsInList(updateData.name);
        logger.info(`Updated role: ${originalName} -> ${updateData.name}`);
        return updateData;
    }

    async deleteRoleAndVerify(roleName) {
        await this.deleteRole(roleName);
        await this.expectSuccessToast();
        await this.verifyRoleNotInList(roleName);
        logger.info(`Deleted and verified role removal: ${roleName}`);
    }

    async updateRole(roleName) {
        await this.openEditRoleForm(roleName);
    }

    async deleteRole(roleName) {
        const roleRow = this.getRoleByName(roleName);

        await expect(roleRow).toBeVisible({
            timeout: 10000
        });

        await this.clickRoleDeleteButton(roleRow);

        const deleteDialog = this.page
            .getByRole('dialog')
            .filter({
                has: this.page.getByRole('heading', {
                    name: /delete confirmation/i
                })
            });

        await expect(deleteDialog).toBeVisible({
            timeout: 10000
        });

        await deleteDialog.getByRole('button', {
            name: /^delete$/i
        }).click();

        await deleteDialog
            .waitFor({ state: 'hidden', timeout: 15000 })
            .catch(() => {});

        await this.page
            .waitForLoadState('networkidle', { timeout: 15000 })
            .catch(() => {});

        logger.info(`Deleted role: ${roleName}`);
    }

    successToast() {
        return this.successToastLocator;
    }

    async expectSuccessToast(timeout = 20000) {
        await expect(this.successToastLocator).toBeVisible({ timeout });
    }
}

module.exports = RoleManagementPage;
