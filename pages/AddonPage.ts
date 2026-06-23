const PublishersWebsitePage = require('./PublishersWebsitePage');
const { expect } = require('@playwright/test');
const envConfig = require('../config/env.config');
const SELECTORS = require('../selectors/addon.selectors');
const logger = require('../utils/logger');

class AddonPage extends PublishersWebsitePage {
  constructor(page) {
    super(page);

    this.addonLink = page
      .getByRole('link', { name: SELECTORS.NAV.ADDON })
      .or(page.locator('a[href*="addon"]').filter({ hasText: /^[•\s]*addon$/i }))
      .first();

    this.addAddonBtn = page.getByRole('button', {
      name: SELECTORS.BUTTONS.ADD_ADDON
    });
  }

  getAddonFormDialog() {
    const titlePattern = SELECTORS.DIALOG.ADDON_FORM_TITLE;
    return this.page
      .getByRole('dialog')
      .filter({ hasText: titlePattern })
      .or(this.page.locator('[role="presentation"]').filter({ hasText: titlePattern }))
      .or(
        this.page
          .locator('div')
          .filter({ has: this.page.getByRole('heading', { name: titlePattern }) })
      )
      .last();
  }

  getAddonSearchInput() {
    return this.page
      .getByRole('textbox', { name: SELECTORS.GRID.SEARCH })
      .or(this.page.getByPlaceholder(SELECTORS.GRID.SEARCH))
      .first();
  }

  getAddonsTable() {
    return this.page
      .getByRole('table')
      .filter({
        has: this.page.getByRole('columnheader', {
          name: SELECTORS.GRID.LABEL_COLUMN
        })
      })
      .first();
  }

  getAddonRowByLabel(label) {
    const escaped = PublishersWebsitePage.escapeRegex(label);
    return this.getAddonsTable()
      .getByRole('cell')
      .filter({ hasText: new RegExp(escaped, 'i') })
      .first()
      .locator('xpath=ancestor::tr[1]');
  }

  getAddonActionCell(row) {
    return row.getByRole('cell').last();
  }

  getAddonEditButton(row) {
    return this.getAddonActionCell(row).getByRole('button', {
      name: SELECTORS.BUTTONS.EDIT_ADDON
    });
  }

  getAddonDeleteButton(row) {
    const actionCell = this.getAddonActionCell(row);
    return actionCell
      .getByRole('button', { name: SELECTORS.BUTTONS.DELETE_ADDON })
      .or(actionCell.getByRole('button').last());
  }

  getAddonField(dialog, labelPattern) {
    const F = SELECTORS.FIELDS;
    let placeholder = labelPattern;
    if (labelPattern.toString() === F.LABEL.toString()) {
      placeholder = F.LABEL_PLACEHOLDER;
    } else if (labelPattern.toString() === F.NAME.toString()) {
      placeholder = F.NAME_PLACEHOLDER;
    }

    return dialog
      .getByRole('textbox', { name: labelPattern })
      .or(dialog.getByPlaceholder(placeholder))
      .or(this.getFieldBlock(dialog, labelPattern).getByRole('textbox'))
      .or(this.getFieldBlock(dialog, labelPattern).locator('input:not([type="checkbox"])'))
      .first();
  }

  getAddonTypeButton(dialog) {
    return dialog
      .getByRole('button', { name: SELECTORS.BUTTONS.SELECT_TYPE })
      .or(this.getFieldBlock(dialog, SELECTORS.FIELDS.TYPE).getByRole('button'))
      .first();
  }

  async ensureAddonFormOpen() {
    const dialog = this.getAddonFormDialog();
    await expect(dialog).toBeVisible({ timeout: 15000 });
    await expect(this.getAddonField(dialog, SELECTORS.FIELDS.LABEL)).toBeVisible({
      timeout: 10000
    });
    await expect(this.getAddonTypeButton(dialog)).toBeVisible({ timeout: 10000 });
    return dialog;
  }

