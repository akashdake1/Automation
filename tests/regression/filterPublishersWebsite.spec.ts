const { test } = require('../../fixtures/testFixtures');
const PublishersWebsitePage = require('../../pages/PublishersWebsitePage');
const { loginToApp } = require('../../utils/loginHelper');
const SELECTORS = require('../../selectors/publishersWebsite.selectors');

test.describe('Publishers Website Filters @regression', () => {
  test('REG_PUB_002 - Verify Publishers Website filter fields are displayed and functional', async ({
    page
  }) => {
    test.setTimeout(360000);
    const publishersPage = new PublishersWebsitePage(page);
    const metrics = SELECTORS.FILTERS.METRICS;
    const dropdowns = SELECTORS.FILTERS.DROPDOWNS;

    await test.step('Login to the application', async () => {
      await loginToApp(page);
    });

    await test.step('Navigate to Publishers Website via Home → GPL Publishers sidebar', async () => {
      await publishersPage.navigateToPublishersWebsite();
    });

    await test.step('Open the Filter panel', async () => {
      await publishersPage.openFilterPanel();
    });

    await test.step('Verify basic filters', async () => {
      await publishersPage.verifyFilterLabelVisible('Site ID');
      await publishersPage.fillSiteIdFilter('12345');
      await publishersPage.verifyVendorsFilterVisible();
    });

    await test.step('Verify metrics range filters', async () => {
      const metricChecks = [
        ['DA', metrics.DA_MIN, metrics.DA_MAX],
        ['PA', metrics.PA_MIN, metrics.PA_MAX],
        ['SS', metrics.SS_MIN, metrics.SS_MAX],
        ['DR', metrics.DR_MIN, metrics.DR_MAX],
        ['Keywords', metrics.KEYWORDS_MIN, metrics.KEYWORDS_MAX],
        ['Traffic', metrics.TRAFFIC_MIN, metrics.TRAFFIC_MAX],
        ['Rank', metrics.RANK_MIN, metrics.RANK_MAX],
        ['Authority Score', metrics.AUTHORITY_SCORE_MIN, metrics.AUTHORITY_SCORE_MAX],
        ['CF', metrics.CF_MIN, metrics.CF_MAX],
        ['TF', metrics.TF_MIN, metrics.TF_MAX],
        ['General TAT', metrics.TAT_MIN, metrics.TAT_MAX],
        ['Min-Max Words', metrics.WORDS_MIN, metrics.WORDS_MAX]
      ];

      for (const [, minSelector, maxSelector] of metricChecks) {
        await publishersPage.verifyFilterMetricRange(minSelector, maxSelector);
      }
    });

    await test.step('Verify dropdown filters', async () => {
      const dropdownChecks = [
        ['Languages', dropdowns.LANGUAGES],
        ['Primary Language', dropdowns.PRIMARY_LANGUAGE],
        ['Categories', dropdowns.CATEGORIES],
        ['Primary Category', dropdowns.PRIMARY_CATEGORY],
        ['TLDs', dropdowns.TLDS],
        ['Link Type', dropdowns.LINK_TYPE],
        ['Link Validity', dropdowns.LINK_VALIDITY],
        ['Page Status', dropdowns.PAGE_STATUS],
        ['Backlinks', dropdowns.BACKLINKS],
        ['Tags', dropdowns.TAGS],
        ['Updated By', dropdowns.UPDATED_BY],
        ['Created By', dropdowns.CREATED_BY],
        ['Foreign Anchor Text Allowed', dropdowns.FOREIGN_ANCHOR_TEXT],
        ['Semrush Country Wise Traffic', dropdowns.SEMRUSH_COUNTRIES]
      ];

      for (const [label, buttonName] of dropdownChecks) {
        await publishersPage.verifyFilterDropdownOpens(buttonName, label);
      }
    });

    await test.step('Verify boolean-style filter dropdowns', async () => {
      const booleanDropdownChecks = [
        ['Adsy', dropdowns.ADSY],
        ['Google News', dropdowns.GOOGLE_NEWS],
        ['Google Index', dropdowns.GOOGLE_INDEX],
        ['Is Discourage Search Engines', dropdowns.DISCOURAGE_SEARCH],
        ['Premium', dropdowns.PREMIUM],
        ['Sponsored', dropdowns.SPONSORED],
        ['Only Link Insertion Allowed', dropdowns.ONLY_LINK_INSERTION],
        ['Writing Service is not Allowed', dropdowns.WRITING_SERVICE_NOT_ALLOWED]
      ];

      for (const [label, buttonName] of booleanDropdownChecks) {
        await publishersPage.verifyFilterDropdownOpens(buttonName, label);
      }
    });

    await test.step('Verify addon price filters', async () => {
      await publishersPage.scrollFilterPanelToText('Addon Price Filters');
      await publishersPage.verifyFilterDropdownOpens(dropdowns.ADDON, 'Addon');
      await publishersPage.verifyFilterDropdownOpens(dropdowns.PRICE_TYPE, 'Price Type');
      await publishersPage.verifyFilterLabelVisible('Price Range');
      await publishersPage.verifyFilterRangeByLabel('Price Range');
    });

    await test.step('Verify Semrush traffic value filters', async () => {
      await publishersPage.verifyFilterLabelVisible('Semrush Country Wise Traffic');
      await publishersPage.verifyFilterDropdownOpens(
        dropdowns.SEMRUSH_PERCENTAGE,
        'Semrush Country Wise Traffic'
      );

      const block = publishersPage.getFilterBlockByLabel('Semrush Country Wise Traffic');
      const minInput = block.locator('input[placeholder="Min"]').first();
      const maxInput = block.locator('input[placeholder="Max"]').first();

      await minInput.fill('1');
      await maxInput.fill('99');
    });

    await test.step('Verify date filters', async () => {
      await publishersPage.verifyFilterLabelVisible('Created At');
      await publishersPage.verifyFilterDatePicker(0);
      await publishersPage.verifyFilterLabelVisible('Updated At');
      await publishersPage.verifyFilterDatePicker(1);
    });

    await test.step('Verify action buttons', async () => {
      await publishersPage.verifyFilterActionButtons();
    });
  });
});
