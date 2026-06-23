// @ts-nocheck
const BasePage = require('./BasePage');
const { expect } = require('@playwright/test');
const envConfig = require('../config/env.config');
const SELECTORS = require('../selectors/publishersWebsite.selectors');
const WebsiteUrlValidation = require('../utils/websiteUrlValidation');
const logger = require('../utils/logger');

class PublishersWebsitePage extends BasePage {
  static escapeRegex(value) {
    return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  constructor(page) {
    super(page);

    this.gplPublishersBtn = page.getByRole('button', {
      name: SELECTORS.NAV.GPL_PUBLISHERS
    });
    this.publishersWebsiteLink = page
      .locator(`a[href="${SELECTORS.NAV.PUBLISHERS_WEBSITE_PATH}"]`)
      .filter({ hasText: SELECTORS.NAV.PUBLISHERS_WEBSITE })
      .first();
    this.addNewBtn = page.getByRole('button', {
      name: SELECTORS.BUTTONS.ADD_NEW
    });

    this.toastRegion = page.locator('[data-toast-position]');

    this.successToastLocator = this.getPublisherSuccessToastLocator();

    this.errorToastLocator = this.toastRegion
      .getByRole('alert')
      .filter({
        hasText: /error|failed|invalid|required|not allowed|already exists|duplicate/i
      })
      .or(
        this.toastRegion.locator(
          '[class*="toast-error"], [class*="toast-danger"], [class*="border-toast-error"], [data-sonner-toast][data-type="error"]'
        )
      )
      .first();
  }

  getFormDialog() {
    return this.page
      .getByRole('dialog')
      .filter({ hasText: /Add Website/i })
      .last();
  }

  async ensureFormDialogOpen() {
    const dialog = this.getFormDialog();
    await expect(dialog).toBeVisible({ timeout: 10000 });
    return dialog;
  }

  getMainSidebar() {
    return this.page.getByRole('navigation', { name: SELECTORS.NAV.MAIN_SIDEBAR });
  }

  getHomeSidebarLink() {
    return this.getMainSidebar().getByRole('link', { name: SELECTORS.NAV.HOME }).first();
  }

  getGplPublishersSidebarButton() {
    return this.getMainSidebar()
      .getByRole('button', { name: SELECTORS.NAV.GPL_PUBLISHERS })
      .or(this.gplPublishersBtn)
      .first();
  }

  async clickHomeFromSidebar() {
    const home = this.getHomeSidebarLink();
    await expect(home).toBeVisible({ timeout: 15000 });
    await home.scrollIntoViewIfNeeded();
    await home.click();
    await this.page.waitForLoadState('domcontentloaded').catch(() => {});
    logger.info('Clicked Home from left sidebar');
  }

  async openGplPublishersMenu() {
    await this.clickHomeFromSidebar();

    const gplBtn = this.getGplPublishersSidebarButton();
    await expect(gplBtn).toBeVisible({ timeout: 15000 });
    await gplBtn.scrollIntoViewIfNeeded();
    await gplBtn.click();

    const expanded = await gplBtn.getAttribute('aria-expanded');
    if (expanded === 'false') {
      await gplBtn.click();
    }

    await expect
      .poll(
        async () => (await this.page.locator('a[href^="/gpl/"]').count()) > 0,
        { timeout: 10000, message: 'GPL Publishers submenu links should be visible' }
      )
      .toBe(true);

    logger.info('Opened GPL Publishers from left sidebar');
  }

  /** @deprecated Use openGplPublishersMenu() */
  async openPublishersWebsiteFlyout() {
    await this.openGplPublishersMenu();
    await this.publishersWebsiteLink.waitFor({ state: 'visible', timeout: 10000 });
  }

  async navigateToPublishersWebsite() {
    await this.closeAddWebsiteFormIfOpen();
    await expect(this.gplPublishersBtn).toBeVisible({ timeout: 15000 });

    const onPublishersList =
      (await this.addNewBtn.isVisible().catch(() => false)) &&
      !(await this.getFormDialog().isVisible().catch(() => false));

    if (onPublishersList) {
      return;
    }

    try {
      await this.openGplPublishersMenu();
      await this.publishersWebsiteLink.click();
      await this.page.waitForURL(
        new RegExp(`${SELECTORS.NAV.PUBLISHERS_WEBSITE_PATH.replace(/\//g, '\\/')}`),
        { timeout: 15000 }
      );
    } catch (navError) {
      logger.warn(
        `Sidebar navigation failed (${navError.message}) — using direct URL`
      );
      await this.page.goto(
        `${envConfig.baseURL}${SELECTORS.NAV.PUBLISHERS_WEBSITE_PATH}`,
        { waitUntil: 'domcontentloaded' }
      );
    }

    await this.page.waitForLoadState('networkidle', { timeout: 20000 }).catch(() => {});
    await expect(this.addNewBtn).toBeVisible({ timeout: 20000 });
    logger.info('Navigated to Publishers Website list via Home → GPL Publishers sidebar');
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

    const formDialogOpen = await this.getFormDialog().isVisible().catch(() => false);
    if (!formDialogOpen) {
      await this.page.keyboard.press('Escape').catch(() => {});
    }

    await this.page.waitForTimeout(200);
  }

  async countPublisherSuccessToasts() {
    return this.getPublisherSuccessToastLocator()
      .count()
      .catch(() => 0);
  }

  async closeAddWebsiteFormIfOpen() {
    await this.dismissOpenListbox().catch(() => {});

    const dialog = this.getFormDialog();
    if (!(await dialog.isVisible().catch(() => false))) {
      return;
    }

    const headerClose = dialog
      .locator('button')
      .filter({ has: this.page.locator('svg') })
      .first();

    if (await headerClose.isVisible().catch(() => false)) {
      await headerClose.click({ force: true, timeout: 3000 }).catch(() => {});
    } else {
      await this.page.keyboard.press('Escape').catch(() => {});
    }

    await dialog.waitFor({ state: 'hidden', timeout: 10000 }).catch(async () => {
      await this.page.keyboard.press('Escape').catch(() => {});
      await dialog.waitFor({ state: 'hidden', timeout: 5000 }).catch(() => {});
    });

    await this.dismissToasts();
    logger.info('Add Website form closed');
  }

  async openAddNewForm() {
    await this.closeAddWebsiteFormIfOpen();
    await this.dismissToasts();

    await expect(this.addNewBtn).toBeVisible({ timeout: 15000 });
    await this.addNewBtn.evaluate((element) => {
      element.click();
    });

    const dialog = this.getFormDialog();
    await expect(dialog).toBeVisible({ timeout: 15000 });
    await expect(
      dialog.getByRole('textbox', { name: /Website URL/i })
    ).toBeVisible({ timeout: 15000 });
    logger.info('Add New Publishers Website form opened');
  }

  getActiveListbox() {
    return this.page.getByRole('listbox').last();
  }

  async dismissOpenListbox() {
    const dialog = this.getFormDialog();
    const listbox = this.getActiveListbox();
    if (!(await listbox.isVisible().catch(() => false))) {
      return;
    }

    await dialog
      .getByRole('textbox', { name: /Estimated Days/i })
      .click()
      .catch(async () => {
        await dialog.getByRole('textbox', { name: /Backlinks/i }).click();
      });

    await listbox.waitFor({ state: 'hidden', timeout: 2000 }).catch(() => {});
  }

  async getVisibleDropdownOptions(scope) {
    const skip = /^---$|no results found/i;
    const root = scope || this.getActiveListbox();
    const locators = root.locator('[role="option"], [role="menuitem"]');
    const count = await locators.count();
    const visible = [];

    for (let i = 0; i < count; i++) {
      const item = locators.nth(i);
      if (!(await item.isVisible().catch(() => false))) continue;
      const text = await item
        .evaluate((element) => (element.textContent || '').trim())
        .catch(() => '');
      if (!text || skip.test(text)) continue;
      visible.push({ item, text });
    }

    return visible;
  }

  getVendorDropdownPanel() {
    return this.page
      .locator('div')
      .filter({ has: this.page.getByRole('textbox', { name: /Filter options/i }) })
      .filter({ has: this.page.locator('[role="option"]') })
      .last();
  }

  async pickDialogDropdownOption(buttonPattern, value, { pickFirst = false } = {}) {
    await this.clickDialogButton(buttonPattern);
    const listbox = this.page.getByRole('listbox').last();
    await listbox.waitFor({ state: 'visible', timeout: 5000 }).catch(() => {});

    if (await listbox.isVisible().catch(() => false)) {
      return this.pickDropdownOption(pickFirst ? null : value, {
        pickFirst,
        scope: listbox
      });
    }

    const option = pickFirst
      ? this.page.getByRole('option').filter({ hasNotText: /^---$/ }).first()
      : this.page
          .getByRole('option', { name: new RegExp(String(value), 'i') })
          .first();

    await option.click({ force: true });
    return ((await option.textContent()) || '').trim();
  }

  async selectLabeledDropdown(labelPattern, value, { pickFirst = false } = {}) {
    const dialog = this.getFormDialog();
    const block = this.getFieldBlock(dialog, labelPattern);
    const button = block.getByRole('button').first();
    const current = ((await button.textContent()) || '').trim();

    if (!pickFirst && value && new RegExp(String(value), 'i').test(current)) {
      return current;
    }

    await button.scrollIntoViewIfNeeded();
    await button.click();

    const listbox = this.page.getByRole('listbox').last();
    await listbox.waitFor({ state: 'visible', timeout: 5000 }).catch(() => {});

    if (await listbox.isVisible().catch(() => false)) {
      return this.pickDropdownOption(pickFirst ? null : value, {
        pickFirst,
        scope: listbox
      });
    }

    const option = pickFirst
      ? this.page.getByRole('option').filter({ hasNotText: /^---$/ }).first()
      : this.page
          .getByRole('option', { name: new RegExp(String(value), 'i') })
          .first();

    await option.click({ force: true });
    return ((await option.textContent()) || '').trim();
  }

  getFieldBlock(dialog, labelPattern) {
    return dialog
      .getByText(labelPattern)
      .first()
      .locator(
        'xpath=ancestor::div[.//button or .//*[@role="spinbutton"] or .//input or .//*[@role="textbox"]][1]'
      );
  }

  async pickDropdownOption(value, { pickFirst = false, scope } = {}) {
    const root = scope || this.getActiveListbox();
    await root.waitFor({ state: 'visible', timeout: 5000 }).catch(() => {});
    const visible = await this.getVisibleDropdownOptions(root);

    if (pickFirst || !value) {
      if (!visible.length) {
        throw new Error('No visible dropdown options found');
      }
      await visible[0].item.click({ force: true });
      logger.info(`Selected first dropdown option: ${visible[0].text}`);
      return visible[0].text;
    }

    const normalized = String(value).trim().toLowerCase();
    const exact = visible.find(
      (opt) => opt.text.toLowerCase() === normalized
    );
    if (exact) {
      await exact.item.click({ force: true });
      return exact.text;
    }

    const partial = visible.find((opt) =>
      opt.text.toLowerCase().includes(normalized)
    );
    if (partial) {
      await partial.item.click({ force: true });
      return partial.text;
    }

    throw new Error(
      `Dropdown option "${value}" not found. Available: ${JSON.stringify(
        visible.map((opt) => opt.text).slice(0, 40)
      )}`
    );
  }

  async selectVendor(vendorName) {
    await this.clickDialogButton(/Select a Vendor/i);

    const filter = this.page.getByRole('textbox', { name: /Filter options/i });
    await filter.waitFor({ state: 'visible', timeout: 10000 });

    if (vendorName && vendorName !== 'first') {
      await filter.fill(vendorName);
    }

    const panel = this.getVendorDropdownPanel();
    await panel.waitFor({ state: 'visible', timeout: 5000 });

    const pickFirst = !vendorName || vendorName === 'first';
    const option = pickFirst
      ? panel.getByRole('option').filter({ hasNotText: /^---$/ }).first()
      : panel.getByRole('option', { name: new RegExp(vendorName, 'i') }).first();

    await option.waitFor({ state: 'visible', timeout: 5000 });
    const text = ((await option.textContent()) || '').trim();
    await option.click();
    logger.info(`Vendor selected: ${text}`);
    return text;
  }

  async clickDialogButton(buttonName) {
    await expect(this.getFormDialog()).toBeVisible();
    const pattern =
      buttonName instanceof RegExp ? buttonName : new RegExp(buttonName, 'i');

    const btn = this.getFormDialog()
      .getByRole('button', { name: pattern })
      .first();

    await btn.scrollIntoViewIfNeeded();
    await btn.click({ force: true });
    await this.page.waitForTimeout(400);
  }

  async selectStatus(status) {
    const dialog = this.getFormDialog();
    await dialog
      .getByRole('button', { name: /^Select\.\.\.$/i })
      .first()
      .click();
    await this.pickDropdownOption(status);
    logger.info(`Status selected: ${status}`);
  }

  async fillWebsiteUrl(url) {
    await this.fillWebsiteUrlAndTriggerValidation(url);
  }

  getWebsiteUrlField() {
    return this.getFormDialog().getByRole('textbox', { name: /Website URL/i });
  }

  getWebsiteField() {
    return this.getFormDialog().getByRole('textbox', { name: /^Website$/i });
  }

  getWebsiteUrlFieldBlock() {
    return this.getWebsiteUrlField().locator(
      'xpath=ancestor::*[self::div or self::fieldset][.//text()[contains(., "Website URL")]][1]'
    );
  }

  getWebsiteUrlValidationError() {
    const block = this.getWebsiteUrlFieldBlock();
    return block
      .locator(
        '[class*="text-red"], [class*="text-danger"], [class*="error"], [class*="invalid"], [data-error="true"]'
      )
      .filter({ hasText: /.+/ })
      .first()
      .or(
        this.getFormDialog().getByText(
          /invalid|valid website|allowed characters|not allowed|enter a valid/i
        )
      );
  }

  async getWebsiteUrlValidationState() {
    const dialog = this.getFormDialog();
    if (!(await dialog.isVisible().catch(() => false))) {
      return {
        urlValue: '',
        websiteValue: '',
        ariaInvalid: false,
        errorVisible: false,
        htmlValidation: { valid: true, message: '' },
        hasErrorStyles: false,
        websiteEmpty: true
      };
    }

    const urlField = this.getWebsiteUrlField();
    const websiteField = this.getWebsiteField();

    const urlValue = (await urlField.inputValue()).trim();
    const websiteValue = (await websiteField.inputValue()).trim();
    const ariaInvalid = (await urlField.getAttribute('aria-invalid')) === 'true';
    const errorVisible = await this.getWebsiteUrlValidationError()
      .isVisible()
      .catch(() => false);

    const htmlValidation = await urlField.evaluate((el) => ({
      valid: el.validity?.valid ?? true,
      message: el.validationMessage || ''
    }));

    const hasErrorStyles = await urlField.evaluate((el) => {
      let node = el;
      for (let depth = 0; depth < 5 && node; depth += 1) {
        const className = node.className || '';
        if (/invalid|error|danger|destructive|text-red/i.test(className)) {
          return true;
        }
        node = node.parentElement;
      }
      return false;
    });

    return {
      urlValue,
      websiteValue,
      ariaInvalid,
      errorVisible,
      htmlValidation,
      hasErrorStyles,
      websiteEmpty: !websiteValue
    };
  }

  isWebsiteUrlUiRejected(state) {
    return (
      state.websiteEmpty ||
      state.ariaInvalid ||
      state.errorVisible ||
      state.hasErrorStyles ||
      (state.htmlValidation.message && !state.htmlValidation.valid)
    );
  }

  getToastRegion() {
    return this.toastRegion;
  }

  getPublisherSuccessToastLocator() {
    const creationMessage =
      /(publisher.?s? website|publishers website|website).{0,40}(created|added|saved)|successfully (created|added|saved)/i;

    return this.toastRegion
      .locator(
        '[data-sonner-toast][data-type="success"], [class*="toast-success"], [class*="border-toast-success"]'
      )
      .filter({ hasText: creationMessage })
      .or(this.toastRegion.getByRole('alert').filter({ hasText: creationMessage }))
      .first();
  }

  successToast() {
    return this.successToastLocator;
  }

  getSuccessMessageLocator() {
    return this.getPublisherSuccessToastLocator();
  }

  errorToast() {
    return this.errorToastLocator;
  }

  async isSuccessMessageVisible() {
    return this.successToast()
      .isVisible()
      .catch(() => false);
  }

  async getVisibleSuccessMessageText() {
    const locator = this.successToast();
    if (await locator.isVisible().catch(() => false)) {
      return ((await locator.textContent()) || '').trim();
    }

    return '';
  }

  async expectNoSuccessMessageAfterCreate(reason) {
    const creationToast = this.successToast();
    let stablePasses = 0;

    await expect
      .poll(
        async () => {
          if (await creationToast.isVisible().catch(() => false)) {
            stablePasses = 0;
            return false;
          }

          const dialogOpen = await this.getFormDialog()
            .isVisible()
            .catch(() => false);

          if (!dialogOpen) {
            stablePasses = 0;
            return false;
          }

          stablePasses += 1;
          return stablePasses >= 6;
        },
        {
          timeout: 12000,
          intervals: [400, 500, 500, 750, 1000, 1000],
          message:
            `BUG: success message appeared or Add Website dialog closed after Create with invalid URL (${reason || 'negative test'})`
        }
      )
      .toBe(true);

    logger.info(
      `Verified NO success message after Create${reason ? ` (${reason})` : ''}`
    );
  }

  async expectSuccessMessageAfterCreate(timeout = 20000) {
    await expect(this.successToast()).toBeVisible({ timeout });
    const messageText = await this.getVisibleSuccessMessageText();
    expect(messageText.length).toBeGreaterThan(0);
    logger.info(`Success message visible after Create: ${messageText}`);
    return messageText;
  }

  getFormValidationError() {
    return this.getFormDialog()
      .locator(
        '[class*="text-red"], [class*="text-danger"], [class*="error"], [class*="invalid"], [role="alert"]'
      )
      .filter({ hasText: /.+/ })
      .first()
      .or(this.getWebsiteUrlValidationError());
  }

  async getCreateSubmissionState() {
    const dialogOpen = await this.getFormDialog()
      .isVisible()
      .catch(() => false);
    const urlState = dialogOpen
      ? await this.getWebsiteUrlValidationState()
      : {
          urlValue: '',
          websiteValue: '',
          ariaInvalid: false,
          errorVisible: false,
          htmlValidation: { valid: true, message: '' },
          hasErrorStyles: false,
          websiteEmpty: true
        };
    const formErrorVisible = dialogOpen
      ? await this.getFormValidationError()
          .isVisible()
          .catch(() => false)
      : false;
    const successToastVisible = await this.isSuccessMessageVisible();
    const errorToastVisible = await this.errorToast()
      .isVisible()
      .catch(() => false);
    let createEnabled = false;

    if (dialogOpen) {
      const createBtn = this.getFormDialog().getByRole('button', {
        name: SELECTORS.BUTTONS.CREATE
      });
      createEnabled = await createBtn.isEnabled().catch(() => false);
    }

    return {
      ...urlState,
      formErrorVisible,
      successToastVisible,
      errorToastVisible,
      dialogOpen,
      createEnabled
    };
  }

  isCreateBlockedForInvalidUrl(state) {
    if (state.successToastVisible) {
      return false;
    }

    if (!state.dialogOpen) {
      return false;
    }

    const retainedValue = state.websiteValue || state.urlValue;
    const stillInvalid = WebsiteUrlValidation.isInvalidPublisherWebsiteUrl(retainedValue);

    return (
      this.isWebsiteUrlUiRejected(state) ||
      state.errorToastVisible ||
      state.formErrorVisible ||
      !state.createEnabled ||
      stillInvalid
    );
  }

  formatCreateSubmissionBug(state, reason) {
    if (state.successToastVisible) {
      return `BUG: success toast visible after Create with invalid URL (${reason})`;
    }
    if (!state.dialogOpen) {
      return `BUG: Add Website dialog closed after Create with invalid URL (${reason})`;
    }
    if (
      state.websiteValue &&
      WebsiteUrlValidation.isValidPublisherWebsiteUrl(state.websiteValue)
    ) {
      return `BUG: invalid URL was normalized to valid "${state.websiteValue}" (${reason})`;
    }
    return `BUG: Create was not blocked for invalid URL (${reason})`;
  }

  async expectCreateBlocksInvalidWebsiteUrl(invalidUrl, reason) {
    expect(WebsiteUrlValidation.isInvalidPublisherWebsiteUrl(invalidUrl)).toBe(true);

    await this.ensureFormDialogOpen();
    await this.dismissToasts();

    const successToastsBefore = await this.countPublisherSuccessToasts();
    const createBtn = await this.getCreateButton();
    let createEnabled = await createBtn.isEnabled().catch(() => false);

    if (createEnabled) {
      await expect
        .poll(async () => !(await createBtn.isEnabled().catch(() => false)), {
          timeout: 5000,
          intervals: [300, 500, 1000]
        })
        .toBe(true)
        .catch(() => {});
      createEnabled = await createBtn.isEnabled().catch(() => false);
    }

    if (!createEnabled) {
      logger.info(`Create disabled for invalid URL${reason ? ` (${reason})` : ''}`);
      const blockedState = await this.getCreateSubmissionState();
      expect(this.isCreateBlockedForInvalidUrl(blockedState)).toBe(true);
      logger.info(
        `Create blocked for invalid URL${reason ? ` (${reason})` : ''} — Create disabled`
      );
      return;
    }

    const preSubmitState = await this.getWebsiteUrlValidationState();
    if (
      preSubmitState.websiteValue &&
      WebsiteUrlValidation.isValidPublisherWebsiteUrl(preSubmitState.websiteValue) &&
      WebsiteUrlValidation.isInvalidPublisherWebsiteUrl(invalidUrl)
    ) {
      expect(
        false,
        `BUG: invalid URL was normalized to valid "${preSubmitState.websiteValue}" (${reason})`
      ).toBe(true);
    }

    await createBtn.evaluate((element) => {
      element.click();
    });
    logger.info(`Create clicked for negative URL check${reason ? ` (${reason})` : ''}`);

    const creationToast = this.successToast();
    if (await creationToast.isVisible({ timeout: 2000 }).catch(() => false)) {
      const successText = await this.getVisibleSuccessMessageText();
      expect(
        false,
        `BUG: success message appeared after Create with invalid URL (${reason}): "${successText}"`
      ).toBe(true);
    }

    await expect(this.getFormDialog()).toBeVisible({ timeout: 8000 });

    const successToastsAfter = await this.countPublisherSuccessToasts();
    const newSuccessToastAppeared = successToastsAfter > successToastsBefore;

    const state = await this.getCreateSubmissionState();

    expect(
      state.dialogOpen,
      `BUG: Add Website dialog closed after Create with invalid URL (${reason})`
    ).toBe(true);
    expect(
      newSuccessToastAppeared,
      `BUG: success toast visible after Create with invalid URL (${reason})`
    ).toBe(false);
    expect(state.successToastVisible && newSuccessToastAppeared).toBe(false);

    if (state.websiteValue) {
      expect(WebsiteUrlValidation.isInvalidPublisherWebsiteUrl(state.websiteValue)).toBe(true);
    }

    expect(
      this.isCreateBlockedForInvalidUrl({
        ...state,
        successToastVisible: newSuccessToastAppeared
      }),
      this.formatCreateSubmissionBug({ ...state, successToastVisible: newSuccessToastAppeared }, reason)
    ).toBe(true);

    const signals = [];
    if (this.isWebsiteUrlUiRejected(state)) signals.push('field validation UI');
    if (state.formErrorVisible) signals.push('form error visible');
    if (state.errorToastVisible) signals.push('error toast visible');
    if (!state.createEnabled) signals.push('Create disabled');
    if (WebsiteUrlValidation.isInvalidPublisherWebsiteUrl(state.websiteValue || state.urlValue)) {
      signals.push('invalid URL retained');
    }

    logger.info(
      `Create blocked for invalid URL${reason ? ` (${reason})` : ''} — ${signals.join(', ') || 'dialog open, no success toast'}`
    );
  }

  async fillWebsiteUrlAndTriggerValidation(url) {
    await this.ensureFormDialogOpen();
    const field = this.getWebsiteUrlField();
    await field.scrollIntoViewIfNeeded();
    await field.click();
    await field.fill('');
    await field.pressSequentially(String(url), { delay: 5 });
    await field.press('Tab').catch(() => field.blur());
  }

  async expectWebsiteUrlValidationAccepted(expectedWebsiteContains) {
    const websiteField = this.getWebsiteField();
    const urlField = this.getWebsiteUrlField();

    await expect
      .poll(async () => (await websiteField.inputValue()).trim().length > 0, {
        timeout: 10000
      })
      .toBeTruthy();

    const websiteValue = (await websiteField.inputValue()).trim();
    const urlValue = (await urlField.inputValue()).trim();

    expect(WebsiteUrlValidation.isValidPublisherWebsiteUrl(urlValue)).toBe(true);
    expect(WebsiteUrlValidation.isValidPublisherWebsiteUrl(websiteValue)).toBe(true);

    if (expectedWebsiteContains) {
      expect(websiteValue.toLowerCase()).toContain(
        String(expectedWebsiteContains).toLowerCase().replace(/^https?:\/\//, '')
      );
    }

    const state = await this.getWebsiteUrlValidationState();
    expect(state.ariaInvalid).toBe(false);
    expect(state.errorVisible).toBe(false);

    logger.info(`Website URL accepted — Website field: ${websiteValue}`);
  }

  async expectWebsiteUrlValidationRejected(invalidUrl, reason) {
    const urlField = this.getWebsiteUrlField();

    await expect
      .poll(async () => (await urlField.inputValue()).trim().length > 0, {
        timeout: 10000
      })
      .toBeTruthy();

    expect(WebsiteUrlValidation.isInvalidPublisherWebsiteUrl(invalidUrl)).toBe(true);

    const state = await this.getWebsiteUrlValidationState();
    if (this.isWebsiteUrlUiRejected(state)) {
      logger.info(`Website URL rejected on blur${reason ? ` (${reason})` : ''}`);
      await expect(this.getFormDialog()).toBeVisible({ timeout: 5000 });
      return;
    }

    const retainedValue = state.websiteValue || state.urlValue;
    expect(WebsiteUrlValidation.isInvalidPublisherWebsiteUrl(retainedValue)).toBe(true);

    if (state.websiteValue) {
      expect(WebsiteUrlValidation.isInvalidPublisherWebsiteUrl(state.websiteValue)).toBe(
        true
      );
    }

    logger.info(
      `Website URL rejected${reason ? ` (${reason})` : ''} — invalid value retained after blur`
    );

    await expect(this.getFormDialog()).toBeVisible({ timeout: 5000 });
  }

  async navigateToAddNewWebsiteForm(status = 'Draft') {
    await this.closeAddWebsiteFormIfOpen();
    await this.dismissToasts();
    await this.navigateToPublishersWebsite();
    await this.openAddNewForm();
    await this.selectStatus(status);
    await this.ensureFormDialogOpen();
  }

  async verifyWebsiteAutoPopulated(expectedWebsite) {
    const dialog = this.getFormDialog();
    const websiteField = dialog.getByRole('textbox', { name: /^Website$/i });
    const websiteValue = await websiteField.inputValue();
    expect(websiteValue.trim()).not.toBe('');
    if (expectedWebsite) {
      expect(websiteValue.toLowerCase()).toContain(
        String(expectedWebsite).toLowerCase().replace(/^https?:\/\//, '')
      );
    }
    logger.info(`Website auto-populated: ${websiteValue}`);
    return websiteValue;
  }

  async fillPublisherDetails(data) {
    const dialog = this.getFormDialog();

    await this.clickDialogButton(/Select Link Type/i);
    await this.pickDropdownOption(data.linkType);

    await this.clickDialogButton(/Select Link Validity/i);
    await this.pickDropdownOption(data.linkValidity);

    await dialog.getByRole('textbox', { name: /Estimated Days/i }).fill(data.estimatedDays);
    await dialog.getByRole('textbox', { name: /Backlinks/i }).fill(data.backlinks);

    await this.clickDialogButton(/Select Primary Language/i);
    await this.pickDropdownOption(data.primaryLanguage);

    await this.clickDialogButton(/Select Primary Category/i);
    await this.pickDropdownOption(data.primaryCategory);

    await this.selectSearchMultiSelect(
      /categories/i,
      data.categories
    );

    await this.fillSampleLink(data.sampleLink);
    await this.ensureFormDialogOpen();

    if (data.tags?.length) {
      await this.fillTags(data.tags);
      await this.ensureFormDialogOpen();
    }

    if (data.languages?.length) {
      await this.ensureLanguages(data.languages);
      await this.ensureFormDialogOpen();
    }

    await this.ensureFormDialogOpen();

    const checkboxes = data.checkboxes || {};
    await this.setDialogCheckbox(/Is Google News/i, checkboxes.isGoogleNews);
    await this.setDialogCheckbox(/Is Premium/i, checkboxes.isPremium);
    await this.setDialogCheckbox(/Mark As Sponsored/i, checkboxes.markAsSponsored);
    await this.setDialogCheckbox(
      /Only Link Insertion Allowed/i,
      checkboxes.onlyLinkInsertionAllowed
    );
    await this.setDialogCheckbox(
      /Writing Service is not Allowed/i,
      checkboxes.writingServiceNotAllowed
    );
    await this.setDialogCheckbox(
      /Foreign Anchor Text Allowed/i,
      checkboxes.foreignAnchorTextAllowed
    );

    await this.fillArticleLengths(data.articleMinLength, data.articleMaxLength);

    await dialog.getByRole('textbox', { name: /Website Note/i }).fill(data.websiteNote);

    if (data.rules) {
      const rulesEditor = dialog.locator('[contenteditable="true"]').first();
      if (await rulesEditor.isVisible().catch(() => false)) {
        await rulesEditor.fill(data.rules);
      }
    }
  }

  async fillSampleLink(url) {
    const dialog = this.getFormDialog();
    await expect(dialog).toBeVisible();
    await this.dismissOpenListbox();

    const sampleField = dialog
      .getByPlaceholder(/sample link/i)
      .or(dialog.locator('input[placeholder*="sample link" i]'))
      .first();

    await sampleField.scrollIntoViewIfNeeded();
    await sampleField.fill(String(url));
    await sampleField.press('Tab').catch(() => {});
  }

  async fillTags(tags) {
    const dialog = this.getFormDialog();
    const input = dialog.getByPlaceholder(/tags/i);

    for (const tag of tags) {
      await input.scrollIntoViewIfNeeded();
      await input.click();
      await input.fill(tag);
      await input.press('Enter');
      await this.page.waitForTimeout(300);
    }
    await this.dismissOpenListbox();
  }

  async ensureLanguages(languages) {
    const dialog = this.getFormDialog();
    const input = dialog.getByPlaceholder(/languages/i);
    const container = this.getMultiSelectContainer(input);

    for (const language of languages) {
      const chip = container.getByText(language, { exact: true });
      if (await chip.isVisible().catch(() => false)) {
        continue;
      }
      await this.selectSearchMultiSelect(/languages/i, [language]);
    }
  }

  async fillArticleLengths(minValue, maxValue) {
    const dialog = await this.ensureFormDialogOpen();
    const articleBlock = dialog
      .locator('div')
      .filter({ hasText: /Article Min.*Max Length/i })
      .first();

    await articleBlock.scrollIntoViewIfNeeded();

    const minSpin = dialog.getByRole('spinbutton', { name: /Article Min/i });
    const maxSpin = dialog.locator('#article_max_length');

    await expect(minSpin).toBeVisible({ timeout: 10000 });
    await minSpin.fill(String(minValue));
    await maxSpin.fill(String(maxValue));
  }

  getMultiSelectContainer(input) {
    return input.locator('xpath=ancestor::*[self::div][2]');
  }

  async isMultiSelectValueSelected(container, value) {
    return container
      .getByText(value, { exact: true })
      .isVisible()
      .catch(() => false);
  }

  async clickVisibleOption(value, scope) {
    const root = scope || this.getActiveListbox();
    const pattern = new RegExp(
      `^${PublishersWebsitePage.escapeRegex(value)}$`,
      'i'
    );
    const candidates = [
      root.getByRole('option', { name: pattern }),
      root.locator('[role="option"], [role="menuitem"]').filter({ hasText: pattern })
    ];

    for (const locator of candidates) {
      const count = await locator.count();
      for (let i = 0; i < count; i++) {
        const item = locator.nth(i);
        if (!(await item.isVisible().catch(() => false))) continue;
        await item.click({ force: true });
        return true;
      }
    }
    return false;
  }

  async selectSearchMultiSelect(placeholderPattern, values) {
    const dialog = this.getFormDialog();

    for (const value of values) {
      const input = dialog.getByPlaceholder(placeholderPattern);
      const container = this.getMultiSelectContainer(input);

      if (value && value !== 'first' && (await this.isMultiSelectValueSelected(container, value))) {
        continue;
      }

      await input.scrollIntoViewIfNeeded();
      await input.click();

      const pickFirst = !value || value === 'first';
      if (pickFirst) {
        await input.fill('');
      } else {
        await input.fill(value);
      }

      const openOptions = container.getByRole('button', { name: /Open options/i });
      if (await openOptions.isVisible().catch(() => false)) {
        await openOptions.click();
      }

      const listbox = this.getActiveListbox();
      await listbox.waitFor({ state: 'visible', timeout: 5000 }).catch(() => {});

      let selected = false;
      if (!pickFirst) {
        const noResults = listbox.getByText(/no results found/i);
        if (!(await noResults.isVisible().catch(() => false))) {
          selected = await this.clickVisibleOption(value, listbox);
        }
      }

      if (!selected) {
        const options = await this.getVisibleDropdownOptions(listbox);
        if (!options.length) {
          throw new Error(
            `No options found for multi-select matching ${placeholderPattern}`
          );
        }
        await options[0].item.click({ force: true });
        logger.info(`Selected first multi-select option: ${options[0].text}`);
      }

      await this.dismissOpenListbox();
    }
  }

  async scrollDialogRowIntoView(row) {
    await row.evaluate((el) => {
      let scrollParent = el.parentElement;
      while (scrollParent) {
        const { overflowY } = window.getComputedStyle(scrollParent);
        if (
          /(auto|scroll)/.test(overflowY) &&
          scrollParent.scrollHeight > scrollParent.clientHeight
        ) {
          break;
        }
        scrollParent = scrollParent.parentElement;
      }

      if (scrollParent) {
        const offset =
          el.offsetTop -
          scrollParent.clientHeight / 2 +
          el.clientHeight / 2;
        scrollParent.scrollTop = Math.max(0, offset);
      }
    });
  }

  async toggleCheckboxInput(checkbox, checked) {
    await checkbox.evaluate((el, shouldCheck) => {
      if (el.checked === shouldCheck) {
        return;
      }

      el.checked = shouldCheck;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      el.dispatchEvent(new Event('click', { bubbles: true }));
    }, Boolean(checked));
  }

  async setDialogCheckbox(namePattern, checked = true) {
    const dialog = this.getFormDialog();
    const checkbox = dialog.getByRole('checkbox', { name: namePattern });
    const desired = Boolean(checked);

    const isChecked = await checkbox.isChecked().catch(() => false);
    if (Boolean(isChecked) === desired) {
      return;
    }

    const row = checkbox.locator('xpath=ancestor::*[self::div][2]');
    await this.scrollDialogRowIntoView(row);

    const clickTargets = [
      row.locator('img').first(),
      row.locator('[class*="cursor-pointer"]').filter({ hasText: namePattern }).first()
    ];

    for (const target of clickTargets) {
      if (!(await target.isVisible().catch(() => false))) {
        continue;
      }

      try {
        await target.click({ timeout: 3000 });
        break;
      } catch {
        /* try next target */
      }
    }

    const newState = await checkbox.isChecked().catch(() => false);
    if (Boolean(newState) !== desired) {
      await this.toggleCheckboxInput(checkbox, desired);
    }
  }

  currencyMatches(currentValue, expectedCurrency) {
    const aliases = {
      USD: /United States|US\$|USD/i
    };
    const pattern =
      aliases[expectedCurrency] || new RegExp(expectedCurrency, 'i');
    return pattern.test(String(currentValue || ''));
  }

  currencySearchValue(expectedCurrency) {
    const labels = {
      USD: 'United States dollar'
    };
    return labels[expectedCurrency] || expectedCurrency;
  }

  async fillVendorPricing(data) {
    const dialog = this.getFormDialog();

    const vendor = await this.selectVendor(data.vendor);
    logger.info(`Vendor selected: ${vendor}`);

    if (data.actualCurrency) {
      const currencyBtn = dialog.getByRole('button', {
        name: /United States dollar|Select.*Currency|currency/i
      });
      if (await currencyBtn.isVisible().catch(() => false)) {
        const currentCurrency = await currencyBtn.textContent();
        if (!this.currencyMatches(currentCurrency, data.actualCurrency)) {
          await currencyBtn.click();
          await this.pickDropdownOption(
            this.currencySearchValue(data.actualCurrency)
          );
        }
      }
    }

    try {
      await this.selectLabeledDropdown(/Vendor Type/i, data.vendorType);
    } catch {
      await this.selectLabeledDropdown(/Vendor Type/i, null, { pickFirst: true });
    }

    if (data.addon) {
      try {
        await this.selectLabeledDropdown(/Select Addon/i, data.addon);
      } catch {
        await this.selectLabeledDropdown(/Select Addon/i, null, { pickFirst: true });
      }
    }

    await this.fillPriceSpinbutton(/Actual Price/i, data.actualPrice);
    await this.fillPriceSpinbutton(/Admin Price/i, data.adminPrice);
    await this.fillPriceSpinbutton(/Add Buyer/i, data.addBuyer);
    await this.verifyTotalBuyer({
      adminPrice: data.adminPrice,
      addAmount: data.addBuyer
    });
    await this.fillPriceSpinbutton(/Add Reseller/i, data.addReseller);
    await this.verifyTotalReseller({
      adminPrice: data.adminPrice,
      addAmount: data.addReseller
    });
  }

  async fillPriceSpinbutton(labelPattern, value) {
    const dialog = this.getFormDialog();
    const block = this.getFieldBlock(dialog, labelPattern);
    const spinbutton = block.getByRole('spinbutton').first();

    await block.scrollIntoViewIfNeeded();
    await spinbutton.click();
    await spinbutton.fill(String(value));
    await spinbutton.press('Tab').catch(() => {});
  }

  async getTotalValue(labelPattern) {
    const dialog = this.getFormDialog();
    const block = this.getFieldBlock(dialog, labelPattern);
    const input = block.locator('input:not([type="checkbox"]), [role="textbox"]').last();
    return input.inputValue().catch(async () => (await input.textContent()) || '');
  }

  async verifyCalculatedTotal(labelPattern, { adminPrice, addAmount } = {}) {
    await this.page.waitForTimeout(800);
    const total = await this.getTotalValue(labelPattern);
    expect(total.trim()).not.toBe('');

    const numericTotal = Number(String(total).replace(/[^0-9.-]/g, ''));
    expect(Number.isFinite(numericTotal)).toBe(true);
    expect(numericTotal).toBeGreaterThan(0);

    if (adminPrice !== undefined && addAmount !== undefined) {
      const baseline = Number(adminPrice) + Number(addAmount);
      expect(numericTotal).toBeGreaterThanOrEqual(baseline);
    }

    logger.info(`${labelPattern}: ${total}`);
    return total;
  }

  async verifyTotalBuyer(options) {
    return this.verifyCalculatedTotal(/Total Buyer/i, options);
  }

  async verifyTotalReseller(options) {
    return this.verifyCalculatedTotal(/Total Reseller/i, options);
  }

  async clickAddSection() {
    const dialog = this.getFormDialog();
    const addSection = dialog.getByRole('button', { name: SELECTORS.BUTTONS.ADD_SECTION });
    const addAddon = dialog.getByRole('button', { name: /Add addon/i });

    if (await addSection.isVisible().catch(() => false)) {
      await addSection.click();
    } else {
      await addAddon.click();
    }
    await this.page.waitForTimeout(500);
    logger.info('Clicked Add Section');
  }

  async verifyDeleteButtonDisabledInitially() {
    const dialog = this.getFormDialog();
    const deleteBtn = dialog
      .getByRole('button', { name: SELECTORS.BUTTONS.DELETE })
      .or(dialog.getByRole('button', { name: /Remove addon/i }))
      .first();

    await expect(deleteBtn).toBeVisible({ timeout: 10000 });

    const isDisabled = await deleteBtn.isDisabled().catch(() => false);
    const ariaDisabled = (await deleteBtn.getAttribute('aria-disabled')) === 'true';
    const notSelectable = await deleteBtn.evaluate((el) => {
      const style = window.getComputedStyle(el);
      return (
        el.hasAttribute('disabled') ||
        el.getAttribute('aria-disabled') === 'true' ||
        style.pointerEvents === 'none' ||
        style.cursor === 'not-allowed' ||
        el.className.includes('opacity-50') ||
        el.className.includes('cursor-not-allowed')
      );
    });

    expect(isDisabled || ariaDisabled || notSelectable).toBe(true);
    logger.info('Delete button is disabled/not selectable initially');
  }

  async clickAddVendor() {
    const dialog = this.getFormDialog();
    const addVendorBtn = dialog.getByRole('button', { name: SELECTORS.BUTTONS.ADD_VENDOR });

    await expect(addVendorBtn).toBeEnabled({ timeout: 10000 });
    await addVendorBtn.click();
    await this.page.waitForTimeout(500);
    logger.info('Clicked Add Vendor');
  }

  async cleanupInvalidFormRows() {
    const dialog = this.getFormDialog();

    const sampleFields = dialog.getByRole('textbox', { name: /Enter sample link URL/i });
    for (let i = (await sampleFields.count()) - 1; i >= 0; i--) {
      const field = sampleFields.nth(i);
      const value = ((await field.inputValue().catch(() => '')) || '').trim();
      if (value) {
        continue;
      }

      const removeBtn = field
        .locator('xpath=ancestor::*[self::div][1]')
        .getByRole('button', { name: /Remove item/i });
      if (await removeBtn.isVisible().catch(() => false)) {
        await removeBtn.click();
        await this.page.waitForTimeout(300);
      }
    }

    const emptyVendorButtons = dialog.getByRole('button', { name: /^Select a Vendor$/i });
    const emptyVendorCount = await emptyVendorButtons.count();
    for (let i = emptyVendorCount - 1; i > 0; i -= 1) {
      const removeVendor = dialog.getByRole('button', { name: /Remove vendor/i }).nth(i);
      if (await removeVendor.isVisible().catch(() => false)) {
        await removeVendor.scrollIntoViewIfNeeded();
        await removeVendor.click();
        await this.page.waitForTimeout(300);
      }
    }
  }

  async waitForCreateEnabled(timeout = 30000) {
    const createBtn = await this.getCreateButton();

    await expect
      .poll(
        async () => createBtn.isEnabled().catch(() => false),
        {
          timeout,
          intervals: [500, 1000, 2000],
          message: 'Create button stayed disabled — required fields may be incomplete'
        }
      )
      .toBe(true);
  }

  async finalizeVendorSectionForCreate() {
    await this.verifyDeleteButtonDisabledInitially();
    await this.cleanupInvalidFormRows();
    await this.waitForCreateEnabled();
  }

  async getCreateButton() {
    const dialog = await this.ensureFormDialogOpen();
    const createBtn = dialog.getByRole('button', { name: SELECTORS.BUTTONS.CREATE });
    await expect(createBtn).toBeVisible({ timeout: 10000 });
    await createBtn.scrollIntoViewIfNeeded();
    return createBtn;
  }

  async clickCreate() {
    await this.cleanupInvalidFormRows();
    await this.waitForCreateEnabled();
    const createBtn = await this.getCreateButton();
    await createBtn.evaluate((element) => {
      element.click();
    });
    logger.info('Clicked Create');
  }

  async clickCreateWithoutSubmit() {
    const createBtn = await this.getCreateButton();
    await expect(this.getFormDialog()).toBeVisible();

    const enabled = await createBtn.isEnabled().catch(() => false);
    if (enabled) {
      // Status + valid URL can enable Create before vendor/pricing are filled.
      // Positive URL-only tests must not click — that would submit a draft record.
      logger.info(
        'Create enabled with partial form — URL validation verified without clicking Create'
      );
      return;
    }

    await expect(createBtn).toBeDisabled();
    logger.info('Create verified disabled — form not submitted');
  }

  rowByWebsite(website) {
    const needle = String(website).replace(/^https?:\/\//, '');
    return this.page.locator(`tr:has-text("${needle}")`).first();
  }

  getFilterPanel() {
    return this.page
      .getByRole('dialog')
      .filter({ has: this.page.getByRole('heading', { name: /^filters$/i }) })
      .last();
  }

  async openFilterPanel() {
    const panel = this.getFilterPanel();
    if (await panel.isVisible().catch(() => false)) {
      return panel;
    }

    const filterBtn = this.page.getByRole('button', {
      name: SELECTORS.BUTTONS.FILTER
    });
    await expect(filterBtn).toBeVisible({ timeout: 10000 });
    await filterBtn.click();
    await expect(panel).toBeVisible({ timeout: 10000 });
    await expect(panel.locator(SELECTORS.FILTERS.SITE_ID)).toBeVisible({
      timeout: 10000
    });
    logger.info('Publishers Website filter panel opened');
    return panel;
  }

  async verifyFilterLabelVisible(label, scrollAnchorSelector) {
    await this.ensureFilterPanelReady();
    const panel = this.getFilterPanel();
    const pattern = new RegExp(
      `^${PublishersWebsitePage.escapeRegex(label)}$`,
      'i'
    );

    if (scrollAnchorSelector) {
      const anchor = panel.locator(scrollAnchorSelector);
      await this.scrollWithinFilterPanel(anchor);
    }

    const labelLocator = await this.scrollFilterPanelToText(pattern);
    await expect(labelLocator).toBeVisible({ timeout: 10000 });
  }

  async isVendorFilterPortalOpen() {
    const vendorSearch = this.page.getByPlaceholder('Search for an option...');
    const showAll = this.page.getByText('Show All', { exact: true });
    return (
      (await vendorSearch.isVisible().catch(() => false)) &&
      (await showAll.isVisible().catch(() => false))
    );
  }

  getFilterCheckboxPopover() {
    return this.page
      .locator('div')
      .filter({ has: this.page.getByRole('textbox', { name: /^Search\.\.\.$/i }) })
      .filter({ has: this.page.locator('input[type=checkbox]') })
      .last();
  }

  async isFilterCheckboxPopoverOpen() {
    const search = this.page.getByRole('textbox', { name: /^Search\.\.\.$/i }).last();
    if (!(await search.isVisible().catch(() => false))) {
      return false;
    }

    return (await this.getFilterCheckboxPopover().locator('input[type=checkbox]').count()) > 0;
  }

  async countFilterCheckboxPopoverOptions() {
    return this.page.evaluate(() => {
      const search = [...document.querySelectorAll('input')].find(
        (input) =>
          input.offsetParent !== null &&
          (input.getAttribute('placeholder') === 'Search...' ||
            input.getAttribute('aria-label') === 'Search...')
      );
      if (!search) {
        return 0;
      }

      let root = search.parentElement;
      for (let depth = 0; depth < 4 && root; depth += 1) {
        const count = [...root.querySelectorAll('input[type=checkbox]')].filter(
          (checkbox) => checkbox.offsetParent !== null
        ).length;
        if (count > 0) {
          return count;
        }
        root = root.parentElement;
      }

      return 0;
    });
  }

  async closeFilterDropdownTrigger(trigger) {
    const visible = await trigger.isVisible().catch(() => false);
    if (!visible) {
      return;
    }

    const expanded = await trigger.getAttribute('aria-expanded').catch(() => null);
    if (expanded !== 'true') {
      return;
    }

    await trigger.click({ force: true, timeout: 3000 }).catch(() => {});
    await expect
      .poll(async () => (await trigger.getAttribute('aria-expanded')) !== 'true', {
        timeout: 3000
      })
      .toBeTruthy()
      .catch(() => {});
  }

  async dismissCheckboxPopover() {
    if (!(await this.isFilterCheckboxPopoverOpen())) {
      return;
    }

    const panel = this.getFilterPanel();
    await panel
      .locator(SELECTORS.FILTERS.SITE_ID)
      .click({ force: true })
      .catch(() => {});

    await this.getFilterCheckboxPopover()
      .waitFor({ state: 'hidden', timeout: 3000 })
      .catch(() => {});
  }

  async dismissFilterOverlay() {
    const panel = this.getFilterPanel();
    const dateGrid = this.page.locator('[role="grid"]:visible').last();

    await this.dismissCheckboxPopover();

    if (await this.isVendorFilterPortalOpen()) {
      await panel
        .locator(SELECTORS.FILTERS.SITE_ID)
        .click({ force: true })
        .catch(() => {});
      await this.page
        .getByPlaceholder('Search for an option...')
        .waitFor({ state: 'hidden', timeout: 3000 })
        .catch(() => {});
    }

    for (let attempt = 0; attempt < 5; attempt += 1) {
      const expanded = panel.locator('button[aria-expanded="true"]').first();
      if ((await expanded.count()) === 0) {
        break;
      }

      const closed = await expanded
        .click({ force: true, timeout: 2000 })
        .then(() => true)
        .catch(() => false);
      if (!closed) {
        break;
      }

      await expect
        .poll(async () => (await expanded.getAttribute('aria-expanded')) !== 'true', {
          timeout: 2000
        })
        .toBeTruthy()
        .catch(() => {});
    }

    if (await dateGrid.isVisible().catch(() => false)) {
      await panel
        .locator(SELECTORS.FILTERS.SITE_ID)
        .click({ force: true })
        .catch(() => {});
      await dateGrid.waitFor({ state: 'hidden', timeout: 3000 }).catch(() => {});
    }
  }

  async ensureFilterPanelReady() {
    const panel = this.getFilterPanel();
    if (!(await panel.isVisible().catch(() => false))) {
      await this.openFilterPanel();
      return;
    }

    const siteId = panel.locator(SELECTORS.FILTERS.SITE_ID);
    if (!(await siteId.isVisible().catch(() => false))) {
      await this.openFilterPanel();
    }
  }

  async scrollFilterPanelToTop() {
    const panel = this.getFilterPanel();
    const scrollable = panel
      .locator('[class*="overflow-y-auto"], [class*="overflow-y-scroll"]')
      .last();

    await scrollable
      .evaluate((element) => {
        element.scrollTop = 0;
      })
      .catch(async () => {
        await panel.evaluate((element) => {
          const node =
            element.querySelector('[class*="overflow-y-auto"]') || element;
          node.scrollTop = 0;
        });
      });
  }

  getVendorsFilterClearButton() {
    const panel = this.getFilterPanel();
    return panel
      .locator(SELECTORS.FILTERS.SITE_ID)
      .locator('xpath=ancestor::div[1]/parent::div/following-sibling::div[1]')
      .getByRole('button', { name: 'Clear' });
  }

  async fillSiteIdFilter(value = '12345') {
    await this.ensureFilterPanelReady();
    await this.dismissFilterOverlay();
    await this.scrollFilterPanelToTop();

    const panel = this.getFilterPanel();
    const siteIdInput = panel
      .locator(SELECTORS.FILTERS.SITE_ID)
      .or(panel.getByRole('textbox', { name: /Site ID/i }))
      .first();

    await expect(siteIdInput).toBeVisible({ timeout: 10000 });
    await siteIdInput.fill(String(value), { force: true });
    await expect(siteIdInput).toHaveValue(String(value));
    logger.info(`Site ID filter set to: ${value}`);
    return siteIdInput;
  }

  getVendorFilterPortalRoot() {
    const search = this.page.getByPlaceholder('Search for an option...');
    return search.locator(
      'xpath=ancestor::div[.//div[contains(@class,"edit-columns-outreach")]][1]'
    );
  }

  getVendorFilterPortal() {
    return this.getVendorFilterPortalRoot().locator('.edit-columns-outreach').last();
  }

  async scrollWithinFilterPanel(locator) {
    if ((await locator.count()) === 0) {
      return;
    }

    await locator.first().evaluate((element) => {
      element.scrollIntoView({ block: 'center', inline: 'nearest' });
    });
  }

  async scrollFilterPanelToText(text) {
    const panel = this.getFilterPanel();
    const pattern =
      text instanceof RegExp ? text : new RegExp(PublishersWebsitePage.escapeRegex(text), 'i');
    const scrollable = panel
      .locator('[class*="overflow-y-auto"], [class*="overflow-y-scroll"]')
      .last();

    await expect
      .poll(async () => {
        const target = panel.getByText(pattern).first();
        if ((await target.count()) === 0) {
          return false;
        }

        if (await target.isVisible().catch(() => false)) {
          return true;
        }

        await scrollable
          .evaluate((element) => {
            element.scrollTop += 500;
          })
          .catch(async () => {
            await panel.evaluate((element) => {
              const node =
                element.querySelector('[class*="overflow-y-auto"]') || element;
              node.scrollTop += 500;
            });
          });
        return false;
      }, { timeout: 10000 })
      .toBeTruthy();

    const target = panel.getByText(pattern).first();
    await this.scrollWithinFilterPanel(target);
    return target;
  }

  async clickFilterControl(locator) {
    await this.scrollWithinFilterPanel(locator);
    await locator.evaluate((element) => {
      element.click();
    });
  }

  async verifyFilterTextbox(selector, value = '1') {
    await this.ensureFilterPanelReady();
    const panel = this.getFilterPanel();
    const input =
      typeof selector === 'string' && selector.startsWith('#')
        ? panel.locator(selector)
        : panel.getByRole('textbox', { name: selector }).first();

    await expect(input).toBeVisible({ timeout: 10000 });
    await input.fill(String(value), { force: true });
    await expect(input).toHaveValue(String(value));
  }

  async verifyFilterMetricRange(minSelector, maxSelector) {
    await this.ensureFilterPanelReady();
    const panel = this.getFilterPanel();
    const minInput = panel.locator(minSelector);

    await this.scrollWithinFilterPanel(minInput);
    await this.verifyFilterTextbox(minSelector, '1');
    await this.verifyFilterTextbox(maxSelector, '10');
  }

  getFilterBlockByLabel(label) {
    const panel = this.getFilterPanel();
    const labelLocator = panel
      .getByText(
        new RegExp(`^${PublishersWebsitePage.escapeRegex(label)}$`, 'i'),
        { exact: true }
      )
      .first();

    return labelLocator.locator(
      'xpath=ancestor::*[self::div or self::section or self::fieldset][position()<=5][last()]'
    );
  }

  async verifyFilterRangeByLabel(label) {
    await this.ensureFilterPanelReady();
    await this.scrollFilterPanelToText(label);
    const block = this.getFilterBlockByLabel(label);
    const minInput = block.locator('input[placeholder="Min"]').first();
    const maxInput = block.locator('input[placeholder="Max"]').first();

    await this.scrollWithinFilterPanel(block.getByText(label, { exact: true }).first());
    await expect(minInput).toBeVisible({ timeout: 10000 });
    await expect(maxInput).toBeVisible({ timeout: 10000 });
    await minInput.fill('5', { force: true });
    await maxInput.fill('15', { force: true });
    await expect(minInput).toHaveValue('5');
    await expect(maxInput).toHaveValue('15');
  }

  async getFilterDropdownTrigger(buttonName, label) {
    await this.ensureFilterPanelReady();
    const panel = this.getFilterPanel();
    const pattern =
      buttonName instanceof RegExp ? buttonName : new RegExp(buttonName, 'i');
    let trigger = panel.locator('button').filter({ hasText: pattern }).first();

    if (label) {
      await this.scrollFilterPanelToText(label);
      const scope = this.getFilterBlockByLabel(label);
      trigger = scope.locator('button').filter({ hasText: pattern }).first();
    }

    if ((await trigger.count()) === 0) {
      trigger = panel.getByRole('button', { name: pattern }).first();
    }

    if ((await trigger.count()) === 0) {
      trigger = panel.locator('button').filter({ hasText: pattern }).first();
    }

    await expect(trigger).toBeVisible({ timeout: 10000 });
    return trigger;
  }

  getOpenFilterListbox() {
    return this.page.locator('[role="listbox"]:visible').last();
  }

  async getFilterDropdownListbox(trigger) {
    const controls = await trigger.getAttribute('aria-controls');
    if (controls) {
      const linkedListbox = this.page.locator(`#${controls}`);
      if ((await linkedListbox.count()) > 0) {
        return linkedListbox;
      }
    }

    return this.getOpenFilterListbox();
  }

  async getFilterDropdownOptions(trigger) {
    const skip = /^---$|no results found/i;
    const listbox = await this.getFilterDropdownListbox(trigger);
    const locators = listbox.locator('[role="option"], [role="menuitem"]');
    const count = await locators.count();
    const options = [];

    for (let i = 0; i < count; i++) {
      const item = locators.nth(i);
      const text = ((await item.textContent()) || '').trim();
      if (!text || skip.test(text)) continue;
      options.push({ item, text });
    }

    return options;
  }

  async waitForFilterDropdownOpen(trigger) {
    await expect
      .poll(async () => {
        const expanded = await trigger.getAttribute('aria-expanded');
        const listboxOpen = await this.page
          .locator('[role="listbox"]:visible')
          .last()
          .isVisible()
          .catch(() => false);
        const checkboxPopoverOpen = await this.isFilterCheckboxPopoverOpen();
        const vendorPortalOpen = await this.isVendorFilterPortalOpen();

        return (
          expanded === 'true' ||
          listboxOpen ||
          checkboxPopoverOpen ||
          vendorPortalOpen
        );
      })
      .toBeTruthy();
  }

  async selectFilterCheckboxPopoverOption(value = 'first') {
    await expect(this.page.getByRole('textbox', { name: /^Search\.\.\.$/i }).last())
      .toBeVisible({ timeout: 10000 });

    await expect
      .poll(async () => this.countFilterCheckboxPopoverOptions(), { timeout: 15000 })
      .toBeGreaterThan(0);

    const pickFirst = !value || value === 'first';
    if (!pickFirst) {
      const search = this.page.getByRole('textbox', { name: /^Search\.\.\.$/i }).last();
      await search.fill(String(value));
      await expect
        .poll(async () => this.countFilterCheckboxPopoverOptions(), { timeout: 5000 })
        .toBeGreaterThan(0);
    }

    const selectedText = await this.page.evaluate((optionValue) => {
      const search = [...document.querySelectorAll('input')].find(
        (input) =>
          input.offsetParent !== null &&
          (input.getAttribute('placeholder') === 'Search...' ||
            input.getAttribute('aria-label') === 'Search...')
      );
      if (!search) {
        return '';
      }

      let root = search.parentElement;
      for (let depth = 0; depth < 4 && root; depth += 1) {
        const checkboxes = [...root.querySelectorAll('input[type=checkbox]')].filter(
          (checkbox) => checkbox.offsetParent !== null
        );
        if (!checkboxes.length) {
          root = root.parentElement;
          continue;
        }

        const pickFirstOption = !optionValue || optionValue === 'first';
        let target = checkboxes[0];

        if (!pickFirstOption) {
          const matched = checkboxes.find((checkbox) => {
            const row =
              checkbox.closest('[class*="cursor-pointer"]') ||
              checkbox.parentElement?.parentElement;
            return row && new RegExp(optionValue, 'i').test((row.textContent || '').trim());
          });
          if (matched) {
            target = matched;
          }
        }

        const row =
          target.closest('[class*="cursor-pointer"]') ||
          target.parentElement?.parentElement;
        (row || target).click();
        return ((row || target).textContent || '').trim().split('\n')[0];
      }

      return '';
    }, pickFirst ? 'first' : String(value));

    if (!selectedText) {
      throw new Error('No checkbox options found in filter popover');
    }

    logger.info(`Selected filter checkbox option: ${selectedText}`);
    return selectedText;
  }

  async selectFilterListboxOption(trigger, value = 'first') {
    let selectedText = '';
    const pickFirst = !value || value === 'first';
    let options = [];

    await expect
      .poll(async () => {
        options = await this.getFilterDropdownOptions(trigger);
        return options.length;
      }, { timeout: 15000 })
      .toBeGreaterThan(0);

    if (!pickFirst) {
      const matched = await this.clickVisibleOption(
        value,
        await this.getFilterDropdownListbox(trigger)
      );
      if (matched) {
        selectedText = String(value);
      }
    }

    if (!selectedText) {
      await options[0].item.evaluate((element) => element.click());
      selectedText = options[0].text;
      logger.info(`Selected filter dropdown option: ${selectedText}`);
    }

    return selectedText;
  }

  async clickVendorFilterOption(portal, optionText) {
    const scrollContainer = portal.locator('.dropdown-container');
    const optionItem = scrollContainer
      .getByRole('listitem')
      .filter({
        has: this.page.getByText(
          new RegExp(`^${PublishersWebsitePage.escapeRegex(optionText)}$`, 'i'),
          { exact: true }
        )
      })
      .first();

    await expect
      .poll(async () => optionItem.count(), { timeout: 15000 })
      .toBeGreaterThan(0);

    await scrollContainer.evaluate((container, label) => {
      const items = [...container.querySelectorAll('li')].filter(
        (item) => item.offsetParent !== null
      );
      const target =
        items.find((item) =>
          new RegExp(`^${label}$`, 'i').test((item.textContent || '').trim())
        ) || items[0];
      target?.scrollIntoView({ block: 'center' });
    }, optionText);

    const clickTargets = [
      optionItem.locator('.label').first(),
      optionItem.locator('.dropdown-children').first(),
      optionItem.locator('img').last(),
      optionItem
    ];

    for (const target of clickTargets) {
      if ((await target.count()) === 0) {
        continue;
      }

      const box = await target.boundingBox();
      if (box) {
        await this.page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
      } else {
        await target.click({ force: true, timeout: 3000 }).catch(() => {});
      }

      if (await this.getVendorsFilterClearButton().isEnabled().catch(() => false)) {
        return;
      }
    }

    throw new Error(`Unable to select vendor filter option: ${optionText}`);
  }

  async selectFilterVendorsOption(value = 'first') {
    const search = this.page.getByPlaceholder('Search for an option...');
    await expect(search).toBeVisible({ timeout: 10000 });

    const portal = this.getVendorFilterPortal();
    const optionText = !value || value === 'first' ? 'Admin' : String(value);

    if (value && value !== 'first') {
      await search.fill(optionText);
      await expect
        .poll(async () => portal.locator('.dropdown-children').count(), { timeout: 5000 })
        .toBeGreaterThan(0);
    }

    await this.clickVendorFilterOption(portal, optionText);

    await expect
      .poll(async () => this.getVendorsFilterClearButton().isEnabled().catch(() => false), {
        timeout: 15000
      })
      .toBeTruthy();

    logger.info(`Selected vendors filter option: ${optionText}`);
    return optionText;
  }

  async selectFilterMultiSelectDropdown(buttonName, label, value = 'first') {
    const trigger = await this.getFilterDropdownTrigger(buttonName, label);
    const isVendors = label === 'Vendors';
    const usesListbox =
      label === 'Addon' || label === 'Price Type' || /in percentage/i.test(String(buttonName));

    if (isVendors) {
      await this.fillSiteIdFilter('12345');
      await this.scrollFilterPanelToText('Vendors');
    }

    await this.dismissFilterOverlay();
    await this.clickFilterControl(trigger);
    await this.waitForFilterDropdownOpen(trigger);

    if (isVendors) {
      const selected = await this.selectFilterVendorsOption(value);
      await this.closeFilterDropdownTrigger(trigger);
      await this.page
        .getByPlaceholder('Search for an option...')
        .waitFor({ state: 'hidden', timeout: 3000 })
        .catch(() => {});
      return selected;
    }

    if (usesListbox) {
      const selected = await this.selectFilterListboxOption(trigger, value);
      await this.dismissFilterOverlay();
      return selected;
    }

    const selected = await this.selectFilterCheckboxPopoverOption(value);
    await this.dismissCheckboxPopover();
    return selected;
  }

  async verifyVendorsFilterVisible() {
    await this.ensureFilterPanelReady();
    await this.scrollFilterPanelToText('Vendors');

    const panel = this.getFilterPanel();
    const trigger = panel
      .locator('button')
      .filter({ hasText: SELECTORS.FILTERS.DROPDOWNS.VENDORS })
      .first();

    await expect(trigger).toBeVisible({ timeout: 10000 });
    logger.info('Vendors filter field verified (dropdown selection skipped)');
  }

  async verifyFilterDropdownOpens(buttonName, label, value = 'first') {
    await this.selectFilterMultiSelectDropdown(buttonName, label, value);
  }

  async verifyFilterDatePicker(index = 0) {
    await this.ensureFilterPanelReady();
    const panel = this.getFilterPanel();
    const dateBtn = panel
      .getByRole('button', { name: SELECTORS.FILTERS.DATE_PICKER })
      .nth(index);

    await expect(dateBtn).toBeVisible({ timeout: 10000 });
    await this.clickFilterControl(dateBtn);

    const picker = this.page
      .locator('[role="grid"], [class*="calendar"], .rdp, [data-radix-popper-content-wrapper]')
      .last();
    await expect(picker).toBeVisible({ timeout: 10000 });
    await this.dismissFilterOverlay();
  }

  async scrollFilterPanelToFooter() {
    const panel = this.getFilterPanel();
    const footer = panel.locator('footer, [role="contentinfo"]').last();
    await this.scrollWithinFilterPanel(footer);
    return footer;
  }

  async clickFilterActionButton(button) {
    await this.dismissFilterOverlay();
    await this.scrollFilterPanelToFooter();
    await this.scrollWithinFilterPanel(button);
    await expect(button).toBeVisible({ timeout: 10000 });
    await expect(button).toBeEnabled({ timeout: 10000 });
    await this.clickFilterControl(button);
  }

  async verifyFilterActionButtons() {
    await this.ensureFilterPanelReady();
    await this.dismissFilterOverlay();

    const panel = this.getFilterPanel();
    const applyBtn = panel.getByRole('button', { name: SELECTORS.BUTTONS.APPLY });
    const clearBtn = panel.getByRole('button', {
      name: SELECTORS.BUTTONS.CLEAR_FILTERS
    });
    const siteIdInput = panel.getByRole('textbox', { name: /Site ID/i });

    await expect(applyBtn).toBeVisible({ timeout: 10000 });
    await expect(clearBtn).toBeVisible({ timeout: 10000 });

    await this.scrollWithinFilterPanel(siteIdInput);
    await siteIdInput.fill('99999', { force: true });
    await expect(siteIdInput).toHaveValue('99999');

    await this.clickFilterActionButton(applyBtn);
    logger.info('Publishers Website filter Apply button clicked');

    await expect(panel).toBeHidden({ timeout: 15000 });
    await this.page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});

    await this.openFilterPanel();
    const reopenedPanel = this.getFilterPanel();
    const reopenedSiteId = reopenedPanel.getByRole('textbox', { name: /Site ID/i });
    const reopenedClearBtn = reopenedPanel.getByRole('button', {
      name: SELECTORS.BUTTONS.CLEAR_FILTERS
    });

    await expect(reopenedSiteId).toHaveValue('99999');
    await this.clickFilterActionButton(reopenedClearBtn);
    logger.info('Publishers Website filter Clear Filters button clicked');
    await expect(reopenedSiteId).toHaveValue('');
  }
}

module.exports = PublishersWebsitePage;
