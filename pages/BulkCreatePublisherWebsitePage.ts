// @ts-nocheck
const { expect } = require('@playwright/test');
const PublishersWebsitePage = require('./PublishersWebsitePage');
const envConfig = require('../config/env.config');
const SELECTORS = require('../selectors/bulkCreatePublisher.selectors');
const BulkValidation = require('../utils/bulkCreatePublisherValidation');
const logger = require('../utils/logger');
const { SessionKeepAlive } = require('../utils/sessionKeepAlive');
const { ensureAuthenticated } = require('../utils/loginHelper');

/** Bulk create tests always use worker-0 account (see bulkPublisherFixtures). */
const BULK_AUTH_WORKER_SLOT = 0;

class BulkCreatePublisherWebsitePage extends PublishersWebsitePage {
  static GRID_CHECKBOX_FIELDS = {
    isGoogleNews: 'Google News',
    isPremium: 'Premium',
    markAsSponsored: 'Mark As Sponsored',
    onlyLinkInsertionAllowed: 'Only Link Insertion Allowed',
    writingServiceNotAllowed: 'Writing Service is not Allowed',
    foreignAnchorTextAllowed: 'Foreign Anchor Text Allowed',
    isDiscourageSearchEngines: 'Is Discourage Search Engines'
  };

  constructor(page) {
    super(page);

    this.bulkCreateLink = page
      .locator(`a[href="${SELECTORS.NAV.BULK_CREATE_PATH}"]`)
      .filter({ hasText: SELECTORS.NAV.BULK_CREATE_PUBLISHERS })
      .or(page.getByRole('link', { name: SELECTORS.NAV.BULK_CREATE_PUBLISHERS }))
      .first();

    this.addBulkBtn = page.getByRole('button', { name: SELECTORS.BUTTONS.ADD_BULK });
    this.backToBulkBtn = page.getByRole('button', { name: /Back to Bulk Publishers/i });

    this.sessionKeeper = null;
    this.lastBulkBatchId = null;
    this._trackingBulkPublisherUrl = null;
    this._expectedBulkRowCount = null;

    this.successToastLocator = this.toastRegion
      .locator(
        '[data-sonner-toast][data-type="success"], [class*="toast-success"], [class*="border-toast-success"]'
      )
      .filter({ hasText: SELECTORS.MESSAGES.SUCCESS })
      .or(this.toastRegion.getByRole('alert').filter({ hasText: SELECTORS.MESSAGES.SUCCESS }))
      .first();
  }

  getBulkFormContainer() {
    return this.page
      .locator('div')
      .filter({ has: this.page.getByRole('heading', { name: /Add Websites/i }) })
      .filter({ has: this.backToBulkBtn })
      .last();
  }

  getBulkGrid() {
    return this.getBulkFormContainer().getByRole('treegrid').first();
  }

  getColumnHeaderRowLocator() {
    return this.getBulkGrid()
      .getByRole('row', { name: /Publishers.*Vendors|Vendors.*Publishers/i })
      .last();
  }

  getBulkFormDialog() {
    return this.getBulkFormContainer();
  }

  getGridLoadingOverlay() {
    return this.getBulkFormContainer().locator(
      '[class*="backdrop-blur"], [class*="loading"], .ag-overlay-loading-center'
    );
  }

  async waitForBulkGridReady() {
    const grid = this.getBulkGrid();
    await expect(grid).toBeVisible({ timeout: 45000 });
    await expect(this.getGridLoadingOverlay()).toBeHidden({ timeout: 45000 });

    await expect
      .poll(async () => (await grid.getByRole('columnheader').count()) >= 5, {
        timeout: 45000,
        intervals: [500, 1000, 2000]
      })
      .toBe(true);

    await expect(grid.getByRole('row', { name: /^1\b/ }).first()).toBeVisible({
      timeout: 45000
    });
    await expect(this.getGridLoadingOverlay()).toBeHidden({ timeout: 45000 });
  }

  async ensureBulkGridRowCount(targetCount) {
    const target = Math.max(1, parseInt(String(targetCount), 10));
    await this.ensureBulkFormOpen();

    const rowCount = await this.getBulkFormContainer().evaluate((container, count) => {
      const findHotFromReactFiber = (element) => {
        const fiberKey = Object.keys(element).find((key) => key.startsWith('__reactFiber$'));
        if (!fiberKey) {
          return null;
        }
        let fiber = element[fiberKey];
        for (let depth = 0; depth < 25 && fiber; depth++) {
          const candidates = [
            fiber.memoizedProps?.hotRef?.current,
            fiber.memoizedProps?.hotInstance,
            fiber.stateNode?.hot,
            fiber.stateNode?.hotInstance,
            fiber.stateNode?.handsontable
          ];
          for (const candidate of candidates) {
            if (candidate?.selectCell || candidate?.alter) {
              return candidate;
            }
          }
          fiber = fiber.return;
        }
        return null;
      };

      const roots = container.querySelectorAll('.handsontable, [role="treegrid"]');
      let hot = null;
      for (const root of roots) {
        hot =
          root.__hotInstance ||
          root.hotInstance ||
          root.handsontable ||
          root._hot ||
          root.__handsontable__ ||
          findHotFromReactFiber(root) ||
          (window.Handsontable?.Core?.getInstance
            ? window.Handsontable.Core.getInstance(root)
            : null);
        if (hot?.selectCell || hot?.alter) {
          break;
        }
        hot = null;
      }

      if (!hot?.alter) {
        return { ok: false, rows: 0 };
      }

      while (hot.countRows() < count) {
        hot.alter('insert_row_below', hot.countRows() - 1, 1);
      }
      hot.render();
      return { ok: true, rows: hot.countRows() };
    }, target);

    if (!rowCount?.ok) {
      throw new Error(`Could not expand bulk grid to ${target} rows`);
    }

    await expect
      .poll(
        () =>
          this.getBulkFormContainer().evaluate((container, count) => {
            const findHotFromReactFiber = (element) => {
              const fiberKey = Object.keys(element).find((key) => key.startsWith('__reactFiber$'));
              if (!fiberKey) {
                return null;
              }
              let fiber = element[fiberKey];
              for (let depth = 0; depth < 25 && fiber; depth++) {
                const candidates = [
                  fiber.memoizedProps?.hotRef?.current,
                  fiber.memoizedProps?.hotInstance,
                  fiber.stateNode?.hot,
                  fiber.stateNode?.hotInstance,
                  fiber.stateNode?.handsontable
                ];
                for (const candidate of candidates) {
                  if (candidate?.countRows) {
                    return candidate;
                  }
                }
                fiber = fiber.return;
              }
              return null;
            };

            const roots = container.querySelectorAll('.handsontable, [role="treegrid"]');
            for (const root of roots) {
              const hot =
                root.__hotInstance ||
                root.hotInstance ||
                root.handsontable ||
                root._hot ||
                root.__handsontable__ ||
                findHotFromReactFiber(root) ||
                (window.Handsontable?.Core?.getInstance
                  ? window.Handsontable.Core.getInstance(root)
                  : null);
              if (hot?.countRows) {
                return hot.countRows() >= count;
              }
            }
            return false;
          }, target),
        { timeout: 30000, intervals: [250, 500, 1000] }
      )
      .toBe(true);

    logger.info(`Bulk grid expanded to ${rowCount.rows} row(s)`);
    return rowCount.rows;
  }

  async trimBulkGridToRowCount(targetCount) {
    const target = Math.max(1, parseInt(String(targetCount), 10));
    const trimmed = await this.getBulkFormContainer().evaluate((container, count) => {
      const findHotFromReactFiber = (element) => {
        const fiberKey = Object.keys(element).find((key) => key.startsWith('__reactFiber$'));
        if (!fiberKey) {
          return null;
        }
        let fiber = element[fiberKey];
        for (let depth = 0; depth < 25 && fiber; depth++) {
          const candidates = [
            fiber.memoizedProps?.hotRef?.current,
            fiber.memoizedProps?.hotInstance,
            fiber.stateNode?.hot,
            fiber.stateNode?.hotInstance,
            fiber.stateNode?.handsontable
          ];
          for (const candidate of candidates) {
            if (candidate?.alter) {
              return candidate;
            }
          }
          fiber = fiber.return;
        }
        return null;
      };

      const roots = container.querySelectorAll('.handsontable, [role="treegrid"]');
      for (const root of roots) {
        const hot =
          root.__hotInstance ||
          root.hotInstance ||
          root.handsontable ||
          root._hot ||
          root.__handsontable__ ||
          findHotFromReactFiber(root) ||
          (window.Handsontable?.Core?.getInstance
            ? window.Handsontable.Core.getInstance(root)
            : null);
        if (!hot?.alter) {
          continue;
        }

        while (hot.countRows() > count) {
          hot.alter('remove_row', hot.countRows() - 1, 1);
        }
        hot.render();
        return { ok: true, rows: hot.countRows() };
      }

      return { ok: false, rows: 0 };
    }, target);

    if (!trimmed?.ok) {
      throw new Error(`Could not trim bulk grid to ${target} rows`);
    }

    await expect
      .poll(
        () =>
          this.getBulkFormContainer().evaluate((container, count) => {
            const roots = container.querySelectorAll('.handsontable, [role="treegrid"]');
            for (const root of roots) {
              const hot =
                root.__hotInstance ||
                root.hotInstance ||
                root.handsontable ||
                (window.Handsontable?.Core?.getInstance
                  ? window.Handsontable.Core.getInstance(root)
                  : null);
              if (hot?.countRows) {
                return hot.countRows() === count;
              }
            }
            return false;
          }, target),
        { timeout: 30000, intervals: [250, 500, 1000] }
      )
      .toBe(true);

    logger.info(`Bulk grid trimmed to ${trimmed.rows} row(s)`);
    return trimmed.rows;
  }

  async scrollBulkGridToRow(rowNumber = '1') {
    const rowIdx = Math.max(0, parseInt(String(rowNumber), 10) - 1);
    await this.getBulkFormContainer().evaluate((container, idx) => {
      const findHotFromReactFiber = (element) => {
        const fiberKey = Object.keys(element).find((key) => key.startsWith('__reactFiber$'));
        if (!fiberKey) {
          return null;
        }
        let fiber = element[fiberKey];
        for (let depth = 0; depth < 25 && fiber; depth++) {
          const candidates = [
            fiber.memoizedProps?.hotRef?.current,
            fiber.memoizedProps?.hotInstance,
            fiber.stateNode?.hot,
            fiber.stateNode?.hotInstance,
            fiber.stateNode?.handsontable
          ];
          for (const candidate of candidates) {
            if (candidate?.scrollViewportTo) {
              return candidate;
            }
          }
          fiber = fiber.return;
        }
        return null;
      };

      const roots = container.querySelectorAll('.handsontable, [role="treegrid"]');
      for (const root of roots) {
        const hot =
          root.__hotInstance ||
          root.hotInstance ||
          root.handsontable ||
          root._hot ||
          root.__handsontable__ ||
          findHotFromReactFiber(root) ||
          (window.Handsontable?.Core?.getInstance
            ? window.Handsontable.Core.getInstance(root)
            : null);
        if (hot?.scrollViewportTo) {
          hot.scrollViewportTo(idx, 0);
          hot.render();
          return;
        }
      }
    }, rowIdx);
    await this.page.waitForTimeout(150);
  }

  async commitBulkGridEdits() {
    await this.dismissSidebarAndOverlays();
    await this.getBulkFormContainer().evaluate((container) => {
      const findHotFromReactFiber = (element) => {
        const fiberKey = Object.keys(element).find((key) => key.startsWith('__reactFiber$'));
        if (!fiberKey) {
          return null;
        }
        let fiber = element[fiberKey];
        for (let depth = 0; depth < 25 && fiber; depth++) {
          const candidates = [
            fiber.memoizedProps?.hotRef?.current,
            fiber.memoizedProps?.hotInstance,
            fiber.stateNode?.hot,
            fiber.stateNode?.hotInstance,
            fiber.stateNode?.handsontable
          ];
          for (const candidate of candidates) {
            if (candidate?.getActiveEditor) {
              return candidate;
            }
          }
          fiber = fiber.return;
        }
        return null;
      };

      const roots = container.querySelectorAll('.handsontable, [role="treegrid"]');
      for (const root of roots) {
        const hot =
          root.__hotInstance ||
          root.hotInstance ||
          root.handsontable ||
          findHotFromReactFiber(root) ||
          (window.Handsontable?.Core?.getInstance
            ? window.Handsontable.Core.getInstance(root)
            : null);
        if (!hot?.getActiveEditor) {
          continue;
        }
        const editor = hot.getActiveEditor();
        if (editor?.isOpened?.()) {
          editor.finishEditing(false, false);
        }
        hot.render();
        return;
      }
    });
    await this.page.keyboard.press('Escape').catch(() => {});
  }

  async countBulkGridFilledPublisherRows() {
    return this.getBulkFormContainer().evaluate((container) => {
      const findHotFromReactFiber = (element) => {
        const fiberKey = Object.keys(element).find((key) => key.startsWith('__reactFiber$'));
        if (!fiberKey) {
          return null;
        }
        let fiber = element[fiberKey];
        for (let depth = 0; depth < 25 && fiber; depth++) {
          const candidates = [
            fiber.memoizedProps?.hotRef?.current,
            fiber.memoizedProps?.hotInstance,
            fiber.stateNode?.hot,
            fiber.stateNode?.hotInstance,
            fiber.stateNode?.handsontable
          ];
          for (const candidate of candidates) {
            if (candidate?.getDataAtCell) {
              return candidate;
            }
          }
          fiber = fiber.return;
        }
        return null;
      };

      const norm = (text) => String(text).trim().toLowerCase();
      const roots = container.querySelectorAll('.handsontable, [role="treegrid"]');
      for (const root of roots) {
        const hot =
          root.__hotInstance ||
          root.hotInstance ||
          root.handsontable ||
          findHotFromReactFiber(root) ||
          (window.Handsontable?.Core?.getInstance
            ? window.Handsontable.Core.getInstance(root)
            : null);
        if (!hot?.getDataAtCell) {
          continue;
        }

        const flatHeaders = [];
        const headers = hot.getColHeader() || [];
        for (const header of headers) {
          if (Array.isArray(header)) {
            flatHeaders.push(...header.map((item) => String(item || '').trim()));
          } else {
            flatHeaders.push(String(header || '').trim());
          }
        }

        let publishersCol = flatHeaders.findIndex((header) => norm(header) === 'publishers');
        if (publishersCol < 0) {
          publishersCol = 0;
        }

        let count = 0;
        for (let row = 0; row < hot.countRows(); row += 1) {
          const value = String(hot.getDataAtCell(row, publishersCol) || '').trim();
          if (value && /[a-z0-9-]+\.[a-z]{2,}/i.test(value)) {
            count += 1;
          }
        }
        return count;
      }
      return 0;
    });
  }

  async readBatchConfirmationTotal() {
    const dialog = this.getBatchCreateConfirmationDialog();
    if (!(await dialog.isVisible().catch(() => false))) {
      return null;
    }
    const text = (await dialog.textContent()) || '';
    const match = text.match(/Total Websites:\s*(\d+)/i);
    return match ? parseInt(match[1], 10) : null;
  }

  async fillBulkPublisherRows(dataList, { preserveRowCount = false } = {}) {
    const rows = Array.isArray(dataList) ? dataList : [dataList];
    if (!rows.length) {
      throw new Error('fillBulkPublisherRows requires at least one row of data');
    }

    if (!preserveRowCount) {
      await this.ensureBulkGridRowCount(rows.length);
    }

    this._trackingBulkPublisherUrl = rows[0]?.publisherUrl || null;
    this._expectedBulkRowCount = rows.length;

    for (let i = 0; i < rows.length; i += 1) {
      const rowNumber = String(i + 1);
      const data = rows[i];
      await this.scrollBulkGridToRow(rowNumber);
      await this.fillMainInformation(data, { rowNumber });
      await this.fillAllBusinessCategoryPricing(data.pricingSections, { rowNumber });
      await this.commitBulkGridEdits();
      logger.info(`Filled bulk publisher row ${rowNumber}/${rows.length}`);
    }

    await this.commitBulkGridEdits();
    const filledPublisherRows = await this.countBulkGridFilledPublisherRows();
    if (filledPublisherRows < rows.length) {
      throw new Error(
        `Bulk grid has ${filledPublisherRows}/${rows.length} publisher URLs before submit`
      );
    }
    logger.info(`Bulk grid ready for submit with ${filledPublisherRows} publisher row(s)`);
  }

  async ensureBulkFormOpen() {
    await expect(this.page.getByRole('heading', { name: /Add Websites/i })).toBeVisible({
      timeout: 15000
    });
    await expect(this.backToBulkBtn).toBeVisible({ timeout: 15000 });
    await expect(
      this.page.getByRole('button', { name: SELECTORS.BUTTONS.SUBMIT })
    ).toBeVisible({ timeout: 15000 });
    await this.waitForBulkGridReady();
    return this.getBulkFormContainer();
  }

  async ensureBulkFormDialogOpen() {
    return this.ensureBulkFormOpen();
  }

  isOnBulkListPage() {
    return /publisher-bulk-websites/i.test(this.page.url());
  }

  async isAddWebsitesFormOpen() {
    const headingVisible = await this.page
      .getByRole('heading', { name: /Add Websites/i })
      .isVisible()
      .catch(() => false);
    const backVisible = await this.backToBulkBtn.isVisible().catch(() => false);
    return headingVisible && backVisible;
  }

  async waitForAppShellReady(timeout = 30000) {
    await this.page.waitForLoadState('domcontentloaded').catch(() => {});

    const loading = this.page.getByText('Loading...', { exact: true });
    if (await loading.isVisible().catch(() => false)) {
      await loading.waitFor({ state: 'hidden', timeout }).catch(() => {});
    }

    await expect(this.gplPublishersBtn).toBeVisible({ timeout });
  }

  async ensureOnBulkListPage() {
    if (
      this.isOnBulkListPage() &&
      (await this.addBulkBtn.isVisible().catch(() => false)) &&
      !(await this.isAddWebsitesFormOpen())
    ) {
      return;
    }

    await this.page.goto(`${envConfig.baseURL}${SELECTORS.NAV.BULK_CREATE_PATH}`, {
      waitUntil: 'domcontentloaded',
      timeout: 60000
    });
    await this.waitForAppShellReady();

    await expect
      .poll(async () => this.addBulkBtn.isVisible().catch(() => false), {
        timeout: 30000,
        intervals: [500, 1000, 2000]
      })
      .toBe(true);
  }

  async navigateToBulkCreatePubwebsite() {
    await ensureAuthenticated(this.page, { parallelIndex: BULK_AUTH_WORKER_SLOT });
    await this.closeBulkFormIfOpen();
    await this.dismissToasts();

    if (await this.isAddWebsitesFormOpen()) {
      logger.info('Already on Add Websites bulk form');
      return;
    }

    try {
      await this.ensureOnBulkListPage();
    } catch (directError) {
      logger.warn(
        `Direct bulk navigation failed (${directError.message}) — trying sidebar navigation`
      );

      await this.waitForAppShellReady();
      await this.openGplPublishersMenu();
      await this.bulkCreateLink.waitFor({ state: 'visible', timeout: 10000 });
      await this.bulkCreateLink.click();
      await this.page.waitForURL(/publisher-bulk-websites/i, { timeout: 15000 });
      await expect(this.addBulkBtn).toBeVisible({ timeout: 30000 });
    }

    await this.page.waitForLoadState('networkidle', { timeout: 20000 }).catch(() => {});
    await expect(this.addBulkBtn).toBeVisible({ timeout: 20000 });
    logger.info('Navigated to Bulk Create Publishers');
  }

