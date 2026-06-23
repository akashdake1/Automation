const PublishersWebsitePage = require('./PublishersWebsitePage');
const { expect } = require('@playwright/test');
const envConfig = require('../config/env.config');
const SELECTORS = require('../selectors/categoryList.selectors');
const logger = require('../utils/logger');

class CategoryListPage extends PublishersWebsitePage {
  constructor(page) {
    super(page);

    this.categoryListLink = page
      .getByRole('link', { name: SELECTORS.NAV.CATEGORY_LIST })
      .or(page.locator('a[href*="category"]').filter({ hasText: /category\s*list/i }))
      .first();

    this.addCategoryBtn = page.getByRole('button', {
      name: SELECTORS.BUTTONS.ADD_CATEGORY
    });
  }

  getCategoryFormDialog() {
    const titlePattern = SELECTORS.DIALOG.CATEGORY_FORM_TITLE;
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

  getCategorySearchInput() {
    return this.page
      .getByRole('textbox', { name: SELECTORS.GRID.SEARCH })
      .or(this.page.getByPlaceholder(SELECTORS.GRID.SEARCH))
      .first();
  }

  getCategoriesTable() {
    return this.page
      .getByRole('table')
      .filter({
        has: this.page.getByRole('columnheader', {
          name: SELECTORS.GRID.CATEGORY_ID_COLUMN
        })
      })
      .first();
  }

  getCategoryDataRows() {
    return this.getCategoriesTable().locator('tbody tr');
  }

  getCategoryRowByCategoryId(categoryId) {
    const normalized = this.normalizeCategoryId(categoryId);
    const idPattern = new RegExp(`#?${PublishersWebsitePage.escapeRegex(normalized)}`);

    return this.getCategoriesTable()
      .getByRole('cell')
      .filter({ hasText: idPattern })
      .first()
      .locator('xpath=ancestor::tr[1]');
  }

  normalizeCategoryId(value) {
    return String(value || '')
      .trim()
      .replace(/[^0-9a-zA-Z_-]/g, '');
  }

  getCategoryRowByName(name) {
    const escaped = PublishersWebsitePage.escapeRegex(name);
    return this.getCategoriesTable()
      .getByRole('cell')
      .filter({ hasText: new RegExp(escaped, 'i') })
      .first()
      .locator('xpath=ancestor::tr[1]');
  }

  getCategoryActionCell(row) {
    return row.getByRole('cell').last();
  }

  getCategoryEditButton(row) {
    return this.getCategoryActionCell(row).getByRole('button', {
      name: SELECTORS.BUTTONS.EDIT_CATEGORY
    });
  }

  getCategoryDeleteButton(row) {
    const actionCell = this.getCategoryActionCell(row);
    return actionCell
      .getByRole('button', { name: SELECTORS.BUTTONS.DELETE_CATEGORY })
      .or(actionCell.getByRole('button').last());
  }

  async ensureCategoryFormOpen({ forEdit = false } = {}) {
    const dialog = this.getCategoryFormDialog();
    await expect(dialog).toBeVisible({ timeout: 15000 });

    const F = SELECTORS.FIELDS;
    await expect(this.getCategoryField(dialog, F.NAME)).toBeVisible({ timeout: 10000 });
    await expect(this.getCategoryField(dialog, F.SLUG)).toBeVisible({ timeout: 10000 });

    const categoryIdField = this.getCategoryField(dialog, F.CATEGORY_ID);
    await expect(categoryIdField).toBeVisible({ timeout: 10000 });

    return dialog;
  }

  async navigateToCategoryList() {
    await this.closeCategoryFormIfOpen().catch(() => {});
    await this.dismissToasts();
    await expect(this.gplPublishersBtn).toBeVisible({ timeout: 15000 });

    if (await this.isOnCategoryList()) {
      logger.info('Already on Category List');
      return;
    }

    try {
      await this.openGplPublishersMenu();
      await this.categoryListLink.click();
      await this.page.waitForURL(/\/gpl\/.*categor/i, { timeout: 15000 });
    } catch (error) {
      logger.warn(
        `Sidebar navigation to Category List failed (${error.message}) — using direct URL`
      );
      let navigated = false;
      for (const path of SELECTORS.NAV.CATEGORY_LIST_PATHS) {
        try {
          await this.page.goto(`${envConfig.baseURL}${path}`, {
            waitUntil: 'domcontentloaded'
          });
          if (await this.addCategoryBtn.isVisible({ timeout: 8000 }).catch(() => false)) {
            navigated = true;
            break;
          }
        } catch {
          /* try next path */
        }
      }
      if (!navigated) {
        throw new Error('Could not navigate to Category List');
      }
    }

    await this.page.waitForLoadState('networkidle', { timeout: 20000 }).catch(() => {});
    await expect(this.addCategoryBtn).toBeVisible({ timeout: 20000 });
    await expect(this.getCategorySearchInput()).toBeVisible({ timeout: 20000 });
    logger.info('Navigated to Category List via Home → GPL Publishers sidebar');
  }

  async isOnCategoryList() {
    const onPath = SELECTORS.NAV.CATEGORY_LIST_PATHS.some((path) =>
      this.page.url().includes(path)
    );
    return (
      onPath &&
      (await this.addCategoryBtn.isVisible().catch(() => false)) &&
      !(await this.getCategoryFormDialog().isVisible().catch(() => false))
    );
  }

  async verifyCategoryListPage() {
    await expect(this.addCategoryBtn).toBeVisible({ timeout: 15000 });
    await expect(this.getCategorySearchInput()).toBeVisible({ timeout: 15000 });
    await expect(this.getCategoriesTable()).toBeVisible({ timeout: 15000 });
    logger.info('Verified Category List page (Add Category, search box, grid)');
  }

  async verifyCategorySearchBox() {
    const search = this.getCategorySearchInput();
    await expect(search).toBeVisible({ timeout: 15000 });
    await expect(search).toBeEditable({ timeout: 10000 });
    logger.info('Verified Category List search box is visible and editable');
  }

  async closeCategoryFormIfOpen() {
    const dialog = this.getCategoryFormDialog();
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
    logger.info('Category form closed');
  }

  async openAddCategoryForm() {
    await this.closeCategoryFormIfOpen().catch(() => {});
    await this.dismissToasts();
    await expect(this.addCategoryBtn).toBeVisible({ timeout: 15000 });
    await this.addCategoryBtn.scrollIntoViewIfNeeded();
    await this.clickPrimaryButton(this.addCategoryBtn, 'Add Category');

    const dialog = this.getCategoryFormDialog();
    await expect
      .poll(
        async () => {
          if (!(await dialog.isVisible().catch(() => false))) {
            return false;
          }
          const F = SELECTORS.FIELDS;
          const idVisible = await this.getCategoryField(dialog, F.CATEGORY_ID)
            .isVisible()
            .catch(() => false);
          const nameVisible = await this.getCategoryField(dialog, F.NAME)
            .isVisible()
            .catch(() => false);
          return idVisible && nameVisible;
        },
        { timeout: 15000, message: 'Add Category form should open with category fields' }
      )
      .toBe(true);
    logger.info('Add Category form opened');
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

  getCategoryField(dialog, labelPattern) {
    const F = SELECTORS.FIELDS;
    let placeholder = labelPattern;
    if (labelPattern.toString() === F.CATEGORY_ID.toString()) {
      placeholder = F.CATEGORY_ID_PLACEHOLDER;
    } else if (labelPattern.toString() === F.NAME.toString()) {
      placeholder = F.NAME_PLACEHOLDER;
    } else if (labelPattern.toString() === F.SLUG.toString()) {
      placeholder = F.SLUG_PLACEHOLDER;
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

  async fillCategoryField(labelPattern, value, { forEdit = false } = {}) {
    const dialog = await this.ensureCategoryFormOpen({ forEdit });
    const field = this.getCategoryField(dialog, labelPattern);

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

  async verifyCategoryCreationFormFields() {
    const dialog = await this.ensureCategoryFormOpen({ forEdit: false });
    const F = SELECTORS.FIELDS;

    await expect(this.getCategoryField(dialog, F.CATEGORY_ID)).toBeVisible();
    await expect(this.getCategoryField(dialog, F.NAME)).toBeVisible();
    await expect(this.getCategoryField(dialog, F.SLUG)).toBeVisible();
    await expect(
      dialog.getByRole('button', { name: SELECTORS.BUTTONS.CREATE })
    ).toBeVisible();

    logger.info('Verified Category creation form fields and Create button');
  }

  async verifyCategoryEditFormFields() {
    const dialog = await this.ensureCategoryFormOpen({ forEdit: true });
    const F = SELECTORS.FIELDS;

    await expect(this.getCategoryField(dialog, F.CATEGORY_ID)).toBeVisible();
    await expect(this.getCategoryField(dialog, F.NAME)).toBeEnabled();
    await expect(this.getCategoryField(dialog, F.SLUG)).toBeEnabled();
    await expect(
      dialog.getByRole('button', { name: SELECTORS.BUTTONS.UPDATE })
    ).toBeVisible();

    logger.info('Verified Category edit form fields and Update button');
  }

  async fillCategoryForm(data) {
    const F = SELECTORS.FIELDS;
    await this.fillCategoryField(F.CATEGORY_ID, data.categoryId);
    await this.fillCategoryField(F.NAME, data.name);
    await this.fillCategoryField(F.SLUG, data.slug);
    logger.info('Filled Category form');
  }

  getCategoryToastLocator(pattern) {
    return this.toastRegion
      .locator(
        '[data-sonner-toast][data-type="success"], [class*="toast-success"], [class*="border-toast-success"], [data-sonner-toast][data-type="error"], [class*="toast-error"]'
      )
      .filter({ hasText: pattern })
      .or(this.toastRegion.getByRole('alert').filter({ hasText: pattern }))
      .first();
  }

  async clickFormButton(buttonPattern, { forEdit = false } = {}) {
    const dialog = await this.ensureCategoryFormOpen({ forEdit });
    const button = dialog.getByRole('button', { name: buttonPattern }).first();
    await expect(button).toBeEnabled({ timeout: 15000 });
    await button.scrollIntoViewIfNeeded();

    try {
      await button.click({ timeout: 5000 });
    } catch {
      await button.click({ force: true, timeout: 5000 });
    }
  }

  async clickCreateCategory() {
    await this.clickFormButton(SELECTORS.BUTTONS.CREATE);
    logger.info('Clicked Create on Category form');
  }

  async clickUpdateCategory() {
    await this.clickFormButton(SELECTORS.BUTTONS.UPDATE, { forEdit: true });
    logger.info('Clicked Update on Category form');
  }

  async verifyCategoryCreated(timeout = 20000) {
    const toast = this.getCategoryToastLocator(SELECTORS.TOAST.CREATED);
    await expect(toast).toBeVisible({ timeout });
    const text = ((await toast.textContent()) || '').trim();
    logger.info(`Category creation success toast: ${text}`);
    await this.getCategoryFormDialog().waitFor({ state: 'hidden', timeout: 15000 }).catch(() => {});
    return text;
  }

  async verifyCategoryUpdated(timeout = 20000) {
    const toast = this.getCategoryToastLocator(SELECTORS.TOAST.UPDATED);
    await expect(toast).toBeVisible({ timeout });
    const text = ((await toast.textContent()) || '').trim();
    logger.info(`Category update success toast: ${text}`);
    return text;
  }

  async verifyCategoryDeleted(timeout = 20000) {
    const toast = this.getCategoryToastLocator(SELECTORS.TOAST.DELETED);
    await expect(toast).toBeVisible({ timeout });
    const text = ((await toast.textContent()) || '').trim();
    logger.info(`Category delete success toast: ${text}`);
    return text;
  }

  async waitForCategoryGridReady() {
    await expect(this.getCategoriesTable()).toBeVisible({ timeout: 15000 });
    await this.page
      .locator('.p-datatable-loading-overlay, [class*="loading-overlay"], [class*="skeleton"]')
      .first()
      .waitFor({ state: 'hidden', timeout: 20000 })
      .catch(() => {});
  }

  async getCategoryRowCellValues(row) {
    const cells = row.getByRole('cell');
    return {
      categoryId: ((await cells.nth(0).innerText().catch(() => '')) || '').trim(),
      name: ((await cells.nth(1).innerText().catch(() => '')) || '').trim(),
      slug: ((await cells.nth(2).innerText().catch(() => '')) || '').trim()
    };
  }

  cellTextMatches(cellText, expectedValue) {
    const normalizedCell = String(cellText || '')
      .trim()
      .replace(/^#/, '')
      .toLowerCase();
    const normalizedExpected = String(expectedValue || '')
      .trim()
      .replace(/^#/, '')
      .toLowerCase();
    return normalizedCell.includes(normalizedExpected);
  }

  async waitForCategoryRowValues(row, { categoryId, name, slug } = {}) {
    await expect
      .poll(
        async () => {
          const values = await this.getCategoryRowCellValues(row);
          const idOk = categoryId ? this.cellTextMatches(values.categoryId, categoryId) : true;
          const nameOk = name ? this.cellTextMatches(values.name, name) : true;
          const slugOk = slug ? this.cellTextMatches(values.slug, slug) : true;
          return idOk && nameOk && slugOk;
        },
        {
          timeout: 20000,
          message: 'Category row cells should reflect expected Category Id/Name/Slug values'
        }
      )
      .toBe(true);
  }

  async searchCategory(query, { waitForRow = true } = {}) {
    await this.waitForCategoryGridReady();
    const search = this.getCategorySearchInput();
    await expect(search).toBeVisible({ timeout: 15000 });
    await expect(this.getCategoriesTable()).toBeVisible({ timeout: 15000 });
    await search.click();
    await search.fill('');
    await search.fill(String(query));
    await search.press('Enter').catch(() => {});

    if (waitForRow) {
      await expect
        .poll(
          async () => {
            const byId = await this.getCategoryRowByCategoryId(query)
              .isVisible()
              .catch(() => false);
            const byName = await this.getCategoryRowByName(query)
              .isVisible()
              .catch(() => false);
            return byId || byName;
          },
          {
            timeout: 20000,
            message: `Category row should appear for search: ${query}`
          }
        )
        .toBe(true);
    } else {
      await this.waitForCategoryGridReady();
    }

    logger.info(`Searched Category List grid for: ${query}`);
  }

  async verifyCategoryExistsInList(data) {
    await this.verifyCategorySearchBox();
    await this.waitForCategoryGridReady();
    await this.searchCategory(data.categoryId);

    const row = this.getCategoryRowByCategoryId(data.categoryId);
    await this.waitForCategoryRowValues(row, {
      categoryId: data.categoryId,
      name: data.name,
      slug: data.slug
    });

    logger.info(`Verified category exists in list — Id: ${data.categoryId}`);
  }

  async verifyCategoryNotInList(categoryId) {
    await this.verifyCategorySearchBox();
    await this.searchCategory(categoryId, { waitForRow: false });

    await expect
      .poll(
        async () => {
          const row = this.getCategoryRowByCategoryId(categoryId);
          return !(await row.isVisible().catch(() => false));
        },
        { timeout: 15000, message: `Category ${categoryId} should not appear in list` }
      )
      .toBe(true);

    logger.info(`Verified category not in list — Id: ${categoryId}`);
  }

  async clickCategoryEditButton(row) {
    const editBtn = this.getCategoryEditButton(row);
    await expect(editBtn).toBeVisible({ timeout: 10000 });
    await editBtn.scrollIntoViewIfNeeded();
    await this.clickActionButton(editBtn, 'Edit Category');
  }

  async clickCategoryDeleteButton(row) {
    const actionCell = this.getCategoryActionCell(row);
    await expect(actionCell).toBeVisible({ timeout: 10000 });

    const deleteBtn = this.getCategoryDeleteButton(row);
    await expect(deleteBtn).toBeVisible({ timeout: 10000 });
    await deleteBtn.scrollIntoViewIfNeeded();
    await this.clickActionButton(deleteBtn, 'Delete Category');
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

  async confirmDeleteCategory() {
    const deleteDialog = this.getDeleteConfirmationDialog();
    await expect(deleteDialog).toBeVisible({ timeout: 10000 });

    const confirmBtn = deleteDialog
      .getByRole('button', { name: SELECTORS.BUTTONS.DELETE })
      .or(deleteDialog.getByRole('button', { name: SELECTORS.BUTTONS.DELETE_CATEGORY }))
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

  async openEditCategoryForm(categoryId) {
    await this.closeCategoryFormIfOpen().catch(() => {});
    await this.dismissToasts();
    await this.searchCategory(categoryId);

    const row = this.getCategoryRowByCategoryId(categoryId);
    await expect(row).toBeVisible({ timeout: 15000 });
    await this.clickCategoryEditButton(row);

    await expect(this.getCategoryFormDialog()).toBeVisible({ timeout: 15000 });
    await this.verifyCategoryEditFormFields();
    logger.info(`Opened edit form for Category Id: ${categoryId}`);
  }

  async createCategory(data, { verifyFormFields = false } = {}) {
    await this.openAddCategoryForm();
    if (verifyFormFields) {
      await this.verifyCategoryCreationFormFields();
    }
    await this.fillCategoryForm(data);
    await this.clickCreateCategory();
    await this.verifyCategoryCreated();
    await this.closeCategoryFormIfOpen().catch(() => {});
    await this.dismissToasts();
    await this.waitForCategoryGridReady();
    logger.info(`Created category — Id: ${data.categoryId}`);
  }

  async updateCategory(categoryId, data) {
    await this.openEditCategoryForm(categoryId);
    await this.fillCategoryField(SELECTORS.FIELDS.NAME, data.name, { forEdit: true });
    await this.fillCategoryField(SELECTORS.FIELDS.SLUG, data.slug, { forEdit: true });
    await this.clickUpdateCategory();
    await this.verifyCategoryUpdated();
    await this.closeCategoryFormIfOpen().catch(() => {});
    await this.dismissToasts();
    await this.waitForCategoryGridReady();
    logger.info(
      `Updated category — Id: ${categoryId}, Name: ${data.name}, Slug: ${data.slug}`
    );
  }

  async deleteCategory(categoryId) {
    await this.closeCategoryFormIfOpen().catch(() => {});
    await this.dismissToasts();
    await this.searchCategory(categoryId);

    const row = this.getCategoryRowByCategoryId(categoryId);
    await expect(row).toBeVisible({ timeout: 15000 });
    await this.clickCategoryDeleteButton(row);
    await this.confirmDeleteCategory();
    await this.verifyCategoryDeleted();
    await this.waitForCategoryGridReady();
    logger.info(`Deleted category — Id: ${categoryId}`);
  }

  async deleteCategoryAndVerify(categoryId) {
    await this.deleteCategory(categoryId);
    await this.verifyCategoryNotInList(categoryId);
    logger.info(`Deleted and verified category removal — Id: ${categoryId}`);
  }
}

module.exports = CategoryListPage;
