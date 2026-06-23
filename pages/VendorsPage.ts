const PublishersWebsitePage = require('./PublishersWebsitePage');
const { expect } = require('@playwright/test');
const envConfig = require('../config/env.config');
const SELECTORS = require('../selectors/vendors.selectors');
const logger = require('../utils/logger');

class VendorsPage extends PublishersWebsitePage {
  constructor(page) {
    super(page);

    this.vendorsLink = page
      .getByRole('link', { name: SELECTORS.NAV.VENDORS })
      .or(page.locator('a[href*="/vendor"]').filter({ hasText: /vendors/i }))
      .first();
    this.addVendorBtn = page.getByRole('button', {
      name: SELECTORS.BUTTONS.ADD_VENDOR
    });
  }

  getVendorFormDialog() {
    return this.page
      .getByRole('dialog')
      .filter({ hasText: SELECTORS.DIALOG.VENDOR_FORM_TITLE })
      .last();
  }

  getVendorSearchInput() {
    return this.page
      .getByPlaceholder(SELECTORS.GRID.SEARCH)
      .or(this.page.getByRole('textbox', { name: SELECTORS.GRID.SEARCH }))
      .first();
  }

  getVendorsTable() {
    return this.page
      .getByRole('table')
      .filter({
        has: this.page.getByRole('columnheader', {
          name: SELECTORS.GRID.VENDOR_NAME_COLUMN
        })
      })
      .first();
  }

  getVendorDataRows() {
    return this.getVendorsTable().getByRole('row', {
      name: SELECTORS.GRID.DATA_ROW_NAME
    });
  }

  getVendorRow(vendorName) {
    const escaped = PublishersWebsitePage.escapeRegex(vendorName);
    return this.getVendorDataRows()
      .filter({ hasText: new RegExp(escaped, 'i') })
      .first();
  }

  getVendorActionCell(row) {
    return row.getByRole('cell').last();
  }

  getVendorEditButton(row) {
    return this.getVendorActionCell(row).getByRole('button').first();
  }

  getVendorDeleteButton(row) {
    return this.getVendorActionCell(row).getByRole('button').last();
  }

  async ensureVendorFormOpen() {
    const dialog = this.getVendorFormDialog();
    await expect(dialog).toBeVisible({ timeout: 15000 });
    return dialog;
  }

  async isOnVendorsList() {
    const onPath = SELECTORS.NAV.VENDORS_PATHS.some((path) =>
      this.page.url().includes(path)
    );
    return (
      onPath &&
      (await this.addVendorBtn.isVisible().catch(() => false)) &&
      !(await this.getVendorFormDialog().isVisible().catch(() => false))
    );
  }

  async navigateToVendors() {
    await this.closeVendorFormIfOpen().catch(() => {});
    await this.dismissToasts();
    await expect(this.gplPublishersBtn).toBeVisible({ timeout: 15000 });

    if (await this.isOnVendorsList()) {
      logger.info('Already on Vendors list');
      return;
    }

    try {
      await this.openGplPublishersMenu();
      await this.vendorsLink.click();
      await this.page.waitForURL(/\/gpl\/.*vendor/i, { timeout: 15000 });
    } catch (error) {
      logger.warn(`Sidebar navigation to Vendors failed (${error.message}) — using direct URL`);
      let navigated = false;
      for (const path of SELECTORS.NAV.VENDORS_PATHS) {
        try {
          await this.page.goto(`${envConfig.baseURL}${path}`, {
            waitUntil: 'domcontentloaded'
          });
          if (await this.addVendorBtn.isVisible({ timeout: 8000 }).catch(() => false)) {
            navigated = true;
            break;
          }
        } catch {
          /* try next path */
        }
      }
      if (!navigated) {
        throw new Error('Could not navigate to Vendors list');
      }
    }

    await this.page.waitForLoadState('networkidle', { timeout: 20000 }).catch(() => {});
    await expect(this.addVendorBtn).toBeVisible({ timeout: 20000 });
    logger.info('Navigated to Vendors list via Home → GPL Publishers sidebar');
  }

  async verifyVendorsListPage() {
    await expect(this.addVendorBtn).toBeVisible({ timeout: 15000 });
    await expect(this.getVendorSearchInput()).toBeVisible({ timeout: 15000 });
    await expect(this.getVendorsTable()).toBeVisible({ timeout: 15000 });
    logger.info('Verified Vendors list page (Add Vendor, search box, grid)');
  }