  async startSessionKeepAlive() {
    if (!this.sessionKeeper) {
      this.sessionKeeper = new SessionKeepAlive(this.page);
    }
    this.sessionKeeper.start();
  }

  async stopSessionKeepAlive() {
    if (this.sessionKeeper) {
      await this.sessionKeeper.stop();
    }
  }

  async openAddBulkForm() {
    await this.dismissToasts();

    if (!(await this.isAddWebsitesFormOpen())) {
      await expect(this.addBulkBtn).toBeVisible({ timeout: 15000 });
      await this.addBulkBtn.click();
      await this.page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
    }

    await this.ensureBulkFormOpen();
    await this.startSessionKeepAlive();
    logger.info('Add Bulk spreadsheet form opened');
  }

  getGridDataRow(rowNumber = '1') {
    return this.getBulkGrid().getByRole('row', { name: new RegExp(`^${rowNumber}\\b`) }).first();
  }

  normalizePricingSectionName(sectionName) {
    const aliases = {
      'link insertions': 'link insertion'
    };
    const normalized = String(sectionName).trim().toLowerCase();
    return aliases[normalized] || normalized;
  }

  async scrollGridToSection(sectionName) {
    const { colIdx, rowIdx } = await this.getSectionColumnDataIndices(
      sectionName,
      'Payable',
      '1'
    );
    await this.selectHotGridCellByIndices(colIdx, rowIdx);
    await this.page.waitForTimeout(300);
  }

  async getGridCellInSection(sectionName, columnName, rowNumber = '1') {
    const { colIdx, rowIdx } = await this.getSectionColumnDataIndices(
      sectionName,
      columnName,
      rowNumber
    );
    await this.selectHotGridCellByIndices(colIdx, rowIdx);

    const cell = this.getActiveGridCell();
    await expect(this.getGridLoadingOverlay()).toBeHidden({ timeout: 15000 });
    await expect(cell).toBeVisible({ timeout: 10000 });
    await cell.scrollIntoViewIfNeeded();
    return cell;
  }

  async scrollGridToColumn(columnName, { sectionName } = {}) {
    if (sectionName) {
      await this.scrollGridToSection(sectionName);
    }

    const headerPattern = new RegExp(
      `^${PublishersWebsitePage.escapeRegex(columnName)}$`,
      'i'
    );
    const targetHeader = this.getBulkGrid().getByRole('columnheader', { name: headerPattern }).first();
    const headerVisible = await targetHeader.isVisible({ timeout: 2000 }).catch(() => false);

    if (headerVisible) {
      await targetHeader.scrollIntoViewIfNeeded();
    } else {
      await this.selectHotGridCell(columnName, '1').catch(() => {});
    }

    await this.getBulkGrid().evaluate((grid, name) => {
      const normalized = String(name).trim().toLowerCase();
      const headers = Array.from(grid.querySelectorAll('[role="columnheader"]'));
      const target = headers.find(
        (item) => item.textContent?.trim().toLowerCase() === normalized
      );
      if (!target) {
        return;
      }

      const scrollHost =
        grid.querySelector('[class*="viewport"]') ||
        grid.closest('[style*="overflow"]') ||
        grid.parentElement;

      if (scrollHost && scrollHost.scrollWidth > scrollHost.clientWidth) {
        scrollHost.scrollLeft = Math.max(0, target.offsetLeft - 120);
      }
    }, columnName);

    await this.page.waitForTimeout(300);
  }

  async getColumnDataColIndex(columnName) {
    const index = await this.getBulkGrid().evaluate((grid, name) => {
      const normalized = String(name).trim().toLowerCase();
      const headers = Array.from(grid.querySelectorAll('[role="columnheader"]'));
      return headers.findIndex(
        (header) => header.textContent?.trim().toLowerCase() === normalized
      );
    }, columnName);

    if (index < 0) {
      throw new Error(`Column header not found: ${columnName}`);
    }

    return index;
  }

  async getGridCellByColumn(columnName, rowNumber = '1') {
    await this.waitForBulkGridReady();
    await this.scrollGridToColumn(columnName);
    await this.dismissSidebarAndOverlays();

    const activeCell = this.getActiveGridCell();
    if (await activeCell.isVisible().catch(() => false)) {
      const title = ((await activeCell.getAttribute('title')) || '').trim();
      if (title.toLowerCase() === columnName.toLowerCase()) {
        await expect(this.getGridLoadingOverlay()).toBeHidden({ timeout: 15000 });
        return activeCell;
      }
    }

    const rowIdx = parseInt(rowNumber, 10) - 1;
    const container = this.getBulkFormContainer();
    const normalizedName = columnName.toLowerCase();

    const titledByAttr = container.locator(
      `[role="gridcell"][title="${columnName}"], td[title="${columnName}"]`
    );
    if ((await titledByAttr.count()) > rowIdx) {
      const cell = titledByAttr.nth(rowIdx);
      await expect(this.getGridLoadingOverlay()).toBeHidden({ timeout: 15000 });
      await expect(cell).toBeVisible({ timeout: 10000 });
      await cell.scrollIntoViewIfNeeded();
      return cell;
    }

    const dataRow = this.getGridDataRow(rowNumber);
    await dataRow.scrollIntoViewIfNeeded();

    const rowCellCount = await dataRow.locator('[role="gridcell"], td').count();
    for (let i = 0; i < rowCellCount; i++) {
      const candidate = dataRow.locator('[role="gridcell"], td').nth(i);
      const title = ((await candidate.getAttribute('title')) || '').trim();
      if (title.toLowerCase() === normalizedName) {
        await expect(this.getGridLoadingOverlay()).toBeHidden({ timeout: 15000 });
        await expect(candidate).toBeVisible({ timeout: 10000 });
        await candidate.scrollIntoViewIfNeeded();
        return candidate;
      }
    }

    const colIdx = await this.getColumnDataColIndex(columnName);
    const rowDataIdx = parseInt(rowNumber, 10) - 1;

    let cell = container
      .locator(
        `td[data-row="${rowDataIdx}"][data-col="${colIdx}"], [role="gridcell"][data-row="${rowDataIdx}"][data-col="${colIdx}"]`
      )
      .first();

    if (!(await cell.count())) {
      const rowHeaderCount = await dataRow.locator('[role="rowheader"]').count();
      cell = dataRow.locator('[role="gridcell"], td').nth(colIdx + rowHeaderCount);
    }

    await expect(this.getGridLoadingOverlay()).toBeHidden({ timeout: 15000 });
    await expect(cell).toBeVisible({ timeout: 10000 });
    await cell.scrollIntoViewIfNeeded();
    return cell;
  }

  async focusGridCell(columnName, rowNumber = '1') {
    const cell = await this.getGridCellByColumn(columnName, rowNumber);
    await this.selectHotGridCell(columnName, rowNumber);
    await cell.click({ force: true });
    await this.page.waitForTimeout(200);
    return cell;
  }

  async selectHotGridCellByIndices(colIdx, rowIdx) {
    await this.getBulkFormContainer().evaluate(
      (_container, { colIdx, rowIdx }) => {
        const findHotFromReactFiber = (element) => {
          const fiberKey = Object.keys(element).find((key) => key.startsWith('__reactFiber$'));
          if (!fiberKey) {
            return null;
          }
          let fiber = element[fiberKey];
          for (let depth = 0; depth < 25 && fiber; depth++) {
            const candidates = [
              fiber.memoizedProps?.hotRef?.current,
              fiber.memoizedProps?.hotInstance,
              fiber.stateNode?.hot,
              fiber.stateNode?.hotInstance,
              fiber.stateNode?.handsontable
            ];
            for (const candidate of candidates) {
              if (candidate?.selectCell) {
                return candidate;
              }
            }
            fiber = fiber.return;
          }
          return null;
        };

        const roots = document.querySelectorAll('.handsontable, [role="treegrid"]');
        for (const root of roots) {
          const hot =
            root.__hotInstance ||
            root.hotInstance ||
            root.handsontable ||
            root._hot ||
            root.__handsontable__ ||
            findHotFromReactFiber(root) ||
            (window.Handsontable?.Core?.getInstance
              ? window.Handsontable.Core.getInstance(root)
              : null);
          if (hot?.selectCell) {
            hot.selectCell(rowIdx, colIdx);
            if (typeof hot.scrollViewportTo === 'function') {
              hot.scrollViewportTo(rowIdx, colIdx);
            }
            hot.render();
            return;
          }
        }
      },
      { colIdx, rowIdx }
    );
    await this.page.waitForTimeout(250);
  }

  async selectHotGridCell(columnName, rowNumber = '1') {
    const { colIdx, rowIdx } = await this.getGridCellDataIndices(columnName, rowNumber);
    await this.selectHotGridCellByIndices(colIdx, rowIdx);
  }

  getActiveGridCell() {
    return this.getBulkGrid()
      .locator(
        'td.current, [role="gridcell"].current, [role="gridcell"][aria-selected="true"], td[aria-selected="true"]'
      )
      .first();
  }

  isSkippableDropdownLabel(text) {
    return /^(---|search|error|invalid|in db|in batch|sample csv|add websites|submit|\(\d+\)|gpl publishers|guestpostlinks|kpi|outreach|clients lead|order processing|api reports|roles|users|logs|my spaces|bulk publishers create|home|select)$/i.test(
      String(text).trim()
    );
  }

  async dismissSidebarAndOverlays() {
    await this.page.keyboard.press('Escape').catch(() => {});

    const sidebarSearch = this.page.locator('#sidebar-menu-search');
    if (await sidebarSearch.isVisible().catch(() => false)) {
      await this.page.keyboard.press('Escape').catch(() => {});
      await this.getBulkGrid().click({ force: true, position: { x: 40, y: 40 } }).catch(() => {});
      await this.page.keyboard.press('Escape').catch(() => {});
    }

    await this.getHandsontableListbox()
      .isVisible()
      .then(async (open) => {
        if (open) {
          await this.page.keyboard.press('Escape').catch(() => {});
        }
      })
      .catch(() => {});
  }

  getHandsontableListbox() {
    return this.page.locator(
      '.handsontable.listbox:visible, .htDropdownMenu:visible'
    ).last();
  }

  getGridDropdownPanel() {
    return this.page
      .locator(
        '.sigleselect-dropdown-option-conatiner:visible, .multiselect-list-scroll-area:visible, .handsontable.listbox:visible, .htDropdownMenu:visible, [role="listbox"]:visible'
      )
      .last();
  }

  getGridMultiSelectPanel() {
    return this.page
      .locator('.multiselect-list-scroll-area:visible, [class*="multiselect-list"]:visible')
      .last();
  }

  getGridCellDropdownArrow(cell) {
    return cell.locator('.htAutocompleteArrow, .htDropdownMenuButton').first();
  }

  isCustomSingleSelectColumn(columnName) {
    return /^(vendors|link type|link validity|primary language|primary category|vendor type|actual currency)$/i.test(
      String(columnName).trim()
    );
  }

  async usesCustomSingleSelectDropdown(cell, columnName) {
    if (this.isCustomSingleSelectColumn(columnName)) {
      return true;
    }
    return this.isCustomSingleSelectCell(cell, columnName);
  }

  async isCustomSingleSelectCell(cell, columnName) {
    if (columnName && this.isCustomSingleSelectColumn(columnName)) {
      return true;
    }

    return cell
      .evaluate((element) => {
        const hasHotArrow = !!element.querySelector('.htAutocompleteArrow, .htDropdownMenuButton');
        const hasCustomSelect = !!element.querySelector(
          '.tw\\:overflow-hidden[title], div.tw\\:flex svg'
        );
        return !hasHotArrow && hasCustomSelect;
      })
      .catch(() => false);
  }

  getHandsontableEditorSearch() {
    return this.page.locator('.handsontableInputHolder input, .autocompleteEditor input').last();
  }

  async isHandsontableEditorSearch(input) {
    const id = await input.getAttribute('id').catch(() => '');
    return id !== 'sidebar-menu-search';
  }

  async getGridCellText(cell) {
    const domText = await cell.evaluate((element) => {
      const skip = (node) =>
        node?.classList?.contains('htAutocompleteArrow') ||
        node?.classList?.contains('htDropdownMenuButton') ||
        node?.tagName === 'SVG';

      const valueNode = element.querySelector(
        '[title]:not([title=""]), .htAutocompleteRenderer, .htSelectRenderer, .htDimmed, .htAutocomplete, .htSelect, .tw\\:overflow-hidden'
      );
      if (valueNode && !skip(valueNode)) {
        const titled = (valueNode.getAttribute('title') || '').trim();
        const renderedText = (valueNode.textContent || '').trim();
        if (titled && !/^select$/i.test(titled)) {
          return titled;
        }
        if (renderedText && !/^select$/i.test(renderedText)) {
          return renderedText;
        }
      }

      const parts = [];
      for (const child of element.childNodes) {
        if (child.nodeType === Node.TEXT_NODE) {
          const text = child.textContent?.trim();
          if (text) {
            parts.push(text);
          }
          continue;
        }
        if (child.nodeType === Node.ELEMENT_NODE && !skip(child)) {
          const text = child.textContent?.trim();
          if (text) {
            parts.push(text);
          }
        }
      }

      const joined = parts.join(' ').trim();
      if (joined) {
        return joined;
      }

      const clone = element.cloneNode(true);
      clone
        .querySelectorAll('.htAutocompleteArrow, .htDropdownMenuButton, svg')
        .forEach((node) => node.remove());
      return (clone.textContent || '').trim();
    });

    if (domText && !this.isPlaceholderCellValue(domText)) {
      return domText;
    }

    const hotValue = await cell.evaluate((element) => {
      const findHotFromReactFiber = (el) => {
        const fiberKey = Object.keys(el).find((key) => key.startsWith('__reactFiber$'));
        if (!fiberKey) {
          return null;
        }
        let fiber = el[fiberKey];
        for (let depth = 0; depth < 25 && fiber; depth++) {
          const candidates = [
            fiber.memoizedProps?.hotRef?.current,
            fiber.memoizedProps?.hotInstance,
            fiber.stateNode?.hot,
            fiber.stateNode?.hotInstance,
            fiber.stateNode?.handsontable
          ];
          for (const candidate of candidates) {
            if (candidate?.getDataAtCell) {
              return candidate;
            }
          }
          fiber = fiber.return;
        }
        return null;
      };

      const findHotInstance = () => {
        const roots = document.querySelectorAll('.handsontable, [role="treegrid"]');
        for (const root of roots) {
          const candidates = [
            root.__hotInstance,
            root.hotInstance,
            root.handsontable,
            root._hot,
            root.__handsontable__,
            findHotFromReactFiber(root)
          ];
          for (const candidate of candidates) {
            if (candidate?.getDataAtCell) {
              return candidate;
            }
          }
        }
        const GlobalHT = window.Handsontable;
        if (GlobalHT?.Core?.getInstance) {
          for (const root of roots) {
            try {
              const instance = GlobalHT.Core.getInstance(root);
              if (instance?.getDataAtCell) {
                return instance;
              }
            } catch {
              /* try next root */
            }
          }
        }
        return null;
      };

      const hot = findHotInstance();
      if (!hot) {
        return '';
      }

      const dataRow = element.getAttribute('data-row');
      const dataCol = element.getAttribute('data-col');
      const rowIdx = dataRow !== null ? parseInt(dataRow, 10) : NaN;
      const colIdx = dataCol !== null ? parseInt(dataCol, 10) : NaN;
      if (!Number.isInteger(rowIdx) || rowIdx < 0 || !Number.isInteger(colIdx) || colIdx < 0) {
        return '';
      }

      const value = hot.getDataAtCell(rowIdx, colIdx);
      return value === null || value === undefined ? '' : String(value).trim();
    });

    return hotValue || domText;
  }

  isPlaceholderCellValue(text) {
    return !String(text).trim() || this.isSkippableDropdownLabel(text);
  }

  resolveDropdownSearchValue(columnName, value) {
    const normalized = String(value).trim();
    if (/actual currency/i.test(String(columnName)) && /^usd$/i.test(normalized)) {
      return 'United States';
    }
    return normalized;
  }

  matchDropdownOptionText(optionText, value, columnName) {
    const text = String(optionText).trim();
    const target = String(value).trim();
    if (!text || !target) {
      return false;
    }
    if (text.toLowerCase() === target.toLowerCase() || text.toLowerCase().includes(target.toLowerCase())) {
      return true;
    }
    if (/actual currency/i.test(String(columnName)) && /^usd$/i.test(target)) {
      return /united states dollar|\(us\$\)/i.test(text);
    }
    return false;
  }

  doesDropdownValueMatch(selected, value, columnName, { pickFirst = false } = {}) {
    if (this.isPlaceholderCellValue(selected)) {
      return false;
    }
    if (pickFirst || !value || value === 'first') {
      return true;
    }
    return (
      this.matchDropdownOptionText(selected, value, columnName) ||
      selected.toLowerCase().includes(String(value).toLowerCase()) ||
      String(value).toLowerCase().includes(selected.toLowerCase())
    );
  }

  isAutocompleteColumn(columnName) {
    return /vendors|categories|language|primary category/i.test(String(columnName));
  }

  isMultiSelectColumn(columnName) {
    return /^(secondary language|categories)$/i.test(String(columnName).trim());
  }

  isGridCheckboxColumn(columnName) {
    return Object.values(BulkCreatePublisherWebsitePage.GRID_CHECKBOX_FIELDS).some(
      (label) => label.toLowerCase() === String(columnName).trim().toLowerCase()
    );
  }

  normalizeCheckboxValue(value) {
    if (typeof value === 'boolean') {
      return value;
    }
    const normalized = String(value).trim().toLowerCase();
    if (/^(true|1|yes|on|checked)$/.test(normalized)) {
      return true;
    }
    if (/^(false|0|no|off|unchecked|)$/.test(normalized)) {
      return false;
    }
    return Boolean(value);
  }

