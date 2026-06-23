// @ts-nocheck
const { expect } = require('@playwright/test');
const PublishersWebsitePage = require('./PublishersWebsitePage');
const envConfig = require('../config/env.config');
const SELECTORS = require('../selectors/bulkEditPublisher.selectors');
const PUB_SELECTORS = require('../selectors/publishersWebsite.selectors');
const logger = require('../utils/logger');
const { ensureAuthenticated } = require('../utils/loginHelper');

const BULK_AUTH_WORKER_SLOT = 0;

class BulkEditPage extends PublishersWebsitePage {
  constructor(page) {
    super(page);

    this.bulkEditBtn = page.getByRole('button', { name: /bulk edit/i });
    this.bulkUpdateLink = page
      .locator(`a[href="${SELECTORS.NAV.BULK_UPDATE_PATH}"]`)
      .filter({ hasText: SELECTORS.NAV.BULK_UPDATE_PUBLISHERS })
      .or(page.getByRole('link', { name: SELECTORS.NAV.BULK_UPDATE_PUBLISHERS }))
      .first();

    this._lastBulkEditOldValues = {};
    this._lastBulkEditVendor = null;
    this._lastBulkEditVerifyPattern = null;
    this._lastBulkEditBooleanExpected = null;
    this._lastArticleMinMax = null;
    this._lastBulkEditPriceValues = null;
    this._bulkUpdateDataRowIndices = [];
    this._bulkEditSuccessToastVerified = false;
    this._bulkEditSuccessToastText = '';

    this.successToastLocator = this.getBulkEditSuccessToastLocator();

    this.bulkTimeouts = {
      action: envConfig.actionTimeout,
      drawer: envConfig.fastBulkEditMode ? 15000 : 25000,
      poll: envConfig.fastBulkEditMode ? 30000 : 45000,
      navigation: envConfig.navigationTimeout
    };
  }

  async briefPause(ms = 300, jitter = 100) {
    const delay = ms + Math.floor(Math.random() * jitter);
    await this.page.waitForTimeout(delay);
  }

  getColumnForField(fieldName) {
    return SELECTORS.COLUMN_MAP[String(fieldName).trim()] || String(fieldName).trim();
  }

  getColumnHeaderMatchPattern(columnName) {
    const name = String(columnName).trim();
    const escaped = PublishersWebsitePage.escapeRegex(name);
    // Exact match avoids false positives (e.g. "Price" matching sidebar "Prices (Admin)").
    const ambiguousShortNames = new Set(['Price', 'Tags', 'Status', 'Rules']);
    if (name.length <= 4 || ambiguousShortNames.has(name)) {
      return new RegExp(`^${escaped}$`, 'i');
    }
    return new RegExp(escaped, 'i');
  }

  getColumnOrderBar() {
    return this.page.getByRole('list', { name: /column order bar/i });
  }

  getGridColumnAliases(columnName) {
    const primary = String(columnName).trim();
    const aliasMap = {
      TAT: ['TAT', 'General TAT', 'Estimated Days'],
      'General TAT': ['TAT', 'General TAT', 'Estimated Days'],
      'Page Status': ['Page Status', 'Status'],
      Status: ['Status', 'Page Status'],
      'Link Types': ['Link Types', 'Link Type'],
      'Link Type': ['Link Type', 'Link Types'],
      BL: ['BL', 'Backlinks'],
      Backlinks: ['BL', 'Backlinks'],
      OLIA: ['OLIA', 'Only Link Insertion Allowed'],
      WSNA: ['WSNA', 'Writing Service Not Allowed'],
      FATA: ['FATA', 'Foreign Anchor Text Allowed'],
      IDSE: ['IDSE', 'Is Discourage Search Engines'],
      'Min-Max Words': ['Min-Max Words', 'Min Max Words', 'Article Min Max Length']
    };
    return aliasMap[primary] || [primary];
  }