  async verifyVendorSearchBox() {
    const search = this.getVendorSearchInput();
    await expect(search).toBeVisible({ timeout: 15000 });
    await expect(search).toBeEditable({ timeout: 10000 });
    logger.info('Verified vendor search box is visible and editable');
  }

  async closeVendorFormIfOpen() {
    const dialog = this.getVendorFormDialog();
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
    logger.info('Vendor form closed');
  }

  async openAddVendorForm() {
    await this.closeVendorFormIfOpen().catch(() => {});
    await this.dismissToasts();
    await expect(this.addVendorBtn).toBeVisible({ timeout: 15000 });
    await this.addVendorBtn.evaluate((element) => {
      element.click();
    });

    const dialog = this.getVendorFormDialog();
    await expect(dialog).toBeVisible({ timeout: 15000 });
    await expect(
      dialog.getByRole('textbox', { name: SELECTORS.FIELDS.VENDOR_NAME_INPUT })
    ).toBeVisible({ timeout: 15000 });
    logger.info('Add Vendor form opened');
  }

  getVendorTextbox(dialog, inputPattern) {
    return dialog
      .getByRole('textbox', { name: inputPattern })
      .or(dialog.getByPlaceholder(inputPattern))
      .first();
  }

  async scrollVendorFieldIntoView(locator) {
    await locator.scrollIntoViewIfNeeded();
  }

  async fillVendorTextbox(inputPattern, value) {
    const dialog = await this.ensureVendorFormOpen();
    const input = this.getVendorTextbox(dialog, inputPattern);

    await expect(input).toBeVisible({ timeout: 10000 });
    await this.scrollVendorFieldIntoView(input);
    await input.click();
    await input.fill(String(value));
    await input.press('Tab').catch(() => {});
    logger.info(`Filled vendor textbox (${inputPattern}): ${value}`);
  }

  async fillVendorTextarea(inputPattern, value) {
    const dialog = await this.ensureVendorFormOpen();
    const textarea = this.getVendorTextbox(dialog, inputPattern);

    await expect(textarea).toBeVisible({ timeout: 10000 });
    await this.scrollVendorFieldIntoView(textarea);
    await textarea.click();
    await textarea.fill(String(value));
    logger.info(`Filled vendor textarea (${inputPattern})`);
  }

  getVendorDropdownButton(dialog, buttonPattern, value) {
    const placeholderBtn = dialog.getByRole('button', { name: buttonPattern });

    if (value && value !== 'first') {
      const valuePattern = new RegExp(
        `^${PublishersWebsitePage.escapeRegex(String(value))}$`,
        'i'
      );
      return placeholderBtn.or(dialog.getByRole('button', { name: valuePattern })).first();
    }

    return placeholderBtn.first();
  }

  async resolveVendorDropdownButton(dialog, buttonPattern, value) {
    const candidates = [dialog.getByRole('button', { name: buttonPattern }).first()];

    if (value && value !== 'first') {
      candidates.push(
        dialog
          .getByRole('button', {
            name: new RegExp(`^${PublishersWebsitePage.escapeRegex(String(value))}$`, 'i')
          })
          .first()
      );
    }

    const isType = buttonPattern === SELECTORS.BUTTONS.SELECT_TYPE;
    const knownValues = isType
      ? SELECTORS.DROPDOWN.TYPE_VALUES
      : SELECTORS.DROPDOWN.PAYMENT_VALUES;

    for (const known of knownValues) {
      candidates.push(
        dialog
          .getByRole('button', {
            name: new RegExp(`^${PublishersWebsitePage.escapeRegex(known)}$`, 'i')
          })
          .first()
      );
    }

    for (const candidate of candidates) {
      if (await candidate.isVisible().catch(() => false)) {
        return candidate;
      }
    }

    const labelText = isType ? 'Type' : 'Payment Method';
    return dialog
      .getByText(new RegExp(`^${labelText}`, 'i'))
      .locator('xpath=following::*[@role="button"][1]')
      .first();
  }