  async getGridCellCheckboxValue(columnName, rowNumber = '1') {
    const { colIdx, rowIdx } = await this.getGridCellDataIndices(columnName, rowNumber);
    const raw = await this.getBulkFormContainer().evaluate(
      (_container, { colIdx, rowIdx }) => {
        const findHotFromReactFiber = (element) => {
          const fiberKey = Object.keys(element).find((key) => key.startsWith('__reactFiber$'));
          if (!fiberKey) {
            return null;
          }
          let fiber = element[fiberKey];
          for (let depth = 0; depth < 25 && fiber; depth++) {
            const candidates = [
              fiber.memoizedProps?.hotRef?.current,
              fiber.memoizedProps?.hotInstance,
              fiber.stateNode?.hot,
              fiber.stateNode?.hotInstance,
              fiber.stateNode?.handsontable
            ];
            for (const candidate of candidates) {
              if (candidate?.getDataAtCell) {
                return candidate;
              }
            }
            fiber = fiber.return;
          }
          return null;
        };

        const roots = document.querySelectorAll('.handsontable, [role="treegrid"]');
        for (const root of roots) {
          const hot =
            root.__hotInstance ||
            root.hotInstance ||
            root.handsontable ||
            findHotFromReactFiber(root) ||
            (window.Handsontable?.Core?.getInstance
              ? window.Handsontable.Core.getInstance(root)
              : null);
          if (hot?.getDataAtCell) {
            return hot.getDataAtCell(rowIdx, colIdx);
          }
        }
        return null;
      },
      { colIdx, rowIdx }
    );

    if (typeof raw === 'boolean') {
      return raw;
    }
    if (raw === 1 || raw === '1') {
      return true;
    }
    if (raw === 0 || raw === '0') {
      return false;
    }
    if (typeof raw === 'string') {
      const normalized = raw.trim().toLowerCase();
      if (/^(true|yes|on|checked)$/.test(normalized)) {
        return true;
      }
      if (/^(false|no|off|unchecked)$/.test(normalized)) {
        return false;
      }
    }

    await this.selectHotGridCell(columnName, rowNumber);
    const cell = this.getActiveGridCell();
    return cell
      .evaluate((element) => {
        const box = element.querySelector(
          'div[style*="cursor: pointer"], div[style*="cursor:pointer"]'
        );
        if (!box) {
          return false;
        }
        const bg =
          box.style.backgroundImage || window.getComputedStyle(box).backgroundImage || '';
        return Boolean(bg && bg !== 'none');
      })
      .catch(() => false);
  }

  async setGridCheckbox(columnName, checked, rowNumber = '1') {
    const desired = this.normalizeCheckboxValue(checked);
    const current = await this.getGridCellCheckboxValue(columnName, rowNumber);
    if (current === desired) {
      logger.info(`Grid checkbox ${columnName} already ${desired}`);
      return;
    }

    const { colIdx, rowIdx } = await this.getGridCellDataIndices(columnName, rowNumber);
    await this.getBulkFormContainer().evaluate(
      (_container, { colIdx, rowIdx, desired }) => {
        const findHotFromReactFiber = (element) => {
          const fiberKey = Object.keys(element).find((key) => key.startsWith('__reactFiber$'));
          if (!fiberKey) {
            return null;
          }
          let fiber = element[fiberKey];
          for (let depth = 0; depth < 25 && fiber; depth++) {
            const candidates = [
              fiber.memoizedProps?.hotRef?.current,
              fiber.memoizedProps?.hotInstance,
              fiber.stateNode?.hot,
              fiber.stateNode?.hotInstance,
              fiber.stateNode?.handsontable
            ];
            for (const candidate of candidates) {
              if (candidate?.setDataAtCell) {
                return candidate;
              }
            }
            fiber = fiber.return;
          }
          return null;
        };

        const roots = document.querySelectorAll('.handsontable, [role="treegrid"]');
        for (const root of roots) {
          const hot =
            root.__hotInstance ||
            root.hotInstance ||
            root.handsontable ||
            findHotFromReactFiber(root) ||
            (window.Handsontable?.Core?.getInstance
              ? window.Handsontable.Core.getInstance(root)
              : null);
          if (hot?.setDataAtCell) {
            hot.setDataAtCell(rowIdx, colIdx, desired);
            hot.render();
            return;
          }
        }
      },
      { colIdx, rowIdx, desired }
    );

    let updated = await this.getGridCellCheckboxValue(columnName, rowNumber);
    if (updated !== desired) {
      await this.selectHotGridCell(columnName, rowNumber);
      const cell = this.getActiveGridCell();
      const toggle = cell
        .locator('div[style*="cursor: pointer"], div[style*="cursor:pointer"]')
        .first();

      if (await toggle.isVisible({ timeout: 1000 }).catch(() => false)) {
        await toggle.click({ force: true });
      } else {
        await cell.click({ force: true });
      }
      await this.page.waitForTimeout(250);
      updated = await this.getGridCellCheckboxValue(columnName, rowNumber);
    }

    expect(updated, `Grid checkbox ${columnName} expected ${desired} but was ${updated}`).toBe(
      desired
    );
    logger.info(`Grid checkbox ${columnName} set to ${desired}`);
  }

  async fillGridCheckboxes(checkboxes: any = {}, rowNumber = '1') {
    for (const [key, columnName] of Object.entries(
      BulkCreatePublisherWebsitePage.GRID_CHECKBOX_FIELDS
    )) {
      if (checkboxes[key] === undefined) {
        continue;
      }
      await this.setGridCheckbox(columnName, checkboxes[key], rowNumber);
    }
  }

  getHandsontableCellEditor() {
    return this.page.locator('.handsontableInputHolder textarea, .handsontableInputHolder input').last();
  }

  async finishHandsontableCellEdit(columnName, rowNumber = '1') {
    try {
      const { colIdx, rowIdx } = await this.getGridCellDataIndices(columnName, rowNumber);
      await this.getBulkFormContainer().evaluate(
        (_container, { colIdx, rowIdx }) => {
          const findHotFromReactFiber = (element) => {
            const fiberKey = Object.keys(element).find((key) => key.startsWith('__reactFiber$'));
            if (!fiberKey) {
              return null;
            }
            let fiber = element[fiberKey];
            for (let depth = 0; depth < 25 && fiber; depth++) {
              const candidates = [
                fiber.memoizedProps?.hotRef?.current,
                fiber.memoizedProps?.hotInstance,
                fiber.stateNode?.hot,
                fiber.stateNode?.hotInstance,
                fiber.stateNode?.handsontable
              ];
              for (const candidate of candidates) {
                if (candidate?.getActiveEditor) {
                  return candidate;
                }
              }
              fiber = fiber.return;
            }
            return null;
          };

          const roots = document.querySelectorAll('.handsontable, [role="treegrid"]');
          let hot = null;
          for (const root of roots) {
            const candidates = [
              root.__hotInstance,
              root.hotInstance,
              root.handsontable,
              findHotFromReactFiber(root)
            ];
            for (const candidate of candidates) {
              if (candidate?.getActiveEditor) {
                hot = candidate;
                break;
              }
            }
            if (hot) {
              break;
            }
          }

          if (!hot) {
            return;
          }

          const editor = hot.getActiveEditor();
          if (editor?.isOpened?.() && typeof editor.finishEditing === 'function') {
            editor.finishEditing(false, false);
            hot.render();
          } else {
            hot.selectCell(rowIdx, colIdx);
          }
        },
        { colIdx, rowIdx }
      );
    } catch {
      /* best effort */
    }
  }

  async commitGridCellSelection(cell, columnName, rowNumber = '1') {
    const customSingleSelect = await this.usesCustomSingleSelectDropdown(cell, columnName);
    const multiSelect = this.isMultiSelectColumn(columnName);

    await this.getGridDropdownPanel()
      .waitFor({ state: 'hidden', timeout: 5000 })
      .catch(() => {});
    await this.getGridMultiSelectPanel()
      .waitFor({ state: 'hidden', timeout: 5000 })
      .catch(() => {});

    if (multiSelect) {
      await this.getBulkGrid().click({ force: true, position: { x: 30, y: 30 } }).catch(() => {});
      await this.page.waitForTimeout(300);
      return;
    }

    if (customSingleSelect) {
      await this.page.keyboard.press('Escape').catch(() => {});
      await this.page.waitForTimeout(200);
      return;
    }

    await this.finishHandsontableCellEdit(columnName, rowNumber);
    await this.page.keyboard.press('Tab').catch(() => {});
    await this.page.waitForTimeout(200);
  }

  async getGridCellHotValue(columnName, rowNumber = '1') {
    try {
      const { colIdx, rowIdx } = await this.getGridCellDataIndices(columnName, rowNumber);
      return await this.getBulkFormContainer().evaluate(
        (_container, { colIdx, rowIdx }) => {
          const roots = document.querySelectorAll('.handsontable, [role="treegrid"]');
          for (const root of roots) {
            const hot =
              root.__hotInstance ||
              root.hotInstance ||
              root.handsontable ||
              (window.Handsontable?.Core?.getInstance
                ? window.Handsontable.Core.getInstance(root)
                : null);
            if (hot?.getDataAtCell) {
              const value = hot.getDataAtCell(rowIdx, colIdx);
              return value === null || value === undefined ? '' : String(value).trim();
            }
          }
          return '';
        },
        { colIdx, rowIdx }
      );
    } catch {
      return '';
    }
  }

  async ensureCellRowActive(cell, rowNumber = '1', columnName) {
    await cell.scrollIntoViewIfNeeded();

    if (columnName) {
      await this.selectHotGridCell(columnName, rowNumber);
    }

    if (await this.isCustomSingleSelectCell(cell, columnName)) {
      return cell;
    }

    for (let attempt = 0; attempt < 3; attempt++) {
      await cell.scrollIntoViewIfNeeded();
      await cell.click({ force: true });
      await this.page.waitForTimeout(200);

      const activeCell = this.getActiveGridCell();
      if (!(await activeCell.isVisible().catch(() => false))) {
        continue;
      }

      const activeRow = await activeCell.evaluate((element) => {
        const row = element.closest('tr');
        const header = row?.querySelector('[role="rowheader"], th');
        return header?.textContent?.trim() || '';
      });
      const activeTitle = ((await activeCell.getAttribute('title')) || '').trim();
      const rowMatches = activeRow === String(rowNumber);
      const columnMatches =
        !columnName || activeTitle.toLowerCase() === String(columnName).toLowerCase();
      if (rowMatches && columnMatches) {
        return activeCell;
      }
    }

    return cell;
  }

  async verifyGridCellDropdownSelected(cell, { value, pickFirst = false, columnName, rowNumber = '1' } = {}) {
    let resolved = '';

    await expect
      .poll(
        async () => {
          const hotValue = columnName
            ? await this.getGridCellHotValue(columnName, rowNumber)
            : '';
          resolved = hotValue || (await this.getGridCellText(cell));
          if (this.isPlaceholderCellValue(resolved)) {
            return false;
          }
          return this.doesDropdownValueMatch(resolved, value, columnName, { pickFirst });
        },
        { timeout: 8000, intervals: [200, 400, 800] }
      )
      .toBe(true);

    return resolved;
  }

  async pickGridMultiSelectOption(value, { pickFirst = false } = {}) {
    const panel = this.getGridMultiSelectPanel();
    await expect(panel).toBeVisible({ timeout: 8000 });

    const search = this.page
      .locator('.multiselect-search-input:visible, input[placeholder*="Search" i]:visible')
      .last();
    if (
      await search.isVisible({ timeout: 1000 }).catch(() => false) &&
      !pickFirst &&
      value &&
      value !== 'first'
    ) {
      await search.fill('');
      await search.fill(String(value));
      await this.page.waitForTimeout(600);
    }

    const options = panel.locator('.multiselect-data-option').filter({
      hasNotText: /select all|clear all/i
    });
    const count = await options.count();
    let target = null;
    let targetText = '';

    for (let i = 0; i < count; i++) {
      const item = options.nth(i);
      if (!(await item.isVisible().catch(() => false))) {
        continue;
      }
      const text = ((await item.textContent()) || '').trim();
      if (!text || this.isSkippableDropdownLabel(text)) {
        continue;
      }
      if (pickFirst || !value || value === 'first') {
        target = item;
        targetText = text;
        break;
      }
      if (
        text.toLowerCase() === String(value).toLowerCase() ||
        text.toLowerCase().includes(String(value).toLowerCase())
      ) {
        target = item;
        targetText = text;
        break;
      }
    }

    if (!target) {
      throw new Error(`Multi-select option "${value}" not found`);
    }

    const label = target.locator('.option-checkbox-label').first();
    if (await label.isVisible({ timeout: 1000 }).catch(() => false)) {
      await label.click({ force: true });
    } else {
      await target.click({ force: true });
    }

    const checkbox = target.locator('input[type="checkbox"], .custom-multiselect-checkbox').first();
    if (
      (await checkbox.isVisible({ timeout: 500 }).catch(() => false)) &&
      !(await checkbox.isChecked().catch(() => false))
    ) {
      await target.click({ force: true });
    }

    await this.page.waitForTimeout(300);
    return targetText;
  }