  async navigateToAddon() {
    await this.closeAddonFormIfOpen().catch(() => {});
    await this.dismissToasts();
    await expect(this.gplPublishersBtn).toBeVisible({ timeout: 15000 });

    if (await this.isOnAddonList()) {
      logger.info('Already on Addon list');
      return;
    }

    try {
      await this.openGplPublishersMenu();
      await this.addonLink.click();
      await this.page.waitForURL(/\/gpl\/.*addon/i, { timeout: 15000 });
    } catch (error) {
      logger.warn(`Sidebar navigation to Addon failed (${error.message}) — using direct URL`);
      let navigated = false;
      for (const path of SELECTORS.NAV.ADDON_PATHS) {
        try {
          await this.page.goto(`${envConfig.baseURL}${path}`, {
            waitUntil: 'domcontentloaded'
          });
          if (await this.addAddonBtn.isVisible({ timeout: 8000 }).catch(() => false)) {
            navigated = true;
            break;
          }
        } catch {
          /* try next path */
        }
      }
      if (!navigated) {
        throw new Error('Could not navigate to Addon list');
      }
    }

    await this.page.waitForLoadState('networkidle', { timeout: 20000 }).catch(() => {});
    await expect(this.addAddonBtn).toBeVisible({ timeout: 20000 });
    await expect(this.getAddonSearchInput()).toBeVisible({ timeout: 20000 });
    logger.info('Navigated to Addon list via Home → GPL Publishers sidebar');
  }

  async isOnAddonList() {
    const onPath = SELECTORS.NAV.ADDON_PATHS.some((path) => this.page.url().includes(path));
    return (
      onPath &&
      (await this.addAddonBtn.isVisible().catch(() => false)) &&
      !(await this.getAddonFormDialog().isVisible().catch(() => false))
    );
  }

  async verifyAddonListPage() {
    await expect(this.addAddonBtn).toBeVisible({ timeout: 15000 });
    await expect(this.getAddonSearchInput()).toBeVisible({ timeout: 15000 });
    await expect(this.getAddonsTable()).toBeVisible({ timeout: 15000 });
    logger.info('Verified Addon list page (Add Addon, search box, grid)');
  }

  async verifyAddonSearchBox() {
    const search = this.getAddonSearchInput();
    await expect(search).toBeVisible({ timeout: 15000 });
    await expect(search).toBeEditable({ timeout: 10000 });
    logger.info('Verified Addon search box is visible and editable');
  }

  async closeAddonFormIfOpen() {
    const dialog = this.getAddonFormDialog();
    if (!(await dialog.isVisible().catch(() => false))) {
      return;
    }

    const closeBtn = dialog
      .getByRole('button', { name: SELECTORS.BUTTONS.CLOSE })
      .or(dialog.getByRole('button', { name: SELECTORS.BUTTONS.CANCEL }))
      .first();

    if (await closeBtn.isVisible().catch(() => false)) {
      await closeBtn.click({ force: true }).catch(() => {});
    } else {
      await this.page.keyboard.press('Escape').catch(() => {});
    }

    await dialog.waitFor({ state: 'hidden', timeout: 10000 }).catch(() => {});
    await this.dismissToasts();
    logger.info('Addon form closed');
  }

  async clickPrimaryButton(button, label) {
    const strategies = [
      () => button.click({ timeout: 5000 }),
      () => button.click({ force: true, timeout: 5000 }),
      () =>
        button.evaluate((element) => {
          element.click();
        })
    ];

    for (const strategy of strategies) {
      try {
        await strategy();
        logger.info(`Clicked ${label} button`);
        return;
      } catch {
        /* try next strategy */
      }
    }

    throw new Error(`Unable to click ${label} button`);
  }

  async openAddAddonForm() {
    await this.closeAddonFormIfOpen().catch(() => {});
    await this.dismissToasts();
    await expect(this.addAddonBtn).toBeVisible({ timeout: 15000 });
    await this.addAddonBtn.scrollIntoViewIfNeeded();
    await this.clickPrimaryButton(this.addAddonBtn, 'Add Addon');

    const dialog = this.getAddonFormDialog();
    await expect
      .poll(
        async () => {
          if (!(await dialog.isVisible().catch(() => false))) {
            return false;
          }
          const labelVisible = await this.getAddonField(dialog, SELECTORS.FIELDS.LABEL)
            .isVisible()
            .catch(() => false);
          const typeVisible = await this.getAddonTypeButton(dialog)
            .isVisible()
            .catch(() => false);
          return labelVisible && typeVisible;
        },
        { timeout: 15000, message: 'Add Addon form should open with Label and Type fields' }
      )
      .toBe(true);
    logger.info('Add Addon form opened');
  }

  async fillLabelField(label) {
    const dialog = await this.ensureAddonFormOpen();
    const field = this.getAddonField(dialog, SELECTORS.FIELDS.LABEL);
    await expect(field).toBeEnabled({ timeout: 10000 });
    await field.scrollIntoViewIfNeeded();
    await field.click();
    await field.fill(String(label));
    await field.press('Tab').catch(() => {});
    logger.info(`Filled Label: ${label}`);
  }