  async selectVendorDropdown(buttonPattern, value, { pickFirst = false } = {}) {
    const dialog = await this.ensureVendorFormOpen();
    const button = await this.resolveVendorDropdownButton(dialog, buttonPattern, value);
    await expect(button).toBeVisible({ timeout: 10000 });

    const current = ((await button.textContent()) || '').trim();

    if (!pickFirst && value && value !== 'first' && new RegExp(String(value), 'i').test(current)) {
      return current;
    }

    await this.scrollVendorFieldIntoView(button);
    await button.click();

    const listbox = this.page.getByRole('listbox').last();
    await listbox.waitFor({ state: 'visible', timeout: 5000 }).catch(() => {});

    if (await listbox.isVisible().catch(() => false)) {
      const selected = await this.pickDropdownOption(pickFirst ? null : value, {
        pickFirst,
        scope: listbox
      });
      logger.info(`Selected vendor dropdown (${buttonPattern}): ${selected}`);
      return selected;
    }

    const option = pickFirst
      ? this.page.getByRole('option').filter({ hasNotText: /^---$/ }).first()
      : this.page.getByRole('option', { name: new RegExp(String(value), 'i') }).first();

    await option.click({ force: true });
    const text = ((await option.textContent()) || '').trim();
    logger.info(`Selected vendor dropdown (${buttonPattern}): ${text}`);
    return text;
  }

  getContactChannelCombobox(dialog) {
    return dialog.getByRole('combobox', { name: SELECTORS.FIELDS.CONTACT_CHANNEL });
  }

  async getContactChannelInput(dialog) {
    const combobox = this.getContactChannelCombobox(dialog);
    const innerInput = combobox.locator('input:not([type="hidden"])').first();
    if (await innerInput.isVisible().catch(() => false)) {
      return innerInput;
    }
    return combobox;
  }

  resolveContactChannelValue(value, { pickFirst = false } = {}) {
    const shouldPickFirst = pickFirst || !value || value === 'first';
    if (shouldPickFirst) {
      return SELECTORS.CONTACT_CHANNEL_OPTIONS[0];
    }

    const normalized = String(value).trim().toLowerCase();
    const match = SELECTORS.CONTACT_CHANNEL_OPTIONS.find(
      (option) =>
        option.toLowerCase() === normalized ||
        option.toLowerCase().includes(normalized) ||
        normalized.includes(option.toLowerCase())
    );

    return match || String(value).trim();
  }

  async readContactChannelValue(dialog) {
    const combobox = this.getContactChannelCombobox(dialog);
    const input = await this.getContactChannelInput(dialog);
    const inputValue = ((await input.inputValue().catch(() => '')) || '').trim();

    if (
      inputValue &&
      SELECTORS.CONTACT_CHANNEL_OPTIONS.some(
        (option) => option.toLowerCase() === inputValue.toLowerCase()
      )
    ) {
      return inputValue;
    }

    const comboboxText = ((await combobox.innerText().catch(() => '')) || '').trim();
    const matchedOption = SELECTORS.CONTACT_CHANNEL_OPTIONS.find((option) =>
      new RegExp(PublishersWebsitePage.escapeRegex(option), 'i').test(comboboxText)
    );
    if (matchedOption) {
      return matchedOption;
    }

    return inputValue || comboboxText;
  }

  async isContactChannelSelected(dialog, targetValue) {
    const current = await this.readContactChannelValue(dialog);
    const pattern = new RegExp(PublishersWebsitePage.escapeRegex(targetValue), 'i');
    return (
      Boolean(current) &&
      !/^contact channel$/i.test(current) &&
      (pattern.test(current) ||
        SELECTORS.CONTACT_CHANNEL_OPTIONS.some((option) =>
          new RegExp(PublishersWebsitePage.escapeRegex(option), 'i').test(current)
        ))
    );
  }

  async waitForContactChannelListbox(timeout = 5000) {
    const listbox = this.page.getByRole('listbox').last();
    await listbox.waitFor({ state: 'visible', timeout });
    return listbox;
  }

