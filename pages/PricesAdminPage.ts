const PublishersWebsitePage = require('./PublishersWebsitePage');
const { expect } = require('@playwright/test');
const envConfig = require('../config/env.config');
const SELECTORS = require('../selectors/pricesAdmin.selectors');
const logger = require('../utils/logger');

class PricesAdminPage extends PublishersWebsitePage {
  constructor(page) {
    super(page);

    this.pricesAdminLink = page
      .getByRole('link', { name: SELECTORS.NAV.PRICES_ADMIN })
      .or(page.locator('a[href*="price"]').filter({ hasText: /prices\s*\(admin\)/i }))
      .first();

    this.addPriceBtn = page.getByRole('button', {
      name: SELECTORS.BUTTONS.ADD_PRICE
    });
  }

  getPriceFormDialog() {
    const titlePattern = SELECTORS.DIALOG.PRICE_FORM_TITLE;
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

  getPriceSearchInput() {
    return this.page
      .getByRole('textbox', { name: SELECTORS.GRID.SEARCH })
      .or(this.page.getByPlaceholder(SELECTORS.GRID.SEARCH))
      .first();
  }

  getPricesTable() {
    return this.page
      .getByRole('table')
      .filter({
        has: this.page.getByRole('columnheader', {
          name: SELECTORS.GRID.ADMIN_PRICE_COLUMN
        })
      })
      .first();
  }

  getPriceDataRows() {
    return this.getPricesTable().getByRole('row', {
      name: SELECTORS.GRID.DATA_ROW_NAME
    });
  }

  normalizePriceValue(value) {
    return String(value || '')
      .trim()
      .replace(/[^0-9.-]/g, '');
  }

  getPriceRowByAdminPrice(adminPrice) {
    const normalized = this.normalizePriceValue(adminPrice);
    const pattern = new RegExp(
      `(^|[^0-9])${PublishersWebsitePage.escapeRegex(normalized)}([^0-9]|$)`
    );

    return this.getPriceDataRows()
      .filter({ hasText: pattern })
      .first();
  }

  getPriceActionCell(row) {
    return row.getByRole('cell').last();
  }

  getPriceEditButton(row) {
    return this.getPriceActionCell(row).getByRole('button', {
      name: SELECTORS.BUTTONS.EDIT_PRICE
    });
  }

  getPriceDeleteButton(row) {
    const actionCell = this.getPriceActionCell(row);
    return actionCell
      .getByRole('button', { name: SELECTORS.BUTTONS.DELETE_PRICE })
      .or(actionCell.getByRole('button').last());
  }

  async ensurePriceFormOpen({ forEdit = false } = {}) {
    const dialog = this.getPriceFormDialog();
    await expect(dialog).toBeVisible({ timeout: 15000 });

    const F = SELECTORS.FIELDS;
    await expect(this.getPriceField(dialog, F.BUYER_PRICE)).toBeVisible({
      timeout: 10000
    });
    await expect(this.getPriceField(dialog, F.RESELLER_PRICE)).toBeVisible({
      timeout: 10000
    });

    const adminField = this.getPriceField(dialog, F.ADMIN_PRICE);
    await expect(adminField).toBeVisible({ timeout: 10000 });

    if (forEdit) {
      await expect(adminField).toBeDisabled();
    }

    return dialog;
  }

  async navigateToPricesAdmin() {
    await this.closePriceFormIfOpen().catch(() => {});
    await this.dismissToasts();
    await expect(this.gplPublishersBtn).toBeVisible({ timeout: 15000 });

    if (await this.isOnPricesAdminList()) {
      logger.info('Already on Prices (Admin) list');
      return;
    }

    try {
      await this.openGplPublishersMenu();
      await this.pricesAdminLink.click();
      await this.page.waitForURL(/\/gpl\/.*price/i, { timeout: 15000 });
    } catch (error) {
      logger.warn(
        `Sidebar navigation to Prices (Admin) failed (${error.message}) — using direct URL`
      );
      let navigated = false;
      for (const path of SELECTORS.NAV.PRICES_ADMIN_PATHS) {
        try {
          await this.page.goto(`${envConfig.baseURL}${path}`, {
            waitUntil: 'domcontentloaded'
          });
          if (await this.addPriceBtn.isVisible({ timeout: 8000 }).catch(() => false)) {
            navigated = true;
            break;
          }
        } catch {
          /* try next path */
        }
      }
      if (!navigated) {
        throw new Error('Could not navigate to Prices (Admin) list');
      }
    }

    await this.page.waitForLoadState('networkidle', { timeout: 20000 }).catch(() => {});
    await expect(this.addPriceBtn).toBeVisible({ timeout: 20000 });
    await expect(this.getPriceSearchInput()).toBeVisible({ timeout: 20000 });
    logger.info('Navigated to Prices (Admin) list via Home → GPL Publishers sidebar');
  }

  async isOnPricesAdminList() {
    const onPath = SELECTORS.NAV.PRICES_ADMIN_PATHS.some((path) =>
      this.page.url().includes(path)
    );
    return (
      onPath &&
      (await this.addPriceBtn.isVisible().catch(() => false)) &&
      !(await this.getPriceFormDialog().isVisible().catch(() => false))
    );
  }

  async verifyPricesAdminListPage() {
    await expect(this.addPriceBtn).toBeVisible({ timeout: 15000 });
    await expect(this.getPriceSearchInput()).toBeVisible({ timeout: 15000 });
    await expect(this.getPricesTable()).toBeVisible({ timeout: 15000 });
    logger.info('Verified Prices (Admin) list page (Add Price, search box, grid)');
  }

  async verifyPriceSearchBox() {
    const search = this.getPriceSearchInput();
    await expect(search).toBeVisible({ timeout: 15000 });
    await expect(search).toBeEditable({ timeout: 10000 });
    logger.info('Verified Prices (Admin) search box is visible and editable');
  }

  async closePriceFormIfOpen() {
    const dialog = this.getPriceFormDialog();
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
    logger.info('Prices (Admin) form closed');
  }

  async openAddPriceForm() {
    await this.closePriceFormIfOpen().catch(() => {});
    await this.dismissToasts();
    await expect(this.addPriceBtn).toBeVisible({ timeout: 15000 });
    await this.addPriceBtn.scrollIntoViewIfNeeded();

    const clickStrategies = [
      () => this.addPriceBtn.click({ timeout: 5000 }),
      () => this.addPriceBtn.click({ force: true, timeout: 5000 }),
      () =>
        this.addPriceBtn.evaluate((element) => {
          element.click();
        })
    ];

    let clicked = false;
    for (const strategy of clickStrategies) {
      try {
        await strategy();
        clicked = true;
        break;
      } catch {
        /* try next strategy */
      }
    }

    if (!clicked) {
      throw new Error('Unable to click Add Price button');
    }

    const dialog = this.getPriceFormDialog();
    await expect
      .poll(
        async () => {
          if (!(await dialog.isVisible().catch(() => false))) {
            return false;
          }
          const F = SELECTORS.FIELDS;
          const adminVisible = await this.getPriceField(dialog, F.ADMIN_PRICE)
            .isVisible()
            .catch(() => false);
          const buyerVisible = await this.getPriceField(dialog, F.BUYER_PRICE)
            .isVisible()
            .catch(() => false);
          return adminVisible && buyerVisible;
        },
        { timeout: 15000, message: 'Add Price form should open with price fields' }
      )
      .toBe(true);
    logger.info('Add Price form opened');
  }

  getPriceField(dialog, labelPattern) {
    const F = SELECTORS.FIELDS;
    let placeholder = labelPattern;
    if (labelPattern.toString() === F.ADMIN_PRICE.toString()) {
      placeholder = F.ADMIN_PRICE_PLACEHOLDER;
    } else if (labelPattern.toString() === F.BUYER_PRICE.toString()) {
      placeholder = F.BUYER_PRICE_PLACEHOLDER;
    } else if (labelPattern.toString() === F.RESELLER_PRICE.toString()) {
      placeholder = F.RESELLER_PRICE_PLACEHOLDER;
    }

    return dialog
      .getByRole('textbox', { name: labelPattern })
      .or(dialog.getByRole('spinbutton', { name: labelPattern }))
      .or(dialog.getByPlaceholder(placeholder))
      .or(this.getFieldBlock(dialog, labelPattern).getByRole('textbox'))
      .or(this.getFieldBlock(dialog, labelPattern).getByRole('spinbutton'))
      .or(this.getFieldBlock(dialog, labelPattern).locator('input:not([type="checkbox"])'))
      .first();
  }

  async fillPriceField(labelPattern, value, { forEdit = false } = {}) {
    const dialog = await this.ensurePriceFormOpen({ forEdit });
    const field = this.getPriceField(dialog, labelPattern);

    if (await field.isDisabled().catch(() => false)) {
      logger.info(`Skipped disabled field (${labelPattern})`);
      return;
    }

    await expect(field).toBeEnabled({ timeout: 10000 });
    await field.scrollIntoViewIfNeeded();
    await field.click();
    await field.fill(String(value));
    await field.press('Tab').catch(() => {});
    logger.info(`Filled ${labelPattern}: ${value}`);
  }

  async verifyPriceCreationFormFields() {
    const dialog = await this.ensurePriceFormOpen({ forEdit: false });
    const F = SELECTORS.FIELDS;

    await expect(this.getPriceField(dialog, F.ADMIN_PRICE)).toBeVisible();
    await expect(this.getPriceField(dialog, F.BUYER_PRICE)).toBeVisible();
    await expect(this.getPriceField(dialog, F.RESELLER_PRICE)).toBeVisible();
    await expect(
      dialog.getByRole('button', { name: SELECTORS.BUTTONS.CREATE })
    ).toBeVisible();

    logger.info('Verified Prices (Admin) creation form fields and Create button');
  }

  async verifyPriceEditFormFields() {
    const dialog = await this.ensurePriceFormOpen({ forEdit: true });
    const F = SELECTORS.FIELDS;

    await expect(this.getPriceField(dialog, F.ADMIN_PRICE)).toBeDisabled();
    await expect(this.getPriceField(dialog, F.BUYER_PRICE)).toBeEnabled();
    await expect(this.getPriceField(dialog, F.RESELLER_PRICE)).toBeEnabled();
    await expect(
      dialog.getByRole('button', { name: SELECTORS.BUTTONS.UPDATE })
    ).toBeVisible();

    logger.info('Verified Prices (Admin) edit form fields and Update button');
  }

  async fillPriceForm(data) {
    const F = SELECTORS.FIELDS;
    await this.fillPriceField(F.ADMIN_PRICE, data.adminPrice);
    await this.fillPriceField(F.BUYER_PRICE, data.buyerPrice);
    await this.fillPriceField(F.RESELLER_PRICE, data.resellerPrice);
    logger.info('Filled Prices (Admin) form');
  }

  priceCellMatches(cellText, expectedValue) {
    const cellNumeric = Number(this.normalizePriceValue(cellText));
    const expectedNumeric = Number(this.normalizePriceValue(expectedValue));
    if (Number.isFinite(cellNumeric) && Number.isFinite(expectedNumeric)) {
      return Math.abs(cellNumeric - expectedNumeric) < 0.01;
    }
    return String(cellText || '').includes(String(expectedValue));
  }

  async readFirstExistingAdminPriceFromGrid() {
    const rows = this.getPriceDataRows();
    const count = await rows.count();
    if (count === 0) {
      return null;
    }

    const firstCell = rows.first().getByRole('cell').first();
    const cellText = ((await firstCell.innerText().catch(() => '')) || '').trim();
    const normalized = this.normalizePriceValue(cellText);
    return normalized || null;
  }

  getPriceToastLocator(pattern) {
    return this.toastRegion
      .locator(
        '[data-sonner-toast][data-type="success"], [class*="toast-success"], [class*="border-toast-success"], [data-sonner-toast][data-type="error"], [class*="toast-error"]'
      )
      .filter({ hasText: pattern })
      .or(this.toastRegion.getByRole('alert').filter({ hasText: pattern }))
      .first();
  }

  getFormValidationError(dialog) {
    return dialog
      .locator(
        '[class*="text-red"], [class*="text-danger"], [class*="error"], [class*="invalid"], [role="alert"]'
      )
      .filter({ hasText: /.+/ })
      .first();
  }

  async expectDuplicateAdminPriceRejected(existingAdminPrice) {
    await this.openAddPriceForm();
    await this.fillPriceField(SELECTORS.FIELDS.ADMIN_PRICE, existingAdminPrice);
    await this.fillPriceField(SELECTORS.FIELDS.BUYER_PRICE, '10');
    await this.fillPriceField(SELECTORS.FIELDS.RESELLER_PRICE, '10');

    const dialog = await this.ensurePriceFormOpen();
    const createBtn = dialog.getByRole('button', { name: SELECTORS.BUTTONS.CREATE });
    const createEnabled = await createBtn.isEnabled().catch(() => false);

    if (!createEnabled) {
      logger.info('Create disabled for duplicate Admin Price — validation blocked submit');
      await this.closePriceFormIfOpen().catch(() => {});
      return;
    }

    await createBtn.evaluate((element) => {
      element.click();
    });

    const duplicateToast = this.getPriceToastLocator(SELECTORS.TOAST.DUPLICATE);
    const errorVisible = await this.getFormValidationError(dialog)
      .isVisible({ timeout: 5000 })
      .catch(() => false);
    const duplicateToastVisible = await duplicateToast
      .isVisible({ timeout: 5000 })
      .catch(() => false);
    const successToastVisible = await this.getPriceToastLocator(SELECTORS.TOAST.CREATED)
      .isVisible({ timeout: 3000 })
      .catch(() => false);

    expect(
      errorVisible || duplicateToastVisible || !successToastVisible,
      'Duplicate Admin Price should be rejected'
    ).toBe(true);

    await this.closePriceFormIfOpen().catch(() => {});
    await this.dismissToasts();
    logger.info(`Verified duplicate Admin Price is rejected: ${existingAdminPrice}`);
  }

  async clickFormButton(buttonPattern, { forEdit = false } = {}) {
    const dialog = await this.ensurePriceFormOpen({ forEdit });
    const button = dialog.getByRole('button', { name: buttonPattern }).first();
    await expect(button).toBeEnabled({ timeout: 15000 });
    await button.scrollIntoViewIfNeeded();

    try {
      await button.click({ timeout: 5000 });
    } catch {
      await button.click({ force: true, timeout: 5000 });
    }
  }

  async clickCreatePrice() {
    await this.clickFormButton(SELECTORS.BUTTONS.CREATE);
    logger.info('Clicked Create on Prices (Admin) form');
  }

  async clickUpdatePrice() {
    await this.clickFormButton(SELECTORS.BUTTONS.UPDATE, { forEdit: true });
    logger.info('Clicked Update on Prices (Admin) form');
  }

  async verifyPriceCreated(timeout = 20000) {
    const toast = this.getPriceToastLocator(SELECTORS.TOAST.CREATED);
    await expect(toast).toBeVisible({ timeout });
    const text = ((await toast.textContent()) || '').trim();
    logger.info(`Price creation success toast: ${text}`);
    await this.getPriceFormDialog().waitFor({ state: 'hidden', timeout: 15000 }).catch(() => {});
    return text;
  }

  async verifyPriceUpdated(timeout = 20000) {
    const toast = this.getPriceToastLocator(SELECTORS.TOAST.UPDATED);
    await expect(toast).toBeVisible({ timeout });
    const text = ((await toast.textContent()) || '').trim();
    logger.info(`Price update success toast: ${text}`);
    return text;
  }

  async verifyPriceDeleted(timeout = 20000) {
    const toast = this.getPriceToastLocator(SELECTORS.TOAST.DELETED);
    await expect(toast).toBeVisible({ timeout });
    const text = ((await toast.textContent()) || '').trim();
    logger.info(`Price delete success toast: ${text}`);
    return text;
  }

  async waitForPriceGridReady() {
    await expect(this.getPricesTable()).toBeVisible({ timeout: 15000 });
    await this.page
      .locator('.p-datatable-loading-overlay, [class*="loading-overlay"], [class*="skeleton"]')
      .first()
      .waitFor({ state: 'hidden', timeout: 20000 })
      .catch(() => {});
  }

  async getPriceRowCellValues(row) {
    const cells = row.getByRole('cell');
    return {
      admin: ((await cells.nth(0).innerText().catch(() => '')) || '').trim(),
      buyer: ((await cells.nth(1).innerText().catch(() => '')) || '').trim(),
      reseller: ((await cells.nth(2).innerText().catch(() => '')) || '').trim()
    };
  }

  async waitForPriceRowValues(row, { buyerPrice, resellerPrice, adminPrice } = {}) {
    await expect
      .poll(
        async () => {
          const values = await this.getPriceRowCellValues(row);
          const adminOk = adminPrice
            ? this.priceCellMatches(values.admin, adminPrice)
            : true;
          const buyerOk = buyerPrice
            ? this.priceCellMatches(values.buyer, buyerPrice)
            : true;
          const resellerOk = resellerPrice
            ? this.priceCellMatches(values.reseller, resellerPrice)
            : true;
          return adminOk && buyerOk && resellerOk;
        },
        {
          timeout: 20000,
          message: 'Price row cells should reflect expected Admin/Buyer/Reseller values'
        }
      )
      .toBe(true);
  }

  async searchPrice(query, { waitForRow = true } = {}) {
    await this.waitForPriceGridReady();
    const search = this.getPriceSearchInput();
    await expect(search).toBeVisible({ timeout: 15000 });
    await expect(this.getPricesTable()).toBeVisible({ timeout: 15000 });
    await search.click();
    await search.fill('');
    await search.fill(String(query));
    await search.press('Enter').catch(() => {});

    if (waitForRow) {
      await expect
        .poll(
          async () => {
            const row = this.getPriceRowByAdminPrice(query);
            return row.isVisible().catch(() => false);
          },
          {
            timeout: 20000,
            message: `Price row should appear for search: ${query}`
          }
        )
        .toBe(true);
    } else {
      await this.waitForPriceGridReady();
    }

    logger.info(`Searched Prices (Admin) grid for: ${query}`);
  }

  async verifyPriceExistsInList(data) {
    await this.verifyPriceSearchBox();
    await this.searchPrice(data.adminPrice);

    const row = this.getPriceRowByAdminPrice(data.adminPrice);
    await expect(row).toBeVisible({ timeout: 15000 });
    await this.waitForPriceRowValues(row, {
      adminPrice: data.adminPrice,
      buyerPrice: data.buyerPrice,
      resellerPrice: data.resellerPrice
    });

    logger.info(`Verified price exists in list — Admin: ${data.adminPrice}`);
  }

  async verifyPriceNotInList(adminPrice) {
    await this.verifyPriceSearchBox();
    await this.searchPrice(adminPrice, { waitForRow: false });

    await expect
      .poll(
        async () => {
          const row = this.getPriceRowByAdminPrice(adminPrice);
          return !(await row.isVisible().catch(() => false));
        },
        { timeout: 15000, message: `Admin price ${adminPrice} should not appear in list` }
      )
      .toBe(true);

    logger.info(`Verified price not in list — Admin: ${adminPrice}`);
  }

  async clickPriceEditButton(row) {
    const editBtn = this.getPriceEditButton(row);
    await expect(editBtn).toBeVisible({ timeout: 10000 });
    await editBtn.scrollIntoViewIfNeeded();
    await this.clickActionButton(editBtn, 'Edit Price');
  }

  async clickPriceDeleteButton(row) {
    const actionCell = this.getPriceActionCell(row);
    await expect(actionCell).toBeVisible({ timeout: 10000 });

    const deleteBtn = this.getPriceDeleteButton(row);
    await expect(deleteBtn).toBeVisible({ timeout: 10000 });
    await deleteBtn.scrollIntoViewIfNeeded();
    await this.clickActionButton(deleteBtn, 'Delete Price');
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

  async confirmDeletePrice() {
    const deleteDialog = this.getDeleteConfirmationDialog();
    await expect(deleteDialog).toBeVisible({ timeout: 10000 });

    const confirmBtn = deleteDialog
      .getByRole('button', { name: SELECTORS.BUTTONS.DELETE })
      .or(deleteDialog.getByRole('button', { name: SELECTORS.BUTTONS.DELETE_PRICE }))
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

  async openEditPriceForm(adminPrice) {
    await this.closePriceFormIfOpen().catch(() => {});
    await this.dismissToasts();
    await this.searchPrice(adminPrice);

    const row = this.getPriceRowByAdminPrice(adminPrice);
    await expect(row).toBeVisible({ timeout: 15000 });
    await this.clickPriceEditButton(row);

    await expect(this.getPriceFormDialog()).toBeVisible({ timeout: 15000 });
    await this.verifyPriceEditFormFields();
    logger.info(`Opened edit form for Admin Price: ${adminPrice}`);
  }

  async createPrice(data, { verifyFormFields = false } = {}) {
    await this.openAddPriceForm();
    if (verifyFormFields) {
      await this.verifyPriceCreationFormFields();
    }
    await this.fillPriceForm(data);
    await this.clickCreatePrice();
    await this.verifyPriceCreated();
    await this.closePriceFormIfOpen().catch(() => {});
    await this.dismissToasts();
    logger.info(`Created price — Admin: ${data.adminPrice}`);
  }

  async updatePrice(adminPrice, data) {
    await this.openEditPriceForm(adminPrice);
    await this.fillPriceField(SELECTORS.FIELDS.BUYER_PRICE, data.buyerPrice, { forEdit: true });
    await this.fillPriceField(SELECTORS.FIELDS.RESELLER_PRICE, data.resellerPrice, {
      forEdit: true
    });
    await this.clickUpdatePrice();
    await this.verifyPriceUpdated();
    await this.closePriceFormIfOpen().catch(() => {});
    await this.dismissToasts();
    await this.waitForPriceGridReady();
    logger.info(
      `Updated price — Admin: ${adminPrice}, Buyer: ${data.buyerPrice}, Reseller: ${data.resellerPrice}`
    );
  }

  async deletePrice(adminPrice) {
    await this.closePriceFormIfOpen().catch(() => {});
    await this.dismissToasts();
    await this.searchPrice(adminPrice);

    const row = this.getPriceRowByAdminPrice(adminPrice);
    await expect(row).toBeVisible({ timeout: 15000 });
    await this.clickPriceDeleteButton(row);
    await this.confirmDeletePrice();
    await this.verifyPriceDeleted();
    await this.waitForPriceGridReady();
    logger.info(`Deleted price — Admin: ${adminPrice}`);
  }

  async deletePriceAndVerify(adminPrice) {
    await this.deletePrice(adminPrice);
    await this.verifyPriceNotInList(adminPrice);
    logger.info(`Deleted and verified price removal — Admin: ${adminPrice}`);
  }
}

module.exports = PricesAdminPage;