  async readNameFieldValue() {
    const dialog = await this.ensureAddonFormOpen();
    const field = this.getAddonField(dialog, SELECTORS.FIELDS.NAME);
    return field.inputValue().catch(async () => ((await field.textContent()) || '').trim());
  }

  async verifyNameAutofilledFromLabel(label) {
    await expect
      .poll(
        async () => {
          const nameValue = ((await this.readNameFieldValue()) || '').trim();
          return nameValue.length > 0;
        },
        { timeout: 10000, message: 'Name should autofill after entering Label' }
      )
      .toBe(true);

    const nameValue = ((await this.readNameFieldValue()) || '').trim();
    logger.info(`Verified Name autofill — Label: ${label}, Name: ${nameValue}`);
    return nameValue;
  }

  async selectAddonType(type, { pickFirst = false } = {}) {
    const dialog = await this.ensureAddonFormOpen();
    const typeButton = this.getAddonTypeButton(dialog);
    await expect(typeButton).toBeVisible({ timeout: 10000 });

    const current = ((await typeButton.textContent()) || '').trim();
    if (!pickFirst && type && new RegExp(String(type), 'i').test(current)) {
      logger.info(`Type already selected: ${current}`);
      return current;
    }

    await typeButton.scrollIntoViewIfNeeded();
    await typeButton.click();

    const listbox = this.page.getByRole('listbox').last();
    await listbox.waitFor({ state: 'visible', timeout: 5000 }).catch(() => {});

    if (await listbox.isVisible().catch(() => false)) {
      const selected = await this.pickDropdownOption(pickFirst ? null : type, {
        pickFirst,
        scope: listbox
      });
      logger.info(`Selected Addon Type: ${selected}`);
      return selected;
    }

    const option = pickFirst
      ? this.page.getByRole('option').filter({ hasNotText: /^---$/ }).first()
      : this.page.getByRole('option', { name: new RegExp(String(type), 'i') }).first();

    await option.click({ force: true });
    const text = ((await option.textContent()) || '').trim();
    logger.info(`Selected Addon Type: ${text}`);
    return text;
  }

  async verifyAddonCreationFormFields() {
    const dialog = await this.ensureAddonFormOpen();
    await expect(this.getAddonField(dialog, SELECTORS.FIELDS.LABEL)).toBeVisible();
    await expect(this.getAddonField(dialog, SELECTORS.FIELDS.NAME)).toBeVisible();
    await expect(this.getAddonTypeButton(dialog)).toBeVisible();
    await expect(
      dialog.getByRole('button', { name: SELECTORS.BUTTONS.CREATE })
    ).toBeVisible();
    logger.info('Verified Addon creation form fields and Create button');
  }

  async verifyAddonEditFormFields() {
    const dialog = await this.ensureAddonFormOpen();
    await expect(this.getAddonField(dialog, SELECTORS.FIELDS.LABEL)).toBeEnabled();
    await expect(this.getAddonTypeButton(dialog)).toBeVisible();
    await expect(
      dialog.getByRole('button', { name: SELECTORS.BUTTONS.UPDATE })
    ).toBeVisible();
    logger.info('Verified Addon edit form fields and Update button');
  }

  async fillAddonForm(data) {
    await this.fillLabelField(data.label);
    const autofilledName = await this.verifyNameAutofilledFromLabel(data.label);
    const selectedType = await this.selectAddonType(data.type, {
      pickFirst: data.type === 'first'
    });
    return {
      ...data,
      name: autofilledName || data.name,
      type: selectedType || data.type
    };
  }

  getAddonToastLocator(pattern) {
    return this.toastRegion
      .locator(
        '[data-sonner-toast][data-type="success"], [class*="toast-success"], [class*="border-toast-success"], [data-sonner-toast][data-type="error"], [class*="toast-error"]'
      )
      .filter({ hasText: pattern })
      .or(this.toastRegion.getByRole('alert').filter({ hasText: pattern }))
      .first();
  }

  async clickFormButton(buttonPattern) {
    const dialog = await this.ensureAddonFormOpen();
    const button = dialog.getByRole('button', { name: buttonPattern }).first();
    await expect(button).toBeEnabled({ timeout: 15000 });
    await button.scrollIntoViewIfNeeded();

    try {
      await button.click({ timeout: 5000 });
    } catch {
      await button.click({ force: true, timeout: 5000 });
    }
  }

  async clickCreateAddon() {
    await this.clickFormButton(SELECTORS.BUTTONS.CREATE);
    logger.info('Clicked Create on Addon form');
  }

  async clickUpdateAddon() {
    await this.clickFormButton(SELECTORS.BUTTONS.UPDATE);
    logger.info('Clicked Update on Addon form');
  }