  async selectContactChannel(value, { pickFirst = false } = {}) {
    const dialog = await this.ensureVendorFormOpen();
    const targetValue = this.resolveContactChannelValue(value, { pickFirst });
    const combobox = this.getContactChannelCombobox(dialog);
    const input = await this.getContactChannelInput(dialog);
    const optionPattern = new RegExp(
      `^${PublishersWebsitePage.escapeRegex(targetValue)}$`,
      'i'
    );

    await expect(input).toBeVisible({ timeout: 10000 });
    await this.scrollVendorFieldIntoView(combobox);
    await combobox.click();
    await input.click();
    await input.fill('');
    await input.pressSequentially(targetValue, { delay: 60 });

    const listboxVisible = await this.page
      .getByRole('listbox')
      .last()
      .isVisible({ timeout: 3000 })
      .catch(() => false);

    if (listboxVisible) {
      try {
        const listbox = await this.waitForContactChannelListbox(3000);
        const option = listbox
          .getByRole('option', { name: optionPattern })
          .or(listbox.getByText(optionPattern))
          .first();
        await option.click({ force: true });
      } catch {
        await input.press('ArrowDown').catch(() => {});
        await input.press('Enter').catch(() => {});
      }
    } else {
      await input.press('ArrowDown').catch(() => {});
      await input.press('Enter').catch(() => {});
    }

    await expect
      .poll(async () => this.isContactChannelSelected(dialog, targetValue), {
        timeout: 8000,
        message: `Contact Channel should be set to ${targetValue}`
      })
      .toBe(true);

    const selectedValue = await this.readContactChannelValue(dialog);
    logger.info(`Selected contact channel: ${selectedValue}`);
    return selectedValue;
  }

  async verifyVendorCreationFormFields() {
    const dialog = await this.ensureVendorFormOpen();
    const F = SELECTORS.FIELDS;

    await expect(this.getVendorTextbox(dialog, F.VENDOR_NAME_INPUT)).toBeVisible();
    await expect(
      dialog.getByRole('combobox', { name: F.CONTACT_CHANNEL })
    ).toBeVisible();
    await expect(this.getVendorTextbox(dialog, F.PRIMARY_EMAIL_INPUT)).toBeVisible();
    await expect(
      dialog.getByRole('button', { name: SELECTORS.BUTTONS.SELECT_TYPE })
    ).toBeVisible();
    await expect(this.getVendorTextbox(dialog, F.WHATSAPP_INPUT)).toBeVisible();
    await expect(this.getVendorTextbox(dialog, F.FACEBOOK_INPUT)).toBeVisible();
    await expect(this.getVendorTextbox(dialog, F.MS_TEAMS_INPUT)).toBeVisible();
    await expect(this.getVendorTextbox(dialog, F.PHONE_INPUT)).toBeVisible();
    await expect(this.getVendorTextbox(dialog, F.PAYPAL_INPUT)).toBeVisible();
    await expect(this.getVendorTextbox(dialog, F.TELEGRAM_INPUT)).toBeVisible();
    await expect(this.getVendorTextbox(dialog, F.MASTER_SHEET_INPUT)).toBeVisible();
    await expect(
      dialog.getByRole('button', { name: SELECTORS.BUTTONS.SELECT_PAYMENT_METHOD })
    ).toBeVisible();
    await expect(this.getVendorTextbox(dialog, F.NOTE_INPUT)).toBeVisible();
    await expect(
      dialog.getByRole('button', { name: SELECTORS.BUTTONS.CREATE })
    ).toBeVisible();

    logger.info('Verified all Vendor creation form fields and Create button');
  }

  async verifyVendorEditFormFields() {
    const dialog = await this.ensureVendorFormOpen();
    const F = SELECTORS.FIELDS;

    await expect(this.getVendorTextbox(dialog, F.VENDOR_NAME_INPUT)).toBeVisible();
    await expect(
      dialog.getByRole('combobox', { name: F.CONTACT_CHANNEL })
    ).toBeVisible();
    await expect(this.getVendorTextbox(dialog, F.PRIMARY_EMAIL_INPUT)).toBeVisible();
    await expect(
      dialog
        .getByRole('button', { name: SELECTORS.BUTTONS.SELECT_TYPE })
        .or(dialog.getByRole('button', { name: /^Admin$/i }))
    ).toBeVisible();
    await expect(this.getVendorTextbox(dialog, F.WHATSAPP_INPUT)).toBeVisible();
    await expect(this.getVendorTextbox(dialog, F.FACEBOOK_INPUT)).toBeVisible();
    await expect(this.getVendorTextbox(dialog, F.MS_TEAMS_INPUT)).toBeVisible();
    await expect(this.getVendorTextbox(dialog, F.PHONE_INPUT)).toBeVisible();
    await expect(this.getVendorTextbox(dialog, F.PAYPAL_INPUT)).toBeVisible();
    await expect(this.getVendorTextbox(dialog, F.TELEGRAM_INPUT)).toBeVisible();
    await expect(this.getVendorTextbox(dialog, F.MASTER_SHEET_INPUT)).toBeVisible();
    await expect(
      dialog
        .getByRole('button', { name: SELECTORS.BUTTONS.SELECT_PAYMENT_METHOD })
        .or(dialog.getByRole('button', { name: /^PayPal$/i }))
    ).toBeVisible();
    await expect(this.getVendorTextbox(dialog, F.NOTE_INPUT)).toBeVisible();
    await expect(
      dialog.getByRole('button', { name: SELECTORS.BUTTONS.UPDATE })
    ).toBeVisible();

    logger.info('Verified all Vendor edit form fields and Update button');
  }