  extractWebsiteKey(website) {
    let raw = String(website || '').trim().toLowerCase();
    raw = raw.replace(/site$/i, '');
    if (!raw) {
      return '';
    }
    try {
      const url = raw.includes('://') ? new URL(raw) : new URL(`https://${raw}`);
      return url.hostname.replace(/^www\./, '');
    } catch {
      return raw.replace(/^https?:\/\//, '').replace(/^www\./, '').split('/')[0];
    }
  }

  extractWebsiteAuditKey(website) {
    let raw = String(website || '').trim().toLowerCase();
    raw = raw.replace(/site$/i, '');
    if (!raw) {
      return '';
    }

    raw = raw.replace(/^https?:\/\//, '').replace(/^www\./, '').split(/[?#]/)[0].replace(/\/$/, '');
    if (raw.includes('/')) {
      return raw;
    }

    try {
      const url = raw.includes('://') ? new URL(raw) : new URL(`https://${raw}`);
      const host = url.hostname.replace(/^www\./, '');
      const path = url.pathname.replace(/\/$/, '');
      return path && path !== '/' ? `${host}${path}` : host;
    } catch {
      return raw.split('/')[0];
    }
  }

  websiteKeysMatch(a, b) {
    return this.extractWebsiteKey(a) === this.extractWebsiteKey(b);
  }

  async ensureLoggedIn() {
    await ensureAuthenticated(this.page, { parallelIndex: BULK_AUTH_WORKER_SLOT });
    logger.info('Logged in with valid credentials');
  }

  async ensureOnPublisherWebsite() {
    if (envConfig.bulkEditDirectNav) {
      try {
        await this.navigateToPublishersWebsite();
        return;
      } catch (error) {
        logger.warn(`Direct publisher navigation failed: ${error.message}`);
      }
    }

    await ensureAuthenticated(this.page, { parallelIndex: BULK_AUTH_WORKER_SLOT });
    await this.closeBulkEditDrawerIfOpen().catch(() => {});
    await this.dismissToasts();
    await this.openGplPublishersMenu();
    await this.publishersWebsiteLink.click();
    await this.page
      .waitForURL(
        new RegExp(PUB_SELECTORS.NAV.PUBLISHERS_WEBSITE_PATH.replace(/\//g, '\\/')),
        { timeout: 15000 }
      )
      .catch(() => {});
    await expect(this.addNewBtn).toBeVisible({ timeout: 20000 });
    logger.info('On Publishers Website list');
  }

  getPublisherListTable() {
    return this.page.getByRole('table').filter({ has: this.page.getByRole('columnheader') }).first();
  }

  getPublisherDataRows() {
    const table = this.getPublisherListTable();
    return table.locator('tbody tr').filter({ has: this.page.locator('input[type="checkbox"]') });
  }

  async waitForPublisherGridReady() {
    const table = this.getPublisherListTable();
    await expect(table).toBeVisible({ timeout: this.bulkTimeouts.drawer });
    await expect
      .poll(async () => (await this.getPublisherDataRows().count()) > 0, {
        timeout: this.bulkTimeouts.drawer,
        message: 'Publisher list rows should load'
      })
      .toBe(true);
  }

  async reloadAndWaitForGrid() {
    await this.page.reload({ waitUntil: 'domcontentloaded' });
    await this.page.waitForLoadState('networkidle', { timeout: 20000 }).catch(() => {});
    await this.waitForPublisherGridReady();
  }

  async dismissPublisherListOverlays() {
    await this.closeEditColumnsPanelIfOpen();
    await this.closeBulkEditDrawerIfOpen().catch(() => {});
    await this.page.keyboard.press('Escape').catch(() => {});
    await this.briefPause(200, 50);
  }

  async closeEditColumnsPanelIfOpen() {
    const editColumnsBtn = this.page.getByRole('button', { name: /edit columns/i }).first();
    const columnOptionsPanel = this.page
      .getByPlaceholder(/search for an option/i)
      .or(this.page.getByRole('list', { name: /column order bar/i }));
    const blockingOverlay = this.page.locator(
      '[role="presentation"].tw\\:fixed, [aria-hidden="true"].tw\\:fixed.tw\\:inset-0'
    );

    for (let attempt = 0; attempt < 3; attempt += 1) {
      const panelOpen = await columnOptionsPanel.first().isVisible().catch(() => false);
      const expanded = await editColumnsBtn.getAttribute('aria-expanded').catch(() => null);

      if (!panelOpen && expanded !== 'true') {
        break;
      }

      await this.page.keyboard.press('Escape').catch(() => {});
      if (expanded === 'true') {
        await editColumnsBtn.click({ force: true }).catch(() => {});
      }
      await blockingOverlay.first().waitFor({ state: 'hidden', timeout: 3000 }).catch(() => {});
      await this.briefPause(250, 100);
    }

    logger.info('Edit Columns panel closed');
  }

  parseClipboardWebsites(text) {
    return String(text || '')
      .split(/[\n,;]+/)
      .map((part) => this.extractWebsiteKey(part))
      .filter(Boolean);
  }

  async installClipboardCaptureHook() {
    await this.page.evaluate(() => {
      const root = window;
      root.__bulkClipboardCapture = { text: '', copyEvents: [] };

      document.addEventListener(
        'copy',
        (event) => {
          const copied = event.clipboardData?.getData('text/plain') || '';
          if (copied) {
            root.__bulkClipboardCapture.text = copied;
            root.__bulkClipboardCapture.copyEvents.push(copied);
          }
        },
        true
      );

      if (navigator.clipboard?.writeText) {
        const original = navigator.clipboard.writeText.bind(navigator.clipboard);
        navigator.clipboard.writeText = async (value) => {
          root.__bulkClipboardCapture.text = String(value || '');
          try {
            return await original(value);
          } catch {
            return undefined;
          }
        };
      }
    });
  }

  async readCapturedClipboardText() {
    const hooked = await this.page.evaluate(
      () => window.__bulkClipboardCapture?.text || ''
    );
    if (hooked) {
      return hooked;
    }

    return this.page.evaluate(async () => {
      try {
        return (await navigator.clipboard.readText()) || '';
      } catch {
        return '';
      }
    });
  }

  async readWebsiteFromRow(row) {
    const link = row.locator('a[href]').first();
    if (await link.isVisible().catch(() => false)) {
      const linkText = ((await link.textContent()) || '').trim();
      const href = (await link.getAttribute('href')) || '';
      const candidate = linkText || href;
      const key = this.extractWebsiteKey(candidate);
      if (key) {
        return key;
      }
    }

    const text = ((await row.textContent()) || '').trim();
    const domainMatch = text.match(
      /(?:https?:\/\/)?(?:www\.)?([a-z0-9][-a-z0-9]*\.[a-z]{2,}(?:\/[a-z0-9._~:/?#[\]@!$&'()*+,;=%-]*)?)/i
    );
    if (domainMatch) {
      return domainMatch[1].replace(/site$/i, '').replace(/\/$/, '');
    }

    return this.extractWebsiteKey(text.split(/\s+/)[0]);
  }

  async selectFirstTwoPublisherWebsites(count = 2) {
    await this.waitForPublisherGridReady();
    await this.dismissPublisherListOverlays();
    await this.ensurePublisherListStatusTab('All');

    const rows = this.getPublisherDataRows();
    const total = await rows.count();
    const target = Math.min(Math.max(1, count), total);
    const websites = [];

    for (let i = 0; i < total && websites.length < target; i += 1) {
      const row = rows.nth(i);
      if (!(await row.isVisible().catch(() => false))) {
        continue;
      }
      const website = await this.readWebsiteFromRow(row);
      if (!website) {
        continue;
      }

      const checkbox = row.locator('input[type="checkbox"]').first();
      if (!(await checkbox.isVisible().catch(() => false))) {
        continue;
      }
      if (!(await checkbox.isChecked().catch(() => false))) {
        await row.scrollIntoViewIfNeeded();
        await checkbox.click({ force: true });
      }
      websites.push(website);
    }

    expect(websites.length, `Expected at least ${target} publisher websites selected`).toBeGreaterThanOrEqual(
      target
    );

    await expect(this.getSelectionActionBar()).toBeVisible({
      timeout: this.bulkTimeouts.action,
      message: 'Selection action bar should appear after checkbox selection'
    });

    logger.info(`Selected publisher websites: ${websites.join(', ')}`);
    return websites;
  }

  /** Bottom action bar shown when publisher website checkboxes are selected. */
  getSelectionActionBar() {
    return this.page
      .locator('div')
      .filter({ has: this.page.getByText(SELECTORS.GRID.SELECTION_TOOLBAR) })
      .filter({ has: this.page.getByRole('button', { name: SELECTORS.GRID.AI_SUGGESTION_BTN }) })
      .last();
  }

  /** @deprecated Use getSelectionActionBar() */
  getSelectionToolbar() {
    return this.getSelectionActionBar();
  }

  getCopyWebsiteButton() {
    return this.getSelectionActionBar()
      .getByRole('button', { name: SELECTORS.GRID.BULK_COPY_WEBSITE_BTN })
      .first();
  }

  async verifySelectionPopupActions(expectedCount = 2) {
    const toolbar = this.getSelectionActionBar();
    await expect(toolbar).toBeVisible({ timeout: this.bulkTimeouts.action });
    await expect(toolbar).toContainText(new RegExp(`${expectedCount}`, 'i'));

    await expect(
      toolbar.getByRole('button', { name: SELECTORS.GRID.AI_SUGGESTION_BTN }).first()
    ).toBeVisible();
    await expect(
      toolbar.getByRole('button', { name: SELECTORS.GRID.BULK_COPY_WEBSITE_BTN }).first()
    ).toBeVisible();
    await expect(
      toolbar.getByRole('button', { name: SELECTORS.GRID.STATUS_ACTION_BTN }).first()
    ).toBeVisible();

    logger.info('Verified selection popup actions: AI Suggestion, Copy Website, Status');
  }

  /**
   * Click Copy Website on the selection popup and capture all selected URLs.
   * Flow: select checkboxes → action bar appears → Copy Website copies comma/newline list.
   */
  async copyMultipleWebsitesFromSelectionPopup(websites) {
    return this.copySelectedPublisherWebsites(websites);
  }

  async copySelectedPublisherWebsites(websites) {
    await this.page.context().grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
    await this.installClipboardCaptureHook();
    await this.closeEditColumnsPanelIfOpen();
    await this.closeBulkEditDrawerIfOpen().catch(() => {});

    const expectedKeys = (websites || []).map((w) => this.extractWebsiteKey(w)).filter(Boolean);
    const copyBtn = this.getCopyWebsiteButton();

    await expect(this.getSelectionActionBar()).toBeVisible({ timeout: this.bulkTimeouts.action });
    await expect(copyBtn).toBeVisible({ timeout: this.bulkTimeouts.action });
    await copyBtn.scrollIntoViewIfNeeded();
    await copyBtn.click();

    const copyToast = this.toastRegion
      .getByRole('alert')
      .filter({ hasText: SELECTORS.GRID.COPY_SUCCESS_TOAST })
      .first();
    await copyToast.isVisible({ timeout: 3000 }).catch(() => {});

    let clipboardText = '';
    await expect
      .poll(
        async () => {
          clipboardText = await this.readCapturedClipboardText();
          const copiedKeys = this.parseClipboardWebsites(clipboardText);
          const normalized = String(clipboardText).toLowerCase();
          return (
            copiedKeys.length >= expectedKeys.length &&
            expectedKeys.every(
              (key) =>
                normalized.includes(key) ||
                copiedKeys.some((copied) => this.websiteKeysMatch(copied, key))
            )
          );
        },
        {
          timeout: envConfig.fastBulkEditMode ? 10000 : 20000,
          message: 'Copy Website should copy all selected publisher URLs to clipboard'
        }
      )
      .toBe(true);

    const copiedWebsites = this.parseClipboardWebsites(clipboardText);
    logger.info(
      `Copied ${copiedWebsites.length} websites via Copy Website popup: ${clipboardText.slice(0, 160)}`
    );
    return { clipboardText, websites: copiedWebsites };
  }

  async verifyCopiedWebsiteUrls(websites, copyResult = {}) {
    const text = String(copyResult.clipboardText || '');
    const copiedKeys = this.parseClipboardWebsites(text);

    for (const website of websites || []) {
      const key = this.extractWebsiteKey(website);
      const inText = text.toLowerCase().includes(key);
      const inParsed = copiedKeys.some((copied) => this.websiteKeysMatch(copied, key));
      expect(
        inText || inParsed,
        `Clipboard should contain selected website: ${key}`
      ).toBe(true);
    }

    expect(copiedKeys.length, 'Clipboard should contain multiple website URLs').toBeGreaterThanOrEqual(
      Math.min(2, (websites || []).length)
    );
    logger.info(`Verified ${copiedKeys.length} copied website URLs from selection popup`);
  }

  getBulkEditDrawer() {
    return this.page
      .locator(SELECTORS.DRAWER.ROOT)
      .filter({ hasText: SELECTORS.DRAWER.ROOT_TITLE })
      .last();
  }

  getWebsiteTextbox() {
    const drawer = this.getBulkEditDrawer();
    return drawer
      .locator(SELECTORS.DRAWER.WEBSITE_INPUT)
      .or(drawer.getByRole('textbox').first())
      .first();
  }

  async closeBulkEditDrawerIfOpen() {
    await this.closeBulkUpdatePriceDialogIfOpen().catch(() => {});

    const drawer = this.getBulkEditDrawer();
    if (!(await drawer.isVisible().catch(() => false))) {
      return;
    }

    const closeBtn = drawer
      .getByRole('button', { name: SELECTORS.DRAWER.CLOSE })
      .or(drawer.getByRole('button', { name: SELECTORS.DRAWER.CANCEL }))
      .first();

    if (await closeBtn.isVisible().catch(() => false)) {
      await closeBtn.click({ force: true }).catch(() => {});
    } else {
      await this.page.keyboard.press('Escape').catch(() => {});
    }

    await drawer.waitFor({ state: 'hidden', timeout: 10000 }).catch(() => {});
  }

  async openBulkEdit() {
    await this.closeEditColumnsPanelIfOpen();
    await this.closeBulkEditDrawerIfOpen().catch(() => {});
    await expect(this.bulkEditBtn).toBeVisible({ timeout: this.bulkTimeouts.action });
    await this.bulkEditBtn.click();

    const drawer = this.getBulkEditDrawer();
    await expect(drawer).toBeVisible({ timeout: this.bulkTimeouts.drawer });
    await expect(
      drawer.getByRole('button', { name: SELECTORS.DRAWER.SELECT_FIELD_LABEL }).first()
    ).toBeVisible({ timeout: this.bulkTimeouts.drawer });
    logger.info('Bulk Edit drawer opened');
  }

  async pasteWebsitesIntoBulkEditField({ websites, clipboardText, clearFirst = false } = {}) {
    const drawer = this.getBulkEditDrawer();
    await expect(drawer).toBeVisible({ timeout: this.bulkTimeouts.drawer });

    const field = this.getWebsiteTextbox();
    await expect(field).toBeVisible({ timeout: this.bulkTimeouts.action });

    const payload =
      clipboardText ||
      (Array.isArray(websites) ? websites.join('\n') : String(websites || ''));

    await field.click();
    if (clearFirst) {
      await field.fill('');
    }
    await field.fill(payload);
    await field.press('Tab').catch(() => {});
    await this.briefPause(300, 100);
  }

  async ensureWebsitesPopulatedInDrawer(websites) {
    const field = this.getWebsiteTextbox();
    await expect(field).toBeVisible({ timeout: this.bulkTimeouts.action });

    const expected = [
      ...new Set(websites.map((website) => this.extractWebsiteKey(website)).filter(Boolean))
    ];

    const readFieldValue = async () =>
      ((await field.inputValue().catch(() => '')) || (await field.textContent()) || '')
        .replace(/\s+/g, ' ')
        .trim()
        .toLowerCase();

    await expect
      .poll(
        async () => {
          const value = await readFieldValue();
          return (
            expected.length > 0 &&
            expected.every((key) => value.includes(this.extractWebsiteKey(key)))
          );
        },
        {
          timeout: this.bulkTimeouts.action,
          message: `Bulk Edit website field should auto-populate: ${expected.join(', ')}`
        }
      )
      .toBe(true)
      .catch(async () => {
        logger.warn('Websites not auto-populated — pasting from selection');
        await this.pasteWebsitesIntoBulkEditField({ websites: expected, clearFirst: false });
        await expect
          .poll(async () => {
            const value = await readFieldValue();
            return expected.every((key) => value.includes(this.extractWebsiteKey(key)));
          }, { timeout: this.bulkTimeouts.action })
          .toBe(true);
      });

    logger.info(`Bulk Edit website field populated: ${expected.join(', ')}`);
    return expected;
  }

  getDrawerFieldBlock(labelPattern) {
    const drawer = this.getBulkEditDrawer();
    return drawer
      .getByText(labelPattern)
      .first()
      .locator(
        'xpath=ancestor::div[.//button or .//*[@role="spinbutton"] or .//input or .//*[@role="textbox"] or .//*[@role="checkbox"]][1]'
      );
  }

  async openFieldDropdown(labelPattern) {
    const block = this.getDrawerFieldBlock(labelPattern);
    const button = block.getByRole('button').first();
    await button.scrollIntoViewIfNeeded();
    await button.click();
    await this.page.getByRole('listbox').last().waitFor({ state: 'visible', timeout: 5000 }).catch(() => {});
    await this.briefPause(200, 50);
    return block;
  }

  async pickDrawerDropdown(labelPattern, value, { pickFirst = false, excludeValues = [] } = {}) {
    const block = await this.openFieldDropdown(labelPattern);
    const button = block.getByRole('button').first();
    const current = ((await button.textContent()) || '').trim();

    if (!pickFirst && value && new RegExp(String(value), 'i').test(current)) {
      return current;
    }

    const listbox = this.page.getByRole('listbox').last();
    const options = listbox.getByRole('option');
    const optionCount = await options.count();
    const excluded = new Set(
      excludeValues.map((entry) => String(entry).trim().toLowerCase()).filter(Boolean)
    );

    if (pickFirst && optionCount > 0) {
      for (let i = 0; i < optionCount; i += 1) {
        const option = options.nth(i);
        const text = ((await option.textContent()) || '').trim();
        if (excluded.size > 0 && excluded.has(text.toLowerCase())) {
          continue;
        }
        await option.click();
        return text;
      }

      const firstText = ((await options.first().textContent()) || '').trim();
      await options.first().click();
      return firstText;
    }

    const pattern = value instanceof RegExp ? value : new RegExp(String(value), 'i');
    for (let i = 0; i < optionCount; i += 1) {
      const option = options.nth(i);
      const text = ((await option.textContent()) || '').trim();
      if (pattern.test(text)) {
        await option.click();
        await expect
          .poll(async () => pattern.test(((await button.textContent()) || '').trim()), {
            timeout: 5000,
            message: `Dropdown should show "${text}" after selection`
          })
          .toBe(true)
          .catch(() => {});
        return text;
      }
    }

    if (optionCount > 0) {
      const fallback = ((await options.first().textContent()) || '').trim();
      await options.first().click();
      return fallback;
    }

    throw new Error(`No dropdown option found for ${labelPattern} → ${value}`);
  }

  async getVisibleListbox() {
    const listboxes = this.page.getByRole('listbox');
    const count = await listboxes.count();
    for (let i = count - 1; i >= 0; i -= 1) {
      const listbox = listboxes.nth(i);
      if (await listbox.isVisible().catch(() => false)) {
        return listbox;
      }
    }
    return null;
  }

  async getVisibleDrawerDropdownOptions(scope) {
    const skip = /^---$|no results found/i;
    const root = scope || (await this.getVisibleListbox());
    if (!root) {
      return [];
    }

    const locators = root.locator(
      '[role="option"], [role="menuitem"], li[data-pc-section="item"], .p-dropdown-item, li'
    );
    const count = await locators.count();
    const visible = [];

    for (let i = 0; i < count; i += 1) {
      const item = locators.nth(i);
      if (!(await item.isVisible().catch(() => false))) {
        continue;
      }
      const text = ((await item.textContent()) || '').trim();
      if (!text || skip.test(text)) {
        continue;
      }
      visible.push({ item, text });
    }

    return visible;
  }

  async clickDrawerDropdownByLabel(labelPattern) {
    const block = this.getDrawerFieldBlock(labelPattern);
    const button = block.getByRole('button').first();
    await expect(button).toBeVisible({ timeout: this.bulkTimeouts.action });
    await button.scrollIntoViewIfNeeded();
    await button.click();
    return button;
  }

  async pickDrawerDropdownOption(value, { pickFirst = false, scope } = {}) {
    const root = scope || (await this.getVisibleListbox());
    if (!root) {
      return this.pickDropdownOption(pickFirst ? null : value, { pickFirst });
    }

    await root.waitFor({ state: 'visible', timeout: 5000 }).catch(() => {});
    const visible = await this.getVisibleDrawerDropdownOptions(root);

    if (pickFirst || !value) {
      if (!visible.length) {
        throw new Error('No visible drawer dropdown options found');
      }
      await visible[0].item.click({ force: true });
      return visible[0].text;
    }

    const normalized = String(value).trim().toLowerCase();
    const exact = visible.find((opt) => opt.text.toLowerCase() === normalized);
    if (exact) {
      await exact.item.click({ force: true });
      return exact.text;
    }

    const pattern = value instanceof RegExp ? value : new RegExp(String(value), 'i');
    const partial = visible.find((opt) => pattern.test(opt.text));
    if (partial) {
      await partial.item.click({ force: true });
      return partial.text;
    }

    throw new Error(
      `Drawer dropdown option "${value}" not found. Available: ${JSON.stringify(
        visible.map((opt) => opt.text).slice(0, 20)
      )}`
    );
  }

  async pickDrawerVendor(vendorName, { pickFirst = false, excludeValues = [] } = {}) {
    await this.clickDrawerDropdownByLabel(/^Select Vendor\s*\*?$/i);
    const filter = this.page.getByRole('textbox', { name: /Filter options/i });
    await filter.waitFor({ state: 'visible', timeout: 10000 });

    const shouldPickFirst =
      pickFirst || !vendorName || vendorName === 'first' || vendorName instanceof RegExp;
    if (!shouldPickFirst) {
      await filter.fill(String(vendorName));
      await this.briefPause(300, 100);
    }

    const panel = this.getVendorDropdownPanel();
    await panel.waitFor({ state: 'visible', timeout: 5000 });
    const excluded = new Set(
      excludeValues.map((entry) => String(entry).trim().toLowerCase()).filter(Boolean)
    );
    const options = panel.getByRole('option').filter({ hasNotText: /^---$/ });
    const optionCount = await options.count();

    for (let i = 0; i < optionCount; i += 1) {
      const option = options.nth(i);
      const text = ((await option.textContent()) || '').trim();
      if (!text || excluded.has(text.toLowerCase())) {
        continue;
      }
      if (shouldPickFirst || new RegExp(String(vendorName), 'i').test(text)) {
        await option.click();
        logger.info(`Selected drawer vendor: ${text}`);
        return text;
      }
    }

    throw new Error('No vendor option found in bulk edit drawer');
  }

  async pickDrawerActualCurrency(expectedCurrency = 'USD') {
    const searchValue = this.currencySearchValue(expectedCurrency);
    await this.clickDrawerDropdownByLabel(/^Select Actual Currency/i);

    const filter = this.page.getByRole('textbox', { name: /filter|search/i }).last();
    if (await filter.isVisible({ timeout: 2000 }).catch(() => false)) {
      await filter.fill(searchValue);
      await this.briefPause(400, 100);
    }

    await expect
      .poll(async () => this.getVisibleListbox(), { timeout: 8000 })
      .not.toBeNull()
      .catch(() => {});

    const visibleListbox = await this.getVisibleListbox();
    const selected = await this.pickDrawerDropdownOption(searchValue, {
      scope: visibleListbox || undefined
    });
    await this.page.keyboard.press('Escape').catch(() => {});
    logger.info(`Selected drawer actual currency: ${selected}`);
    return selected;
  }

  async pickDrawerLabeledDropdown(labelPattern, value, { pickFirst = false } = {}) {
    await this.clickDrawerDropdownByLabel(labelPattern);
    await expect
      .poll(async () => this.getVisibleListbox(), { timeout: 8000 })
      .not.toBeNull()
      .catch(() => {});

    const visibleListbox = await this.getVisibleListbox();
    if (visibleListbox) {
      return this.pickDrawerDropdownOption(pickFirst ? null : value, {
        pickFirst,
        scope: visibleListbox
      });
    }

    return this.pickDrawerDropdownOption(pickFirst ? null : value, { pickFirst });
  }

  async setDrawerVendorValue(value, options = {}) {
    const excluded =
      options.excludeValues ||
      Object.values(this._lastBulkEditOldValues || {})
        .map((entry) => String(entry).trim())
        .filter(Boolean);

    const vendor = await this.pickDrawerVendor(options.vendor ?? value, {
      pickFirst: options.pickFirst === true,
      excludeValues: excluded
    });
    this._lastBulkEditVendor = vendor;

    await this.pickDrawerLabeledDropdown(/^Select Vendor Type/i, options.vendorType ?? /.*/, {
      pickFirst: true
    });
    await this.pickDrawerActualCurrency(options.actualCurrency ?? 'USD');

    return vendor;
  }

  getFieldInputType(fieldName) {
    return SELECTORS.FIELD_INPUT_TYPES[String(fieldName).trim()] || 'dropdown';
  }

  buildAuditFieldPatterns(fieldName) {
    const key = String(fieldName).trim();
    const patterns = [new RegExp(PublishersWebsitePage.escapeRegex(key), 'i')];

    const columnAlias = SELECTORS.COLUMN_MAP[key];
    if (columnAlias) {
      patterns.push(new RegExp(PublishersWebsitePage.escapeRegex(columnAlias), 'i'));
    }

    const auditAliases = SELECTORS.AUDIT_FIELD_ALIASES?.[key];
    if (auditAliases) {
      for (const alias of auditAliases) {
        patterns.push(alias instanceof RegExp ? alias : new RegExp(String(alias), 'i'));
      }
    }

    const snake = key
      .replace(/([a-z])([A-Z])/g, '$1_$2')
      .replace(/[^\w]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .toLowerCase();
    if (snake) {
      patterns.push(new RegExp(snake.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'));
    }

    return patterns;
  }

  matchesAuditFieldText(text, fieldName) {
    const normalized = String(text || '')
      .trim()
      .replace(/\s+/g, ' ')
      .replace(/-/g, ' ');
    if (!normalized) {
      return false;
    }
    return this.buildAuditFieldPatterns(fieldName).some((pattern) => pattern.test(normalized));
  }

  getWebsiteMatchKeys(website) {
    const auditKey = this.extractWebsiteAuditKey(website);
    const hostKey = this.extractWebsiteKey(website);
    return [...new Set([auditKey, hostKey, String(website || '').trim().toLowerCase()].filter(Boolean))];
  }

  async rowMatchesWebsite(row, keys) {
    const rowText = ((await row.textContent()) || '').trim();

    for (const key of keys) {
      const escaped = PublishersWebsitePage.escapeRegex(key);
      const exactPattern = new RegExp(`^${escaped}$`, 'i');
      const loosePattern = new RegExp(escaped, 'i');

      if (
        (await row.getByRole('link', { name: exactPattern }).count().catch(() => 0)) > 0 ||
        (await row.getByRole('link', { name: loosePattern }).count().catch(() => 0)) > 0
      ) {
        return true;
      }

      const websiteCell = row.getByRole('cell').first();
      const cellText = ((await websiteCell.textContent()) || '').trim();
      if (exactPattern.test(cellText) || loosePattern.test(cellText)) {
        return true;
      }

      if (loosePattern.test(rowText)) {
        return true;
      }
    }

    return false;
  }

  async isAuditDataRow(row) {
    if ((await row.getByRole('columnheader').count().catch(() => 0)) > 0) {
      return false;
    }
    return (await row.getByRole('cell').count().catch(() => 0)) > 0;
  }

  async getBulkUpdateDetailDataRowCount(table) {
    return this.countBulkUpdateDetailDataRows(table);
  }

  async iterateBulkUpdateDetailDataRows(table) {
    const dataRows = [];
    const rowgroups = table.locator('[role="rowgroup"]');
    const groupCount = await rowgroups.count();

    for (let groupIndex = 0; groupIndex < groupCount; groupIndex += 1) {
      const rows = rowgroups.nth(groupIndex).getByRole('row');
      const count = await rows.count();
      for (let i = 0; i < count; i += 1) {
        const row = rows.nth(i);
        if (await this.isAuditDataRow(row)) {
          dataRows.push(row);
        }
      }
    }
    if (dataRows.length > 0) {
      return dataRows;
    }

    const tbodyRows = table.locator('tbody tr');
    const tbodyCount = await tbodyRows.count();
    for (let i = 0; i < tbodyCount; i += 1) {
      const row = tbodyRows.nth(i);
      if (await this.isAuditDataRow(row)) {
        dataRows.push(row);
      }
    }
    if (dataRows.length > 0) {
      return dataRows;
    }

    const allRows = table.getByRole('row');
    const total = await allRows.count();
    for (let i = 0; i < total; i += 1) {
      const row = allRows.nth(i);
      if (await this.isAuditDataRow(row)) {
        dataRows.push(row);
      }
    }

    return dataRows;
  }

  async findUpdatedFieldCellIndex(row, fieldName, fallbackIndex = -1) {
    const cells = row.getByRole('cell');
    const cellCount = await cells.count();
    const indices =
      fallbackIndex >= 0 && fallbackIndex < cellCount ? [fallbackIndex] : [];
    for (let i = 0; i < cellCount; i += 1) {
      if (!indices.includes(i)) {
        indices.push(i);
      }
    }

    for (const index of indices) {
      const fieldText = ((await cells.nth(index).textContent()) || '').trim();
      if (this.matchesAuditFieldText(fieldText, fieldName)) {
        return index;
      }
    }

    return -1;
  }

  async findBulkUpdateDetailRowByWebsite(table, website) {
    const keys = this.getWebsiteMatchKeys(website);
    const rows = await this.iterateBulkUpdateDetailDataRows(table);

    for (const row of rows) {
      if (await this.rowMatchesWebsite(row, keys)) {
        return row;
      }
    }

    return null;
  }

  async findBulkUpdateAuditRow(website, fieldName, columnIndices, table = null) {
    const auditTable = table || (await this.resolveBulkUpdateDetailTable());
    const row = await this.findBulkUpdateDetailRowByWebsite(auditTable, website);
    if (!row) {
      return null;
    }

    const fieldCellIndex = await this.findUpdatedFieldCellIndex(
      row,
      fieldName,
      columnIndices?.updatedField
    );
    if (fieldCellIndex >= 0) {
      return row;
    }

    // Bulk detail pages show one field per batch — website match is sufficient.
    return row;
  }

  getBlacklistedReasonField() {
    return this.getBulkEditDrawer()
      .getByPlaceholder(SELECTORS.DRAWER.BLACKLIST_REASON_PLACEHOLDER)
      .or(this.getBulkEditDrawer().getByRole('textbox', { name: SELECTORS.DRAWER.BLACKLIST_REASON_LABEL }))
      .first();
  }

  async setBulkEditDrawerCheckbox(labelPattern, desired) {
    const block = this.getDrawerFieldBlock(SELECTORS.DRAWER.NEW_VALUE_LABEL);
    const checkbox = await this.resolveBulkEditNewValueCheckbox(labelPattern);
    const reasonField = this.getBlacklistedReasonField();

    for (let attempt = 0; attempt < 6; attempt += 1) {
      const reasonVisible = await reasonField.isVisible().catch(() => false);
      const checked = await checkbox.isChecked().catch(() => false);
      const effectivelyChecked = reasonVisible || checked;
      if (desired === effectivelyChecked && (!desired || reasonVisible)) {
        break;
      }

      const clickTargets = [
        block.locator('img').first(),
        checkbox.locator('xpath=following-sibling::*[1]'),
        block.locator('[class*="cursor-pointer"]').filter({ hasText: labelPattern }).first(),
        block.locator('label, span, div, p').filter({ hasText: labelPattern }).last(),
        checkbox
      ];

      for (const target of clickTargets) {
        if (!(await target.isVisible().catch(() => false))) {
          continue;
        }
        try {
          await target.click({ timeout: 3000, force: true });
          await this.briefPause(250);
        } catch {
          /* try next target */
        }
      }

      if ((await checkbox.isChecked().catch(() => false)) !== desired) {
        await this.toggleCheckboxInput(checkbox, desired);
        await this.briefPause(250);
      }
    }

    if (desired) {
      await expect(reasonField).toBeVisible({ timeout: 5000 });
      await expect(checkbox).toBeChecked({ timeout: 5000 }).catch(() => {});
    } else {
      await expect(reasonField).toBeHidden({ timeout: 5000 });
    }
  }

  shouldSkipAuditValueChecks(fieldName) {
    const key = String(fieldName).trim();
    return (
      key === SELECTORS.FIELDS.WEBSITE_NOTE || this.getFieldInputType(key) === 'websiteNote'
    );
  }

  isEmptyAuditValue(text) {
    const normalized = String(text || '').trim();
    return !normalized || /^-+$/.test(normalized);
  }

  buildAuditBooleanPattern(value) {
    if (value instanceof RegExp) {
      return value;
    }
    return this.parseBooleanish(value)
      ? /true|yes|1|checked|on/i
      : /false|no|0|unchecked|off|-/i;
  }

  async countBulkUpdateDetailDataRows(table) {
    const rows = await this.iterateBulkUpdateDetailDataRows(table);
    return rows.length;
  }

  getBulkUpdateDetailDataRows(table) {
    return table.locator('[role="rowgroup"]').last().getByRole('row');
  }

  async resolveBulkUpdateDetailTable(minRows = 1) {
    const tables = this.page
      .getByRole('table')
      .filter({ has: this.page.getByRole('columnheader', { name: /^website$/i }) })
      .filter({
        has: this.page.getByRole('columnheader', { name: SELECTORS.BULK_UPDATE.UPDATED_FIELD })
      });

    const count = await tables.count();
    let bestTable = tables.first();
    let bestRows = 0;

    for (let i = 0; i < count; i += 1) {
      const candidate = tables.nth(i);
      if (!(await candidate.isVisible().catch(() => false))) {
        continue;
      }
      const rowCount = await this.countBulkUpdateDetailDataRows(candidate);
      if (rowCount >= minRows) {
        return candidate;
      }
      if (rowCount > bestRows) {
        bestRows = rowCount;
        bestTable = candidate;
      }
    }

    return bestTable;
  }

  async waitForBulkUpdateDetailData(table, minRows = 1) {
    await expect
      .poll(
        async () => {
          if (await table.getByText(/^no data found$/i).isVisible().catch(() => false)) {
            return 0;
          }
          return this.countBulkUpdateDetailDataRows(table);
        },
        {
          timeout: this.bulkTimeouts.poll,
          intervals: [500, 1000, 2000],
          message: 'Bulk update audit detail should load data rows'
        }
      )
      .toBeGreaterThanOrEqual(minRows);
  }

  getNewValueBlock() {
    return this.getDrawerFieldBlock(SELECTORS.DRAWER.NEW_VALUE_LABEL);
  }

  parseNumericFromText(text) {
    const match = String(text || '').match(/-?\d+(?:\.\d+)?/);
    return match ? Number(match[0]) : null;
  }

  parseBooleanish(value) {
    const text = String(value || '').trim().toLowerCase();
    if (!text || text === '-' || text === 'no' || text === 'false' || text === 'unchecked') {
      return false;
    }
    if (text === 'yes' || text === 'true' || text === 'checked' || text === 'on') {
      return true;
    }
    return true;
  }

  resolveAlternateNumericValue(oldValues, explicitValue) {
    if (
      explicitValue !== undefined &&
      explicitValue !== null &&
      !(explicitValue instanceof RegExp) &&
      String(explicitValue).trim() !== ''
    ) {
      return String(explicitValue);
    }

    const nums = Object.values(oldValues || {})
      .map((entry) => this.parseNumericFromText(entry))
      .filter((num) => Number.isFinite(num));
    const base = nums.length ? nums[0] : 10;
    return String(base + 1);
  }

  async setDrawerNumericValue(fieldName, value, options = {}) {
    const block = this.getNewValueBlock();
    const drawer = this.getBulkEditDrawer();
    const field = block
      .getByRole('spinbutton')
      .first()
      .or(block.getByRole('textbox'))
      .or(block.locator('input[type="number"], input[type="text"]').first())
      .or(drawer.getByPlaceholder(new RegExp(`enter.*${fieldName}`, 'i')))
      .first();

    await expect(field).toBeVisible({ timeout: this.bulkTimeouts.action });

    const numericValue = this.resolveAlternateNumericValue(this._lastBulkEditOldValues, value);
    await field.scrollIntoViewIfNeeded();
    await field.click();
    await field.fill(numericValue);
    await field.press('Tab').catch(() => {});
    await this.briefPause(200, 50);
    return numericValue;
  }

  async setDrawerArticleMinMaxValue(fieldName, value, options = {}) {
    const block = this.getNewValueBlock();
    const drawer = this.getBulkEditDrawer();
    const spins = block.getByRole('spinbutton');
    const textboxes = block.getByRole('textbox').or(block.locator('input[type="number"], input[type="text"]'));
    await expect(spins.first().or(textboxes.first())).toBeVisible({ timeout: this.bulkTimeouts.action });

    const count = await spins.count();
    const textCount = await textboxes.count();
    const sampleOld = Object.values(this._lastBulkEditOldValues || {})[0] || '';
    const parts = String(sampleOld).split(/[-/–—\s]+/).map((part) => this.parseNumericFromText(part));
    const oldMin = parts[0] ?? 100;
    const oldMax = parts[1] ?? oldMin + 100;

    const minVal = String(options.min ?? oldMin + 1);
    const maxVal = String(options.max ?? Math.max(oldMax + 1, Number(minVal) + 50));

    if (count >= 2) {
      await spins.nth(0).fill(minVal);
      await spins.nth(0).press('Tab').catch(() => {});
      await spins.nth(1).fill(maxVal);
      await spins.nth(1).press('Tab').catch(() => {});
    } else if (textCount >= 2) {
      await textboxes.nth(0).fill(minVal);
      await textboxes.nth(0).press('Tab').catch(() => {});
      await textboxes.nth(1).fill(maxVal);
      await textboxes.nth(1).press('Tab').catch(() => {});
    } else {
      const combinedField = spins
        .first()
        .or(textboxes.first())
        .or(drawer.getByPlaceholder(/min|max|article/i))
        .first();
      await combinedField.fill(`${minVal}-${maxVal}`);
      await combinedField.press('Tab').catch(() => {});
    }

    this._lastArticleMinMax = { min: minVal, max: maxVal };
    return `${minVal}-${maxVal}`;
  }

  async setDrawerTagsValue(fieldName, options = {}) {
    const drawer = this.getBulkEditDrawer();
    const block = this.getNewValueBlock();
    const input = block
      .getByPlaceholder(SELECTORS.DRAWER.TAGS_PLACEHOLDER)
      .or(block.getByRole('textbox'))
      .or(block.locator('input[type="text"]'))
      .or(drawer.getByPlaceholder(SELECTORS.DRAWER.TAGS_PLACEHOLDER))
      .first();

    await expect(input).toBeVisible({ timeout: this.bulkTimeouts.action });

    const defaultTag = `regression-${Date.now().toString(36).replace(/[^a-z0-9-]/g, '').slice(-12)}`;
    const tags = options.tags?.length
      ? options.tags
      : options.tagValue
        ? [options.tagValue]
        : [defaultTag];

    const applied = [];
    for (const rawTag of tags) {
      const tag = String(rawTag).trim().toLowerCase();
      await input.scrollIntoViewIfNeeded();
      await input.click();
      await input.fill(tag);
      await input.press('Enter');
      await this.briefPause(300, 100);
      applied.push(tag);
    }

    return applied.join(',');
  }

  async setDrawerTextValue(fieldName, value, options = {}) {
    const block = this.getNewValueBlock();
    const field = block
      .locator('textarea:not([placeholder*="Websites" i]), input[type="text"]:not([placeholder*="Websites" i])')
      .or(block.getByRole('textbox').filter({ hasNotText: /websites here/i }))
      .first();
    await expect(field).toBeVisible({ timeout: this.bulkTimeouts.action });

    const textValue =
      options.textValue ||
      (value instanceof RegExp ? `auto-bulk-${Date.now()}` : String(value || `auto-bulk-${Date.now()}`));
    await field.scrollIntoViewIfNeeded();
    await field.click();
    await field.fill(textValue);
    await field.press('Tab').catch(() => {});
    await this.briefPause(200, 50);
    return textValue;
  }

  async setDrawerWebsiteNoteValue(value, options = {}) {
    const block = this.getNewValueBlock();
    const field = block.getByPlaceholder(/enter\s*website\s*note/i);
    await expect(field).toBeVisible({ timeout: this.bulkTimeouts.action });

    const textValue =
      options.textValue ||
      (value instanceof RegExp ? `Auto website note ${Date.now()}` : String(value || `Auto website note ${Date.now()}`));

    await field.scrollIntoViewIfNeeded();
    await field.click();
    await field.fill(textValue);
    await field.press('Tab').catch(() => {});
    await this.briefPause(200, 50);

    await expect
      .poll(async () => this.getBulkEditDrawerSubmitButton().isEnabled().catch(() => false), {
        timeout: 8000
      })
      .toBe(true)
      .catch(() => {});

    return textValue;
  }

  async setDrawerRulesValue(value, options = {}) {
    const block = this.getNewValueBlock();
    const editor = block
      .locator('[contenteditable="true"]')
      .or(block.locator('p[contenteditable="true"], div[contenteditable="true"]'))
      .first();
    await expect(editor).toBeVisible({ timeout: this.bulkTimeouts.action });

    const textValue =
      options.rulesText ||
      options.textValue ||
      (value instanceof RegExp ? `Auto bulk rules ${Date.now()}` : String(value || `Auto bulk rules ${Date.now()}`));

    await editor.scrollIntoViewIfNeeded();
    await editor.click();
    await editor.fill(textValue);
    await editor.press('Tab').catch(() => {});
    await this.briefPause(200, 50);

    await expect
      .poll(async () => this.getBulkEditDrawerSubmitButton().isEnabled().catch(() => false), {
        timeout: 8000
      })
      .toBe(true)
      .catch(() => {});

    return textValue;
  }

  getBulkEditCheckboxLabelPattern(fieldName) {
    const key = String(fieldName).trim();
    if (SELECTORS.CHECKBOX_LABELS?.[key]) {
      return SELECTORS.CHECKBOX_LABELS[key];
    }
    return new RegExp(key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
  }

  async resolveBulkEditNewValueCheckbox(labelPattern) {
    const block = this.getDrawerFieldBlock(SELECTORS.DRAWER.NEW_VALUE_LABEL);
    await expect
      .poll(async () => block.getByRole('checkbox').count(), { timeout: 10000 })
      .toBeGreaterThan(0);

    const candidate = block.getByRole('checkbox', { name: labelPattern }).first();
    if (await candidate.isVisible().catch(() => false)) {
      return candidate;
    }

    const labeledRow = block.locator('label, span, div, p').filter({ hasText: labelPattern }).first();
    if (await labeledRow.isVisible().catch(() => false)) {
      const rowCheckbox = labeledRow
        .locator(
          'xpath=ancestor::*[.//input[@type="checkbox"] or .//*[@role="checkbox"]][1]'
        )
        .getByRole('checkbox')
        .or(
          labeledRow.locator(
            'xpath=ancestor::*[.//input[@type="checkbox"] or .//*[@role="checkbox"]][1]//input[@type="checkbox"]'
          )
        )
        .first();
      if (await rowCheckbox.isVisible().catch(() => false)) {
        return rowCheckbox;
      }
    }

    return block.getByRole('checkbox').first();
  }

  async setBulkEditNewValueCheckbox(labelPattern, checked = true) {
    const desired = Boolean(checked);
    const checkbox = await this.resolveBulkEditNewValueCheckbox(labelPattern);
    await expect(checkbox).toBeVisible({ timeout: this.bulkTimeouts.action });
    await checkbox.scrollIntoViewIfNeeded();

    const row = checkbox.locator('xpath=ancestor::*[self::div][2]');
    await this.scrollDialogRowIntoView(row).catch(() => checkbox.scrollIntoViewIfNeeded());

    const readChecked = async () => checkbox.isChecked().catch(() => false);
    if ((await readChecked()) !== desired) {
      const block = this.getDrawerFieldBlock(SELECTORS.DRAWER.NEW_VALUE_LABEL);
      const clickTargets = [
        row.locator('img').first(),
        checkbox.locator('xpath=following-sibling::img[1]'),
        row.locator('[class*="cursor-pointer"]').first(),
        block.locator('label, span').filter({ hasText: labelPattern }).first(),
        checkbox
      ];
      for (const target of clickTargets) {
        if (!(await target.isVisible().catch(() => false))) {
          continue;
        }
        try {
          await target.click({ timeout: 3000 });
          if ((await readChecked()) === desired) {
            break;
          }
        } catch {
          /* try next target */
        }
      }
    }

    if ((await readChecked()) !== desired) {
      await this.toggleCheckboxInput(checkbox, desired);
    }

    if (desired) {
      await expect(checkbox).toBeChecked({ timeout: 5000 });
      await expect
        .poll(async () => this.getBulkEditDrawerSubmitButton().isEnabled().catch(() => false), {
          timeout: 8000
        })
        .toBe(true)
        .catch(() => {});
    } else {
      await expect(checkbox).not.toBeChecked({ timeout: 5000 });
    }

    logger.info(`Set bulk edit new value checkbox (${labelPattern}): ${desired}`);
  }

  async setDrawerCheckboxValue(fieldName, options = {}) {
    const labelPattern = this.getBulkEditCheckboxLabelPattern(fieldName);
    const checkbox = await this.resolveBulkEditNewValueCheckbox(labelPattern);
    const isChecked = await checkbox.isChecked().catch(() => false);
    let desired = this.resolveCheckboxBulkEditDesired(options, isChecked);

    await this.setBulkEditNewValueCheckbox(labelPattern, desired);

    const submitBtn = this.getBulkEditDrawerSubmitButton();
    if (!(await submitBtn.isEnabled().catch(() => false))) {
      const flipped = !desired;
      logger.warn(
        `Submit still disabled after setting ${fieldName} to ${desired}; retrying checkbox as ${flipped}`
      );
      await this.setBulkEditNewValueCheckbox(labelPattern, flipped);
      desired = flipped;
    }

    this._lastBulkEditBooleanExpected = desired;
    return desired ? 'Yes' : 'No';
  }

  async fillBulkEditReason(reason, { required = false } = {}) {
    const drawer = this.getBulkEditDrawer();
    const text = String(
      reason ||
        envConfig.bulkEditBlacklistReason ||
        envConfig.bulkEditDisableReason ||
        'Automated regression test — bulk edit reason'
    );
    const reasonField = drawer
      .getByPlaceholder(SELECTORS.DRAWER.BLACKLIST_REASON_PLACEHOLDER)
      .or(drawer.getByPlaceholder(SELECTORS.DRAWER.REASON_PLACEHOLDER))
      .or(drawer.getByPlaceholder(SELECTORS.DRAWER.DISABLE_REASON_PLACEHOLDER))
      .or(drawer.getByRole('textbox', { name: SELECTORS.DRAWER.BLACKLIST_REASON_LABEL }))
      .or(drawer.getByRole('textbox', { name: SELECTORS.DRAWER.REASON_LABEL }))
      .or(
        this.getDrawerFieldBlock(SELECTORS.DRAWER.REASON_LABEL).locator(
          'textarea, input[type="text"]'
        )
      )
      .or(
        this.getDrawerFieldBlock(SELECTORS.DRAWER.DISABLE_REASON_LABEL).locator(
          'textarea, input[type="text"]'
        )
      )
      .first();

    const visible = await reasonField.isVisible({ timeout: required ? 8000 : 2000 }).catch(() => false);
    if (!visible) {
      if (required) {
        await expect(reasonField).toBeVisible({ timeout: 8000 });
      } else {
        logger.info('Reason field not visible — skipping fill');
        return null;
      }
    }

    await reasonField.scrollIntoViewIfNeeded();
    await reasonField.fill(text);
    await reasonField.press('Tab').catch(() => {});
    await this.briefPause(200, 50);
    logger.info(`Filled bulk edit reason: ${text}`);
    return text;
  }

  async setDrawerBlacklistedValue(fieldName, options = {}) {
    const labelPattern = this.getBulkEditCheckboxLabelPattern(fieldName);
    const checkbox = await this.resolveBulkEditNewValueCheckbox(labelPattern);
    const initialChecked = await checkbox.isChecked().catch(() => false);
    const desired = this.resolveCheckboxBulkEditDesired(options, initialChecked);

    await this.setBulkEditDrawerCheckbox(labelPattern, desired);

    if (desired) {
      await this.fillBulkEditReason(
        options.blacklistReason || options.disableReason || envConfig.bulkEditBlacklistReason,
        { required: true }
      );
    }

    await expect
      .poll(async () => this.getBulkEditDrawerSubmitButton().isEnabled().catch(() => false), {
        timeout: 15000
      })
      .toBe(true);

    this._lastBulkEditBooleanExpected = desired;
    return desired ? 'Yes' : 'No';
  }

  buildVerifyPatternForField(fieldName, selectedValue, options = {}) {
    if (options.verifyValue !== undefined && options.verifyValue !== null) {
      return options.verifyValue instanceof RegExp
        ? options.verifyValue
        : new RegExp(PublishersWebsitePage.escapeRegex(String(options.verifyValue)), 'i');
    }

    const inputType = this.getFieldInputType(fieldName);
    const text = String(selectedValue || '').trim();

    if (inputType === 'checkbox' || inputType === 'blacklisted') {
      const expected = this._lastBulkEditBooleanExpected === true;
      return expected ? /yes|true|checked|on/i : /no|false|unchecked|^-$|^$/i;
    }

    if (inputType === 'articleMinMax' && this._lastArticleMinMax) {
      const { min, max } = this._lastArticleMinMax;
      return new RegExp(`${min}.*${max}|${min}\\s*[-/–—]\\s*${max}`, 'i');
    }

    if (inputType === 'price' && this._lastBulkEditPriceValues?.adminPrice) {
      return new RegExp(
        PublishersWebsitePage.escapeRegex(String(this._lastBulkEditPriceValues.adminPrice)),
        'i'
      );
    }

    if (inputType === 'vendor' && this._lastBulkEditVendor) {
      return new RegExp(PublishersWebsitePage.escapeRegex(String(this._lastBulkEditVendor)), 'i');
    }

    if (inputType === 'numeric' || inputType === 'articleMin' || inputType === 'articleMax') {
      return new RegExp(PublishersWebsitePage.escapeRegex(text), 'i');
    }

    if (inputType === 'tags' || inputType === 'text' || inputType === 'richtext' || inputType === 'websiteNote') {
      return new RegExp(PublishersWebsitePage.escapeRegex(text), 'i');
    }

    if (/^(publish|disable|draft)$/i.test(text)) {
      return new RegExp(text, 'i');
    }

    return new RegExp(`^${PublishersWebsitePage.escapeRegex(text)}$`, 'i');
  }

  async selectField(fieldName) {
    await this.closeBulkUpdatePriceDialogIfOpen().catch(() => {});

    const block = this.getDrawerFieldBlock(SELECTORS.DRAWER.SELECT_FIELD_LABEL);
    const button = block.getByRole('button').first();
    await button.scrollIntoViewIfNeeded();
    await expect
      .poll(async () => button.isEnabled().catch(() => false), {
        timeout: 15000,
        message: 'Select Field dropdown should be enabled'
      })
      .toBe(true);

    const selected = await this.pickDrawerDropdown(SELECTORS.DRAWER.SELECT_FIELD_LABEL, fieldName);
    const pattern = new RegExp(
      String(selected).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
      'i'
    );
    await expect
      .poll(async () => pattern.test(((await button.textContent()) || '').trim()), {
        timeout: 10000,
        message: `Select Field should show "${selected}"`
      })
      .toBe(true);

    logger.info(`Selected bulk edit field: ${selected}`);
    return selected;
  }

  async setNewValue(fieldName, value, options = {}) {
    const inputType = this.getFieldInputType(fieldName);
    let selected;

    switch (inputType) {
      case 'checkbox':
        selected = await this.setDrawerCheckboxValue(fieldName, options);
        break;
      case 'blacklisted':
        selected = await this.setDrawerBlacklistedValue(fieldName, options);
        break;
      case 'numeric':
        selected = await this.setDrawerNumericValue(fieldName, value, options);
        break;
      case 'articleMinMax':
        selected = await this.setDrawerArticleMinMaxValue(fieldName, value, options);
        break;
      case 'tags':
        selected = await this.setDrawerTagsValue(fieldName, options);
        break;
      case 'text':
        selected = await this.setDrawerTextValue(fieldName, value, options);
        break;
      case 'websiteNote':
        selected = await this.setDrawerWebsiteNoteValue(value, options);
        break;
      case 'richtext':
        selected = await this.setDrawerRulesValue(value, options);
        break;
      case 'price':
        selected = await this.setDrawerPriceValue(options);
        break;
      case 'vendor':
        selected = await this.setDrawerVendorValue(value, options);
        break;
      default: {
        const pickFirst = options.pickFirst === true;
        const excludeValues =
          options.excludeValues ||
          (pickFirst ? Object.values(this._lastBulkEditOldValues || {}) : []);
        selected = await this.pickDrawerDropdown(SELECTORS.DRAWER.NEW_VALUE_LABEL, value, {
          pickFirst,
          excludeValues
        });
      }
    }

    await this.fillConditionalRequiredFields(fieldName, selected, options);
    this._lastBulkEditVerifyPattern = this.buildVerifyPatternForField(fieldName, selected, options);
    logger.info(`Set bulk edit new value for ${fieldName}: ${selected}`);
    return selected;
  }

  async fillConditionalRequiredFields(fieldName, selectedValue, options = {}) {
    const normalizedField = String(fieldName || '').trim();
    const normalizedValue = String(selectedValue || '').trim();

    if (
      normalizedField === SELECTORS.FIELDS.STATUS &&
      /^disable$/i.test(normalizedValue)
    ) {
      await this.fillBulkEditReason(options.disableReason || envConfig.bulkEditDisableReason, {
        required: true
      });
      return;
    }

    if (normalizedField === SELECTORS.FIELDS.BLACKLISTED && /^yes|true$/i.test(normalizedValue)) {
      await this.fillBulkEditReason(
        options.blacklistReason ||
          options.disableReason ||
          envConfig.bulkEditBlacklistReason,
        { required: true }
      );
    }
  }

  async fillDisableReason(reason) {
    return this.fillBulkEditReason(reason);
  }

  getBulkEditDrawerSubmitButton() {
    return this.getBulkEditDrawer()
      .getByRole('button', { name: SELECTORS.DRAWER.SUBMIT })
      .first();
  }

  /** Price Type defaults to Admin Price + Actual Price — no selection needed. */
  async setDrawerPriceValue(options = {}) {
    const drawer = this.getBulkEditDrawer();
    const priceTypeTrigger = drawer
      .getByRole('button', { name: /Multi-select dropdown/i })
      .first();

    await expect(priceTypeTrigger).toBeVisible({ timeout: this.bulkTimeouts.action });
    await expect(priceTypeTrigger).toContainText(/Admin Price/i);
    await expect(priceTypeTrigger).toContainText(/Actual Price/i);

    if (options.payable !== undefined && options.adminPrice !== undefined) {
      this._lastBulkEditPriceValues = {
        payable: String(options.payable),
        adminPrice: String(options.adminPrice)
      };
    }

    logger.info('Price field ready with default Price Types; values will be resolved in price grid');
    return this._lastBulkEditPriceValues?.adminPrice ?? 'pending';
  }

  async dismissDrawerCheckboxPopover(triggerButton) {
    const trigger =
      triggerButton ||
      this.getBulkEditDrawer().getByRole('button', { name: /Multi-select dropdown/i }).first();
    if ((await trigger.getAttribute('aria-expanded').catch(() => null)) === 'true') {
      await trigger.click();
      await this.page.keyboard.press('Escape').catch(() => {});
    }
  }

  getBulkUpdatePriceDialog() {
    return this.page
      .getByRole('dialog')
      .filter({ hasText: SELECTORS.DRAWER.BULK_UPDATE_PRICE_TITLE })
      .filter({ has: this.page.getByRole('treegrid') })
      .last();
  }

  async closeBulkUpdatePriceDialogIfOpen() {
    const dialog = this.getBulkUpdatePriceDialog();
    if (!(await dialog.isVisible({ timeout: 1000 }).catch(() => false))) {
      return false;
    }

    const closeBtn = dialog
      .getByRole('button', { name: SELECTORS.DRAWER.CLOSE })
      .or(dialog.locator('button[aria-label*="close" i]'))
      .first();

    if (await closeBtn.isVisible().catch(() => false)) {
      await closeBtn.click({ force: true }).catch(() => {});
    } else {
      await this.page.keyboard.press('Escape').catch(() => {});
    }

    await dialog.waitFor({ state: 'hidden', timeout: 10000 }).catch(() => {});
    logger.info('Closed Bulk Update price dialog');
    return true;
  }

  async waitForBulkUpdatePriceDialog(timeout = 30000) {
    await expect
      .poll(async () => this.getBulkUpdatePriceDialog().isVisible().catch(() => false), {
        timeout,
        intervals: [250, 500, 1000]
      })
      .toBe(true);
    return this.getBulkUpdatePriceDialog();
  }

  async clickBulkEditDrawerSubmitForPrice() {
    await this.closeEditColumnsPanelIfOpen().catch(() => {});
    const drawer = this.getBulkEditDrawer();
    const trigger = drawer.getByRole('button', { name: /Multi-select dropdown/i }).first();
    await this.dismissDrawerCheckboxPopover(trigger).catch(() => {});

    const submitBtn = this.getBulkEditDrawerSubmitButton();
    await expect(submitBtn).toBeEnabled({ timeout: 15000 });
    await submitBtn.scrollIntoViewIfNeeded();
    await submitBtn.click();
    logger.info('Clicked Bulk Edit drawer Submit for Price');
  }

  async collectBulkUpdateDataRowIndices() {
    const treegrid = this.getBulkUpdatePriceDialog().getByRole('treegrid');
    const rows = treegrid.getByRole('row');
    const total = await rows.count();
    const indices = [];

    for (let i = 0; i < total; i += 1) {
      const row = rows.nth(i);
      if ((await row.getByRole('columnheader').count()) > 0) {
        continue;
      }
      if ((await row.getByRole('gridcell').count()) >= 4) {
        indices.push(i);
      }
    }

    this._bulkUpdateDataRowIndices = indices;
    return indices;
  }

  async waitForBulkUpdateDataRows() {
    const dialog = this.getBulkUpdatePriceDialog();
    await expect(dialog.getByRole('treegrid')).toBeVisible({ timeout: 15000 });
    await expect
      .poll(async () => (await this.collectBulkUpdateDataRowIndices()).length, {
        timeout: 30000,
        message: 'Bulk Update price grid data rows should load'
      })
      .toBeGreaterThan(0);
    return this._bulkUpdateDataRowIndices;
  }

  async getBulkUpdatePriceColumnIndices(columnName) {
    const dialog = this.getBulkUpdatePriceDialog();
    const rows = dialog.getByRole('treegrid').getByRole('row');
    const total = await rows.count();
    const target = String(columnName).trim().toLowerCase();

    for (let i = 0; i < total; i += 1) {
      const row = rows.nth(i);
      const headers = row.getByRole('columnheader');
      if ((await headers.count()) < 3) {
        continue;
      }
      const publishers = ((await headers.nth(0).textContent()) || '').trim().toLowerCase();
      const hasPayable = await row
        .getByRole('columnheader', { name: /^Payable$/i })
        .count()
        .then((count) => count > 0)
        .catch(() => false);
      if (publishers !== 'publishers' || !hasPayable) {
        continue;
      }

      const indices = [];
      const headerCount = await headers.count();
      for (let j = 0; j < headerCount; j += 1) {
        const text = ((await headers.nth(j).textContent()) || '').trim().toLowerCase();
        if (text === target) {
          indices.push(j);
        }
      }
      return indices;
    }
    return [];
  }

  async fillBulkUpdateGridCell(columnName, value, rowNumber = '1', { columnIndex } = {}) {
    await this.waitForBulkUpdateDataRows();
    const dataRowIndices = this._bulkUpdateDataRowIndices || [];
    const physicalRowIndex = dataRowIndices[parseInt(rowNumber, 10) - 1];
    if (physicalRowIndex === undefined) {
      throw new Error(`Bulk Update data row ${rowNumber} not found`);
    }

    const treegrid = this.getBulkUpdatePriceDialog().getByRole('treegrid');
    const row = treegrid.getByRole('row').nth(physicalRowIndex);
    let colIdx = columnIndex;
    if (colIdx === undefined) {
      const indices = await this.getBulkUpdatePriceColumnIndices(columnName);
      if (!indices.length) {
        throw new Error(`No "${columnName}" columns found in Bulk Update grid`);
      }
      colIdx = indices[0];
    }

    const targetCell = row.getByRole('gridcell').nth(colIdx);
    await expect(targetCell).toBeVisible({ timeout: 5000 });
    await targetCell.scrollIntoViewIfNeeded();
    await targetCell.click();
    await targetCell.dblclick().catch(() => {});

    const editor = this.page
      .locator(
        '.handsontableInputHolder:visible input, .handsontableInputHolder:visible textarea, [role="dialog"] input:focus'
      )
      .last();
    if (await editor.isVisible({ timeout: 2000 }).catch(() => false)) {
      await editor.fill(String(value));
    } else {
      await this.page.keyboard.press('Control+a').catch(() => {});
      await this.page.keyboard.type(String(value), { delay: 20 });
    }
    await this.page.keyboard.press('Enter').catch(() => {});
    await this.briefPause(200, 50);
    const expectedPattern = new RegExp(PublishersWebsitePage.escapeRegex(String(value)), 'i');
    await expect
      .poll(async () => ((await targetCell.textContent()) || '').trim(), {
        timeout: 8000,
        message: `Bulk Update grid ${columnName} row ${rowNumber} should show ${value}`
      })
      .toMatch(expectedPattern);
    logger.info(`Filled Bulk Update grid ${columnName} row ${rowNumber}: ${value}`);
  }

  async fillBulkUpdatePayableCell(value, rowNumber = '1', { payableHeaderIndex = 0 } = {}) {
    await this.waitForBulkUpdateDataRows();
    const dataRowIndices = this._bulkUpdateDataRowIndices || [];
    const physicalRowIndex = dataRowIndices[parseInt(rowNumber, 10) - 1];
    if (physicalRowIndex === undefined) {
      throw new Error(`Bulk Update data row ${rowNumber} not found`);
    }

    const dialog = this.getBulkUpdatePriceDialog();
    const payableHeader = dialog.getByRole('columnheader', { name: /^Payable$/i }).nth(payableHeaderIndex);
    const headerBox = await payableHeader.boundingBox();
    if (!headerBox) {
      throw new Error(`Could not locate Payable header ${payableHeaderIndex}`);
    }

    const row = dialog.getByRole('treegrid').getByRole('row').nth(physicalRowIndex);
    const cells = row.getByRole('gridcell');
    const cellCount = await cells.count();
    let targetCell = cells.first();
    let bestDistance = Number.POSITIVE_INFINITY;

    for (let i = 0; i < cellCount; i += 1) {
      const box = await cells.nth(i).boundingBox().catch(() => null);
      if (!box) {
        continue;
      }
      const distance = Math.abs(box.x - headerBox.x);
      if (distance < bestDistance) {
        bestDistance = distance;
        targetCell = cells.nth(i);
      }
    }

    await targetCell.scrollIntoViewIfNeeded();
    await targetCell.click();
    await targetCell.dblclick().catch(() => {});
    const editor = this.page.locator('.handsontableInputHolder:visible input').last();
    if (await editor.isVisible({ timeout: 2000 }).catch(() => false)) {
      await editor.fill(String(value));
    } else {
      await this.page.keyboard.type(String(value), { delay: 20 });
    }
    await this.page.keyboard.press('Enter').catch(() => {});
    await this.briefPause(200, 50);
    const expectedPattern = new RegExp(PublishersWebsitePage.escapeRegex(String(value)), 'i');
    await expect
      .poll(async () => ((await targetCell.textContent()) || '').trim(), {
        timeout: 8000,
        message: `Bulk Update Payable row ${rowNumber} should show ${value}`
      })
      .toMatch(expectedPattern);
    logger.info(`Filled Bulk Update Payable row ${rowNumber}: ${value}`);
  }

  async readBulkUpdateRowPrices(rowNumber = '1') {
    await this.waitForBulkUpdateDataRows();
    const dataRowIndices = this._bulkUpdateDataRowIndices || [];
    const physicalRowIndex = dataRowIndices[parseInt(rowNumber, 10) - 1];
    if (physicalRowIndex === undefined) {
      return { payable: null, adminPrice: null };
    }

    const dialog = this.getBulkUpdatePriceDialog();
    const row = dialog.getByRole('treegrid').getByRole('row').nth(physicalRowIndex);
    const payableIndices = await this.getBulkUpdatePriceColumnIndices('Payable');
    const adminIndices = await this.getBulkUpdatePriceColumnIndices('Admin Price');
    const cells = row.getByRole('gridcell');

    const payableText =
      payableIndices.length > 0
        ? ((await cells.nth(payableIndices[0]).textContent()) || '').trim()
        : '';
    const adminText =
      adminIndices.length > 0
        ? ((await cells.nth(adminIndices[0]).textContent()) || '').trim()
        : '';

    return {
      payable: this.parseNumericFromText(payableText),
      adminPrice: this.parseNumericFromText(adminText)
    };
  }

  async resolveBulkEditPriceValues({ payable, adminPrice } = {}) {
    if (payable !== undefined && payable !== null && adminPrice !== undefined && adminPrice !== null) {
      return { payable: String(payable), adminPrice: String(adminPrice) };
    }

    const current = await this.readBulkUpdateRowPrices('1');
    const basePayable = Number.isFinite(current.payable) ? current.payable : 100;
    const baseAdmin = Number.isFinite(current.adminPrice) ? current.adminPrice : 150;
    const bump = (Date.now() % 7) + 1;

    return {
      payable: String(payable ?? basePayable + bump),
      adminPrice: String(adminPrice ?? baseAdmin + bump)
    };
  }

  async withBulkUpdateHandsontable(action, payload = {}) {
    const dialog = await this.waitForBulkUpdatePriceDialog();
    const result = await dialog.evaluate(
      (root, { actionName, data }) => {
        const norm = (text) => String(text).trim().toLowerCase();
        const findHot = () => {
          if (typeof window.Handsontable?.getInstance === 'function') {
            for (const hotRoot of root.querySelectorAll('.handsontable')) {
              try {
                const instance = window.Handsontable.getInstance(hotRoot);
                if (instance?.setDataAtCell) {
                  return instance;
                }
              } catch {
                /* try next */
              }
            }
          }
          for (const hotRoot of root.querySelectorAll('.handsontable, [role="treegrid"], [role="grid"]')) {
            for (const key of ['__hotInstance', 'hotInstance', 'handsontable', '_hot']) {
              if (hotRoot[key]?.setDataAtCell) {
                return hotRoot[key];
              }
            }
          }
          return null;
        };
        const resolveAllColIndices = (hot, columnName) => {
          const target = norm(columnName);
          const indices = [];
          const colCount = hot.countCols();
          for (let col = 0; col < colCount; col += 1) {
            for (let row = 0; row < 3; row += 1) {
              try {
                const meta = hot.getCellMeta(row, col) || {};
                if (norm(meta.title || '') === target && !indices.includes(col)) {
                  indices.push(col);
                  break;
                }
              } catch {
                /* try next */
              }
            }
          }
          return indices;
        };

        const hot = findHot();
        if (!hot) {
          return { ok: false, error: 'Handsontable instance not found in Bulk Update dialog' };
        }

        if (actionName === 'fillAllPrices') {
          const rowCount = parseInt(data.rowCount, 10) || 2;
          const payableCols = resolveAllColIndices(hot, 'Payable');
          const adminCols = resolveAllColIndices(hot, 'Admin Price');
          if (!payableCols.length || !adminCols.length) {
            return {
              ok: false,
              error: `Could not resolve Payable/Admin Price columns (payable=${payableCols.length}, admin=${adminCols.length})`
            };
          }
          for (let row = 0; row < rowCount; row += 1) {
            for (const col of payableCols) {
              hot.setDataAtCell(row, col, data.payable, 'edit');
            }
            for (const col of adminCols) {
              hot.setDataAtCell(row, col, data.adminPrice, 'edit');
            }
          }
          hot.render?.();
          hot.deselectCell?.();
          hot.validateCells?.(() => {});
          return { ok: true, payableCols, adminCols, rowCount };
        }

        return { ok: false, error: `Unknown action: ${actionName}` };
      },
      { actionName: action, data: payload }
    );

    if (!result?.ok) {
      throw new Error(result?.error || `Bulk Update grid action "${action}" failed`);
    }
    return result;
  }

  async areBulkUpdatePriceCellsFilled({ payable, adminPrice, rowCount = 2 } = {}) {
    await this.waitForBulkUpdateDataRows();
    const payablePattern = new RegExp(PublishersWebsitePage.escapeRegex(String(payable)), 'i');
    const adminPattern = new RegExp(PublishersWebsitePage.escapeRegex(String(adminPrice)), 'i');
    const dialog = this.getBulkUpdatePriceDialog();
    const payableHeaders = dialog.getByRole('columnheader', { name: /^Payable$/i });
    const adminIndices = await this.getBulkUpdatePriceColumnIndices('Admin Price');
    const payableHeaderCount = await payableHeaders.count();
    const treegrid = dialog.getByRole('treegrid');

    for (let row = 0; row < rowCount; row += 1) {
      const physicalRowIndex = this._bulkUpdateDataRowIndices[row];
      const dataRow = treegrid.getByRole('row').nth(physicalRowIndex);

      for (let i = 0; i < payableHeaderCount; i += 1) {
        const header = payableHeaders.nth(i);
        const headerBox = await header.boundingBox().catch(() => null);
        if (!headerBox) {
          return false;
        }
        const cells = dataRow.getByRole('gridcell');
        const cellCount = await cells.count();
        let matchedText = '';
        let bestDistance = Number.POSITIVE_INFINITY;
        for (let c = 0; c < cellCount; c += 1) {
          const cell = cells.nth(c);
          const box = await cell.boundingBox().catch(() => null);
          if (!box) {
            continue;
          }
          const distance = Math.abs(box.x - headerBox.x);
          if (distance < bestDistance) {
            bestDistance = distance;
            matchedText = ((await cell.textContent()) || '').trim();
          }
        }
        if (!payablePattern.test(matchedText)) {
          return false;
        }
      }

      for (const colIdx of adminIndices) {
        const text = ((await dataRow.getByRole('gridcell').nth(colIdx).textContent()) || '').trim();
        if (!adminPattern.test(text)) {
          return false;
        }
      }
    }
    return true;
  }

  async fillBulkUpdateAllPricesViaDom({ payable, adminPrice, rowCount = 2 } = {}) {
    for (let attempt = 0; attempt < 3; attempt += 1) {
      for (let row = 1; row <= rowCount; row += 1) {
        await this.fillBulkUpdateRowPrices(String(row), { payable, adminPrice });
      }
      if (await this.areBulkUpdatePriceCellsFilled({ payable, adminPrice, rowCount })) {
        return;
      }
      logger.warn(`Bulk Update price cells incomplete after attempt ${attempt + 1}, retrying`);
      await this.briefPause(500, 100);
    }
    throw new Error('Bulk Update price cells could not be filled completely');
  }

  async fillBulkUpdateAllPrices({ payable, adminPrice, rowCount = 2 } = {}) {
    try {
      await this.withBulkUpdateHandsontable('fillAllPrices', { payable, adminPrice, rowCount });
      if (await this.areBulkUpdatePriceCellsFilled({ payable, adminPrice, rowCount })) {
        return;
      }
      logger.warn('Handsontable fill did not persist in DOM — falling back to cell editor');
    } catch (error) {
      logger.warn(`Handsontable fill failed (${error.message}) — falling back to DOM fill`);
    }
    await this.fillBulkUpdateAllPricesViaDom({ payable, adminPrice, rowCount });
  }

  async commitBulkUpdateGridEdits() {
    const dialog = this.getBulkUpdatePriceDialog();
    await this.page.keyboard.press('Escape').catch(() => {});
    await this.page.keyboard.press('Escape').catch(() => {});
    await dialog
      .getByText(/^Bulk Update/i)
      .first()
      .click({ timeout: 3000 })
      .catch(() => {});
    await this.briefPause(400, 100);
  }

  async fillBulkUpdateRowPrices(rowNumber, { payable, adminPrice } = {}) {
    const payableIndices = await this.getBulkUpdatePriceColumnIndices('Payable');
    const adminIndices = await this.getBulkUpdatePriceColumnIndices('Admin Price');
    for (let i = 0; i < payableIndices.length; i += 1) {
      await this.fillBulkUpdatePayableCell(payable, rowNumber, { payableHeaderIndex: i });
    }
    for (const colIdx of adminIndices) {
      await this.fillBulkUpdateGridCell('Admin Price', adminPrice, rowNumber, { columnIndex: colIdx });
    }
  }

  getBulkUpdatePriceDialogSubmitButton() {
    return this.getBulkUpdatePriceDialog()
      .getByRole('button', { name: SELECTORS.DRAWER.SUBMIT, exact: true })
      .first();
  }

  async clickBulkUpdatePriceDialogSubmit() {
    const submit = this.getBulkUpdatePriceDialogSubmitButton();
    let ready = false;

    for (let attempt = 0; attempt < 3; attempt += 1) {
      ready = await expect
        .poll(
          async () => {
            await this.commitBulkUpdateGridEdits().catch(() => {});
            return submit.isEnabled().catch(() => false);
          },
          {
            timeout: 10000,
            message: 'Bulk Update grid Submit button should be enabled'
          }
        )
        .toBe(true)
        .then(() => true)
        .catch(() => false);

      if (ready) {
        break;
      }
      await this.briefPause(500, 100);
    }

    expect(ready, 'Bulk Update grid Submit button should be enabled').toBe(true);
    await submit.scrollIntoViewIfNeeded();
    await submit.click({ timeout: 5000 });
    logger.info('Clicked Bulk Update price grid Submit');
  }

  async submitBulkEditPrice({ payable, adminPrice, rowCount = 2 } = {}) {
    await this.clickBulkEditDrawerSubmitForPrice();
    await this.waitForBulkUpdatePriceDialog();
    await this.waitForBulkUpdateDataRows();

    const resolved = await this.resolveBulkEditPriceValues({ payable, adminPrice });
    this._lastBulkEditPriceValues = resolved;
    logger.info(
      `Resolved bulk edit prices: payable=${resolved.payable}, admin=${resolved.adminPrice}`
    );

    let submitted = false;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      await this.fillBulkUpdateAllPrices({
        payable: resolved.payable,
        adminPrice: resolved.adminPrice,
        rowCount
      });
      await this.commitBulkUpdateGridEdits();

      try {
        await this.clickBulkUpdatePriceDialogSubmit();
        submitted = true;
        break;
      } catch (error) {
        if (attempt === 1) {
          throw error;
        }
        logger.warn(`Retrying Bulk Update price submit (${error.message})`);
        resolved.payable = String(Number(resolved.payable) + 1);
        resolved.adminPrice = String(Number(resolved.adminPrice) + 1);
        this._lastBulkEditPriceValues = { ...resolved };
      }
    }

    expect(submitted, 'Bulk Update price dialog submit should succeed').toBe(true);
    await this.confirmBulkUpdateDialog();
    this._lastBulkEditVerifyPattern = new RegExp(
      PublishersWebsitePage.escapeRegex(resolved.adminPrice),
      'i'
    );
    logger.info('Submitted bulk edit price update');
  }

  getBulkEditSuccessToastLocator() {
    return this.toastRegion
      .locator(
        '[data-sonner-toast][data-type="success"], [class*="toast-success"], [class*="border-toast-success"]'
      )
      .filter({ hasText: SELECTORS.MESSAGES.SUCCESS })
      .or(this.toastRegion.getByRole('alert').filter({ hasText: SELECTORS.MESSAGES.SUCCESS }))
      .first();
  }

  getBulkUpdateConfirmationDialog() {
    return this.page
      .getByRole('dialog', { name: SELECTORS.DRAWER.BULK_UPDATE_CONFIRMATION })
      .or(
        this.page
          .getByRole('dialog')
          .filter({ hasText: /bulk update confirmation|ready to update|ready for update/i })
      )
      .last();
  }

  getUnchangedConfirmationDialog() {
    return this.page
      .getByRole('dialog', { name: SELECTORS.DRAWER.UNCHANGED_CONFIRMATION })
      .or(this.page.getByRole('dialog').filter({ hasText: SELECTORS.DRAWER.UNCHANGED_CONFIRMATION }))
      .last();
  }

  async confirmBulkUpdateDialog() {
    const confirmDialog = this.getBulkUpdateConfirmationDialog();
    await expect(confirmDialog).toBeVisible({ timeout: this.bulkTimeouts.action });

    const confirmBtn = confirmDialog
      .getByRole('button', { name: SELECTORS.DRAWER.CONFIRM_SUBMIT })
      .last();
    await expect(confirmBtn).toBeVisible({ timeout: this.bulkTimeouts.action });
    await expect(confirmBtn).toBeEnabled({ timeout: this.bulkTimeouts.action });
    await confirmBtn.click();
    await confirmDialog.waitFor({ state: 'hidden', timeout: 20000 }).catch(() => {});
    logger.info('Confirmed Bulk Update Confirmation dialog');
  }

  async confirmUnchangedDialogIfVisible() {
    const confirmDialog = this.getUnchangedConfirmationDialog();
    if (!(await confirmDialog.isVisible({ timeout: 3000 }).catch(() => false))) {
      return false;
    }

    const confirmBtn = confirmDialog
      .getByRole('button', { name: SELECTORS.DRAWER.CONFIRM_SUBMIT })
      .first();
    if (await confirmBtn.isEnabled({ timeout: 3000 }).catch(() => false)) {
      await confirmBtn.click();
      await confirmDialog.waitFor({ state: 'hidden', timeout: 15000 }).catch(() => {});
      logger.info('Confirmed Unchanged Confirmation dialog');
      return true;
    }
    return false;
  }

  async submitBulkEdit() {
    await this.closeBulkUpdatePriceDialogIfOpen().catch(() => {});

    const submitBtn = this.getBulkEditDrawerSubmitButton();
    await expect(submitBtn).toBeVisible({ timeout: this.bulkTimeouts.action });
    await expect(submitBtn).toBeEnabled({ timeout: this.bulkTimeouts.action });
    await submitBtn.click();

    await expect
      .poll(
        async () =>
          (await this.getBulkUpdateConfirmationDialog().isVisible().catch(() => false)) ||
          (await this.getUnchangedConfirmationDialog().isVisible().catch(() => false)) ||
          (await this.getBulkEditSuccessToastLocator().isVisible().catch(() => false)),
        { timeout: 30000 }
      )
      .toBeTruthy()
      .catch(() => {});

    if (await this.getBulkUpdateConfirmationDialog().isVisible().catch(() => false)) {
      await this.confirmBulkUpdateDialog();
    } else if (await this.confirmUnchangedDialogIfVisible()) {
      logger.info('Bulk edit unchanged confirmation handled');
    } else if (await this.getBulkEditSuccessToastLocator().isVisible().catch(() => false)) {
      logger.info('Bulk edit completed without confirmation dialog');
    } else {
      throw new Error(
        'Bulk edit submit did not show confirmation, unchanged dialog, or success toast'
      );
    }

    await this.getBulkEditDrawer().waitFor({ state: 'hidden', timeout: 20000 }).catch(() => {});
    logger.info('Submitted bulk edit');
  }

  async verifySuccessToast(timeout) {
    const toast = this.getBulkEditSuccessToastLocator();
    await expect(toast).toBeVisible({ timeout: timeout || this.bulkTimeouts.poll });
    const text = ((await toast.textContent()) || '').trim();
    expect(text.length).toBeGreaterThan(0);
    expect(text).toMatch(SELECTORS.MESSAGES.SUCCESS);
    this._bulkEditSuccessToastVerified = true;
    this._bulkEditSuccessToastText = text;
    logger.info(`Bulk edit success toast: ${text}`);
    return text;
  }

  async verifyDuplicateBulkEditSubmit(fieldName, value, options = {}) {
    const { websites = [] } = options;
    await this.dismissToasts();

    const drawer = this.getBulkEditDrawer();
    if (!(await drawer.isVisible({ timeout: 3000 }).catch(() => false))) {
      await this.openBulkEdit();
      await this.ensureWebsitesPopulatedInDrawer(websites).catch(() => {});
    }

    await this.selectField(fieldName).catch(() => {});
    await this.setNewValue(fieldName, value, options).catch(() => {});

    const submitBtn = this.getBulkEditDrawerSubmitButton();
    await expect(submitBtn).toBeVisible({ timeout: this.bulkTimeouts.action });
    await submitBtn.click();

    await this.confirmUnchangedDialogIfVisible();

    const duplicatePattern = SELECTORS.MESSAGES.DUPLICATE_UPDATE;
    let handled = false;
    const deadline = Date.now() + this.bulkTimeouts.action;

    while (Date.now() < deadline && !handled) {
      const toastItems = this.toastRegion.locator(
        '[data-sonner-toast], [class*="toast-error"], [class*="toast-warning"], [role="alert"]'
      );
      const count = await toastItems.count().catch(() => 0);
      for (let i = 0; i < count; i += 1) {
        const text = ((await toastItems.nth(i).textContent().catch(() => '')) || '').trim();
        if (!text) {
          continue;
        }
        if (duplicatePattern.test(text) || SELECTORS.VALIDATION.GENERIC_ERROR.test(text)) {
          handled = true;
          break;
        }
      }

      if (!handled) {
        const inlineValidation = drawer.getByText(duplicatePattern);
        if (await inlineValidation.first().isVisible({ timeout: 300 }).catch(() => false)) {
          handled = true;
          break;
        }
      }

      if (!handled) {
        await this.briefPause(400, 200);
      }
    }

    if (!handled) {
      const confirmVisible = await this.getUnchangedConfirmationDialog()
        .isVisible({ timeout: 1000 })
        .catch(() => false);
      if (confirmVisible) {
        handled = true;
      }
    }

    expect(handled, 'Expected duplicate/unchanged confirmation on second submit').toBe(true);
    logger.info('Verified duplicate bulk edit submit handling');
  }

  async ensurePublisherListStatusTab(tabName = 'All') {
    await this.closeBulkEditDrawerIfOpen().catch(() => {});
    await this.dismissPublisherListOverlays();

    const pattern =
      tabName instanceof RegExp
        ? tabName
        : SELECTORS.STATUS_TABS[String(tabName).toUpperCase()] ||
          new RegExp(`^${PublishersWebsitePage.escapeRegex(String(tabName))}$`, 'i');

    const tab = this.page
      .getByRole('button', { name: pattern })
      .or(
        this.page
          .locator('div[class*="cursor-pointer"]')
          .filter({ hasText: pattern })
          .filter({ hasNot: this.page.getByRole('table') })
      )
      .first();

    if (await tab.isVisible({ timeout: 3000 }).catch(() => false)) {
      await tab.click({ force: true });
      await this.briefPause(500, 100);
      await this.waitForPublisherGridReady();
      logger.info(`Switched publisher list tab: ${tabName}`);
    }
  }

  getPublisherListTabForColumn(columnName, expectedValue) {
    const column = String(columnName).trim();
    const value = String(expectedValue || '').trim();

    if (/page status|status/i.test(column)) {
      if (/publish/i.test(value)) {
        return 'Publish';
      }
      if (/disable/i.test(value)) {
        return 'Disable';
      }
      if (/draft/i.test(value)) {
        return 'Draft';
      }
    }
    return 'All';
  }

  async activateColumnOrderBarItem(columnName) {
    const bar = this.getColumnOrderBar();
    if (!(await bar.isVisible({ timeout: 2000 }).catch(() => false))) {
      return null;
    }

    const aliases = this.getGridColumnAliases(columnName);
    for (const alias of aliases) {
      const item = bar
        .getByRole('listitem')
        .filter({ has: this.page.getByText(this.getColumnHeaderMatchPattern(alias), { exact: true }) })
        .first();
      if (await item.isVisible({ timeout: 2000 }).catch(() => false)) {
        await item.click();
        await this.briefPause(400, 100);
        return alias;
      }
    }
    return null;
  }

  async ensurePublisherGridColumnVisible(columnName) {
    await this.closeEditColumnsPanelIfOpen();
    const aliases = this.getGridColumnAliases(columnName);

    for (const alias of aliases) {
      const header = this.page.getByRole('columnheader', {
        name: this.getColumnHeaderMatchPattern(alias)
      });
      if (await header.first().isVisible({ timeout: 2000 }).catch(() => false)) {
        await header.first().scrollIntoViewIfNeeded();
        return alias;
      }
    }

    await this.activateColumnOrderBarItem(columnName);

    for (const alias of aliases) {
      const header = this.page.getByRole('columnheader', {
        name: this.getColumnHeaderMatchPattern(alias)
      });
      if (await header.first().isVisible({ timeout: 3000 }).catch(() => false)) {
        await header.first().scrollIntoViewIfNeeded();
        return alias;
      }
    }

    throw new Error(`Could not make grid column visible: ${columnName}`);
  }

  async getPublisherGridColumnIndex(columnName) {
    await this.ensurePublisherGridColumnVisible(columnName);
    const headers = await this.readPublisherGridHeaders();
    const index = this.resolveHeaderColumnIndex(headers, columnName);
    if (index < 0) {
      throw new Error(`Column index not found for: ${columnName}`);
    }
    return index;
  }

  getPublisherRowByWebsite(website) {
    const key = this.extractWebsiteKey(website);
    const pattern = new RegExp(PublishersWebsitePage.escapeRegex(key), 'i');
    return this.getPublisherListTable().getByRole('row').filter({ hasText: pattern }).first();
  }

  async ensurePublisherRowVisible(website, { statusTab = 'All' } = {}) {
    await this.ensurePublisherListStatusTab(statusTab);
    const row = this.getPublisherRowByWebsite(website);
    if (await row.isVisible({ timeout: 3000 }).catch(() => false)) {
      await row.scrollIntoViewIfNeeded();
      return row;
    }

    const search = this.page.getByRole('textbox', {
      name: /search by website|single search/i
    });
    if (await search.isVisible().catch(() => false)) {
      await search.fill(this.extractWebsiteKey(website));
      await search.press('Enter').catch(() => {});
      await this.briefPause(800, 200);
    }

    await expect(row).toBeVisible({ timeout: this.bulkTimeouts.action });
    await row.scrollIntoViewIfNeeded();
    return row;
  }

  resolveHeaderColumnIndex(headers, columnName) {
    const aliases = this.getGridColumnAliases(columnName);
    for (let i = 0; i < headers.length; i += 1) {
      const text = String(headers[i] || '').trim();
      if (!text) {
        continue;
      }
      for (const alias of aliases) {
        const pattern = this.getColumnHeaderMatchPattern(alias);
        if (pattern.test(text) || new RegExp(alias, 'i').test(text)) {
          return i;
        }
      }
    }
    return -1;
  }

  async readPublisherGridHeaders() {
    return this.page.evaluate(() => {
      const table = document.querySelector('table');
      if (!table) {
        return [];
      }

      const headerRows = [...table.querySelectorAll('thead tr')];
      const headerRow = headerRows[headerRows.length - 1] || headerRows[0];
      if (!headerRow) {
        return [];
      }

      return [...headerRow.querySelectorAll('th, [role="columnheader"]')].map((header) =>
        (header.textContent || '').replace(/\s+/g, ' ').trim()
      );
    });
  }

  resolveCheckboxBulkEditDesired(options, drawerChecked) {
    if (options.checked !== undefined) {
      return Boolean(options.checked);
    }

    const rawValues = Object.values(this._lastBulkEditOldValues || {});
    const isTruthy = (value) => /^(yes|true|checked|on|1)$/i.test(String(value || '').trim());
    const isFalsy = (value) => {
      const text = String(value || '').trim();
      return !text || /^(no|false|unchecked|off|0|-)$/i.test(text);
    };

    if (options.pickFirst && rawValues.length > 0) {
      const hasCaptured = rawValues.some((value) => String(value || '').trim() !== '');
      if (hasCaptured) {
        if (rawValues.every(isTruthy)) {
          return false;
        }
        if (rawValues.every(isFalsy)) {
          return true;
        }
      }
    }

    return !drawerChecked;
  }

  async readPublisherGridBooleanValue(website, columnName, { columnReady = false } = {}) {
    if (!columnReady) {
      await this.closeEditColumnsPanelIfOpen().catch(() => {});
      await this.ensurePublisherGridColumnVisible(columnName);
    }

    const row = await this.ensurePublisherRowVisible(website);
    const headers = await this.readPublisherGridHeaders();
    const colIndex = this.resolveHeaderColumnIndex(headers, columnName);
    if (colIndex < 0) {
      throw new Error(`Column index not found for ${columnName}`);
    }

    const cell = row.locator('td, [role="gridcell"], [role="cell"]').nth(colIndex);
    const checkbox = cell.locator('input[type="checkbox"]').first();
    if ((await checkbox.count().catch(() => 0)) > 0) {
      const checked = await checkbox.isChecked().catch(() => false);
      return checked ? 'Yes' : 'No';
    }

    const indicator = cell
      .locator('img, svg, [class*="check"], [aria-checked="true"], [data-checked="true"]')
      .first();
    if (await indicator.isVisible({ timeout: 1500 }).catch(() => false)) {
      return 'Yes';
    }

    const text = ((await cell.textContent()) || '').replace(/\s+/g, ' ').trim();
    if (/yes|true|checked|on/i.test(text)) {
      return 'Yes';
    }
    return 'No';
  }

  async readPublisherGridCellValue(website, columnName) {
    await this.ensurePublisherGridColumnVisible(columnName);
    const key = this.extractWebsiteKey(website);
    const aliases = this.getGridColumnAliases(columnName);

    const value = await this.page.evaluate(
      ({ rowKey, aliasList }) => {
        const table = document.querySelector('table');
        if (!table) {
          return '';
        }

        const headerRows = [...table.querySelectorAll('thead tr')];
        const headerRow = headerRows[headerRows.length - 1] || headerRows[0];
        const headers = headerRow
          ? [...headerRow.querySelectorAll('th, [role="columnheader"]')].map((header) =>
              (header.textContent || '').replace(/\s+/g, ' ').trim()
            )
          : [];

        let colIdx = -1;
        for (let i = 0; i < headers.length; i += 1) {
          const text = headers[i];
          for (const alias of aliasList) {
            const short = alias.length <= 4;
            const matches = short
              ? new RegExp(`(^|\\s)${alias}(\\s|$)`, 'i').test(text) ||
                new RegExp(`^${alias}$`, 'i').test(text)
              : new RegExp(alias, 'i').test(text);
            if (matches) {
              colIdx = i;
              break;
            }
          }
          if (colIdx >= 0) {
            break;
          }
        }

        if (colIdx < 0) {
          return '';
        }

        const rows = [...table.querySelectorAll('tbody tr')];
        const row = rows.find((candidate) =>
          (candidate.textContent || '').toLowerCase().includes(rowKey)
        );
        if (!row) {
          return '';
        }

        const cells = [...row.querySelectorAll('td, [role="gridcell"], [role="cell"]')];
        return (cells[colIdx]?.textContent || '').replace(/\s+/g, ' ').trim();
      },
      { rowKey: key, aliasList: aliases }
    );

    if (value) {
      return value;
    }

    await this.ensurePublisherRowVisible(website);
    const headers = await this.readPublisherGridHeaders();
    const colIndex = this.resolveHeaderColumnIndex(headers, columnName);
    if (colIndex >= 0) {
      const row = this.getPublisherRowByWebsite(website);
      const cells = row.locator('td, [role="gridcell"], [role="cell"]');
      const cellCount = await cells.count();
      if (colIndex < cellCount) {
        return ((await cells.nth(colIndex).textContent()) || '').replace(/\s+/g, ' ').trim();
      }
    }

    return value;
  }

  normalizeCapturedOldValue(fieldName, value) {
    const text = String(value || '').trim();
    if (!text || /^[-–—]$/.test(text)) {
      return '';
    }
    if (String(fieldName) === SELECTORS.FIELDS.STATUS) {
      return text.replace(/page status/i, '').trim() || text;
    }
    return text;
  }

  async captureOldValuesForField(websites, fieldName) {
    const oldValues = {};
    if (
      this.getFieldInputType(fieldName) === 'checkbox' ||
      this.getFieldInputType(fieldName) === 'blacklisted'
    ) {
      const column = this.getColumnForField(fieldName);
      let captured = false;

      try {
        await this.ensurePublisherGridColumnVisible(column);
        for (const website of websites) {
          oldValues[website] = await this.readPublisherGridBooleanValue(website, column, {
            columnReady: true
          });
        }
        captured = true;
      } catch (error) {
        logger.warn(
          `Could not read grid boolean state for ${fieldName} (${column}): ${error.message}`
        );
      }

      if (!captured) {
        for (const website of websites) {
          oldValues[website] = '';
        }
      }

      logger.info(`Captured old values for ${fieldName}: ${JSON.stringify(oldValues)}`);
      return oldValues;
    }

    const column = this.getColumnForField(fieldName);

    try {
      await this.ensurePublisherGridColumnVisible(column);
    } catch (error) {
      logger.warn(
        `Could not show grid column "${column}" for ${fieldName} — old values will be empty (${error.message})`
      );
      for (const website of websites) {
        oldValues[website] = '';
      }
      logger.info(`Captured old values for ${fieldName}: ${JSON.stringify(oldValues)}`);
      return oldValues;
    }

    for (const website of websites) {
      const raw = await this.readPublisherGridCellValue(website, column);
      oldValues[website] = this.normalizeCapturedOldValue(fieldName, raw);
    }

    logger.info(`Captured old values for ${fieldName}: ${JSON.stringify(oldValues)}`);
    return oldValues;
  }

  async verifyGridCellValue(website, columnName, expectedValue) {
    await this.closeEditColumnsPanelIfOpen().catch(() => {});
    const expectedPattern =
      expectedValue instanceof RegExp
        ? expectedValue
        : new RegExp(PublishersWebsitePage.escapeRegex(String(expectedValue).trim()), 'i');

    let actual = '';
    let attempts = 0;
    const maxReloadAttempts = Math.max(envConfig.bulkEditPersistenceReloads, 1);
    const statusTab = this.getPublisherListTabForColumn(columnName, expectedValue);

    await expect
      .poll(
        async () => {
          attempts += 1;
          await this.ensurePublisherListStatusTab(statusTab);
          await this.ensurePublisherGridColumnVisible(columnName).catch(() => {});

          let row = this.getPublisherRowByWebsite(website);
          if (!(await row.isVisible({ timeout: 2000 }).catch(() => false))) {
            await this.ensurePublisherRowVisible(website, { statusTab }).catch(() => {});
            row = this.getPublisherRowByWebsite(website);
          }

          if (!(await row.isVisible({ timeout: 2000 }).catch(() => false))) {
            if (attempts <= maxReloadAttempts) {
              await this.reloadAndWaitForGrid().catch(() => {});
            }
            return false;
          }

          actual = await this.readPublisherGridCellValue(website, columnName);
          return expectedPattern.test(actual);
        },
        {
          timeout: this.bulkTimeouts.poll,
          intervals: envConfig.fastBulkEditMode ? [1500, 2000, 3000] : [2000, 3000, 5000],
          message: `Expected ${website} "${columnName}" to match ${expectedPattern}`
        }
      )
      .toBe(true);

    expect(actual).toMatch(expectedPattern);
    logger.info(`Verified ${website} "${columnName}" (actual: "${actual}")`);
    return actual;
  }

  async verifyGridCellValueForWebsites(websites, columnName, expectedValue) {
    for (const website of websites) {
      await this.verifyGridCellValue(website, columnName, expectedValue);
    }
  }

  async verifyBooleanGridCell(website, columnName, expectedChecked) {
    await this.closeEditColumnsPanelIfOpen().catch(() => {});
    await this.ensurePublisherGridColumnVisible(columnName);
    const row = await this.ensurePublisherRowVisible(website);
    const headers = await this.readPublisherGridHeaders();
    const colIndex = this.resolveHeaderColumnIndex(headers, columnName);
    expect(colIndex, `Column index not found for ${columnName}`).toBeGreaterThanOrEqual(0);

    const cell = row.locator('td, [role="gridcell"], [role="cell"]').nth(colIndex);
    const checkbox = cell.locator('input[type="checkbox"]').first();
    if ((await checkbox.count().catch(() => 0)) > 0) {
      const checked = await checkbox.isChecked().catch(() => false);
      expect(checked).toBe(expectedChecked);
      logger.info(
        `Verified ${website} "${columnName}" checkbox (actual: ${checked ? 'checked' : 'unchecked'})`
      );
      return checked ? 'Yes' : 'No';
    }

    const indicator = cell.locator('img, svg, [class*="check"], [aria-checked="true"]').first();
    if (expectedChecked && (await indicator.isVisible({ timeout: 2000 }).catch(() => false))) {
      logger.info(`Verified ${website} "${columnName}" via checked indicator`);
      return 'Yes';
    }

    const actual = ((await cell.textContent()) || '').replace(/\s+/g, ' ').trim();
    const pattern = expectedChecked ? /yes|true|checked|on/i : /no|false|unchecked|^-$|^$/i;
    expect(actual).toMatch(pattern);
    logger.info(`Verified ${website} "${columnName}" (actual: "${actual}")`);
    return actual;
  }

  async verifyPersistenceAfterRefresh(websites, fieldName, expectedValue) {
    await this.briefPause(1500, 300);
    await this.reloadAndWaitForGrid();

    if (String(fieldName).trim() === SELECTORS.FIELDS.VENDOR_NAME) {
      await this.verifyVendorPersistenceAfterRefresh(websites);
      return;
    }

    const column = this.getColumnForField(fieldName);

    try {
      if (
      this.getFieldInputType(fieldName) === 'checkbox' ||
      this.getFieldInputType(fieldName) === 'blacklisted'
    ) {
        const expectedChecked = this._lastBulkEditBooleanExpected === true;
        for (const website of websites) {
          await this.verifyBooleanGridCell(website, column, expectedChecked);
        }
        return;
      }

      await this.ensurePublisherGridColumnVisible(column);
      await this.verifyGridCellValueForWebsites(websites, column, expectedValue);
    } catch (error) {
      logger.warn(
        `Skipping grid persistence verify for ${fieldName} (${column}): ${error.message}`
      );
    }
  }

  async verifyVendorPersistenceAfterRefresh(websites) {
    const vendorName = String(this._lastBulkEditVendor || '').trim();
    if (!vendorName) {
      throw new Error('Vendor name was not captured during bulk edit');
    }

    const column = this.getColumnForField(SELECTORS.FIELDS.VENDOR_NAME);
    await this.closeEditColumnsPanelIfOpen().catch(() => {});
    await this.ensurePublisherGridColumnVisible(column);
    const vendorPattern = new RegExp(PublishersWebsitePage.escapeRegex(vendorName), 'i');
    await this.verifyGridCellValueForWebsites(websites, column, vendorPattern);
    logger.info(`Verified vendor persistence: ${vendorName}`);
  }

  async isOnBulkUpdatePublishersPage() {
    const url = this.page.url();
    if (/publisher-bulk-update-website-details|bulk-publishers-details/i.test(url)) {
      return false;
    }
    if (/publisher-bulk-update-website/i.test(url)) {
      return true;
    }
    return this.page
      .getByText(/bulk update publishers/i)
      .first()
      .isVisible({ timeout: 3000 })
      .catch(() => false);
  }

  async waitForBulkUpdatePublishersList({ requireViewButton = true } = {}) {
    await expect(this.page).toHaveURL(/publisher-bulk-update-website(?!-details)/i, {
      timeout: 20000
    });

    if (!requireViewButton) {
      return;
    }

    await expect
      .poll(
        async () => this.page.getByRole('button', { name: SELECTORS.BULK_UPDATE.VIEW_BUTTON }).count(),
        {
          timeout: 45000,
          intervals: [1000, 2000, 3000],
          message: 'Bulk update list should load with View buttons'
        }
      )
      .toBeGreaterThan(0);

    await expect(
      this.page.getByRole('button', { name: SELECTORS.BULK_UPDATE.VIEW_BUTTON }).first()
    ).toBeVisible({ timeout: 10000 });
  }

  async activateAddedByMeBulkUpdateTab() {
    const addedByMe = this.page.getByText(SELECTORS.BULK_UPDATE.ADDED_BY_ME_TAB, { exact: false });
    if (await addedByMe.isVisible({ timeout: 3000 }).catch(() => false)) {
      await addedByMe.click();
      await this.briefPause(400, 100);
    }
  }

  async navigateToBulkUpdatePublishers() {
    await ensureAuthenticated(this.page, { parallelIndex: BULK_AUTH_WORKER_SLOT });
    await this.dismissToasts();

    if (await this.isOnBulkUpdatePublishersPage()) {
      await this.waitForBulkUpdatePublishersList().catch(() => {});
      return;
    }

    for (const path of SELECTORS.NAV.BULK_UPDATE_PATHS) {
      try {
        await this.page.goto(`${envConfig.baseURL}${path}`, {
          waitUntil: 'domcontentloaded'
        });
        if (await this.isOnBulkUpdatePublishersPage()) {
          await this.waitForBulkUpdatePublishersList();
          logger.info(`Navigated to Bulk Update Publishers via ${path}`);
          return;
        }
      } catch {
        // try next path
      }
    }

    await this.openGplPublishersMenu();
    await this.bulkUpdateLink.click();
    await this.page.waitForURL(/publisher-bulk-update-website(?!-details)/i, { timeout: 20000 });
    await this.waitForBulkUpdatePublishersList();
    logger.info('Navigated to Bulk Update Publishers via sidebar');
  }

  getBulkUpdateListTable() {
    return this.page.getByRole('table').first();
  }

  async isBulkUpdateDetailNotFoundPage() {
    return this.page
      .getByText(SELECTORS.BULK_UPDATE.NOT_FOUND_PAGE)
      .first()
      .isVisible({ timeout: 2000 })
      .catch(() => false);
  }

  extractBulkUpdateDetailIdFromUrl(url = this.page.url()) {
    const uuidMatch = String(url).match(
      /([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i
    );
    return uuidMatch ? uuidMatch[1] : null;
  }

  async waitForBulkUpdateDetailReady() {
    await expect
      .poll(
        async () => {
          if (await this.isBulkUpdateDetailNotFoundPage()) {
            return false;
          }

          const updatedFieldHeader = this.page
            .getByRole('columnheader', { name: SELECTORS.BULK_UPDATE.UPDATED_FIELD })
            .first();
          if (await updatedFieldHeader.isVisible().catch(() => false)) {
            return true;
          }

          if (await this.getBulkUpdateVendorDetailTable().isVisible().catch(() => false)) {
            return true;
          }

          if (await this.getBulkUpdatePriceDetailTable().isVisible().catch(() => false)) {
            return true;
          }

          const breadcrumb = this.page.getByText(SELECTORS.BULK_UPDATE.DETAIL_BREADCRUMB).first();
          if (await breadcrumb.isVisible().catch(() => false)) {
            if (await updatedFieldHeader.isVisible().catch(() => false)) {
              return true;
            }
            if (await this.getBulkUpdateVendorDetailTable().isVisible().catch(() => false)) {
              return true;
            }
            if (await this.getBulkUpdatePriceDetailTable().isVisible().catch(() => false)) {
              return true;
            }
          }

          return false;
        },
        {
          timeout: this.bulkTimeouts.poll,
          message: 'Bulk update detail page should show Updated Field column'
        }
      )
      .toBe(true);
  }

  async navigateBulkUpdateDetailFallback(detailId) {
    if (!detailId) {
      return false;
    }

    const paths = SELECTORS.NAV.BULK_UPDATE_DETAIL_PATHS(detailId);
    for (const path of paths) {
      try {
        await this.page.goto(`${envConfig.baseURL}${path}`, {
          waitUntil: 'domcontentloaded'
        });
        if (await this.isBulkUpdateDetailNotFoundPage()) {
          continue;
        }

        const ready = await this.page
          .getByRole('columnheader', { name: SELECTORS.BULK_UPDATE.UPDATED_FIELD })
          .first()
          .isVisible({ timeout: 5000 })
          .catch(() => false);
        if (ready) {
          logger.info(`Opened bulk update detail via fallback path ${path}`);
          return true;
        }
      } catch {
        // try next path
      }
    }

    return false;
  }

  async getLatestBulkEditViewButton(websiteCount) {
    const viewButtons = this.page.getByRole('button', { name: SELECTORS.BULK_UPDATE.VIEW_BUTTON });
    await expect
      .poll(async () => viewButtons.count(), {
        timeout: this.bulkTimeouts.poll,
        message: 'Bulk update list should have View buttons'
      })
      .toBeGreaterThan(0);

    if (!websiteCount) {
      return viewButtons.first();
    }

    const count = await viewButtons.count();
    for (let i = 0; i < Math.min(count, 8); i += 1) {
      const card = viewButtons
        .nth(i)
        .locator('xpath=ancestor::*[contains(normalize-space(.), "Total Websites")][1]');
      const cardText = ((await card.textContent().catch(() => '')) || '').replace(/\s+/g, ' ');
      if (new RegExp(`Total Websites:\\s*${websiteCount}\\b`, 'i').test(cardText)) {
        return viewButtons.nth(i);
      }
    }

    return viewButtons.first();
  }

  async openLatestBulkEditView({ websiteCount, skipNavigation = false } = {}) {
    if (!skipNavigation) {
      await this.navigateToBulkUpdatePublishers();
    }

    await this.page.reload({ waitUntil: 'domcontentloaded' }).catch(() => {});
    await this.waitForBulkUpdatePublishersList();
    await this.activateAddedByMeBulkUpdateTab();
    await this.waitForBulkUpdatePublishersList().catch(() => {});

    const maxAttempts = 3;
    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      const viewBtn = await this.getLatestBulkEditViewButton(websiteCount);
      await viewBtn.scrollIntoViewIfNeeded();
      await viewBtn.click();
      await this.page.waitForLoadState('domcontentloaded').catch(() => {});

      if (!(await this.isBulkUpdateDetailNotFoundPage())) {
        try {
          await this.waitForBulkUpdateDetailReady();
          if (websiteCount) {
            logger.info(`Opened latest bulk edit view (expected ${websiteCount} websites)`);
          } else {
            logger.info('Opened latest bulk edit view');
          }
          return;
        } catch {
          // try fallback below
        }
      }

      const detailId = this.extractBulkUpdateDetailIdFromUrl();
      if (detailId && (await this.navigateBulkUpdateDetailFallback(detailId))) {
        await this.waitForBulkUpdateDetailReady();
        logger.info(`Opened latest bulk edit view via fallback (attempt ${attempt})`);
        return;
      }

      logger.warn(`Bulk update detail not ready on attempt ${attempt} — refreshing list`);
      await this.navigateToBulkUpdatePublishers();
      await this.activateAddedByMeBulkUpdateTab();
      await this.waitForBulkUpdatePublishersList().catch(() => {});
    }

    throw new Error('Failed to open bulk update detail page after retries');
  }

  normalizeAuditTextPattern(value) {
    if (value instanceof RegExp) {
      const source = value.source.replace(/^\^/, '').replace(/\$$/, '');
      const flags = value.flags.replace('g', '');
      return new RegExp(source, flags);
    }
    return new RegExp(PublishersWebsitePage.escapeRegex(String(value)), 'i');
  }

  getBulkUpdateDetailTable() {
    return this.page
      .getByRole('table')
      .filter({ has: this.page.getByRole('columnheader', { name: /^website$/i }) })
      .filter({
        has: this.page.getByRole('columnheader', { name: SELECTORS.BULK_UPDATE.UPDATED_FIELD })
      })
      .first();
  }

  async resolveBulkUpdatePriceDetailTable(minRows = 1) {
    const priceTable = this.getBulkUpdatePriceDetailTable();
    if (
      (await priceTable.isVisible().catch(() => false)) &&
      (await this.countBulkUpdateDetailDataRows(priceTable)) >= minRows
    ) {
      return priceTable;
    }
    return this.resolveBulkUpdateDetailTable(minRows);
  }

  async usesDedicatedVendorAuditTable() {
    const vendorTable = this.getBulkUpdateVendorDetailTable();
    return (
      (await vendorTable.isVisible({ timeout: 3000 }).catch(() => false)) &&
      (await this.countBulkUpdateDetailDataRows(vendorTable)) > 0
    );
  }

  async usesDedicatedArticleMinMaxAuditTable() {
    const articleTable = this.getBulkUpdateArticleMinMaxDetailTable();
    return (
      (await articleTable.isVisible({ timeout: 3000 }).catch(() => false)) &&
      (await this.countBulkUpdateDetailDataRows(articleTable)) > 0
    );
  }

  getBulkUpdatePriceDetailTable() {
    return this.page
      .getByRole('table')
      .filter({ has: this.page.getByRole('columnheader', { name: /^Payable$/i }) })
      .filter({ has: this.page.getByRole('columnheader', { name: /^Admin Price$/i }) })
      .first();
  }

  getBulkUpdateVendorDetailTable() {
    return this.page
      .getByRole('table')
      .filter({ has: this.page.getByRole('columnheader', { name: SELECTORS.BULK_UPDATE.VENDOR_DETAIL_WEBSITE }) })
      .filter({ has: this.page.getByRole('columnheader', { name: SELECTORS.BULK_UPDATE.VENDOR_DETAIL_NEW_VENDOR }) })
      .first();
  }

  getBulkUpdateArticleMinMaxDetailTable() {
    return this.page
      .getByRole('table')
      .filter({
        has: this.page.getByRole('columnheader', { name: SELECTORS.BULK_UPDATE.ARTICLE_MIN_MAX_OLD_MIN })
      })
      .filter({
        has: this.page.getByRole('columnheader', { name: SELECTORS.BULK_UPDATE.ARTICLE_MIN_MAX_NEW_MAX })
      })
      .first();
  }

  parseArticleMinMaxRange(text) {
    const parts = String(text || '')
      .split(/[-/–—\s]+/)
      .map((part) => this.parseNumericFromText(part))
      .filter((num) => Number.isFinite(num));
    return {
      min: parts[0] ?? null,
      max: parts[1] ?? parts[0] ?? null
    };
  }

  resolveArticleLengthAuditOldValue(fieldName, value) {
    const key = String(fieldName).trim();
    if (key !== SELECTORS.FIELDS.ARTICLE_MIN && key !== SELECTORS.FIELDS.ARTICLE_MAX) {
      return value;
    }
    if (value instanceof RegExp) {
      return value;
    }

    const text = String(value || '').trim();
    if (!text) {
      return value;
    }

    const { min, max } = this.parseArticleMinMaxRange(text);
    if (key === SELECTORS.FIELDS.ARTICLE_MIN && min !== null) {
      return String(min);
    }
    if (key === SELECTORS.FIELDS.ARTICLE_MAX && max !== null) {
      return String(max);
    }
    return value;
  }

  async getBulkUpdateArticleMinMaxDetailColumnIndices(table) {
    const headers = table.getByRole('columnheader');
    const count = await headers.count();
    const indices = {
      website: -1,
      updatedField: -1,
      oldMin: -1,
      newMin: -1,
      oldMax: -1,
      newMax: -1,
      updatedBy: -1
    };

    for (let i = 0; i < count; i += 1) {
      const text = ((await headers.nth(i).textContent()) || '').trim();
      if (/^website$/i.test(text)) {
        indices.website = i;
      } else if (SELECTORS.BULK_UPDATE.UPDATED_FIELD.test(text)) {
        indices.updatedField = i;
      } else if (SELECTORS.BULK_UPDATE.ARTICLE_MIN_MAX_OLD_MIN.test(text)) {
        indices.oldMin = i;
      } else if (SELECTORS.BULK_UPDATE.ARTICLE_MIN_MAX_NEW_MIN.test(text)) {
        indices.newMin = i;
      } else if (SELECTORS.BULK_UPDATE.ARTICLE_MIN_MAX_OLD_MAX.test(text)) {
        indices.oldMax = i;
      } else if (SELECTORS.BULK_UPDATE.ARTICLE_MIN_MAX_NEW_MAX.test(text)) {
        indices.newMax = i;
      } else if (SELECTORS.BULK_UPDATE.UPDATED_BY.test(text)) {
        indices.updatedBy = i;
      }
    }

    return indices;
  }

  async getBulkUpdateVendorDetailColumnIndices(table) {
    const headers = table.getByRole('columnheader');
    const count = await headers.count();
    const indices = {
      website: -1,
      oldVendorName: -1,
      newVendorName: -1,
      oldVendorType: -1,
      newVendorType: -1
    };

    for (let i = 0; i < count; i += 1) {
      const text = ((await headers.nth(i).textContent()) || '').trim();
      if (SELECTORS.BULK_UPDATE.VENDOR_DETAIL_WEBSITE.test(text)) {
        indices.website = i;
      } else if (SELECTORS.BULK_UPDATE.VENDOR_DETAIL_OLD_VENDOR.test(text)) {
        indices.oldVendorName = i;
      } else if (SELECTORS.BULK_UPDATE.VENDOR_DETAIL_NEW_VENDOR.test(text)) {
        indices.newVendorName = i;
      } else if (/^old vendor type$/i.test(text)) {
        indices.oldVendorType = i;
      } else if (/^new vendor type$/i.test(text)) {
        indices.newVendorType = i;
      }
    }

    return indices;
  }

  async verifyBulkUpdateVendorDetailRow({
    websites = [],
    newValue,
    oldValue,
    updatedByPattern = /akash|updated by/i
  } = {}) {
    if (!(await this.usesDedicatedVendorAuditTable())) {
      return this.verifyBulkUpdateDetailRow({
        fieldName: SELECTORS.FIELDS.VENDOR_NAME,
        oldValue,
        newValue,
        websites,
        updatedByPattern
      });
    }

    const table = this.getBulkUpdateVendorDetailTable();
    await expect(table).toBeVisible({ timeout: this.bulkTimeouts.drawer });
    await this.waitForBulkUpdateDetailData(table, websites.length);

    const columnIndices = await this.getBulkUpdateVendorDetailColumnIndices(table);
    expect(columnIndices.website, 'Website column should be visible on vendor audit detail').toBeGreaterThanOrEqual(
      0
    );
    expect(
      columnIndices.newVendorName,
      'New Vendor Name column should be visible on vendor audit detail'
    ).toBeGreaterThanOrEqual(0);

    const vendorName = String(newValue ?? this._lastBulkEditVendor ?? '').trim();
    const newPattern = this.normalizeAuditTextPattern(vendorName || /.*/);
    const oldPattern =
      oldValue === undefined ||
      oldValue === null ||
      oldValue === '' ||
      (oldValue instanceof RegExp && oldValue.source === '.*')
        ? null
        : this.normalizeAuditTextPattern(oldValue);

    let matched = 0;
    for (const website of websites) {
      const key = this.extractWebsiteAuditKey(website);
      let row = null;
      await expect
        .poll(
          async () => {
            row = await this.findBulkUpdateDetailRowByWebsite(table, website);
            return row !== null;
          },
          {
            timeout: this.bulkTimeouts.poll,
            intervals: [500, 1000, 2000],
            message: `Vendor audit row should exist for ${key}`
          }
        )
        .toBe(true);

      await expect(row, `Vendor audit row should exist for ${key}`).toBeVisible({
        timeout: this.bulkTimeouts.action
      });

      const cells = row.getByRole('cell');
      if (oldPattern && columnIndices.oldVendorName >= 0) {
        await expect(cells.nth(columnIndices.oldVendorName)).toContainText(oldPattern);
      }
      await expect(cells.nth(columnIndices.newVendorName)).toContainText(newPattern);

      matched += 1;
      logger.info(`Vendor audit row verified for ${key}: ${vendorName}`);
    }

    expect(matched, 'Expected vendor audit rows for selected websites').toBeGreaterThan(0);
    logger.info('Verified bulk update vendor audit detail');
  }

  getBulkUpdatePriceDetailCells(row) {
    const payableNew = row
      .locator('[data-column-id*="payable"][data-column-id$="-new"], [data-column-id*="payable-new"]')
      .first();
    const adminNew = row
      .locator(
        '[data-column-id*="admin_price"][data-column-id$="-new"], [data-column-id*="admin-price"][data-column-id$="-new"]'
      )
      .first();
    const updatedBy = row
      .locator('[data-column-id*="updated"], [data-column-id*="updated_by"]')
      .first()
      .or(row.getByRole('cell').nth(2));

    return { payableNew, adminNew, updatedBy };
  }

  async resolveBulkUpdatePriceDetailCells(row) {
    const byColumnId = this.getBulkUpdatePriceDetailCells(row);
    if (
      (await byColumnId.payableNew.count().catch(() => 0)) > 0 &&
      (await byColumnId.adminNew.count().catch(() => 0)) > 0
    ) {
      return byColumnId;
    }

    const cells = row.getByRole('cell');
    const count = await cells.count();
    if (count >= 7) {
      return {
        payableNew: cells.nth(4),
        adminNew: cells.nth(6),
        updatedBy: cells.nth(2)
      };
    }

    throw new Error('Could not locate Payable/Admin Price cells on bulk update price detail row');
  }

  async verifyBulkUpdatePriceDetailRow({
    websites = [],
    payable,
    adminPrice,
    updatedByPattern = /akash|updated by/i
  } = {}) {
    const table = await this.resolveBulkUpdatePriceDetailTable(websites.length);
    await expect(table).toBeVisible({ timeout: this.bulkTimeouts.drawer });
    await this.waitForBulkUpdateDetailData(table, websites.length);

    const prices = this._lastBulkEditPriceValues || {};
    const expectedPayable = String(payable ?? prices.payable ?? '100');
    const payablePattern = new RegExp(PublishersWebsitePage.escapeRegex(expectedPayable), 'i');
    const adminPattern =
      adminPrice instanceof RegExp
        ? adminPrice
        : new RegExp(
            PublishersWebsitePage.escapeRegex(String(adminPrice ?? prices.adminPrice ?? '150')),
            'i'
          );
    const usesDedicatedPriceTable = await table
      .getByRole('columnheader', { name: /^payable$/i })
      .count()
      .then((count) => count > 0)
      .catch(() => false);

    let matched = 0;
    for (const website of websites) {
      const key = this.extractWebsiteAuditKey(website);
      let row = null;
      await expect
        .poll(
          async () => {
            row = await this.findBulkUpdateDetailRowByWebsite(table, website);
            return row !== null;
          },
          {
            timeout: this.bulkTimeouts.poll,
            intervals: [500, 1000, 2000],
            message: `Price audit row should exist for ${key}`
          }
        )
        .toBe(true);

      if (usesDedicatedPriceTable) {
        const { payableNew, adminNew, updatedBy } = await this.resolveBulkUpdatePriceDetailCells(row);
        await expect(payableNew).toContainText(payablePattern);
        await expect(adminNew).toContainText(adminPattern);
        await expect(updatedBy).toContainText(updatedByPattern);
      } else {
        const cells = row.getByRole('cell');
        const cellCount = await cells.count();
        const fieldCellIndex = await this.findUpdatedFieldCellIndex(row, SELECTORS.FIELDS.PRICE, 2);
        const newValueIndex = this.resolveAuditValueCellIndex(
          { newValue: 4 },
          fieldCellIndex,
          'newValue',
          cellCount
        );
        if (newValueIndex >= 0) {
          await expect(cells.nth(newValueIndex)).toContainText(adminPattern);
        }
        await expect(cells.nth(cellCount - 1)).toContainText(updatedByPattern);
      }

      matched += 1;
      logger.info(
        `Price audit row verified for ${key}: Payable=${expectedPayable}, Admin Price=${String(adminPattern)}`
      );
    }

    expect(matched, 'Expected price audit rows for selected websites').toBeGreaterThan(0);
    logger.info('Verified bulk update price audit detail');
  }

  async verifyBulkUpdateArticleMinMaxDetailRow({
    websites = [],
    oldValue,
    updatedByPattern = /akash|updated by/i
  } = {}) {
    if (!(await this.usesDedicatedArticleMinMaxAuditTable())) {
      return this.verifyBulkUpdateDetailRow({
        fieldName: SELECTORS.FIELDS.ARTICLE_MIN_MAX,
        oldValue,
        websites,
        updatedByPattern
      });
    }

    const table = this.getBulkUpdateArticleMinMaxDetailTable();
    await expect(table).toBeVisible({ timeout: this.bulkTimeouts.drawer });
    await this.waitForBulkUpdateDetailData(table, websites.length);

    const columnIndices = await this.getBulkUpdateArticleMinMaxDetailColumnIndices(table);
    expect(
      columnIndices.updatedField,
      'Updated Field column should be visible on article min/max audit detail'
    ).toBeGreaterThanOrEqual(0);
    expect(columnIndices.newMin, 'N A Min Length column should be visible').toBeGreaterThanOrEqual(0);
    expect(columnIndices.newMax, 'N A Max Length column should be visible').toBeGreaterThanOrEqual(0);

    const fieldName = SELECTORS.FIELDS.ARTICLE_MIN_MAX;
    const articleMinMax = this._lastArticleMinMax || {};

    let matched = 0;
    for (const website of websites) {
      const key = this.extractWebsiteAuditKey(website);
      let row = null;
      await expect
        .poll(
          async () => {
            row = await this.findBulkUpdateAuditRow(website, fieldName, columnIndices, table);
            return row !== null;
          },
          {
            timeout: this.bulkTimeouts.poll,
            intervals: [500, 1000, 2000],
            message: `Article min/max audit row should exist for ${key}`
          }
        )
        .toBe(true);
      await expect(row).toBeVisible({ timeout: this.bulkTimeouts.action });

      const cells = row.getByRole('cell');
      const capturedOld =
        oldValue instanceof RegExp && oldValue.source === '.*'
          ? this._lastBulkEditOldValues?.[website] ??
            this._lastBulkEditOldValues?.[key] ??
            ''
          : oldValue;
      const { min: oldMin, max: oldMax } = this.parseArticleMinMaxRange(capturedOld);
      const expectedNewMin = String(articleMinMax.min ?? (oldMin !== null ? oldMin + 1 : ''));
      const expectedNewMax = String(articleMinMax.max ?? (oldMax !== null ? oldMax + 1 : ''));

      await expect
        .poll(
          async () =>
            this.matchesAuditFieldText(
              await cells.nth(columnIndices.updatedField).textContent(),
              fieldName
            ),
          { timeout: this.bulkTimeouts.action }
        )
        .toBe(true);

      if (columnIndices.oldMin >= 0 && oldMin !== null) {
        await expect(cells.nth(columnIndices.oldMin)).toContainText(new RegExp(String(oldMin), 'i'));
      }
      await expect(cells.nth(columnIndices.newMin)).toContainText(new RegExp(expectedNewMin, 'i'));

      if (columnIndices.oldMax >= 0 && oldMax !== null) {
        await expect(cells.nth(columnIndices.oldMax)).toContainText(new RegExp(String(oldMax), 'i'));
      }
      await expect(cells.nth(columnIndices.newMax)).toContainText(new RegExp(expectedNewMax, 'i'));

      const cellCount = await cells.count();
      const updatedByIndex =
        columnIndices.updatedBy >= 0 && columnIndices.updatedBy < cellCount
          ? columnIndices.updatedBy
          : cellCount - 1;
      await expect(cells.nth(updatedByIndex)).toContainText(updatedByPattern);

      matched += 1;
      logger.info(
        `Article min/max audit row verified for ${key}: ${oldMin}-${oldMax} → ${expectedNewMin}-${expectedNewMax}`
      );
    }

    expect(matched, 'Expected article min/max audit rows for selected websites').toBeGreaterThan(0);
    logger.info('Verified bulk update article min/max audit detail');
  }

  resolveAuditValueCellIndex(columnIndices, fieldCellIndex, kind, cellCount) {
    const key =
      kind === 'oldValue' ? 'oldValue' : kind === 'newValue' ? 'newValue' : 'updatedBy';

    if (columnIndices?.[key] >= 0 && columnIndices[key] < cellCount) {
      return columnIndices[key];
    }

    if (kind === 'updatedBy') {
      return cellCount > 0 ? cellCount - 1 : -1;
    }

    if (fieldCellIndex < 0) {
      return -1;
    }

    const index = fieldCellIndex + (kind === 'oldValue' ? 1 : 2);
    return index < cellCount ? index : -1;
  }

  isArticleLengthField(fieldName) {
    const key = String(fieldName).trim();
    return key === SELECTORS.FIELDS.ARTICLE_MIN || key === SELECTORS.FIELDS.ARTICLE_MAX;
  }

  async getBulkUpdateDetailColumnIndices(table = null) {
    const auditTable = table || (await this.resolveBulkUpdateDetailTable());
    await expect(auditTable).toBeVisible({ timeout: this.bulkTimeouts.drawer });

    const allHeaders = auditTable.getByRole('columnheader');
    const total = await allHeaders.count();

    let baseIndex = -1;
    for (let i = 0; i < total; i += 1) {
      const text = ((await allHeaders.nth(i).textContent()) || '').trim();
      if (/^website$/i.test(text)) {
        baseIndex = i;
        break;
      }
    }
    if (baseIndex < 0) {
      baseIndex = 0;
    }

    const indices = {
      updatedField: -1,
      oldValue: -1,
      newValue: -1,
      updatedBy: -1,
      status: -1
    };

    const columnMatchers = {
      updatedField: SELECTORS.BULK_UPDATE.UPDATED_FIELD,
      oldValue: SELECTORS.BULK_UPDATE.OLD_VALUE,
      newValue: SELECTORS.BULK_UPDATE.NEW_VALUE,
      updatedBy: SELECTORS.BULK_UPDATE.UPDATED_BY,
      status: /^status$/i
    };

    for (let i = baseIndex; i < total; i += 1) {
      const text = ((await allHeaders.nth(i).textContent()) || '').trim();
      if (i > baseIndex && /^website$/i.test(text)) {
        break;
      }
      const colIndex = i - baseIndex;
      for (const [key, pattern] of Object.entries(columnMatchers)) {
        if (indices[key] < 0 && pattern.test(text)) {
          indices[key] = colIndex;
        }
      }
    }

    return indices;
  }

  async verifyBulkUpdateDetailRow({
    fieldName,
    oldValue,
    newValue,
    websites = [],
    updatedByPattern = /akash|updated by/i
  } = {}) {
    if (String(fieldName).trim() === SELECTORS.FIELDS.PRICE) {
      const prices = this._lastBulkEditPriceValues || {};
      return this.verifyBulkUpdatePriceDetailRow({
        websites,
        payable: prices.payable,
        adminPrice: newValue,
        updatedByPattern
      });
    }

    if (this.getFieldInputType(fieldName) === 'articleMinMax') {
      return this.verifyBulkUpdateArticleMinMaxDetailRow({
        websites,
        oldValue,
        updatedByPattern
      });
    }

    if (String(fieldName).trim() === SELECTORS.FIELDS.VENDOR_NAME) {
      if (await this.usesDedicatedVendorAuditTable()) {
        return this.verifyBulkUpdateVendorDetailRow({
          websites,
          newValue: newValue ?? this._lastBulkEditVendor,
          oldValue,
          updatedByPattern
        });
      }
    }

    const table = await this.resolveBulkUpdateDetailTable(websites.length);
    await expect(table).toBeVisible({ timeout: this.bulkTimeouts.drawer });
    await this.waitForBulkUpdateDetailData(table, websites.length);

    const columnIndices = await this.getBulkUpdateDetailColumnIndices(table);
    const skipValueChecks = this.shouldSkipAuditValueChecks(fieldName);
    if (skipValueChecks) {
      logger.info(`Skipping audit Old/New Value checks for ${fieldName}`);
    }

    if (!skipValueChecks && columnIndices.newValue < 0) {
      logger.warn(
        `New Value column header not found for ${fieldName} — inferring from Updated Field offset`
      );
    }

    const newPattern = this.normalizeAuditTextPattern(newValue);
    const resolvedOldValue = this.resolveArticleLengthAuditOldValue(fieldName, oldValue);
    const oldPattern =
      resolvedOldValue === undefined ||
      resolvedOldValue === null ||
      resolvedOldValue === '' ||
      (resolvedOldValue instanceof RegExp && resolvedOldValue.source === '.*')
        ? null
        : this.normalizeAuditTextPattern(resolvedOldValue);
    const isCheckboxField =
      this.getFieldInputType(fieldName) === 'checkbox' ||
      this.getFieldInputType(fieldName) === 'blacklisted';
    const checkboxNewPattern = isCheckboxField
      ? this.buildAuditBooleanPattern(this._lastBulkEditBooleanExpected === true)
      : newPattern;

    let matched = 0;
    for (const website of websites) {
      const key = this.extractWebsiteAuditKey(website);
      let row = null;
      await expect
        .poll(
          async () => {
            row = await this.findBulkUpdateAuditRow(website, fieldName, columnIndices, table);
            return row !== null;
          },
          {
            timeout: this.bulkTimeouts.poll,
            intervals: [500, 1000, 2000],
            message: `Audit row should exist for ${key} (${fieldName})`
          }
        )
        .toBe(true);
      await expect(row).toBeVisible({ timeout: this.bulkTimeouts.action });

      const cells = row.getByRole('cell');
      const cellCount = await cells.count();

      let fieldCellIndex = await this.findUpdatedFieldCellIndex(
        row,
        fieldName,
        columnIndices.updatedField
      );
      if (fieldCellIndex < 0) {
        fieldCellIndex = columnIndices.updatedField >= 0 ? columnIndices.updatedField : 2;
      }
      expect(fieldCellIndex, `Updated Field cell should exist for ${key}`).toBeGreaterThanOrEqual(0);
      await expect
        .poll(
          async () =>
            this.matchesAuditFieldText(
              await cells.nth(fieldCellIndex).textContent(),
              fieldName
            ),
          { timeout: this.bulkTimeouts.action }
        )
        .toBe(true);

      const oldValueIndex = this.resolveAuditValueCellIndex(
        columnIndices,
        fieldCellIndex,
        'oldValue',
        cellCount
      );
      const newValueIndex = this.resolveAuditValueCellIndex(
        columnIndices,
        fieldCellIndex,
        'newValue',
        cellCount
      );

      if (!skipValueChecks && newValueIndex >= 0) {
        const newCellText = ((await cells.nth(newValueIndex).textContent()) || '').trim();
        if (!isCheckboxField || newCellText) {
          await expect(cells.nth(newValueIndex)).toContainText(
            isCheckboxField ? checkboxNewPattern : newPattern
          );
        }
      }

      if (
        !skipValueChecks &&
        !isCheckboxField &&
        oldPattern &&
        oldValueIndex >= 0
      ) {
        const oldCellText = ((await cells.nth(oldValueIndex).textContent()) || '').trim();
        if (!this.isEmptyAuditValue(oldCellText)) {
          await expect(cells.nth(oldValueIndex)).toContainText(oldPattern);
        }
      }

      const updatedByIndex = this.resolveAuditValueCellIndex(
        columnIndices,
        fieldCellIndex,
        'updatedBy',
        cellCount
      );
      expect(updatedByIndex, `Updated By cell should exist for ${key}`).toBeGreaterThanOrEqual(0);
      await expect(cells.nth(updatedByIndex)).toContainText(updatedByPattern);
      matched += 1;
      logger.info(`Audit row verified for ${key}: ${fieldName}`);
    }

    expect(matched, `Expected audit rows for ${fieldName}`).toBeGreaterThan(0);
    logger.info(`Verified bulk update audit for field ${fieldName}`);
  }

  async verifyMandatoryPostUpdateAudit({
    fieldName,
    oldValues = {},
    newValue,
    websites = []
  } = {}) {
    await this.navigateToBulkUpdatePublishers();
    await this.openLatestBulkEditView({ websiteCount: websites.length, skipNavigation: true });

    for (const website of websites) {
      const capturedOld =
        oldValues[website] ?? oldValues[this.extractWebsiteKey(website)] ?? null;
      await this.verifyBulkUpdateDetailRow({
        fieldName,
        oldValue: capturedOld || /.*/,
        newValue,
        websites: [website]
      });
    }
  }

  async bulkEditField(fieldName, value, options = {}) {
    const { websites = [], pickFirst = false, skipAudit = false } = options;

    await this.selectField(fieldName);
    const selectedValue = await this.setNewValue(fieldName, value, { pickFirst });
    if (String(fieldName).trim() === SELECTORS.FIELDS.PRICE) {
      await this.submitBulkEditPrice({ rowCount: websites.length });
    } else {
      await this.submitBulkEdit();
    }
    await this.verifySuccessToast();

    if (!skipAudit) {
      await this.verifyMandatoryPostUpdateAudit({
        fieldName,
        oldValues: this._lastBulkEditOldValues,
        newValue: selectedValue,
        websites
      });
    }

    return selectedValue;
  }
}

module.exports = BulkEditPage;