  async verifyAddonCreated(timeout = 20000) {
    const toast = this.getAddonToastLocator(SELECTORS.TOAST.CREATED);
    await expect(toast).toBeVisible({ timeout });
    const text = ((await toast.textContent()) || '').trim();
    logger.info(`Addon creation success toast: ${text}`);
    await this.getAddonFormDialog().waitFor({ state: 'hidden', timeout: 15000 }).catch(() => {});
    return text;
  }

  async verifyAddonUpdated(timeout = 20000) {
    const toast = this.getAddonToastLocator(SELECTORS.TOAST.UPDATED);
    await expect(toast).toBeVisible({ timeout });
    const text = ((await toast.textContent()) || '').trim();
    logger.info(`Addon update success toast: ${text}`);
    return text;
  }

  async verifyAddonDeleted(timeout = 20000) {
    const toast = this.getAddonToastLocator(SELECTORS.TOAST.DELETED);
    await expect(toast).toBeVisible({ timeout });
    const text = ((await toast.textContent()) || '').trim();
    logger.info(`Addon delete success toast: ${text}`);
    return text;
  }

  async waitForAddonGridReady() {
    await expect(this.getAddonsTable()).toBeVisible({ timeout: 15000 });
    await this.page
      .locator('.p-datatable-loading-overlay, [class*="loading-overlay"], [class*="skeleton"]')
      .first()
      .waitFor({ state: 'hidden', timeout: 20000 })
      .catch(() => {});
  }

  async getAddonRowCellValues(row) {
    const cells = row.getByRole('cell');
    return {
      label: ((await cells.nth(0).innerText().catch(() => '')) || '').trim(),
      name: ((await cells.nth(1).innerText().catch(() => '')) || '').trim(),
      type: ((await cells.nth(2).innerText().catch(() => '')) || '').trim()
    };
  }

  cellTextMatches(cellText, expectedValue) {
    return String(cellText || '')
      .trim()
      .toLowerCase()
      .includes(String(expectedValue || '').trim().toLowerCase());
  }

  async waitForAddonRowValues(row, { label, name, type } = {}) {
    await expect
      .poll(
        async () => {
          const values = await this.getAddonRowCellValues(row);
          const labelOk = label ? this.cellTextMatches(values.label, label) : true;
          const nameOk = name ? this.cellTextMatches(values.name, name) : true;
          const typeOk = type ? this.cellTextMatches(values.type, type) : true;
          return labelOk && nameOk && typeOk;
        },
        {
          timeout: 20000,
          message: 'Addon row cells should reflect expected Label/Name/Type values'
        }
      )
      .toBe(true);
  }

  async searchAddon(query, { waitForRow = true } = {}) {
    await this.waitForAddonGridReady();
    const search = this.getAddonSearchInput();
    await expect(search).toBeVisible({ timeout: 15000 });
    await search.click();
    await search.fill('');
    await search.fill(String(query));
    await search.press('Enter').catch(() => {});

    if (waitForRow) {
      await expect
        .poll(
          async () => {
            const row = this.getAddonRowByLabel(query);
            return row.isVisible().catch(() => false);
          },
          {
            timeout: 20000,
            message: `Addon row should appear for search: ${query}`
          }
        )
        .toBe(true);
    } else {
      await this.waitForAddonGridReady();
    }

    logger.info(`Searched Addon grid for: ${query}`);
  }

  async verifyAddonExistsInList(data) {
    await this.verifyAddonSearchBox();
    await this.waitForAddonGridReady();
    await this.searchAddon(data.label);

    const row = this.getAddonRowByLabel(data.label);
    await this.waitForAddonRowValues(row, {
      label: data.label,
      name: data.name,
      type: data.type
    });

    logger.info(`Verified addon exists in list — Label: ${data.label}`);
  }

  async verifyAddonNotInList(label) {
    await this.verifyAddonSearchBox();
    await this.searchAddon(label, { waitForRow: false });

    await expect
      .poll(
        async () => {
          const row = this.getAddonRowByLabel(label);
          return !(await row.isVisible().catch(() => false));
        },
        { timeout: 15000, message: `Addon ${label} should not appear in list` }
      )
      .toBe(true);

    logger.info(`Verified addon not in list — Label: ${label}`);
  }

  async clickAddonEditButton(row) {
    const editBtn = this.getAddonEditButton(row);
    await expect(editBtn).toBeVisible({ timeout: 10000 });
    await editBtn.scrollIntoViewIfNeeded();
    await this.clickActionButton(editBtn, 'Edit Addon');
  }