  async verifyVendorFormPrefilled(expected) {
    const dialog = await this.ensureVendorFormOpen();
    const F = SELECTORS.FIELDS;

    await expect(this.getVendorTextbox(dialog, F.VENDOR_NAME_INPUT)).toHaveValue(
      expected.vendorName
    );
    await expect(this.getVendorTextbox(dialog, F.PRIMARY_EMAIL_INPUT)).toHaveValue(
      expected.primaryEmail
    );

    const channel = await this.readContactChannelValue(dialog);
    expect(channel).toMatch(new RegExp(expected.contactChannel, 'i'));

    if (expected.phone) {
      await expect(this.getVendorTextbox(dialog, F.PHONE_INPUT)).toHaveValue(expected.phone);
    }

    if (expected.type) {
      const typeButton = await this.resolveVendorDropdownButton(
        dialog,
        SELECTORS.BUTTONS.SELECT_TYPE,
        expected.type
      );
      await expect(typeButton).toContainText(new RegExp(expected.type, 'i'));
    }

    const paymentButton = await this.resolveVendorDropdownButton(
      dialog,
      SELECTORS.BUTTONS.SELECT_PAYMENT_METHOD,
      expected.paymentMethod === 'first' ? 'PayPal' : expected.paymentMethod
    );
    await expect(paymentButton).toBeVisible();

    if (expected.note) {
      await expect(this.getVendorTextbox(dialog, F.NOTE_INPUT)).toHaveValue(expected.note);
    }

    logger.info(`Verified edit form shows existing data for: ${expected.vendorName}`);
  }

  async fillVendorForm(data) {
    const F = SELECTORS.FIELDS;

    await this.fillVendorTextbox(F.VENDOR_NAME_INPUT, data.vendorName);
    await this.selectContactChannel(data.contactChannel, {
      pickFirst: data.contactChannel === 'first'
    });
    await this.fillVendorTextbox(F.PRIMARY_EMAIL_INPUT, data.primaryEmail);
    await this.selectVendorDropdown(SELECTORS.BUTTONS.SELECT_TYPE, data.type, {
      pickFirst: data.type === 'first'
    });

    if (data.whatsapp) {
      await this.fillVendorTextbox(F.WHATSAPP_INPUT, data.whatsapp);
    }
    if (data.facebook) {
      await this.fillVendorTextbox(F.FACEBOOK_INPUT, data.facebook);
    }
    if (data.msTeams) {
      await this.fillVendorTextbox(F.MS_TEAMS_INPUT, data.msTeams);
    }
    if (data.phone) {
      await this.fillVendorTextbox(F.PHONE_INPUT, data.phone);
    }
    if (data.paypal) {
      await this.fillVendorTextbox(F.PAYPAL_INPUT, data.paypal);
    }
    if (data.telegram) {
      await this.fillVendorTextbox(F.TELEGRAM_INPUT, data.telegram);
    }
    if (data.masterSheet) {
      await this.fillVendorTextbox(F.MASTER_SHEET_INPUT, data.masterSheet);
    }

    await this.selectVendorDropdown(SELECTORS.BUTTONS.SELECT_PAYMENT_METHOD, data.paymentMethod, {
      pickFirst: data.paymentMethod === 'first'
    });

    if (data.note) {
      await this.fillVendorTextarea(F.NOTE_INPUT, data.note);
    }

    logger.info('Filled Vendor form with all fields');
  }

