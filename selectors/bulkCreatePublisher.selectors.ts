module.exports = {
  NAV: {
    GPL_PUBLISHERS: /GPL Publishers/i,
    BULK_CREATE_PUBLISHERS: /^[•\s]*Bulk Create Publishers$/i,
    BULK_CREATE_PATH: '/gpl/publisher-bulk-websites',
    BULK_CREATE_PATHS: ['/gpl/publisher-bulk-websites']
  },
  BUTTONS: {
    ADD_BULK: /add bulk/i,
    BACK_TO_BULK: /back to bulk publishers/i,
    SUBMIT: /^submit$/i,
    VIEW: /^view$/i,
    CLOSE: /^close$/i,
    CLEAR: /^clear$/i
  },
  TABS: {
    ALL: /^all$/i,
    ADDED_BY_ME: /added by me/i
  },
  BULK_ACTION: {
    MOVE_DIALOG: /ready to move confirmation/i,
    SELECT_STATUS: /^select status$/i
  },
  STATUS: {
    PUBLISH: /^publish$/i,
    DRAFT: /^draft$/i
  },
  GRID: {
    HEADING: /Add Websites/i,
    PUBLISHERS_COLUMN: /^Publishers$/i
  },
  MESSAGES: {
    SUCCESS: /created|success|successfully|saved|added/i,
    MOVE_SUCCESS: /websites?\s+created\s+successfully|moved\s+successfully|success/i,
    DUPLICATE_URL: /duplicate|already exists|unique|url.*exist|already in db|in batch:\s*[1-9]/i,
    DOMAIN_MISMATCH: /domain.*match|sample.*domain|publisher.*domain/i,
    INVALID_TAG: /tag|invalid.*character|lowercase|hyphen/i,
    ARTICLE_LENGTH: /must not exceed|min.*max|article.*length|greater than.*max/i
  },
  PRICING_SECTIONS: [
    'CBD',
    'Crypto',
    'Casino',
    'Link Insertions',
    'Sidebar Footer',
    'Foreign Language',
    'CBD Link Insertion',
    'Casino Link Insertion',
    'Crypto Link Insertion',
    'Foreign Language (Gray)',
    '3 Month Sidebar Footer',
    '6 Month Sidebar Footer',
    '12 Month Sidebar Footer',
    'Test Addon',
    'Test Text'
  ],
  FIELDS: {
    PUBLISHER_URL: /Publisher URL/i,
    VENDORS: /Vendors?/i,
    LINK_TYPE: /Link Type/i,
    LINK_VALIDITY: /Link Validity/i,
    ESTIMATED_DAYS: /Estimated Days/i,
    BACKLINKS: /Backlinks|No\.?\s*Backlinks/i,
    PRIMARY_LANGUAGE: /Primary Language/i,
    SECONDARY_LANGUAGE: /Secondary Language/i,
    PRIMARY_CATEGORY: /Primary Category/i,
    CATEGORIES: /Categories/i,
    VENDOR_TYPE: /Vendor Type/i,
    ACTUAL_CURRENCY: /Actual Currency/i,
    PAYABLE: /Payable/i,
    ADMIN_PRICE: /Admin Price/i,
    BUYER_PRICE: /Buyer Price/i,
    RESELLER_PRICE: /Reseller Price/i,
    SAMPLE_LINK: /Sample Link/i,
    TAGS: /Tags/i,
    ARTICLE_MIN: /Article Min Length/i,
    ARTICLE_MAX: /Article Max Length/i,
    GOOGLE_NEWS: /Google News/i,
    PREMIUM: /Premium/i,
    MARK_AS_SPONSORED: /Mark As Sponsored/i,
    ONLY_LINK_INSERTION: /Only Link Insertion Allowed/i,
    WRITING_SERVICE_NOT_ALLOWED: /Writing Service is not Allowed/i,
    FOREIGN_ANCHOR_TEXT: /Foreign Anchor Text Allowed/i,
    DISCOURAGE_SEARCH_ENGINES: /Is Discourage Search Engines/i,
    RULES: /Rules/i,
    WEBSITE_NOTE: /Website Note/i
  }
};