  async clickAddonDeleteButton(row) {
    const actionCell = this.getAddonActionCell(row);
    await expect(actionCell).toBeVisible({ timeout: 10000 });
    const deleteBtn = this.getAddonDeleteButton(row);
    await expect(deleteBtn).toBeVisible({ timeout: 10000 });
    await deleteBtn.scrollIntoViewIfNeeded();
    await this.clickActionButton(deleteBtn, 'Delete Addon');
  }

  async clickActionButton(button, label) {
    const strategies = [
      () => button.click({ timeout: 5000 }),
      () => button.click({ force: true, timeout: 5000 }),
      () =>
        button.evaluate((element) => {
          element.click();
        })
    ];

    for (const strategy of strategies) {
      try {
        await strategy();
        logger.info(`Clicked ${label} button in Action column`);
        return;
      } catch {
        /* try next strategy */
      }
    }

    throw new Error(`Unable to click ${label} button`);
  }

  getDeleteConfirmationDialog() {
    return this.page
      .getByRole('dialog')
      .filter({ hasText: SELECTORS.DIALOG.DELETE_CONFIRMATION })
      .last();
  }

  async confirmDeleteAddon() {
    const deleteDialog = this.getDeleteConfirmationDialog();
    await expect(deleteDialog).toBeVisible({ timeout: 10000 });

    const confirmBtn = deleteDialog
      .getByRole('button', { name: SELECTORS.BUTTONS.DELETE })
      .or(deleteDialog.getByRole('button', { name: SELECTORS.BUTTONS.DELETE_ADDON }))
      .first();

    await expect(confirmBtn).toBeVisible({ timeout: 10000 });
    await expect(confirmBtn).toBeEnabled({ timeout: 10000 });
    await confirmBtn.scrollIntoViewIfNeeded();

    try {
      await confirmBtn.click({ timeout: 5000 });
    } catch {
      await confirmBtn.click({ force: true, timeout: 5000 });
    }

    await deleteDialog.waitFor({ state: 'hidden', timeout: 15000 }).catch(() => {});
  }

  async openEditAddonForm(label) {
    await this.closeAddonFormIfOpen().catch(() => {});
    await this.dismissToasts();
    await this.searchAddon(label);

    const row = this.getAddonRowByLabel(label);
    await expect(row).toBeVisible({ timeout: 15000 });
    await this.clickAddonEditButton(row);

    await expect(this.getAddonFormDialog()).toBeVisible({ timeout: 15000 });
    await this.verifyAddonEditFormFields();
    logger.info(`Opened edit form for Addon Label: ${label}`);
  }

  async createAddon(data, { verifyFormFields = false } = {}) {
    await this.openAddAddonForm();
    if (verifyFormFields) {
      await this.verifyAddonCreationFormFields();
    }
    const filled = await this.fillAddonForm(data);
    await this.clickCreateAddon();
    await this.verifyAddonCreated();
    await this.closeAddonFormIfOpen().catch(() => {});
    await this.dismissToasts();
    await this.waitForAddonGridReady();
    logger.info(`Created addon — Label: ${filled.label}`);
    return filled;
  }

  async updateAddon(originalLabel, data) {
    await this.openEditAddonForm(originalLabel);
    await this.fillLabelField(data.label);
    const autofilledName = await this.verifyNameAutofilledFromLabel(data.label);
    await this.selectAddonType(data.type, { pickFirst: data.type === 'first' });
    await this.clickUpdateAddon();
    await this.verifyAddonUpdated();
    await this.closeAddonFormIfOpen().catch(() => {});
    await this.dismissToasts();
    await this.waitForAddonGridReady();
    logger.info(
      `Updated addon — Label: ${data.label}, Name: ${autofilledName}, Type: ${data.type}`
    );
    return {
      ...data,
      name: autofilledName || data.name
    };
  }

  async deleteAddon(label) {
    await this.closeAddonFormIfOpen().catch(() => {});
    await this.dismissToasts();
    await this.searchAddon(label);

    const row = this.getAddonRowByLabel(label);
    await expect(row).toBeVisible({ timeout: 15000 });
    await this.clickAddonDeleteButton(row);
    await this.confirmDeleteAddon();
    await this.verifyAddonDeleted();
    await this.waitForAddonGridReady();
    logger.info(`Deleted addon — Label: ${label}`);
  }

  async deleteAddonAndVerify(label) {
    await this.deleteAddon(label);
    await this.verifyAddonNotInList(label);
    logger.info(`Deleted and verified addon removal — Label: ${label}`);
  }
}

module.exports = AddonPage;