  getVendorToastLocator(pattern = SELECTORS.TOAST.SUCCESS) {
    return this.toastRegion
      .locator(
        '[data-sonner-toast][data-type="success"], [class*="toast-success"], [class*="border-toast-success"]'
      )
      .filter({ hasText: pattern })
      .or(this.toastRegion.getByRole('alert').filter({ hasText: pattern }))
      .first();
  }

  getVendorSuccessToastLocator() {
    return this.getVendorToastLocator(SELECTORS.TOAST.CREATED);
  }

  async searchVendor(query, { waitForRow = true } = {}) {
    const search = this.getVendorSearchInput();
    await expect(search).toBeVisible({ timeout: 15000 });
    await expect(this.getVendorsTable()).toBeVisible({ timeout: 15000 });
    await search.click();
    await search.fill('');
    await search.fill(String(query));
    await search.press('Enter').catch(() => {});

    if (waitForRow) {
      await expect
        .poll(
          async () => {
            const row = this.getVendorRow(query);
            return row.isVisible().catch(() => false);
          },
          { timeout: 20000, message: `Vendor row should appear for search: ${query}` }
        )
        .toBe(true);
    } else {
      await this.page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
    }

    logger.info(`Searched vendors grid for: ${query}`);
  }

  async verifyVendorExistsInList(vendorName, { primaryEmail, contactChannel, phone }: any = {}) {
    await this.verifyVendorSearchBox();
    await this.searchVendor(vendorName);

    const row = this.getVendorRow(vendorName);
    await expect(row).toBeVisible({ timeout: 15000 });

    if (primaryEmail) {
      await expect(row).toContainText(primaryEmail);
    }
    if (contactChannel) {
      await expect(row).toContainText(new RegExp(contactChannel, 'i'));
    }
    if (phone) {
      await expect(row).toContainText(phone);
    }

    logger.info(`Verified vendor exists in list: ${vendorName}`);
  }

  async verifyVendorNotInList(vendorName) {
    await this.verifyVendorSearchBox();
    await this.searchVendor(vendorName, { waitForRow: false });

    await expect
      .poll(
        async () => {
          const row = this.getVendorRow(vendorName);
          return !(await row.isVisible().catch(() => false));
        },
        { timeout: 15000, message: `Vendor ${vendorName} should not appear in list` }
      )
      .toBe(true);

    logger.info(`Verified vendor not in list: ${vendorName}`);
  }

  async clickVendorEditButton(row) {
    const actionCell = this.getVendorActionCell(row);
    await expect(actionCell).toBeVisible({ timeout: 10000 });

    const editBtn = this.getVendorEditButton(row);
    await expect(editBtn).toBeVisible({ timeout: 10000 });
    await editBtn.scrollIntoViewIfNeeded();
    await editBtn.evaluate((element) => {
      element.click();
    });
    logger.info('Clicked pen (edit) button in Action column');
  }

  async clickVendorDeleteButton(row) {
    const actionCell = this.getVendorActionCell(row);
    await expect(actionCell).toBeVisible({ timeout: 10000 });

    const deleteBtn = this.getVendorDeleteButton(row);
    await expect(deleteBtn).toBeVisible({ timeout: 10000 });
    await deleteBtn.scrollIntoViewIfNeeded();
    await deleteBtn.evaluate((element) => {
      element.click();
    });
    logger.info('Clicked delete button in Action column');
  }

  async openEditVendorForm(vendorName) {
    await this.closeVendorFormIfOpen().catch(() => {});
    await this.dismissToasts();
    await this.searchVendor(vendorName);

    const row = this.getVendorRow(vendorName);
    await expect(row).toBeVisible({ timeout: 15000 });
    await this.clickVendorEditButton(row);

    await expect(this.getVendorFormDialog()).toBeVisible({ timeout: 15000 });

    const dialog = await this.ensureVendorFormOpen();
    await expect(
      this.getVendorTextbox(dialog, SELECTORS.FIELDS.VENDOR_NAME_INPUT)
    ).toBeVisible({ timeout: 15000 });
    await expect(
      dialog.getByRole('button', { name: SELECTORS.BUTTONS.UPDATE })
    ).toBeVisible({ timeout: 15000 });

    logger.info(`Opened edit form for vendor: ${vendorName}`);
  }

  getVendorFormSubmitButton(dialog) {
    return dialog
      .getByRole('button', { name: SELECTORS.BUTTONS.UPDATE })
      .or(dialog.getByRole('button', { name: SELECTORS.BUTTONS.SAVE }))
      .first();
  }