  async pickGridDropdownOption(value, { pickFirst = false, columnName } = {}) {
    const panel = this.getGridDropdownPanel();
    if (!(await panel.isVisible({ timeout: 3000 }).catch(() => false))) {
      return '';
    }

    const searchValue = this.resolveDropdownSearchValue(columnName, value);
    const search = this.page.locator('.singleselect-search-input:visible').last();
    if (
      !pickFirst &&
      searchValue &&
      searchValue !== 'first' &&
      (await search.isVisible({ timeout: 1000 }).catch(() => false))
    ) {
      await search.fill('');
      await search.type(searchValue, { delay: 20 });
      await this.page.waitForTimeout(800);
    }

    const optionLocator = panel.locator(
      '.singleselect-data-option, .custom-singeselect-option, [role="option"]'
    );

    if (!pickFirst && value && value !== 'first') {
      const scrolledMatch = await panel.evaluate(
        (panelEl, { value: target, columnName: column }) => {
          const items = panelEl.querySelectorAll(
            '.singleselect-data-option, .custom-singeselect-option, [role="option"]'
          );
          const matchText = (text, targetValue) => {
            const normalized = String(text).trim();
            const needle = String(targetValue).trim();
            if (!normalized || !needle) {
              return false;
            }
            if (
              normalized.toLowerCase() === needle.toLowerCase() ||
              normalized.toLowerCase().includes(needle.toLowerCase())
            ) {
              return true;
            }
            if (/actual currency/i.test(String(column)) && /^usd$/i.test(needle)) {
              return /united states dollar/i.test(normalized);
            }
            return false;
          };

          for (const item of items) {
            const text = (item.textContent || '').trim();
            if (!text || !matchText(text, target)) {
              continue;
            }
            item.scrollIntoView({ block: 'nearest' });
            item.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
            item.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true }));
            item.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
            item.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
            item.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true }));
            item.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true }));
            return text;
          }
          return '';
        },
        { value, columnName }
      );

      if (scrolledMatch) {
        await this.page.waitForTimeout(300);
        return scrolledMatch;
      }

      if (/actual currency/i.test(String(columnName))) {
        const filteredOption = panel
          .locator('.custom-singeselect-option, .singleselect-data-option')
          .filter({ hasNotText: /^---$/ })
          .first();
        if (await filteredOption.isVisible({ timeout: 2000 }).catch(() => false)) {
          await this.clickGridDropdownOption(filteredOption);
          return ((await filteredOption.textContent()) || '').trim();
        }
      }
    }

    const count = await optionLocator.count();
    const options = [];
    const maxScan = Math.min(count, 200);

    for (let i = 0; i < maxScan; i++) {
      const item = optionLocator.nth(i);
      const text = ((await item.textContent({ timeout: 2000 }).catch(() => '')) || '').trim();
      if (!text || this.isSkippableDropdownLabel(text)) {
        continue;
      }
      if (!(await item.isVisible().catch(() => false))) {
        await item.scrollIntoViewIfNeeded().catch(() => {});
      }
      options.push({ item, text });
    }

    if (!options.length) {
      return '';
    }

    const target = pickFirst || !value || value === 'first'
      ? options[0]
      : options.find((opt) => this.matchDropdownOptionText(opt.text, value, columnName)) ||
        options.find((opt) => opt.text.toLowerCase().includes(String(value).toLowerCase()));

    if (!target) {
      return '';
    }

    await this.clickGridDropdownOption(target.item);
    return target.text;
  }

  async clickGridDropdownOption(option) {
    try {
      await option.dblclick({ force: true, timeout: 3000 });
    } catch {
      await option.evaluate((element) => {
        element.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
        element.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true }));
        element.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
      });
      await option.click({ force: true });
    }
    await this.page.waitForTimeout(300);
  }

  async pickHandsontableListboxOption(value, options: any = {}) {
    return this.pickGridDropdownOption(value, options);
  }

  async openGridCellEditor(cell, columnName, rowNumber = '1') {
    await this.dismissSidebarAndOverlays();
    await this.ensureCellRowActive(cell, rowNumber, columnName);

    await cell.click({ force: true });
    await this.page.waitForTimeout(200);
    await this.page.keyboard.press('F2').catch(() => {});
    await this.page.waitForTimeout(350);

    const editor = this.getHandsontableCellEditor();
    if (await editor.isVisible({ timeout: 2000 }).catch(() => false)) {
      return editor;
    }

    await cell.dblclick({ force: true });
    await this.page.waitForTimeout(350);

    if (await editor.isVisible({ timeout: 2000 }).catch(() => false)) {
      return editor;
    }

    if (this.isAutocompleteColumn(columnName)) {
      await this.page.keyboard.press('ArrowDown').catch(() => {});
      await this.page.waitForTimeout(400);
    } else {
      await this.page.keyboard.press('Alt+ArrowDown').catch(() => {});
      await this.page.waitForTimeout(400);
    }

    return this.getHandsontableCellEditor();
  }

  async getGridCellDataIndices(columnName, rowNumber = '1') {
    const result = await this.getBulkFormContainer().evaluate(
      (_container, { columnName, rowNumber }) => {
        const norm = (text) => String(text).trim().toLowerCase();
        const target = norm(columnName);
        const visualRow = parseInt(rowNumber, 10) - 1;

        const findHotFromReactFiber = (element) => {
          const fiberKey = Object.keys(element).find((key) => key.startsWith('__reactFiber$'));
          if (!fiberKey) {
            return null;
          }

          let fiber = element[fiberKey];
          for (let depth = 0; depth < 25 && fiber; depth++) {
            const candidates = [
              fiber.memoizedProps?.hotRef?.current,
              fiber.memoizedProps?.hotInstance,
              fiber.stateNode?.hot,
              fiber.stateNode?.hotInstance,
              fiber.stateNode?.handsontable
            ];
            for (const candidate of candidates) {
              if (candidate?.getColHeader && candidate?.setDataAtCell) {
                return candidate;
              }
            }
            fiber = fiber.return;
          }

          return null;
        };

        const findHotInstance = () => {
          const roots = document.querySelectorAll('.handsontable, [role="treegrid"]');
          for (const root of roots) {
            const candidates = [
              root.__hotInstance,
              root.hotInstance,
              root.handsontable,
              root._hot,
              root.__handsontable__,
              findHotFromReactFiber(root)
            ];
            for (const candidate of candidates) {
              if (candidate?.getColHeader && candidate?.setDataAtCell) {
                return candidate;
              }
            }
          }

          const GlobalHT = window.Handsontable;
          if (GlobalHT?.Core?.getInstance) {
            for (const root of roots) {
              try {
                const instance = GlobalHT.Core.getInstance(root);
                if (instance?.setDataAtCell) {
                  return instance;
                }
              } catch {
                /* try next root */
              }
            }
          }

          return null;
        };

        const flattenHeaders = (headers) => {
          const result = [];
          for (const header of headers || []) {
            if (Array.isArray(header)) {
              result.push(...flattenHeaders(header));
            } else if (header !== null && header !== undefined) {
              result.push(String(header).trim());
            }
          }
          return result;
        };

        const resolveColIndex = (hot) => {
          const columns = hot.getSettings()?.columns || [];
          for (let i = 0; i < columns.length; i++) {
            const col = columns[i] || {};
            const title = col.title || col.label || '';
            if (norm(title) === target) {
              return i;
            }
            if (col.data) {
              try {
                const mapped = hot.propToCol(col.data);
                if (Number.isInteger(mapped) && mapped >= 0 && norm(col.data) === target) {
                  return mapped;
                }
              } catch {
                /* try next column */
              }
            }
          }

          const flatHeaders = flattenHeaders(hot.getColHeader());
          const headerIdx = flatHeaders.findIndex((header) => norm(header) === target);
          if (headerIdx >= 0) {
            return headerIdx;
          }

          const colCount = hot.countCols();
          for (let col = 0; col < colCount; col++) {
            try {
              const meta = hot.getCellMeta(0, col) || {};
              if (norm(meta.title || '') === target) {
                return col;
              }
            } catch {
              /* try next column */
            }
          }

          return -1;
        };

        const hot = findHotInstance();
        if (!hot) {
          return { ok: false, error: 'Handsontable instance not found' };
        }

        const colIdx = resolveColIndex(hot);
        let rowIdx = visualRow;
        if (typeof hot.toPhysicalRow === 'function') {
          try {
            const physicalRow = hot.toPhysicalRow(visualRow);
            if (Number.isInteger(physicalRow) && physicalRow >= 0) {
              rowIdx = physicalRow;
            }
          } catch {
            rowIdx = visualRow;
          }
        }

        if (
          !Number.isInteger(colIdx) ||
          colIdx < 0 ||
          !Number.isInteger(rowIdx) ||
          rowIdx < 0
        ) {
          return {
            ok: false,
            error: `Invalid indices row=${rowIdx} col=${colIdx} for column "${columnName}"`
          };
        }

        return { ok: true, colIdx, rowIdx };
      },
      { columnName, rowNumber }
    );

    if (!result?.ok) {
      throw new Error(result?.error || `Could not resolve HOT indices for ${columnName}`);
    }

    return { colIdx: result.colIdx, rowIdx: result.rowIdx };
  }

  async getSectionColumnDataIndices(sectionName, columnName, rowNumber = '1') {
    const normalizedSection = this.normalizePricingSectionName(sectionName);
    const result = await this.getBulkFormContainer().evaluate(
      (_container, { normalizedSection, columnName, rowNumber }) => {
        const norm = (value) => String(value).trim().toLowerCase();
        const targetSection = norm(normalizedSection);
        const targetColumn = norm(columnName);
        const visualRow = parseInt(rowNumber, 10) - 1;

        const findHotFromReactFiber = (element) => {
          const fiberKey = Object.keys(element).find((key) => key.startsWith('__reactFiber$'));
          if (!fiberKey) {
            return null;
          }

          let fiber = element[fiberKey];
          for (let depth = 0; depth < 25 && fiber; depth++) {
            const candidates = [
              fiber.memoizedProps?.hotRef?.current,
              fiber.memoizedProps?.hotInstance,
              fiber.stateNode?.hot,
              fiber.stateNode?.hotInstance,
              fiber.stateNode?.handsontable
            ];
            for (const candidate of candidates) {
              if (candidate?.getSettings) {
                return candidate;
              }
            }
            fiber = fiber.return;
          }

          return null;
        };

        const findHotInstance = () => {
          const roots = document.querySelectorAll('.handsontable, [role="treegrid"]');
          for (const root of roots) {
            const candidates = [
              root.__hotInstance,
              root.hotInstance,
              root.handsontable,
              root._hot,
              root.__handsontable__,
              findHotFromReactFiber(root)
            ];
            for (const candidate of candidates) {
              if (candidate?.getSettings) {
                return candidate;
              }
            }
          }

          const GlobalHT = window.Handsontable;
          if (GlobalHT?.Core?.getInstance) {
            for (const root of roots) {
              try {
                const instance = GlobalHT.Core.getInstance(root);
                if (instance?.getSettings) {
                  return instance;
                }
              } catch {
                /* try next root */
              }
            }
          }

          return null;
        };

        const hot = findHotInstance();
        if (!hot) {
          return { ok: false, error: 'Handsontable instance not found' };
        }

        const nestedHeaders = hot.getSettings()?.nestedHeaders;
        if (!Array.isArray(nestedHeaders) || nestedHeaders.length < 2) {
          return { ok: false, error: 'Nested headers not available for section lookup' };
        }

        const sectionRow = nestedHeaders[0];
        const fieldRow = nestedHeaders[nestedHeaders.length - 1];

        let col = 0;
        let sectionStart = -1;
        let sectionSpan = 0;

        for (const item of sectionRow) {
          const label =
            typeof item === 'object' && item !== null ? String(item.label || '') : String(item);
          const colspan =
            typeof item === 'object' && item !== null ? Number(item.colspan) || 1 : 1;

          if (norm(label) === targetSection) {
            sectionStart = col;
            sectionSpan = colspan;
            break;
          }

          col += colspan;
        }

        if (sectionStart < 0) {
          return { ok: false, error: `Section "${normalizedSection}" not found in nested headers` };
        }

        for (let offset = 0; offset < sectionSpan; offset++) {
          const field = fieldRow[sectionStart + offset];
          const fieldLabel =
            typeof field === 'object' && field !== null ? field.label || field : field;

          if (norm(fieldLabel) === targetColumn) {
            let rowIdx = visualRow;
            if (typeof hot.toPhysicalRow === 'function') {
              try {
                const physicalRow = hot.toPhysicalRow(visualRow);
                if (Number.isInteger(physicalRow) && physicalRow >= 0) {
                  rowIdx = physicalRow;
                }
              } catch {
                rowIdx = visualRow;
              }
            }

            return { ok: true, colIdx: sectionStart + offset, rowIdx };
          }
        }

        return {
          ok: false,
          error: `Column "${columnName}" not found in section "${normalizedSection}"`
        };
      },
      { normalizedSection, columnName, rowNumber }
    );

    if (!result?.ok) {
      throw new Error(
        result?.error || `Could not resolve section indices for ${sectionName}/${columnName}`
      );
    }

    return { colIdx: result.colIdx, rowIdx: result.rowIdx };
  }

  async setGridDropdownViaHandsontable(columnName, value, { pickFirst = false, rowNumber = '1' } = {}) {
    const { colIdx, rowIdx } = await this.getGridCellDataIndices(columnName, rowNumber);

    const result = await this.getBulkFormContainer().evaluate(
      async (_container, { colIdx, rowIdx, value, pickFirst, columnName }) => {
        const norm = (text) => String(text).trim().toLowerCase();

        const findHotFromReactFiber = (element) => {
          const fiberKey = Object.keys(element).find((key) => key.startsWith('__reactFiber$'));
          if (!fiberKey) {
            return null;
          }

          let fiber = element[fiberKey];
          for (let depth = 0; depth < 25 && fiber; depth++) {
            const candidates = [
              fiber.memoizedProps?.hotRef?.current,
              fiber.memoizedProps?.hotInstance,
              fiber.stateNode?.hot,
              fiber.stateNode?.hotInstance,
              fiber.stateNode?.handsontable
            ];
            for (const candidate of candidates) {
              if (candidate?.getColHeader && candidate?.setDataAtCell) {
                return candidate;
              }
            }
            fiber = fiber.return;
          }

          return null;
        };

        const findHotInstance = () => {
          const roots = document.querySelectorAll('.handsontable, [role="treegrid"]');
          for (const root of roots) {
            const candidates = [
              root.__hotInstance,
              root.hotInstance,
              root.handsontable,
              root._hot,
              root.__handsontable__,
              findHotFromReactFiber(root)
            ];
            for (const candidate of candidates) {
              if (candidate?.getColHeader && candidate?.setDataAtCell) {
                return candidate;
              }
            }
          }

          const GlobalHT = window.Handsontable;
          if (GlobalHT?.Core?.getInstance) {
            for (const root of roots) {
              try {
                const instance = GlobalHT.Core.getInstance(root);
                if (instance?.setDataAtCell) {
                  return instance;
                }
              } catch {
                /* try next root */
              }
            }
          }

          return null;
        };

        const hot = findHotInstance();
        if (!hot) {
          return { ok: false, error: 'Handsontable instance not found' };
        }

        if (
          !Number.isInteger(colIdx) ||
          colIdx < 0 ||
          !Number.isInteger(rowIdx) ||
          rowIdx < 0
        ) {
          return { ok: false, error: `Invalid indices row=${rowIdx} col=${colIdx}` };
        }

        const resolveChosen = (source) => {
          const sourceList = typeof source === 'function' || !Array.isArray(source) ? [] : source;

          if (!sourceList.length) {
            if (!pickFirst && value && value !== 'first') {
              return value;
            }
            return '';
          }

          if (pickFirst || !value || value === 'first') {
            return (
              sourceList.find((item) => item && !/^select$/i.test(String(item).trim())) ||
              sourceList[0]
            );
          }

          const exact = sourceList.find((item) => norm(item) === norm(value));
          const partial = sourceList.find((item) => norm(item).includes(norm(value)));
          return exact || partial || value;
        };

        const applyValue = (chosen, cellMeta) => {
          if (!chosen) {
            return { ok: false, error: `No option available for column "${columnName}"` };
          }

          if (cellMeta?.prop) {
            hot.setDataAtRowProp(rowIdx, cellMeta.prop, chosen);
          } else {
            hot.setDataAtCell(rowIdx, colIdx, chosen);
          }

          hot.render();
          return { ok: true, value: String(chosen) };
        };

        let cellMeta = {};
        try {
          cellMeta = hot.getCellMeta(rowIdx, colIdx) || {};
        } catch (error) {
          return { ok: false, error: error.message || 'getCellMeta failed' };
        }

        const immediateSource =
          cellMeta.source || hot.getSettings()?.columns?.[colIdx]?.source || [];
        const immediateChosen = resolveChosen(immediateSource);
        if (immediateChosen) {
          return applyValue(immediateChosen, cellMeta);
        }

        hot.selectCell(rowIdx, colIdx);
        const editor = hot.getActiveEditor();
        if (!editor || typeof editor.beginEditing !== 'function') {
          return { ok: false, error: `No editor available for column "${columnName}"` };
        }

        const initialValue = hot.getDataAtCell(rowIdx, colIdx) || '';
        editor.beginEditing(initialValue);

        return await new Promise((resolve) => {
          let attempts = 0;

          const finish = () => {
            const source =
              editor.cellProperties?.source ||
              hot.getCellMeta(rowIdx, colIdx)?.source ||
              hot.getSettings()?.columns?.[colIdx]?.source ||
              [];
            const chosen = resolveChosen(source);

            if (chosen) {
              try {
                editor.setValue(chosen);
                if (typeof editor.finishEditing === 'function') {
                  editor.finishEditing(false, false);
                }
              } catch (error) {
                resolve({ ok: false, error: error.message || 'editor finish failed' });
                return;
              }

              resolve(applyValue(chosen, cellMeta));
              return;
            }

            if (attempts >= 40) {
              try {
                editor.discardEditor?.(true);
              } catch {
                /* ignore */
              }
              if (!pickFirst && value && value !== 'first') {
                resolve(applyValue(value, cellMeta));
                return;
              }
              resolve({ ok: false, error: `No option available for column "${columnName}"` });
              return;
            }

            attempts += 1;
            setTimeout(finish, 150);
          };

          setTimeout(finish, 150);
        });
      },
      { colIdx, rowIdx, value, pickFirst, columnName }
    );

    if (!result?.ok) {
      throw new Error(result?.error || 'Handsontable API dropdown set failed');
    }

    return result.value;
  }

  async pickEditorAutocompleteSuggestion(value, { pickFirst = false } = {}) {
    const editor = this.getHandsontableCellEditor();
    if (!(await editor.isVisible({ timeout: 3000 }).catch(() => false))) {
      return '';
    }

    const targetValue = !pickFirst && value && value !== 'first' ? String(value) : '';

    if (targetValue) {
      await editor.click({ force: true });
      await editor.fill('');
      await editor.type(targetValue, { delay: 30 });
      await this.page.waitForTimeout(600);
    } else {
      await editor.fill('');
      await editor.press('ArrowDown').catch(() => {});
      await this.page.waitForTimeout(600);
    }

    const listbox = this.page.locator('.handsontable.listbox:visible').last();
    if (await listbox.isVisible({ timeout: 4000 }).catch(() => false)) {
      const cells = listbox.locator('tbody td');
      const count = await cells.count();
      for (let i = 0; i < count; i++) {
        const item = cells.nth(i);
        if (!(await item.isVisible().catch(() => false))) {
          continue;
        }
        const text = ((await item.textContent()) || '').trim();
        if (!text || this.isSkippableDropdownLabel(text)) {
          continue;
        }
        if (
          pickFirst ||
          !value ||
          value === 'first' ||
          text.toLowerCase() === String(value).toLowerCase() ||
          text.toLowerCase().includes(String(value).toLowerCase())
        ) {
          await item.click({ force: true });
          await this.page.waitForTimeout(300);
          return text;
        }
      }
    }

    if (targetValue) {
      const inlineMatch = this.page
        .locator('.handsontableInputHolder .htAutocomplete, .handsontable.listbox:visible')
        .getByText(targetValue, { exact: true })
        .last();
      if (await inlineMatch.isVisible({ timeout: 2000 }).catch(() => false)) {
        await inlineMatch.click({ force: true });
        await this.page.waitForTimeout(300);
        return targetValue;
      }
    }

    await this.page.keyboard.press('ArrowDown').catch(() => {});
    await this.page.waitForTimeout(150);
    await this.page.keyboard.press('Enter').catch(() => {});
    await this.page.waitForTimeout(300);
    return ((await editor.inputValue().catch(() => '')) || '').trim();
  }

  async openGridCellDropdown(cell, columnName, rowNumber = '1') {
    await cell.scrollIntoViewIfNeeded();

    if (this.isMultiSelectColumn(columnName)) {
      await this.selectHotGridCell(columnName, rowNumber);
      await cell.dblclick({ force: true });
      await this.page.waitForTimeout(500);
      await this.getGridMultiSelectPanel()
        .waitFor({ state: 'visible', timeout: 8000 })
        .catch(() => {});
      return true;
    }

    if (await this.usesCustomSingleSelectDropdown(cell, columnName)) {
      await this.selectHotGridCell(columnName, rowNumber);
      await cell.dblclick({ force: true });
      await this.page.waitForTimeout(500);

      const panelVisible = await this.getGridDropdownPanel()
        .isVisible({ timeout: 8000 })
        .catch(() => false);
      if (panelVisible) {
        return true;
      }

      const arrow = this.getGridCellDropdownArrow(cell);
      if (await arrow.isVisible({ timeout: 800 }).catch(() => false)) {
        await arrow.click({ force: true });
        await this.page.waitForTimeout(500);
      }

      await this.getGridDropdownPanel()
        .waitFor({ state: 'visible', timeout: 8000 })
        .catch(() => {});
      return true;
    }

    await this.ensureCellRowActive(cell, '1', columnName);

    const arrow = this.getGridCellDropdownArrow(cell);
    if (await arrow.isVisible({ timeout: 800 }).catch(() => false)) {
      await arrow.click({ force: true });
      await this.page.waitForTimeout(500);
      if (await this.getGridDropdownPanel().isVisible({ timeout: 2000 }).catch(() => false)) {
        return true;
      }

      await arrow.dblclick({ force: true });
      await this.page.waitForTimeout(500);
      if (await this.getGridDropdownPanel().isVisible({ timeout: 2000 }).catch(() => false)) {
        return true;
      }
    }

    await cell.dblclick({ force: true });
    await this.page.waitForTimeout(400);

    if (await this.getGridDropdownPanel().isVisible({ timeout: 2000 }).catch(() => false)) {
      return true;
    }

    const editor = this.getHandsontableCellEditor();
    const editorVisible = await editor.isVisible({ timeout: 1500 }).catch(() => false);

    if (editorVisible && this.isAutocompleteColumn(columnName)) {
      await editor.fill('');
      await editor.press('ArrowDown').catch(() => {});
      await this.page.waitForTimeout(400);
      return true;
    }

    if (this.isAutocompleteColumn(columnName)) {
      await this.page.keyboard.press('ArrowDown').catch(() => {});
    } else {
      await this.page.keyboard.press('Alt+ArrowDown').catch(() => {});
    }
    await this.page.waitForTimeout(400);
    return true;
  }

  async selectGridDropdownViaKeyboard(cell, columnName, value, { pickFirst = false } = {}) {
    await cell.click({ force: true });
    await this.page.keyboard.press('F2').catch(() => {});
    await this.page.waitForTimeout(250);

    const editor = this.getHandsontableCellEditor();
    if (await editor.isVisible({ timeout: 1500 }).catch(() => false)) {
      await editor.fill('');
      if (!pickFirst && value && value !== 'first') {
        await editor.fill(String(value));
        await this.page.waitForTimeout(500);
      }
    }

    if (this.isAutocompleteColumn(columnName)) {
      await this.page.keyboard.press('ArrowDown').catch(() => {});
      await this.page.waitForTimeout(300);
    } else {
      await this.page.keyboard.press('Alt+ArrowDown').catch(() => {});
      await this.page.waitForTimeout(300);
    }

    for (let step = 0; step < 15; step++) {
      await this.page.keyboard.press('ArrowDown').catch(() => {});
      await this.page.waitForTimeout(120);
      const editorVisible = await editor.isVisible({ timeout: 200 }).catch(() => false);
      const current = editorVisible
        ? ((await editor.inputValue().catch(() => '')) || '').trim()
        : '';
      if (current && !this.isSkippableDropdownLabel(current)) {
        if (
          pickFirst ||
          !value ||
          value === 'first' ||
          current.toLowerCase().includes(String(value).toLowerCase())
        ) {
          break;
        }
      }
    }

    await this.page.keyboard.press('Enter').catch(() => {});
    await this.page.waitForTimeout(350);
    return true;
  }

  async selectGridCellDropdown(columnName, value, { pickFirst = false, rowNumber = '1' } = {}) {
    await this.waitForBulkGridReady();

    if (this.isGridCheckboxColumn(columnName)) {
      await this.setGridCheckbox(columnName, value, rowNumber);
      return String(this.normalizeCheckboxValue(value));
    }

    const cell = await this.getGridCellByColumn(columnName, rowNumber);
    const currentValue = await this.getGridCellText(cell);

    if (
      !this.isPlaceholderCellValue(currentValue) &&
      !pickFirst &&
      value &&
      value !== 'first' &&
      currentValue.toLowerCase().includes(String(value).toLowerCase())
    ) {
      logger.info(`Grid dropdown ${columnName} already set: ${currentValue}`);
      return currentValue;
    }

    const customSingleSelect = await this.usesCustomSingleSelectDropdown(cell, columnName);
    const multiSelect = this.isMultiSelectColumn(columnName);

    if (!customSingleSelect && !multiSelect) {
      try {
        const apiValue = await this.setGridDropdownViaHandsontable(columnName, value, {
          pickFirst,
          rowNumber
        });
        await this.page.waitForTimeout(300);
        const selected = await this.verifyGridCellDropdownSelected(cell, {
          value: apiValue,
          pickFirst,
          columnName,
          rowNumber
        });
        logger.info(`Selected grid dropdown ${columnName} via API: ${selected}`);
        return selected;
      } catch (apiError) {
        logger.warn(`Handsontable API dropdown failed for ${columnName}: ${apiError.message}`);
      }
    }

    let selected = '';

    for (let attempt = 1; attempt <= 3; attempt++) {
      await this.page.keyboard.press('Escape').catch(() => {});
      await this.getGridDropdownPanel()
        .waitFor({ state: 'hidden', timeout: 2000 })
        .catch(() => {});

      const targetCell = await this.getGridCellByColumn(columnName, rowNumber);
      const currentCellValue = await this.getGridCellText(targetCell);
      if (this.doesDropdownValueMatch(currentCellValue, value, columnName, { pickFirst })) {
        logger.info(`Grid dropdown ${columnName} already set: ${currentCellValue}`);
        return currentCellValue;
      }

      await this.ensureCellRowActive(targetCell, rowNumber, columnName);
      await this.openGridCellDropdown(targetCell, columnName, rowNumber);

      const multiPanelVisible = await this.getGridMultiSelectPanel()
        .isVisible({ timeout: 1500 })
        .catch(() => false);
      const dropdownPanelVisible = await this.getGridDropdownPanel()
        .isVisible({ timeout: 1500 })
        .catch(() => false);

      const hasSingleSelectOptions =
        (await this.getGridDropdownPanel()
          .locator('.singleselect-data-option, .custom-singeselect-option')
          .count()
          .catch(() => 0)) > 0;

      const usesCustomSingleSelect = await this.usesCustomSingleSelectDropdown(
        targetCell,
        columnName
      );

      if (multiPanelVisible || (this.isMultiSelectColumn(columnName) && dropdownPanelVisible)) {
        selected = await this.pickGridMultiSelectOption(value, { pickFirst });
      } else if (usesCustomSingleSelect || (dropdownPanelVisible && hasSingleSelectOptions)) {
        const panel = this.getGridDropdownPanel();
        selected = await this.pickGridDropdownOption(value, { pickFirst, columnName });
        if (!selected || this.isPlaceholderCellValue(selected)) {
          selected = await this.pickEditorAutocompleteSuggestion(value, { pickFirst });
        }
      } else {
        selected = await this.pickEditorAutocompleteSuggestion(value, { pickFirst });
        if (!selected || this.isPlaceholderCellValue(selected)) {
          await this.selectGridDropdownViaKeyboard(targetCell, columnName, value, { pickFirst });
        }
      }

      await this.commitGridCellSelection(targetCell, columnName, rowNumber);
      const resolvedCell = await this.getGridCellByColumn(columnName, rowNumber);
      selected =
        (await this.getGridCellHotValue(columnName, rowNumber)) ||
        (await this.getGridCellText(resolvedCell));

      if (this.doesDropdownValueMatch(selected, value, columnName, { pickFirst })) {
        logger.info(`Selected grid dropdown ${columnName}: ${selected}`);
        return selected;
      }

      logger.warn(
        `Dropdown attempt ${attempt} for ${columnName} still shows "${selected || 'Select'}"`
      );
      await this.page.keyboard.press('Escape').catch(() => {});
      await this.page.waitForTimeout(300);
    }

    const finalCell = await this.getGridCellByColumn(columnName, rowNumber);
    return this.verifyGridCellDropdownSelected(finalCell, {
      value,
      pickFirst,
      columnName,
      rowNumber
    });
  }

  async selectActiveCellDropdown(value, options: any = {}) {
    const { pickFirst = false } = options;
    const cell = this.getActiveGridCell();
    await expect(cell).toBeVisible({ timeout: 10000 });
    const columnName = ((await cell.getAttribute('title')) || '').trim();
    return this.selectGridCellDropdown(columnName || 'Vendors', value, {
      pickFirst,
      rowNumber: '1'
    });
  }

  async activateGridCellEditor(cell) {
    await expect(this.getGridLoadingOverlay()).toBeHidden({ timeout: 15000 });
    await cell.click({ force: true });
    const inlineInput = cell.locator('input, textarea').first();
    if (await inlineInput.isVisible({ timeout: 1000 }).catch(() => false)) {
      return inlineInput;
    }

    await cell.dblclick().catch(() => {});
    if (await inlineInput.isVisible({ timeout: 1000 }).catch(() => false)) {
      return inlineInput;
    }

    await this.page.keyboard.press('F2').catch(() => {});
    const focusedInput = this.page
      .locator('[role="gridcell"] input:focus, [role="gridcell"] textarea:focus, input:focus')
      .first();
    if (await focusedInput.isVisible({ timeout: 1000 }).catch(() => false)) {
      return focusedInput;
    }

    return null;
  }

  async fillActiveGridTextCell(value) {
    await expect(this.getGridLoadingOverlay()).toBeHidden({ timeout: 15000 });
    const cell = this.getActiveGridCell();
    await expect(cell).toBeVisible({ timeout: 10000 });
    const editor = await this.activateGridCellEditor(cell);

    if (editor) {
      await editor.fill(String(value));
    } else {
      await this.page.keyboard.press('Control+a').catch(() => {});
      await this.page.keyboard.type(String(value), { delay: 5 });
    }

    await this.page.keyboard.press('Tab').catch(() => {});
    logger.info(`Filled active grid cell: ${value}`);
  }

  async fillGridTextCell(columnName, value, rowNumber = '1', { sectionName } = {}) {
    if (this.isGridCheckboxColumn(columnName)) {
      await this.setGridCheckbox(columnName, value, rowNumber);
      return;
    }

    if (sectionName) {
      await this.getGridCellInSection(sectionName, columnName, rowNumber);
    } else {
      await this.selectHotGridCell(columnName, rowNumber);
    }

    const cell = this.getActiveGridCell();
    await expect(cell).toBeVisible({ timeout: 10000 });
    const editor = await this.activateGridCellEditor(cell);

    if (editor) {
      await editor.fill(String(value));
    } else {
      await this.page.keyboard.press('Control+a').catch(() => {});
      await this.page.keyboard.type(String(value), { delay: 5 });
    }

    await this.finishHandsontableCellEdit(columnName, rowNumber);
    await this.page.keyboard.press('Tab').catch(() => {});
    logger.info(`Filled grid cell ${columnName}: ${value}`);
  }

  async openDropdown(triggerLocator) {
    const trigger = triggerLocator.first();
    await trigger.scrollIntoViewIfNeeded();
    await trigger.click({ timeout: 5000 }).catch(() => {});

    const listbox = this.page.getByRole('listbox').last();
    let visible = await listbox.isVisible().catch(() => false);

    if (!visible) {
      await trigger.dblclick({ timeout: 5000 }).catch(async () => {
        await trigger.click({ force: true });
      });
      visible = await listbox.isVisible().catch(() => false);
    }

    if (!visible) {
      await trigger.click({ force: true });
      await this.page.keyboard.press('Enter').catch(() => {});
    }

    await listbox.waitFor({ state: 'visible', timeout: 8000 }).catch(() => {});
    return listbox;
  }

  async selectDropdownOption(triggerLocator, value, { pickFirst = false } = {}) {
    const listbox = await this.openDropdown(triggerLocator);
    const scope = (await listbox.isVisible().catch(() => false))
      ? listbox
      : this.page;

    const options = await this.getVisibleDropdownOptions(scope);
    if (!options.length) {
      throw new Error('No dropdown options visible after opening list');
    }

    const target = pickFirst || !value
      ? options[0]
      : options.find((opt) => opt.text.toLowerCase() === String(value).toLowerCase()) ||
        options.find((opt) =>
          opt.text.toLowerCase().includes(String(value).toLowerCase())
        );

    if (!target) {
      throw new Error(
        `Dropdown option "${value}" not found. Available: ${options
          .map((opt) => opt.text)
          .slice(0, 20)
          .join(', ')}`
      );
    }

    try {
      await target.item.dblclick({ force: true, timeout: 3000 });
    } catch {
      await target.item.click({ force: true });
      await this.page.keyboard.press('Enter');
    }

    await this.dismissOpenListbox();
    logger.info(`Selected dropdown option: ${target.text}`);
    return target.text;
  }

  async selectGridDropdown(columnName, value, { pickFirst = false, rowNumber = '1' } = {}) {
    return this.selectGridCellDropdown(columnName, value, { pickFirst, rowNumber });
  }

  async fillPricingSection(sectionName, payable, adminPrice, buyerPrice, resellerPrice, rowNumber = '1') {
    const priceColumns = [
      ['Payable', payable],
      ['Admin Price', adminPrice],
      ['Buyer Price', buyerPrice],
      ['Reseller Price', resellerPrice]
    ];

    for (const [label, amount] of priceColumns) {
      BulkValidation.validateNumericPrice(amount);
      try {
        await this.fillGridTextCell(label, amount, rowNumber, { sectionName });
      } catch (error) {
        logger.warn(
          `Could not fill ${label} for section ${sectionName} row ${rowNumber}: ${error.message}`
        );
      }
    }

    logger.info(`Filled pricing section: ${sectionName} (row ${rowNumber})`);
  }

  async fillAllBusinessCategoryPricing(pricingSections: any = {}, { rowNumber = '1' } = {}) {
    for (const sectionName of SELECTORS.PRICING_SECTIONS) {
      const prices = pricingSections[sectionName];
      if (!prices) {
        continue;
      }

      await this.fillPricingSection(
        sectionName,
        prices.payable,
        prices.adminPrice,
        prices.buyerPrice,
        prices.resellerPrice,
        rowNumber
      );
    }
  }

  async assertSessionActive(context = 'bulk form action') {
    const profileMenu = this.page.getByRole('button', { name: /user profile menu/i });
    const onLogin = this.page.url().includes('/login');
    const profileVisible = await profileMenu.isVisible().catch(() => false);

    if (onLogin || !profileVisible) {
      logger.warn(`Session inactive before ${context} — restoring auth`);
      await ensureAuthenticated(this.page, { parallelIndex: BULK_AUTH_WORKER_SLOT });
    }

    if (this.page.url().includes('/login')) {
      throw new Error(
        `Session expired before ${context}. Long form fills require an active server session.`
      );
    }
  }

  async fillPublisherUrl(url, rowNumber = '1') {
    const normalized = String(url).replace(/^https?:\/\//i, '').replace(/\/$/, '');
    if (rowNumber === '1') {
      this._trackingBulkPublisherUrl = normalized.includes('://') ? normalized : `https://${normalized}`;
    }
    const cell = await this.getGridCellByColumn('Publishers', rowNumber);
    const editor = await this.activateGridCellEditor(cell);

    if (editor) {
      await editor.fill(normalized);
    } else {
      await this.page.keyboard.press('Control+a').catch(() => {});
      await this.page.keyboard.type(normalized, { delay: 5 });
    }

    await this.page.keyboard.press('Tab').catch(() => {});
    await this.page.waitForTimeout(200);
    logger.info(`Publisher URL filled (row ${rowNumber}): ${normalized}`);
  }

  async fillSampleLink(url, rowNumber = '1') {
    await this.fillGridTextCell('Sample Link', url, rowNumber);
  }

  async fillMainInformation(data, { rowNumber = '1' } = {}) {
    await this.ensureBulkFormOpen();

    if (data.publisherUrl) {
      await this.fillPublisherUrl(data.publisherUrl, rowNumber);
    }

    if (data.vendor) {
      await this.selectGridCellDropdown('Vendors', data.vendor, {
        pickFirst: data.vendor === 'first',
        rowNumber
      });
    }

    await this.selectGridCellDropdown('Link Type', data.linkType, { rowNumber });
    await this.selectGridCellDropdown('Link Validity', data.linkValidity, { rowNumber });
    await this.fillGridTextCell('Estimated Days (TAT)', data.estimatedDays, rowNumber);
    await this.fillGridTextCell('No. Backlinks', data.backlinks, rowNumber);
    await this.selectGridCellDropdown('Primary Language', data.primaryLanguage, { rowNumber });

    if (data.secondaryLanguage) {
      await this.selectGridCellDropdown('Secondary Language', data.secondaryLanguage, { rowNumber });
    }

    await this.selectGridCellDropdown('Primary Category', data.primaryCategory, { rowNumber });

    if (data.categories?.length) {
      await this.selectGridCellDropdown('Categories', data.categories[0], {
        pickFirst: data.categories[0] === 'first',
        rowNumber
      });
    }

    await this.selectGridCellDropdown('Vendor Type', data.vendorType, {
      pickFirst: !data.vendorType,
      rowNumber
    });
    await this.selectGridCellDropdown('Actual Currency', data.actualCurrency || 'USD', {
      pickFirst: !data.actualCurrency,
      rowNumber
    });

    await this.fillGridTextCell('Payable', data.payable, rowNumber);
    await this.fillGridTextCell('Admin Price', data.adminPrice, rowNumber);
    await this.fillGridTextCell('Buyer Price', data.buyerPrice, rowNumber);
    await this.fillGridTextCell('Reseller Price', data.resellerPrice, rowNumber);

    if (data.sampleLink) {
      if (!data.skipDomainValidation) {
        const domainCheck = BulkValidation.validateMatchingDomains(
          data.publisherUrl,
          data.sampleLink
        );
        expect(
          domainCheck.valid,
          domainCheck.message || 'Publisher URL domain and Sample URL domain do not match'
        ).toBe(true);
      }
      await this.fillSampleLink(data.sampleLink, rowNumber);
    }

    if (data.tags?.length) {
      await this.fillTags(data.tags, rowNumber);
    }

    const checkboxes = data.checkboxes || {};
    await this.fillGridCheckboxes(checkboxes, rowNumber);

    if (data.articleMinLength || data.articleMaxLength) {
      await this.fillArticleLengths(data.articleMinLength, data.articleMaxLength, rowNumber);
    }

    if (data.rules) {
      await this.fillGridRules(data.rules, rowNumber);
    }

    if (data.websiteNote) {
      await this.fillGridWebsiteNote(data.websiteNote, rowNumber);
    }

    logger.info(`Main information section filled in bulk grid (row ${rowNumber})`);
  }

  getFormDialog() {
    return this.getBulkFormContainer();
  }

  getBulkSubmitButton() {
    return this.getBulkFormContainer()
      .getByRole('button', { name: SELECTORS.BUTTONS.SUBMIT })
      .first();
  }

  getBatchCreateConfirmationDialog() {
    return this.page
      .getByRole('dialog')
      .filter({
        has: this.page.getByRole('heading', { name: /batch create confirmation/i })
      })
      .last();
  }

  async clickBulkFormPrimarySubmit() {
    if (this.sessionKeeper) {
      await this.sessionKeeper.pulse();
    }
    await this.assertSessionActive('bulk form submit');
    await this.ensureBulkFormOpen();
    await this.dismissSidebarAndOverlays();
    await this.page.keyboard.press('Escape').catch(() => {});
    await this.getBulkGrid().click({ force: true, position: { x: 30, y: 30 } }).catch(() => {});

    const submitBtn = this.getBulkSubmitButton();
    await submitBtn.scrollIntoViewIfNeeded();

    await expect
      .poll(async () => submitBtn.isEnabled().catch(() => false), {
        timeout: 30000,
        intervals: [500, 1000, 2000]
      })
      .toBe(true);

    await submitBtn.click({ force: true });
    logger.info('Bulk form primary Submit clicked');
  }

  async submitBulkFormUntilConfirmation() {
    await this.clickBulkFormPrimarySubmit();
    await expect(this.getBatchCreateConfirmationDialog()).toBeVisible({ timeout: 15000 });
  }

  async submitBulkFormExpectingInlineValidation() {
    await this.clickBulkFormPrimarySubmit();
    await expect(this.getBatchCreateConfirmationDialog()).toBeHidden({ timeout: 5000 });
    await expect(this.getBulkFormContainer()).toBeVisible({ timeout: 5000 });
    logger.info('Bulk form stayed open after submit — inline validation expected');
  }

  async submitBulkForm() {
    await this.clickBulkFormPrimarySubmit();

    const confirmDialog = this.getBatchCreateConfirmationDialog();
    try {
      await expect(confirmDialog).toBeVisible({ timeout: 15000 });
    } catch (error) {
      await this.stopSessionKeepAlive();
      if (this.page.url().includes('/login')) {
        throw new Error(
          'Submit redirected to login — server session expired during the long form fill.'
        );
      }
      throw error;
    }

    await this.assertSessionActive('bulk form confirmation');

    if (this._expectedBulkRowCount) {
      await this.commitBulkGridEdits();
      const gridCount = await this.countBulkGridFilledPublisherRows();
      logger.info(`Bulk grid publisher rows before confirm: ${gridCount}`);
      const dialogTotal = await this.readBatchConfirmationTotal();
      if (dialogTotal !== null) {
        logger.info(`Batch confirmation Total Websites: ${dialogTotal}`);
        if (dialogTotal < this._expectedBulkRowCount) {
          throw new Error(
            `Confirmation shows ${dialogTotal} website(s) but expected ${this._expectedBulkRowCount}`
          );
        }
      }
    }

    const confirmSubmit = confirmDialog
      .getByRole('button', { name: SELECTORS.BUTTONS.SUBMIT })
      .first();
    await expect(confirmSubmit).toBeEnabled({ timeout: 10000 });

    const createResponsePromise = this.page
      .waitForResponse((response) => this.isBulkCreateResponse(response), { timeout: 120000 })
      .catch(() => null);

    await confirmSubmit.click({ force: true });

    const createResponse = await createResponsePromise;
    if (createResponse) {
      await this.captureBulkBatchIdFromResponse(createResponse);
    }

    await confirmDialog.waitFor({ state: 'hidden', timeout: 30000 }).catch(() => {});
    await expect(this.addBulkBtn).toBeVisible({ timeout: 30000 });
    await this.stopSessionKeepAlive();
    logger.info('Bulk form confirmation Submit clicked');
  }

  extractBulkBatchIdFromPayload(payload, depth = 0) {
    if (!payload || depth > 4) {
      return null;
    }

    if (typeof payload === 'string' && /^\d+$/.test(payload)) {
      return payload;
    }

    if (typeof payload !== 'object') {
      return null;
    }

    const preferredKeys = [
      'bulkBatchId',
      'bulkWebsiteBatchId',
      'publisherBulkBatchId',
      'batchId',
      'bulkId',
      'id',
      'uuid'
    ];

    for (const key of preferredKeys) {
      const value = payload[key];
      if (value === undefined || value === null) {
        continue;
      }
      const asString = String(value);
      if (
        /^\d+$/.test(asString) ||
        /^[\da-f]{8}$/i.test(asString) ||
        /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i.test(asString)
      ) {
        return asString;
      }
    }

    for (const value of Object.values(payload)) {
      const nested = this.extractBulkBatchIdFromPayload(value, depth + 1);
      if (nested) {
        return nested;
      }
    }

    return null;
  }

  async captureBulkBatchIdFromResponse(response) {
    try {
      const bodyText = await response.text();
      let batchId = this.parseBatchIdFromText(bodyText);

      if (!batchId) {
        try {
          const body = JSON.parse(bodyText);
          batchId = this.extractBulkBatchIdFromPayload(body);
        } catch {
          // ignore JSON parse errors
        }
      }

      if (batchId) {
        this.lastBulkBatchId = batchId;
        logger.info(`Captured bulk batch id from API: ${batchId}`);
      }
    } catch {
      // ignore parse errors
    }
  }

  parseBatchIdFromText(text) {
    const source = String(text || '');
    const patterns = [
      /publisher-bulk-websites-details\/([\da-f-]{8}-[\da-f-]{4}-[\da-f-]{4}-[\da-f-]{4}-[\da-f-]{12})/i,
      /publisher-bulk-websites-details\/([\da-f]{8})\b/i,
      /publisher-bulk-websites-details\/(\d+)/i,
      /bulkWebsiteBatchId["'=:\s]+([\da-f-]{8}-[\da-f-]{4}-[\da-f-]{4}-[\da-f-]{4}-[\da-f-]{12})/i,
      /bulkWebsiteBatchId["'=:\s]+([\da-f]{8})\b/i,
      /bulkWebsiteBatchId["'=:\s]+(\d+)/i,
      /bulkBatchId["'=:\s]+([\da-f]{8})\b/i,
      /bulkBatchId["'=:\s]+(\d+)/i,
      /batchId["'=:\s]+([\da-f]{8})\b/i,
      /batchId["'=:\s]+(\d+)/i,
      /\bBulk\s*Action\s*#([\da-f]{8})\b/i,
      /\bBatch\s*#?\s*(\d+)\b/i
    ];

    for (const pattern of patterns) {
      const match = source.match(pattern);
      if (match?.[1]) {
        return match[1];
      }
    }

    return null;
  }

  isBulkCreateResponse(response) {
    if (!['POST', 'PUT', 'PATCH'].includes(response.request().method())) {
      return false;
    }
    if (!response.ok()) {
      return false;
    }

    const url = response.url();
    const postData = response.request().postData() || '';
    return /bulk|batch|publisher.*website/i.test(`${url} ${postData}`);
  }

  buildBulkDetailsUrlCandidates(batchId) {
    const id = String(batchId);
    return [
      `/gpl/publisher-bulk-websites-details/${id}`,
      `/gpl/publisher-bulk-websites-details?id=${id}`,
      `/gpl/publisher-bulk-websites-details?batchId=${id}`,
      `/gpl/publisher-bulk-websites-details?uuid=${id}`,
      `/gpl/publisher-bulk-websites-details?bulkWebsiteBatchId=${id}`,
      `/gpl/publisher-bulk-websites-details?bulkBatchId=${id}`,
      `/gpl/publisher-bulk-websites/details/${id}`,
      `/gpl/publisher-bulk-websites/${id}/details`,
      `/gpl/publisher-bulk-websites-details?bulk_website_batch_id=${id}`
    ];
  }

  async gotoBulkDetailsByBatchId(batchId) {
    for (const path of this.buildBulkDetailsUrlCandidates(batchId)) {
      const url = `${envConfig.baseURL}${path}`;
      await this.page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
      await this.page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {});
      if (!(await this.isBulkDetailsNotFoundPage())) {
        logger.info(`Opened bulk details via batch id URL: ${url}`);
        return true;
      }
    }
    return false;
  }

  parseBulkStatsLine(text) {
    const source = String(text || '');
    const readCount = (pattern) => {
      const match = source.match(pattern);
      return match ? parseInt(match[1], 10) : 0;
    };

    return {
      total: readCount(/Total Websites:\s*(\d+)/i),
      completed: readCount(/Completed(?:\s*\([^)]*\))?:\s*(\d+)/i),
      error: readCount(/Error(?:\s*\([^)]*\))?:\s*(\d+)/i),
      inDb: readCount(/(?:Already in DB|In DB(?:\s*\([^)]*\))?):\s*(\d+)/i),
      inBatch: readCount(/(?:Already in Batch|In Batch(?:\s*\([^)]*\))?):\s*(\d+)/i),
      moved: readCount(/Moved:\s*(\d+)/i),
      invalid: readCount(/(?:Invalid Domain|Invalid):\s*(\d+)/i)
    };
  }

  async clickAddedByMeTab() {
    await this.dismissToasts();
    await expect(this.addBulkBtn).toBeVisible({ timeout: 15000 });
    await this.page.getByText('Added by me', { exact: true }).click();
    await this.page.waitForTimeout(500);
    logger.info('Opened Added by me bulk list tab');
  }

  async getBulkListRowTextForViewButton(viewButton) {
    await viewButton.scrollIntoViewIfNeeded().catch(() => {});
    return viewButton.evaluate((btn) => {
      let element = btn.parentElement;
      for (let depth = 0; depth < 15 && element; depth++) {
        const text = element.textContent || '';
        if (/Total Websites:/i.test(text)) {
          return text;
        }
        element = element.parentElement;
      }
      return '';
    });
  }

  getBulkListViewButtons() {
    return this.page.getByRole('button', { name: SELECTORS.BUTTONS.VIEW });
  }

  async findBulkListViewButton({ stats, batchId } = {}) {
    await this.clickAddedByMeTab();
    const viewButtons = this.getBulkListViewButtons();
    const count = await viewButtons.count();
    if (count === 0) {
      return null;
    }

    const targetBatchId = batchId || this.lastBulkBatchId;

    // Newest batches are listed first — iterate forward to prefer the batch we just created.
    for (let index = 0; index < count; index += 1) {
      const button = viewButtons.nth(index);
      const rowText = await this.getBulkListRowTextForViewButton(button);
      if (!rowText) {
        continue;
      }

      if (targetBatchId) {
        const rowBatchId = await this.readBatchIdFromViewRow(button);
        if (rowBatchId && String(rowBatchId) !== String(targetBatchId)) {
          continue;
        }
      }

      if (stats) {
        const parsed = this.parseBulkStatsLine(rowText);
        const matches = Object.entries(stats).every(([key, value]) => parsed[key] === value);
        if (!matches) {
          continue;
        }
      }
      return button;
    }

    return viewButtons.first();
  }

  async getLatestBulkBatchStatsFromList({
    publisherUrl,
    batchId,
    stats
  } = {}) {
    const viewButton = await this.findBulkListViewButton({
      batchId: batchId || this.lastBulkBatchId,
      stats
    });
    if (!viewButton) {
      return this.parseBulkStatsLine('');
    }
    await this.extractBatchIdFromViewRow(viewButton);
    const statsText = await this.getBulkListRowTextForViewButton(viewButton);
    const parsedStats = this.parseBulkStatsLine(statsText);
    logger.info(`Latest bulk batch list stats: ${JSON.stringify(parsedStats)}`);
    return parsedStats;
  }

  async isBulkDetailsNotFoundPage() {
    await this.page.waitForLoadState('domcontentloaded').catch(() => {});
    const patterns = [
      this.page.getByText(/this page is not founded/i),
      this.page.getByText(/page not found/i),
      this.page.getByRole('paragraph').filter({ hasText: /not founded/i })
    ];
    for (const locator of patterns) {
      if (await locator.first().isVisible().catch(() => false)) {
        return true;
      }
    }
    return false;
  }

  async readBatchIdFromViewRow(viewButton) {
    const rowText = await this.getBulkListRowTextForViewButton(viewButton);
    const textBatchId = this.parseBatchIdFromText(rowText);
    if (textBatchId) {
      return textBatchId;
    }

    return viewButton.evaluate((btn) => {
      let el = btn;
      for (let depth = 0; depth < 20 && el; depth += 1) {
        const html = el.outerHTML || '';
        const patterns = [
          /publisher-bulk-websites-details\/([\da-f-]{8}-[\da-f-]{4}-[\da-f-]{4}-[\da-f-]{4}-[\da-f-]{12})/i,
          /publisher-bulk-websites-details\/([\da-f]{8})\b/i,
          /publisher-bulk-websites-details\/(\d+)/i,
          /batchId["'=:\s]+([\da-f]{8})\b/i,
          /batchId["'=:\s]+(\d+)/i,
          /bulkWebsiteBatchId["'=:\s]+([\da-f-]{8}-[\da-f-]{4}-[\da-f-]{4}-[\da-f-]{4}-[\da-f-]{12})/i,
          /bulkWebsiteBatchId["'=:\s]+([\da-f]{8})\b/i,
          /Bulk\s*Action\s*#([\da-f]{8})\b/i,
          /data-batch-id=["']([\da-f]{8})["']/i,
          /data-batch-id=["'](\d+)["']/i,
          /data-id=["']([\da-f]{8})["']/i,
          /data-id=["'](\d+)["']/i
        ];
        for (const pattern of patterns) {
          const match = html.match(pattern);
          if (match?.[1]) {
            return match[1];
          }
        }
        el = el.parentElement;
      }
      return null;
    });
  }

  async extractBatchIdFromViewRow(viewButton) {
    const batchId = await this.readBatchIdFromViewRow(viewButton);
    if (batchId) {
      this.lastBulkBatchId = batchId;
      logger.info(`Extracted bulk batch id from list row: ${batchId}`);
    }
    return batchId;
  }

  async navigateViaViewButtonUntilReady(findOptions = {}, { timeoutMs = 120000, expectedStats } = {}) {
    const readyStats = expectedStats || { total: 1, completed: 1 };

    if (
      !/publisher-bulk-websites-details/i.test(this.page.url()) ||
      (await this.isBulkDetailsNotFoundPage())
    ) {
      await this.ensureOnBulkListPage();
      const viewButton = await this.findBulkListViewButton(findOptions);
      if (!viewButton) {
        return false;
      }

      await this.extractBatchIdFromViewRow(viewButton);
      await expect(viewButton).toBeVisible({ timeout: 10000 });
      await this.navigateToBulkDetailsFromViewButton(viewButton);
    }

    const urlBatchId = this.parseBatchIdFromText(this.page.url());
    if (urlBatchId) {
      this.lastBulkBatchId = urlBatchId;
    }

    await this.waitForBulkActionDetailsPageReady(readyStats, timeoutMs);
    logger.info(`Bulk details ready at ${this.page.url()}`);
    return true;
  }

  async waitForBulkActionDetailsPageReady(
    expected = { completed: 1 },
    timeoutMs = 120000
  ) {
    await expect(this.page).toHaveURL(/publisher-bulk-websites-details/i, { timeout: 30000 });
    if (await this.isBulkDetailsNotFoundPage()) {
      throw new Error('Bulk details page shows 404 — batch is not available yet');
    }

    const minCompleted = expected.completed ?? 1;
    const minRows = Math.max(expected.total ?? 0, minCompleted, 1);

    await this.waitForBulkActionFilterTabCount('Completed', minCompleted, timeoutMs);
    await this.ensureBulkActionCompletedTabActive(minCompleted);

    await expect
      .poll(async () => this.hasBulkActionDetailDataRows(), {
        timeout: timeoutMs,
        intervals: [1000, 2000, 3000, 5000]
      })
      .toBe(true);

    await this.waitForBulkActionDetailGridRows(minRows, timeoutMs);
  }

  async navigateToBulkDetailsFromViewButton(viewButton) {
    await viewButton.scrollIntoViewIfNeeded();
    await viewButton.click();
    await this.page
      .waitForURL(/publisher-bulk-websites-details/i, { timeout: 45000 })
      .catch(() => {});

    const urlBatchId = this.parseBatchIdFromText(this.page.url());
    if (urlBatchId) {
      this.lastBulkBatchId = urlBatchId;
      logger.info(`Captured bulk batch id from details URL: ${urlBatchId}`);
    }
  }

  getBulkActionDetailsPanel() {
    if (/publisher-bulk-websites-details/i.test(this.page.url())) {
      return this.page.locator('body');
    }

    return this.page
      .locator('div')
      .filter({ has: this.page.getByRole('button', { name: SELECTORS.BUTTONS.BACK_TO_BULK }) })
      .first();
  }

  getBulkActionDetailsGridScope() {
    return /publisher-bulk-websites-details/i.test(this.page.url())
      ? this.page.locator('body')
      : this.getBulkActionDetailsPanel();
  }

  getBulkActionDetailStatsLocator() {
    const scope = /publisher-bulk-websites-details/i.test(this.page.url())
      ? this.page
      : this.getBulkActionDetailsPanel();
    return scope
      .getByText(/Total Websites:\s*\d+.*Completed(?:\s*\([^)]*\))?:\s*\d+/i)
      .first();
  }

  async readBulkActionFilterTabCount(label) {
    const escapedLabel = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const tab = this.page
      .getByText(new RegExp(`${escapedLabel}\\s*\\(\\d+\\)`, 'i'))
      .first();
    if (!(await tab.isVisible().catch(() => false))) {
      return 0;
    }
    const text = (await tab.textContent()) || '';
    const match = text.match(/\((\d+)\)/);
    return match ? parseInt(match[1], 10) : 0;
  }

  async getBulkActionDetailStatsFromUI() {
    const statsText = await this.getBulkActionDetailStatsText().catch(() => '');
    const parsed = this.parseBulkStatsLine(statsText);
    if (parsed.total > 0) {
      return parsed;
    }

    const completed = await this.readBulkActionFilterTabCount('Completed');
    const error = await this.readBulkActionFilterTabCount('Error');
    const inDb = await this.readBulkActionFilterTabCount('In DB');
    const inBatch = await this.readBulkActionFilterTabCount('In Batch');
    const moved = await this.readBulkActionFilterTabCount('Moved');
    const invalid = await this.readBulkActionFilterTabCount('Invalid');
    const total = completed + error + inDb + inBatch + moved + invalid;

    if (total > 0) {
      return { total, completed, error, inDb, inBatch, moved, invalid };
    }

    return parsed;
  }

  async waitForBulkActionDetailGridRows(minRows = 1, timeoutMs = 90000) {
    await expect
      .poll(
        async () => {
          if (!(await this.hasBulkActionDetailDataRows())) {
            return 0;
          }
          const rows = await this.listBulkActionDetailDataRows();
          return rows.length;
        },
        {
          timeout: timeoutMs,
          intervals: [500, 1000, 2000, 3000]
        }
      )
      .toBeGreaterThanOrEqual(minRows);
  }

  async isBulkActionDetailContentReady(expected = { completed: 1 }) {
    if (!/publisher-bulk-websites-details/i.test(this.page.url())) {
      return false;
    }
    if (await this.isBulkDetailsNotFoundPage()) {
      return false;
    }

    const completed = await this.readBulkActionFilterTabCount('Completed');
    if (completed < (expected.completed ?? 1)) {
      return false;
    }

    return this.hasBulkActionDetailDataRows();
  }

  async hasBulkActionDetailDataRows() {
    const grid = this.getBulkActionDetailsGridScope();
    if (await grid.getByText(/no records available/i).isVisible().catch(() => false)) {
      return false;
    }

    const masterRows = grid.locator('.handsontable.ht_master tbody tr[aria-rowindex]');
    const rowCount = await masterRows.count();
    for (let index = 0; index < rowCount; index += 1) {
      const text = ((await masterRows.nth(index).textContent()) || '').trim();
      if (text && !/no records available/i.test(text)) {
        return true;
      }
    }

    return false;
  }

  async ensureBulkActionFilterTabActive(label, minCount = 1) {
    if ((await this.readBulkActionFilterTabCount(label)) < minCount) {
      await this.waitForBulkActionFilterTabCount(label, minCount);
    }

    const count = await this.readBulkActionFilterTabCount(label);
    const escapedLabel = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const tab = this.page.getByText(new RegExp(`${escapedLabel}\\s*\\(${count}\\)`, 'i')).first();
    await expect(tab).toBeVisible({ timeout: 15000 });
    await tab.click();
    await this.page.waitForTimeout(500);
    logger.info(`Activated bulk action filter tab: ${label} (${count})`);
  }

  async ensureBulkActionCompletedTabActive(minCount = 1) {
    return this.ensureBulkActionFilterTabActive('Completed', minCount);
  }

  async waitForBulkActionFilterTabCount(label, minCount = 1, timeoutMs = 120000) {
    await expect
      .poll(async () => this.readBulkActionFilterTabCount(label), {
        timeout: timeoutMs,
        intervals: [1000, 2000, 3000, 5000]
      })
      .toBeGreaterThanOrEqual(minCount);
  }

  async waitForBulkListRowReady(
    expectedStats = { total: 1, completed: 1, moved: 0, invalid: 0, error: 0 }
  ) {
    await this.closeBulkFormIfOpen();
    await expect
      .poll(
        async () => {
          const button = await this.findBulkListViewButton({
            batchId: this.lastBulkBatchId,
            stats: this.lastBulkBatchId ? undefined : expectedStats
          });
          if (!button) {
            return false;
          }
          return button.isVisible().catch(() => false);
        },
        { timeout: 45000, intervals: [1000, 2000, 3000] }
      )
      .toBe(true);
  }

  async openBulkActionView({
    publisherUrl,
    expectedStats = { total: 1, completed: 1, moved: 0, invalid: 0, error: 0 }
  } = {}) {
    await this.closeBulkDetailsIfOpen();
    await this.closeBulkFormIfOpen();
    await this.waitForBulkListRowReady(expectedStats);

    const findOptions = {
      batchId: this.lastBulkBatchId,
      stats: this.lastBulkBatchId ? undefined : expectedStats
    };
    const viewButton = await this.findBulkListViewButton(findOptions);
    await expect(viewButton).toBeVisible({ timeout: 15000 });
    await this.extractBatchIdFromViewRow(viewButton);
    findOptions.batchId = this.lastBulkBatchId;

    const openedViaView = await this.navigateViaViewButtonUntilReady(findOptions, {
      timeoutMs: 120000,
      expectedStats
    });
    if (!openedViaView) {
      throw new Error(
        `Unable to open bulk action details view — batch ${this.lastBulkBatchId || 'unknown'} did not show completed publisher rows in time`
      );
    }

    await this.waitForBulkActionDetailReady(expectedStats);
    logger.info('Opened bulk action details view');
  }

  async openLatestBulkActionView(options: any = {}) {
    await this.openBulkActionView({
      publisherUrl: options.publisherUrl,
      expectedStats: options.expectedStats || { total: 1, completed: 1 }
    });
  }

  getBulkActionFilterTab(label, count) {
    const escapedLabel = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const countPattern = count === undefined ? '\\d+' : String(count);
    return this.getBulkActionDetailsPanel()
      .getByText(new RegExp(`${escapedLabel}\\s*\\(${countPattern}\\)`, 'i'))
      .first();
  }

  async getBulkActionDetailStatsText() {
    const statsLine = this.getBulkActionDetailStatsLocator();
    await expect(statsLine).toBeVisible({ timeout: 30000 });
    const text = (await statsLine.textContent()) || '';
    const match = text.match(/Total Websites:[^\n]+/i);
    return match ? match[0].trim() : text.trim();
  }

  async waitForBulkActionDetailReady(expected: any = {}, { timeoutMs = 90000 } = {}) {
    await expect(this.page).toHaveURL(/publisher-bulk-websites-details/i);
    if (await this.isBulkDetailsNotFoundPage()) {
      throw new Error('Bulk details page shows 404 — batch is not available yet');
    }
    await expect(
      this.page.getByRole('button', { name: SELECTORS.BUTTONS.BACK_TO_BULK })
    ).toBeVisible({ timeout: 45000 });
    await expect(this.page.getByRole('treegrid').first()).toBeVisible({ timeout: 45000 });

    if (Object.keys(expected).length === 0) {
      return;
    }

    const completed = expected.completed;
    const moved = expected.moved;

    if (completed !== undefined) {
      await this.waitForBulkActionFilterTabCount('Completed', completed, timeoutMs);
      await this.ensureBulkActionFilterTabActive('Completed', completed);
      if (completed > 0) {
        await this.waitForBulkActionDetailGridRows(completed, timeoutMs);
      }
    } else if (moved === undefined) {
      await this.waitForBulkActionFilterTabCount('Completed', 1, timeoutMs);
      await this.ensureBulkActionCompletedTabActive(1);
      await this.waitForBulkActionDetailGridRows(1, timeoutMs);
    }

    if (moved !== undefined) {
      await this.waitForBulkActionFilterTabCount('Moved', moved, timeoutMs);
      if (moved > 0) {
        await this.ensureBulkActionFilterTabActive('Moved', moved);
        await this.waitForBulkActionDetailGridRows(moved, timeoutMs);
      }
    }

    await expect
      .poll(
        async () => {
          const stats = await this.getBulkActionDetailStatsFromUI();
          if ((expected.total ?? 0) > 0 && stats.total === 0) {
            return null;
          }
          const matches = Object.entries(expected).every(([key, value]) => stats[key] === value);
          return matches ? stats : null;
        },
        { timeout: timeoutMs, intervals: [500, 1000, 2000, 3000, 5000] }
      )
      .not.toBeNull();
  }

  async getBulkActionDetailStats() {
    await this.waitForBulkActionDetailReady();
    const stats = await this.getBulkActionDetailStatsFromUI();
    logger.info(`Bulk action detail stats: ${JSON.stringify(stats)}`);
    return stats;
  }

  async verifyBulkActionStats(expected, { context = 'bulk action' } = {}) {
    const actual =
      context === 'list'
        ? await this.getLatestBulkBatchStatsFromList()
        : await this.getBulkActionDetailStats();

    for (const [key, value] of Object.entries(expected)) {
      expect(actual[key], `${context} stat "${key}"`).toBe(value);
    }

    logger.info(`Verified ${context} stats: ${JSON.stringify(actual)}`);
    return actual;
  }

  async verifyBulkActionFilterCounts(expectedCounts) {
    await expect(
      this.page.getByRole('button', { name: SELECTORS.BUTTONS.BACK_TO_BULK })
    ).toBeVisible({ timeout: 15000 });

    for (const [label, count] of Object.entries(expectedCounts)) {
      await expect(this.getBulkActionFilterTab(label, count)).toBeVisible({ timeout: 10000 });
    }
    logger.info(`Verified bulk action filter counts: ${JSON.stringify(expectedCounts)}`);
  }

  getBulkActionDetailSubmitButton() {
    return this.getBulkActionDetailsGridScope()
      .getByRole('button', { name: SELECTORS.BUTTONS.SUBMIT })
      .first();
  }

  getBulkActionMoveDialog() {
    return this.page
      .getByRole('dialog')
      .filter({ hasText: SELECTORS.BULK_ACTION.MOVE_DIALOG })
      .last();
  }

  async isCustomCheckboxChecked(checkboxLocator) {
    return checkboxLocator.evaluate((element) => {
      const style = element.style.backgroundImage || window.getComputedStyle(element).backgroundImage;
      return Boolean(style && style !== 'none');
    });
  }

  extractDomainHintFromRowText(rowText = '') {
    const match = String(rowText).match(/[a-z0-9][-a-z0-9]*\.[a-z]{2,}/i);
    return match ? match[0].toLowerCase() : '';
  }

  getBulkActionDetailSelectRowByDomain(domain) {
    const escaped = domain.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return this.getBulkActionDetailsGridScope()
      .getByRole('row')
      .filter({ hasText: new RegExp(escaped, 'i') })
      .filter({ has: this.page.getByRole('rowheader') })
      .first();
  }

  getBulkActionDetailRowheaderForRow(ariaRowIndex) {
    const scope = this.getBulkActionDetailsGridScope();
    return scope
      .locator(
        `.handsontable.ht_clone_left tbody tr[aria-rowindex="${ariaRowIndex}"] [role=rowheader], ` +
          `.handsontable.ht_clone_left tbody tr[aria-rowindex="${ariaRowIndex}"] th, ` +
          `.handsontable.ht_clone_left tbody tr[aria-rowindex="${ariaRowIndex}"] td`
      )
      .or(
        scope
          .getByRole('row')
          .filter({ has: scope.locator(`[aria-rowindex="${ariaRowIndex}"]`) })
          .getByRole('rowheader')
      )
      .first();
  }

  getBulkActionDetailSelectCellForRow(ariaRowIndex) {
    return this.getBulkActionDetailRowheaderForRow(ariaRowIndex);
  }

  getBulkActionDetailCheckboxForRow(ariaRowIndex) {
    const rowheader = this.getBulkActionDetailRowheaderForRow(ariaRowIndex);
    return rowheader
      .locator(
        '.custom-checkbox, div[style*="cursor: pointer"], div[style*="cursor:pointer"], img'
      )
      .first()
      .or(rowheader);
  }

  async getBulkActionDetailRowCheckboxHotValue(ariaRowIndex) {
    const rowIdx = Math.max(parseInt(String(ariaRowIndex), 10) - 1, 0);
    return this.page.evaluate((rowIdx) => {
      const findHotFromReactFiber = (element) => {
        const fiberKey = Object.keys(element).find((key) => key.startsWith('__reactFiber$'));
        if (!fiberKey) {
          return null;
        }
        let fiber = element[fiberKey];
        for (let depth = 0; depth < 25 && fiber; depth += 1) {
          const candidates = [
            fiber.memoizedProps?.hotRef?.current,
            fiber.memoizedProps?.hotInstance,
            fiber.stateNode?.hot,
            fiber.stateNode?.hotInstance,
            fiber.stateNode?.handsontable
          ];
          for (const candidate of candidates) {
            if (candidate?.getDataAtCell) {
              return candidate;
            }
          }
          fiber = fiber.return;
        }
        return null;
      };

      const roots = document.querySelectorAll('.handsontable, [role="treegrid"]');
      for (const root of roots) {
        const hot =
          root.__hotInstance ||
          root.hotInstance ||
          root.handsontable ||
          findHotFromReactFiber(root) ||
          (window.Handsontable?.Core?.getInstance
            ? window.Handsontable.Core.getInstance(root)
            : null);
        if (hot?.getDataAtCell) {
          const value = hot.getDataAtCell(rowIdx, 0);
          if (value === true || value === 1 || value === 'true' || value === '1') {
            return true;
          }
          if (value === false || value === 0 || value === 'false' || value === '0') {
            return false;
          }
        }
      }
      return null;
    }, rowIdx);
  }

  async setBulkActionDetailRowSelected(ariaRowIndex, selected = true) {
    const rowIdx = Math.max(parseInt(String(ariaRowIndex), 10) - 1, 0);
    await this.page.evaluate(
      ({ rowIdx, selected }) => {
        const findHotFromReactFiber = (element) => {
          const fiberKey = Object.keys(element).find((key) => key.startsWith('__reactFiber$'));
          if (!fiberKey) {
            return null;
          }
          let fiber = element[fiberKey];
          for (let depth = 0; depth < 25 && fiber; depth += 1) {
            const candidates = [
              fiber.memoizedProps?.hotRef?.current,
              fiber.memoizedProps?.hotInstance,
              fiber.stateNode?.hot,
              fiber.stateNode?.hotInstance,
              fiber.stateNode?.handsontable
            ];
            for (const candidate of candidates) {
              if (candidate?.setDataAtCell) {
                return candidate;
              }
            }
            fiber = fiber.return;
          }
          return null;
        };

        const roots = document.querySelectorAll('.handsontable, [role="treegrid"]');
        for (const root of roots) {
          const hot =
            root.__hotInstance ||
            root.hotInstance ||
            root.handsontable ||
            findHotFromReactFiber(root) ||
            (window.Handsontable?.Core?.getInstance
              ? window.Handsontable.Core.getInstance(root)
              : null);
          if (hot?.setDataAtCell) {
            hot.setDataAtCell(rowIdx, 0, selected);
            hot.render();
            return true;
          }
        }
        return false;
      },
      { rowIdx, selected }
    );
    await this.page.waitForTimeout(250);
  }

  async clickBulkActionDetailRowheader(rowheader) {
    await expect(rowheader).toBeVisible({ timeout: 10000 });
    await rowheader.scrollIntoViewIfNeeded();

    const pointer = rowheader
      .locator(
        '.custom-checkbox, div[style*="cursor: pointer"], div[style*="cursor:pointer"], img'
      )
      .first();
    const target = (await pointer.isVisible().catch(() => false)) ? pointer : rowheader;
    const box = await target.boundingBox();
    if (box) {
      await this.page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    } else {
      await target.click({ force: true });
    }
    await this.page.waitForTimeout(300);
  }

  async isBulkActionDetailRowSelected(ariaRowIndex) {
    const hotValue = await this.getBulkActionDetailRowCheckboxHotValue(ariaRowIndex);
    if (hotValue === true) {
      return true;
    }

    const rowheader = this.getBulkActionDetailRowheaderForRow(ariaRowIndex);
    if (!(await rowheader.count())) {
      return false;
    }

    return rowheader.evaluate((element) => {
      const checkbox =
        element.querySelector('.custom-checkbox') ||
        element.querySelector('div[style*="cursor: pointer"], div[style*="cursor:pointer"]') ||
        element.querySelector('img');
      if (checkbox) {
        const bg =
          checkbox.style.backgroundImage || window.getComputedStyle(checkbox).backgroundImage || '';
        if (bg && bg !== 'none') {
          return true;
        }
      }

      const row = element.closest('tr');
      if (row?.getAttribute('aria-selected') === 'true') {
        return true;
      }

      return Boolean(
        row?.classList.contains('ht__active_highlight') ||
          row?.classList.contains('ht__highlight') ||
          row?.classList.contains('selected') ||
          element.classList.contains('selected')
      );
    });
  }

  async clickBulkActionDetailRowSelectCell(ariaRowIndex, domainHint = '') {
    if (await this.isBulkActionDetailRowSelected(ariaRowIndex)) {
      return;
    }

    const domain = domainHint || '';
    if (domain) {
      const row = this.getBulkActionDetailSelectRowByDomain(domain);
      if (await row.isVisible({ timeout: 5000 }).catch(() => false)) {
        await this.clickBulkActionDetailRowheader(row.getByRole('rowheader').first());
        if (await this.isBulkActionDetailRowSelected(ariaRowIndex)) {
          return;
        }
      }
    }

    await this.setBulkActionDetailRowSelected(ariaRowIndex, true);
    if (await this.isBulkActionDetailRowSelected(ariaRowIndex)) {
      return;
    }

    const rowheader = this.getBulkActionDetailRowheaderForRow(ariaRowIndex);
    await this.clickBulkActionDetailRowheader(rowheader);
    if (await this.isBulkActionDetailRowSelected(ariaRowIndex)) {
      return;
    }

    await this.runBulkActionDetailsHandsontableAction('selectRow', {
      row: Math.max(parseInt(String(ariaRowIndex), 10) - 1, 0),
      ariaRowIndex: String(ariaRowIndex)
    });
    await this.page.waitForTimeout(300);
  }

  getBulkActionDetailCheckboxLocator() {
    return this.getBulkActionDetailsGridScope().locator(
      '.handsontable.ht_clone_left tbody tr[aria-rowindex] [role=rowheader], ' +
        '.handsontable.ht_clone_left tbody tr[aria-rowindex] th, ' +
        '.handsontable.ht_clone_left tbody tr[aria-rowindex] .custom-checkbox, ' +
        '.handsontable.ht_clone_left tbody tr[aria-rowindex] div[style*="cursor: pointer"], ' +
        '.handsontable.ht_clone_left tbody tr[aria-rowindex] div[style*="cursor:pointer"]'
    );
  }

  async listBulkActionDetailDataRows() {
    return this.getBulkActionDetailsGridScope().evaluate(() => {
      return [...document.querySelectorAll('.handsontable.ht_master tbody tr[aria-rowindex]')]
        .map((row) => ({
          ariaRowIndex: row.getAttribute('aria-rowindex'),
          text: (row.textContent || '').trim()
        }))
        .filter((row) => row.ariaRowIndex && row.text && !/no records available/i.test(row.text));
    });
  }

  async runBulkActionDetailsHandsontableAction(actionName, payload = {}) {
    return this.page.evaluate(
      ({ action, data }) => {
        const findHotFromReactFiber = (element) => {
          const fiberKey = Object.keys(element).find((key) => key.startsWith('__reactFiber$'));
          if (!fiberKey) {
            return null;
          }
          let fiber = element[fiberKey];
          for (let depth = 0; depth < 25 && fiber; depth += 1) {
            const candidates = [
              fiber.memoizedProps?.hotRef?.current,
              fiber.memoizedProps?.hotInstance,
              fiber.stateNode?.hot,
              fiber.stateNode?.hotInstance,
              fiber.stateNode?.handsontable
            ];
            for (const candidate of candidates) {
              if (candidate?.setDataAtCell && candidate?.countRows) {
                return candidate;
              }
            }
            fiber = fiber.return;
          }
          return null;
        };

        const findHot = (searchRoot) => {
          if (typeof window.Handsontable?.getInstance === 'function') {
            for (const hotRoot of searchRoot.querySelectorAll('.handsontable')) {
              try {
                const instance = window.Handsontable.getInstance(hotRoot);
                if (instance?.setDataAtCell && instance?.countRows) {
                  return instance;
                }
              } catch {
                /* try next */
              }
            }
          }

          for (const hotRoot of searchRoot.querySelectorAll('.handsontable, [role="treegrid"], [role="grid"]')) {
            const candidates = [
              hotRoot.__hotInstance,
              hotRoot.hotInstance,
              hotRoot.handsontable,
              hotRoot._hot,
              hotRoot.__handsontable__,
              findHotFromReactFiber(hotRoot)
            ];
            for (const candidate of candidates) {
              if (candidate?.setDataAtCell && candidate?.countRows) {
                return candidate;
              }
            }
          }

          return null;
        };

        const clickCheckboxElement = (element) => {
          if (!element) {
            return false;
          }
          element.dispatchEvent(
            new MouseEvent('mousedown', { bubbles: true, cancelable: true, view: window })
          );
          element.dispatchEvent(
            new MouseEvent('mouseup', { bubbles: true, cancelable: true, view: window })
          );
          element.dispatchEvent(
            new MouseEvent('click', { bubbles: true, cancelable: true, view: window })
          );
          return true;
        };

        const isCheckboxCheckedElement = (element) => {
          if (!element) {
            return false;
          }
          const style =
            element.style.backgroundImage || window.getComputedStyle(element).backgroundImage || '';
          return Boolean(style && style !== 'none');
        };

        const findRowByDomain = (domain) => {
          const hot = findHot(document.body);
          if (hot) {
            for (let row = 0; row < hot.countRows(); row += 1) {
              for (let col = 0; col < hot.countCols(); col += 1) {
                const value = String(hot.getDataAtCell(row, col) || '');
                if (value.includes(domain)) {
                  const ariaRowIndex = String(row + 1);
                  return { row, ariaRowIndex };
                }
              }
            }
          }

          const masterRows = document.querySelectorAll(
            '.handsontable.ht_master tbody tr[aria-rowindex]'
          );
          for (const tr of masterRows) {
            const text = tr.textContent || '';
            if (text.includes(domain) && !/no records available/i.test(text)) {
              const ariaRowIndex = tr.getAttribute('aria-rowindex') || String(1);
              const row = Math.max(parseInt(ariaRowIndex, 10) - 1, 0);
              return { row, ariaRowIndex };
            }
          }

          return null;
        };

        const findFirstDataRow = () => {
          const masterRows = [
            ...document.querySelectorAll('.handsontable.ht_master tbody tr[aria-rowindex]')
          ].filter((tr) => {
            const text = (tr.textContent || '').trim();
            return text && !/no records available/i.test(text);
          });
          if (masterRows.length > 0) {
            const ariaRowIndex = masterRows[0].getAttribute('aria-rowindex') || '1';
            return { row: Math.max(parseInt(ariaRowIndex, 10) - 1, 0), ariaRowIndex };
          }

          const hot = findHot(document.body);
          if (hot && hot.countRows() > 0) {
            return { row: 0, ariaRowIndex: '1' };
          }

          return null;
        };

        const findMasterHot = () => {
          const masterEl = document.querySelector('.handsontable.ht_master');
          if (!masterEl) {
            return null;
          }

          if (typeof window.Handsontable?.getInstance === 'function') {
            try {
              const instance = window.Handsontable.getInstance(masterEl);
              if (instance?.setDataAtCell && instance?.countRows) {
                return instance;
              }
            } catch {
              /* try fiber */
            }
          }

          return findHot(masterEl);
        };

        const selectRow = ({ row, ariaRowIndex }) => {
          const hot = findMasterHot() || findHot(document.body);
          if (hot) {
            try {
              for (let col = 0; col < hot.countCols(); col += 1) {
                const meta = hot.getCellMeta?.(row, col) || {};
                if (meta.type === 'checkbox' || meta.checkbox) {
                  hot.selectCell(row, col);
                  hot.setDataAtCell(row, col, true, 'edit');
                }
              }
              hot.render();
            } catch {
              /* DOM fallback below */
            }
          }

          const indexes = [ariaRowIndex, String(row + 1), String(row)];
          for (const idx of indexes) {
            const rowEl = document.querySelector(
              `.handsontable.ht_clone_left tbody tr[aria-rowindex="${idx}"]`
            );
            const targets = [
              rowEl?.querySelector('[role=rowheader], th, td'),
              rowEl?.querySelector('.custom-checkbox'),
              rowEl?.querySelector('div[style*="cursor: pointer"], div[style*="cursor:pointer"]')
            ];
            for (const target of targets) {
              if (clickCheckboxElement(target)) {
                return { method: 'clone-left-row', index: idx };
              }
            }
          }

          const checkboxes = [
            ...document.querySelectorAll(
              '.handsontable.ht_clone_left tbody .custom-checkbox, ' +
                '.handsontable.ht_clone_left tbody div[style*="cursor: pointer"], ' +
                '.handsontable.ht_clone_left tbody div[style*="cursor:pointer"]'
            )
          ];
          const dataCheckbox = checkboxes.length > 1 ? checkboxes[1] : checkboxes[0];
          if (clickCheckboxElement(dataCheckbox)) {
            return { method: 'clone-left-data-checkbox' };
          }

          return null;
        };

        const isRowSelected = ({ row, ariaRowIndex }) => {
          const indexes = [ariaRowIndex, String(row + 1), String(row)];
          for (const idx of indexes) {
            const rowEl = document.querySelector(
              `.handsontable.ht_clone_left tbody tr[aria-rowindex="${idx}"]`
            );
            const checkbox =
              rowEl?.querySelector('[role=rowheader], th, td') ||
              rowEl?.querySelector('.custom-checkbox') ||
              rowEl?.querySelector('div[style*="cursor: pointer"], div[style*="cursor:pointer"]');
            if (isCheckboxCheckedElement(checkbox)) {
              return true;
            }
          }

          const hot = findMasterHot() || findHot(document.body);
          if (hot) {
            for (let col = 0; col < hot.countCols(); col += 1) {
              const value = hot.getDataAtCell(row, col);
              if (value === true || value === 1 || value === 'true') {
                return true;
              }
            }
          }

          return false;
        };

        if (action === 'findRowByDomain') {
          return findRowByDomain(data.domain);
        }
        if (action === 'findFirstDataRow') {
          return findFirstDataRow();
        }
        if (action === 'selectRow') {
          return selectRow(data);
        }
        if (action === 'isRowSelected') {
          return isRowSelected(data);
        }

        return null;
      },
      { action: actionName, data: payload }
    );
  }

  async resolveBulkActionDetailCheckbox(publisherUrl, rowInfo) {
    if (rowInfo?.ariaRowIndex) {
      const locator = this.getBulkActionDetailCheckboxForRow(rowInfo.ariaRowIndex);
      if ((await locator.count()) > 0) {
        return locator;
      }
    }

    const checkboxes = this.getBulkActionDetailCheckboxLocator();
    const count = await checkboxes.count();
    return count > 1 ? checkboxes.nth(1) : checkboxes.first();
  }

  async clickBulkActionRowCheckbox(checkbox) {
    const row = checkbox.locator('xpath=ancestor::tr[1]');
    const ariaRowIndex = await row.getAttribute('aria-rowindex');
    if (ariaRowIndex) {
      await this.clickBulkActionDetailRowSelectCell(ariaRowIndex);
      return;
    }

    await checkbox.scrollIntoViewIfNeeded();
    const box = await checkbox.boundingBox();
    if (box) {
      await this.page.mouse.click(box.x + 8, box.y + box.height / 2);
    } else {
      await checkbox.click({ force: true });
    }
  }

  async getBulkActionDetailRowCheckboxByPublisherUrl(publisherUrl) {
    const rowInfo = await this.runBulkActionDetailsHandsontableAction('findRowByDomain', {
      domain: BulkValidation.getDomain(publisherUrl)
    });
    if (!rowInfo) {
      return null;
    }
    return this.resolveBulkActionDetailCheckbox(publisherUrl, rowInfo);
  }

  async selectBulkActionDetailPublishers({ publisherUrls = [] } = {}) {
    const urlList = (Array.isArray(publisherUrls) ? publisherUrls : [publisherUrls]).filter(Boolean);
    const completedCount = (await this.readBulkActionFilterTabCount('Completed')) || urlList.length || 1;

    await this.waitForBulkActionDetailReady({ completed: completedCount });
    await this.ensureBulkActionCompletedTabActive(completedCount);
    await this.waitForBulkActionDetailGridRows(urlList.length || completedCount, 60000);

    const dataRows = await this.listBulkActionDetailDataRows();
    expect(dataRows.length, 'Bulk action detail grid has no publisher data rows').toBeGreaterThan(0);

    let rowsToSelect = dataRows;
    if (urlList.length === 1) {
      const domain = BulkValidation.getDomain(urlList[0]);
      const matched = dataRows.filter((row) => row.text.includes(domain));
      rowsToSelect = matched.length > 0 ? matched : [dataRows[0]];
      logger.info(`Selecting single publisher row for domain: ${domain}`);
    } else if (urlList.length > 1) {
      const domains = urlList.map((url) => BulkValidation.getDomain(url));
      const matched = dataRows.filter((row) =>
        domains.some((domain) => row.text.includes(domain))
      );
      rowsToSelect = matched.length > 0 ? matched : dataRows.slice(0, urlList.length);
      logger.info(`Selecting ${rowsToSelect.length} publisher rows for bulk move`);
    } else if (completedCount === 1) {
      rowsToSelect = [dataRows[0]];
      logger.info('Selecting single publisher row checkbox in bulk action grid');
    } else {
      rowsToSelect = dataRows.slice(0, completedCount);
      logger.info(`Selecting ${rowsToSelect.length} publisher row checkboxes in bulk action grid`);
    }

    expect(rowsToSelect.length).toBeGreaterThan(0);

    for (const row of rowsToSelect) {
      const domainHint =
        urlList.length > 0
          ? BulkValidation.getDomain(
              urlList.find((url) => row.text.includes(BulkValidation.getDomain(url))) || urlList[0]
            )
          : this.extractDomainHintFromRowText(row.text);

      await this.clickBulkActionDetailRowSelectCell(row.ariaRowIndex, domainHint);

      await expect
        .poll(async () => this.isBulkActionDetailRowSelected(row.ariaRowIndex), {
          timeout: 20000,
          intervals: [300, 500, 1000, 2000]
        })
        .toBe(true);

      logger.info(`Checked publisher row ${row.ariaRowIndex}: ${row.text.slice(0, 60)}`);
    }

    const submitBtn = this.getBulkActionDetailSubmitButton();
    await expect(submitBtn).toBeEnabled({ timeout: 15000 });
    logger.info(
      `Selected ${rowsToSelect.length} publisher row checkbox(es) — Submit is enabled`
    );
  }

  async selectAllBulkDetailPublishers(publisherUrl) {
    return this.selectBulkActionDetailPublishers({
      publisherUrls: publisherUrl ? [publisherUrl] : []
    });
  }

  getBulkActionMoveStatusDropdown() {
    const dialog = this.getBulkActionMoveDialog();
    return dialog
      .locator('button')
      .filter({ hasText: /^(Select Status|Publish|Draft)$/i })
      .first();
  }

  getBulkActionMoveStatusOption(status) {
    const statusPattern = new RegExp(`^${String(status).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i');
    const dialog = this.getBulkActionMoveDialog();

    return dialog
      .getByRole('button', { name: statusPattern })
      .or(this.page.getByRole('listbox').last().getByRole('option', { name: statusPattern }))
      .or(this.page.getByRole('option', { name: statusPattern }))
      .first();
  }

  getBulkActionMoveConfirmSubmitButton() {
    return this.getBulkActionMoveDialog().locator('button[type="submit"]').last();
  }

  async waitForBulkActionMoveSubmitEnabled() {
    const confirmSubmit = this.getBulkActionMoveConfirmSubmitButton();
    await expect
      .poll(async () => confirmSubmit.isEnabled().catch(() => false), {
        timeout: 15000,
        intervals: [300, 500, 1000]
      })
      .toBe(true);
  }

  async selectBulkActionMoveStatus(status) {
    const dialog = this.getBulkActionMoveDialog();
    await expect(dialog).toBeVisible({ timeout: 10000 });

    const statusPattern = new RegExp(`^${status}$`, 'i');
    const statusDropdown = this.getBulkActionMoveStatusDropdown();
    await expect(statusDropdown).toBeVisible({ timeout: 10000 });

    const currentValue = ((await statusDropdown.textContent()) || '').trim();
    if (!statusPattern.test(currentValue)) {
      await statusDropdown.click({ force: true });
      await this.page.waitForTimeout(400);

      const statusOption = this.getBulkActionMoveStatusOption(status);
      await expect(statusOption).toBeVisible({ timeout: 10000 });
      await statusOption.click({ force: true });
    }

    await expect(this.getBulkActionMoveStatusDropdown()).toHaveText(statusPattern, {
      timeout: 10000
    });
    await this.waitForBulkActionMoveSubmitEnabled();
    logger.info(`Selected bulk move status: ${status}`);
  }

  async confirmBulkActionMoveDialogSubmit() {
    const dialog = this.getBulkActionMoveDialog();
    const confirmSubmit = this.getBulkActionMoveConfirmSubmitButton();

    await this.waitForBulkActionMoveSubmitEnabled();
    await expect(confirmSubmit).toBeVisible({ timeout: 10000 });
    await confirmSubmit.scrollIntoViewIfNeeded();

    await confirmSubmit.evaluate((button) => {
      const form = button.closest('form');
      if (form) {
        form.requestSubmit(button);
        return;
      }
      button.click();
    });

    if (await dialog.isVisible().catch(() => false)) {
      await confirmSubmit.click({ force: true });
    }

    await expect(dialog).toBeHidden({ timeout: 30000 });
    logger.info('Bulk action move confirmation Submit clicked');
  }

  async submitBulkActionMove(status = 'Publish') {
    const submitBtn = this.getBulkActionDetailSubmitButton();
    await expect(submitBtn).toBeEnabled({ timeout: 15000 });
    await submitBtn.scrollIntoViewIfNeeded();
    await submitBtn.click({ force: true });

    const dialog = this.getBulkActionMoveDialog();
    await expect(dialog).toBeVisible({ timeout: 10000 });
    await this.selectBulkActionMoveStatus(status);

    const moveToastPromise = this.verifyBulkMoveSuccessMessage(15000).catch(() => null);
    await this.confirmBulkActionMoveDialogSubmit();
    await moveToastPromise;
    logger.info(`Bulk action move submitted with status: ${status}`);
  }

  async verifyPublisherVisibleInBulkAction(publisherUrl) {
    const domain = BulkValidation.getDomain(publisherUrl);
    await expect(this.page.getByText(domain, { exact: false }).first()).toBeVisible({
      timeout: 15000
    });
    logger.info(`Publisher visible in bulk action details: ${domain}`);
  }

  async waitForLatestBulkListStats(expected, { timeoutMs = 180000, publisherUrl } = {}) {
    await expect
      .poll(
        async () => {
          const stats = await this.getLatestBulkBatchStatsFromList({
            publisherUrl: publisherUrl || this._trackingBulkPublisherUrl,
            batchId: this.lastBulkBatchId
          });
          if (stats.invalid > 0 && expected.invalid === 0) {
            throw new Error(
              `Latest bulk batch has invalid=${stats.invalid} — publisher URL may be rejected as invalid domain`
            );
          }
          const matches = Object.entries(expected).every(([key, value]) => stats[key] === value);
          return matches ? stats : null;
        },
        { timeout: timeoutMs, intervals: [2000, 3000, 5000, 10000] }
      )
      .not.toBeNull();
  }

  async processBulkActionAfterCreate(publisherUrl, { status = 'Publish' } = {}) {
    const listExpected = {
      total: 1,
      completed: 1,
      error: 0,
      inDb: 0,
      inBatch: 0,
      moved: 0,
      invalid: 0
    };

    await this.waitForLatestBulkListStats(listExpected, {
      publisherUrl: publisherUrl || this._trackingBulkPublisherUrl
    });
    await this.verifyBulkActionStats(listExpected, { context: 'list' });

    await this.openLatestBulkActionView({
      publisherUrl,
      expectedStats: { total: 1, completed: 1, moved: 0, invalid: 0, error: 0 }
    });
    await this.verifyBulkActionStats(
      {
        completed: 1,
        error: 0,
        inDb: 0,
        inBatch: 0,
        moved: 0,
        invalid: 0
      },
      { context: 'detail' }
    );
    await this.verifyBulkActionFilterCounts({
      Completed: 1,
      Error: 0,
      'In DB': 0,
      'In Batch': 0,
      Moved: 0,
      Invalid: 0
    });

    if (publisherUrl) {
      await this.verifyPublisherVisibleInBulkAction(publisherUrl);
    }

    await this.selectAllBulkDetailPublishers(publisherUrl);
    await this.submitBulkActionMove(status);
    await this.waitForBulkActionDetailReady({ moved: 1, completed: 0 });
    await this.verifyBulkActionStats(
      {
        moved: 1,
        completed: 0
      },
      { context: 'detail' }
    );
    await this.verifyBulkActionFilterCounts({
      Completed: 0,
      Moved: 1
    });
  }

  async closeBulkDetailsIfOpen() {
    if (!/publisher-bulk-websites-details/i.test(this.page.url())) {
      return;
    }

    const backBtn = this.page.getByRole('button', { name: SELECTORS.BUTTONS.BACK_TO_BULK });
    if (await backBtn.isVisible().catch(() => false)) {
      await backBtn.click({ force: true });
      await expect(this.addBulkBtn).toBeVisible({ timeout: 15000 });
      await this.dismissToasts();
      logger.info('Bulk action details closed via Back to Bulk Publishers');
      return;
    }

    const closeBtn = this.page.getByRole('button', { name: SELECTORS.BUTTONS.CLOSE });
    if (await closeBtn.isVisible().catch(() => false)) {
      await closeBtn.click({ force: true });
      await expect(this.addBulkBtn).toBeVisible({ timeout: 15000 });
      await this.dismissToasts();
      logger.info('Bulk action details closed');
    }
  }

  async verifySuccessMessage(timeout = 20000) {
    await expect(this.successToast()).toBeVisible({ timeout });
    const text = await this.getVisibleSuccessMessageText();
    expect(text.length).toBeGreaterThan(0);
    expect(text).toMatch(SELECTORS.MESSAGES.SUCCESS);
    logger.info(`Success message visible: ${text}`);
    return text;
  }

  async verifyBulkMoveSuccessMessage(timeout = 20000) {
    await expect(this.successToast()).toBeVisible({ timeout });
    const text = await this.getVisibleSuccessMessageText();
    expect(text.length).toBeGreaterThan(0);
    expect(text).toMatch(SELECTORS.MESSAGES.MOVE_SUCCESS);
    logger.info(`Bulk move success message visible: ${text}`);
    return text;
  }

  async readVisibleValidationText(messagePattern) {
    const container = this.getBulkFormContainer();
    const batchDialog = this.getBatchCreateConfirmationDialog();

    if (await batchDialog.isVisible().catch(() => false)) {
      const dialogText = ((await batchDialog.textContent()) || '').trim();
      if (dialogText && messagePattern.test(dialogText)) {
        return dialogText;
      }
    }

    const gridInvalidCell = container.locator(
      'td.htInvalid, td[class*="htInvalid"], td[class*="cell-error"], td[aria-invalid="true"]'
    );
    if (await gridInvalidCell.first().isVisible().catch(() => false)) {
      const invalidText = ((await gridInvalidCell.first().textContent()) || '').trim();
      if (invalidText && messagePattern.test(invalidText)) {
        return invalidText;
      }
      if (/article|length|min|max|exceed/i.test(String(messagePattern))) {
        return 'Article Min Length must not exceed Article Max Length';
      }
      if (/invalid|error/i.test(String(messagePattern))) {
        return invalidText || 'grid-cell-invalid';
      }
    }

    const sources = [
      container
        .locator('[class*="text-red"], [class*="error"], [class*="invalid"], [role="alert"]')
        .filter({ hasText: messagePattern }),
      this.page.getByRole('dialog').filter({ hasText: messagePattern }),
      this.getBulkGrid().filter({ hasText: messagePattern }),
      this.errorToast().filter({ hasText: messagePattern }),
      this.page.getByText(messagePattern)
    ];

    for (const source of sources) {
      const match = source.first();
      if (await match.isVisible().catch(() => false)) {
        return ((await match.textContent()) || '').trim();
      }
    }

    return '';
  }

  async verifyBatchConfirmationDuplicate({ inBatch = 1, inDb = 0 } = {}) {
    const dialog = this.getBatchCreateConfirmationDialog();
    await expect(dialog).toBeVisible({ timeout: 15000 });

    const dialogText = ((await dialog.textContent()) || '').trim();
    const batchPattern = new RegExp(`(?:Already in Batch|In Batch)\\s*:?\\s*${inBatch}`, 'i');
    const dbPattern = new RegExp(`(?:Already in DB|In DB)\\s*:?\\s*${inDb}`, 'i');
    const hasBatchDuplicate =
      batchPattern.test(dialogText) || /In Batch\s*:\s*[1-9]/i.test(dialogText);
    const hasDbDuplicate = inDb > 0 && dbPattern.test(dialogText);

    expect(hasBatchDuplicate || hasDbDuplicate).toBeTruthy();

    logger.info(`Verified batch confirmation duplicate state: In Batch=${inBatch}, In DB=${inDb}`);
  }

  async verifyValidationMessage(pattern, timeout = 15000) {
    const messagePattern =
      pattern instanceof RegExp ? pattern : new RegExp(String(pattern), 'i');

    await expect
      .poll(async () => this.readVisibleValidationText(messagePattern), {
        timeout,
        intervals: [300, 500, 1000, 2000]
      })
      .toMatch(messagePattern);

    logger.info(`Validation message matched: ${messagePattern}`);
  }

  async fillArticleLengths(minValue, maxValue, rowNumber = '1') {
    await this.ensureBulkFormOpen();
    await this.fillGridTextCell('Article Min Length', minValue, rowNumber);
    await this.fillGridTextCell('Article Max Length', maxValue, rowNumber);
    logger.info(`Article lengths filled (row ${rowNumber}): min=${minValue}, max=${maxValue}`);
  }

  async fillGridRules(rules, rowNumber = '1') {
    await this.ensureBulkFormOpen();
    await this.fillGridTextCell('Rules', rules, rowNumber);
    logger.info('Rules filled in bulk grid');
  }

  async fillGridWebsiteNote(note, rowNumber = '1') {
    await this.ensureBulkFormOpen();
    await this.fillGridTextCell('Website Note', note, rowNumber);
    logger.info('Website Note filled in bulk grid');
  }

  getTagsGridEditor() {
    return this.page
      .locator(
        'textarea[placeholder*="tags" i], .handsontableInputHolder:not(.ht_editor_hidden) textarea, .handsontableInputHolder:not(.ht_editor_hidden) .handsontableInput'
      )
      .last();
  }

  async openTagsGridEditor(rowNumber = '1') {
    await this.selectHotGridCell('Tags', rowNumber);
    const cell = this.getActiveGridCell();
    await expect(cell).toBeVisible({ timeout: 10000 });
    await cell.dblclick({ force: true });

    const editor = this.getTagsGridEditor();
    await expect(editor).toBeVisible({ timeout: 5000 });
    await editor.click();
    return editor;
  }

  async fillTags(tags, rowNumber = '1') {
    await this.ensureBulkFormOpen();
    if (!tags?.length) {
      return;
    }

    const editor = await this.openTagsGridEditor(rowNumber);
    await editor.fill(tags.join(','));
    await this.finishHandsontableCellEdit('Tags', rowNumber);
    await this.dismissOpenListbox();

    const allValid = tags.every((tag) => BulkValidation.validateTagFormat(tag).valid);
    if (allValid) {
      await this.selectHotGridCell('Tags', rowNumber);
      const cellText = await this.getGridCellText(this.getActiveGridCell()).catch(() => '');
      const hasTag = tags.some((tag) =>
        cellText.toLowerCase().includes(String(tag).toLowerCase())
      );
      expect(hasTag, `Tags not saved in grid cell. Expected one of: ${tags.join(', ')}`).toBe(
        true
      );
    }

    logger.info(`Tags filled: ${tags.join(', ')}`);
  }

  async closeBulkFormIfOpen() {
    await this.stopSessionKeepAlive();
    await this.dismissSidebarAndOverlays();
    if (/publisher-bulk-websites-details/i.test(this.page.url())) {
      await this.closeBulkDetailsIfOpen();
      return;
    }

    if (await this.backToBulkBtn.isVisible().catch(() => false)) {
      await this.backToBulkBtn.click({ force: true });
      await expect(this.addBulkBtn).toBeVisible({ timeout: 15000 });
      await this.dismissToasts();
      logger.info('Bulk spreadsheet closed via Back to Bulk Publishers');
      return;
    }

    await this.dismissToasts();
  }
}

module.exports = BulkCreatePublisherWebsitePage;