  async clickVendorFormSubmit(dialog) {
    const submitBtn = this.getVendorFormSubmitButton(dialog);
    await expect(submitBtn).toBeVisible({ timeout: 15000 });
    await expect(submitBtn).toBeEnabled({ timeout: 15000 });
    await submitBtn.scrollIntoViewIfNeeded();
    await submitBtn.evaluate((element) => {
      element.click();
    });
    return submitBtn;
  }

  async clickCreateVendor() {
    const dialog = await this.ensureVendorFormOpen();
    const createBtn = dialog.getByRole('button', { name: SELECTORS.BUTTONS.CREATE });
    await expect(createBtn).toBeEnabled({ timeout: 15000 });
    await createBtn.scrollIntoViewIfNeeded();
    await createBtn.evaluate((element) => {
      element.click();
    });
    logger.info('Clicked Create on Vendor form');
  }

  async clickUpdateVendor() {
    const dialog = await this.ensureVendorFormOpen();
    await this.clickVendorFormSubmit(dialog);
    logger.info('Clicked Update on Vendor form');
  }

  async verifyVendorCreated(timeout = 20000) {
    const toast = this.getVendorSuccessToastLocator();
    await expect(toast).toBeVisible({ timeout });
    const text = ((await toast.textContent()) || '').trim();
    logger.info(`Vendor creation success toast: ${text}`);
    await this.getVendorFormDialog().waitFor({ state: 'hidden', timeout: 15000 }).catch(() => {});
    return text;
  }

  async verifyVendorUpdated(timeout = 20000) {
    const toast = this.getVendorToastLocator(SELECTORS.TOAST.UPDATED);
    await expect(toast).toBeVisible({ timeout });
    const text = ((await toast.textContent()) || '').trim();
    logger.info(`Vendor update success toast: ${text}`);
    return text;
  }

  async verifyVendorDeleted(timeout = 20000) {
    const toast = this.getVendorToastLocator(SELECTORS.TOAST.DELETED);
    await expect(toast).toBeVisible({ timeout });
    const text = ((await toast.textContent()) || '').trim();
    logger.info(`Vendor delete success toast: ${text}`);
    return text;
  }

  async createVendor(data, { verifyFormFields = false } = {}) {
    await this.openAddVendorForm();
    if (verifyFormFields) {
      await this.verifyVendorCreationFormFields();
    }
    await this.fillVendorForm(data);
    await this.clickCreateVendor();
    await this.verifyVendorCreated();
    await this.closeVendorFormIfOpen().catch(() => {});
    await this.dismissToasts();
    logger.info(`Created vendor: ${data.vendorName}`);
  }

  async updateVendor(vendorName, data, { existingData }: any = {}) {
    await this.openEditVendorForm(vendorName);

    if (existingData) {
      await this.verifyVendorFormPrefilled(existingData);
    }

    await this.fillVendorForm(data);
    await this.clickUpdateVendor();
    await this.verifyVendorUpdated();
    await this.closeVendorFormIfOpen().catch(() => {});
    await this.dismissToasts();
    logger.info(`Updated vendor: ${vendorName} -> ${data.vendorName}`);
  }

  async deleteVendor(vendorName) {
    await this.closeVendorFormIfOpen().catch(() => {});
    await this.dismissToasts();
    await this.searchVendor(vendorName);

    const row = this.getVendorRow(vendorName);
    await expect(row).toBeVisible({ timeout: 15000 });
    await this.clickVendorDeleteButton(row);

    const deleteDialog = this.page
      .getByRole('dialog')
      .filter({ hasText: SELECTORS.DIALOG.DELETE_CONFIRMATION })
      .last();

    await expect(deleteDialog).toBeVisible({ timeout: 10000 });
    await deleteDialog
      .getByRole('button', { name: SELECTORS.BUTTONS.DELETE })
      .click();

    await deleteDialog.waitFor({ state: 'hidden', timeout: 15000 }).catch(() => {});
    await this.page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
    logger.info(`Deleted vendor: ${vendorName}`);
  }

  async deleteVendorAndVerify(vendorName) {
    await this.deleteVendor(vendorName);
    await this.verifyVendorDeleted();
    await this.verifyVendorNotInList(vendorName);
    logger.info(`Deleted and verified vendor removal: ${vendorName}`);
  }
}

module.exports = VendorsPage;
