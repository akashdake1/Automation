module.exports = {
  NAV: {
    BULK_UPDATE_PUBLISHERS: /^[•\s]*Bulk Update Publishers$/i,
    BULK_UPDATE_PATH: '/gpl/publisher-bulk-update-website',
    BULK_UPDATE_PATHS: [
      '/gpl/publisher-bulk-update-website',
      '/gpl/bulk-update-publishers',
      '/gpl/publisher-bulk-update',
      '/gpl/bulk-update'
    ],
    BULK_UPDATE_DETAIL_PATHS: (id) => [
      `/gpl/publisher-bulk-update-website/details/${id}`,
      `/gpl/publisher-bulk-update-website/${id}`,
      `/gpl/publisher-bulk-update-website-details/${id}`,
      `/gpl/bulk-publishers-details/${id}`
    ]
  },
  GRID: {
    SELECTION_TOOLBAR: /websites?\s+selected/i,
    AI_SUGGESTION_BTN: /^ai suggestion$/i,
    BULK_COPY_WEBSITE_BTN: /^copy website$/i,
    STATUS_ACTION_BTN: /^status$/i,
    COPY_SUCCESS_TOAST: /copied|copy success|websites? copied/i
  },
  DRAWER: {
    ROOT: '[role="dialog"], .bulk-edit-drawer.p-sidebar, [role="presentation"]',
    ROOT_TITLE: /submit website here/i,
    WEBSITE_INPUT:
      'textarea[placeholder*="Websites" i], input[placeholder*="Websites" i], textarea, input[type="text"]',
    SELECT_FIELD_LABEL: /^select field/i,
    NEW_VALUE_LABEL: /^new value/i,
    SUBMIT: /^(submit|update|save)$/i,
    CONFIRM_SUBMIT: /^(update|confirm|yes|submit)$/i,
    CLOSE: /close/i,
    CANCEL: /^cancel$/i,
    BULK_UPDATE_CONFIRMATION: /bulk update confirmation/i,
    UNCHANGED_CONFIRMATION: /unchanged confirmation/i,
    DISABLE_REASON_LABEL: /disable reason/i,
    DISABLE_REASON_PLACEHOLDER: /enter disable reason/i,
    REASON_LABEL: /^reason$/i,
    REASON_PLACEHOLDER: /enter.*reason/i,
    BLACKLIST_REASON_LABEL: /^reason$/i,
    BLACKLIST_REASON_PLACEHOLDER: /enter reason/i,
    TAGS_PLACEHOLDER: /enter tags.*press enter/i,
    BULK_UPDATE_PRICE_TITLE: /Bulk Update/i,
    PRICE_TYPE_LABEL: /^Price Type/i
  },
  FIELDS: {
    STATUS: 'Status',
    LINK_TYPE: 'Link Type',
    LINK_VALIDITY: 'Link Validity',
    ESTIMATED_DAYS: 'Estimated Days',
    BACKLINKS: 'Backlinks',
    PRIMARY_LANGUAGE: 'Primary Language',
    TAGS: 'Tags',
    PRICE: 'Price',
    VENDOR_NAME: 'Vendor Name',
    ONLY_LINK_INSERTION: 'Only Link Insertion Allowed',
    WRITING_SERVICE_NOT_ALLOWED: 'Writing Service Not Allowed',
    FOREIGN_ANCHOR_TEXT: 'Foreign Anchor Text Allowed',
    DISCOURAGE_SEARCH_ENGINES: 'Is Discourage Search Engines',
    ARTICLE_MIN_MAX: 'Article Min Max Length',
    ARTICLE_MIN: 'Article Min Length',
    ARTICLE_MAX: 'Article Max Length',
    RULES: 'Rules',
    WEBSITE_NOTE: 'Website Note',
    BLACKLISTED: 'Blacklisted'
  },
  FIELD_INPUT_TYPES: {
    'Link Validity': 'dropdown',
    'Primary Language': 'dropdown',
    'Vendor Name': 'vendor',
    Rules: 'richtext',
    Blacklisted: 'blacklisted',
    'Estimated Days': 'numeric',
    Backlinks: 'numeric',
    Price: 'price',
    'Article Min Length': 'numeric',
    'Article Max Length': 'numeric',
    'Article Min Max Length': 'articleMinMax',
    Tags: 'tags',
    'Website Note': 'websiteNote',
    'Only Link Insertion Allowed': 'checkbox',
    'Writing Service Not Allowed': 'checkbox',
    'Foreign Anchor Text Allowed': 'checkbox',
    'Is Discourage Search Engines': 'checkbox'
  },
  /** Accessible names on New Value checkboxes (can differ from Select Field labels). */
  CHECKBOX_LABELS: {
    'Only Link Insertion Allowed': /Only Link Insertion Allowed/i,
    'Writing Service Not Allowed': /Writing Service(?: is)? not Allowed/i,
    'Foreign Anchor Text Allowed': /Foreign Anchor Text Allowed/i,
    'Is Discourage Search Engines': /Is Discourage Search Engines/i,
    Blacklisted: /Blacklisted/i
  },
  COLUMN_MAP: {
    Status: 'Page Status',
    'Link Type': 'Link Types',
    'Link Validity': 'Link Validity',
    'Estimated Days': 'TAT',
    Backlinks: 'BL',
    'Primary Language': 'Primary Language',
    Tags: 'Tags',
    Price: 'Price',
    'Vendor Name': 'Vendors',
    'Only Link Insertion Allowed': 'OLIA',
    'Writing Service Not Allowed': 'WSNA',
    'Foreign Anchor Text Allowed': 'FATA',
    'Is Discourage Search Engines': 'IDSE',
    'Article Min Max Length': 'Min-Max Words',
    'Article Min Length': 'Min-Max Words',
    'Article Max Length': 'Min-Max Words',
    Rules: 'Rules',
    'Website Note': 'Website Note',
    Blacklisted: 'Blacklisted'
  },
  /** Audit detail "Updated Field" values (often snake_case) for checkbox/boolean fields. */
  AUDIT_FIELD_ALIASES: {
    Status: [/status/i, /page status/i],
    'Link Type': [/link type/i, /link types/i],
    'Link Validity': [/link validity/i],
    'Estimated Days': [/estimated days/i, /tat/i],
    Backlinks: [/backlinks/i, /\bbl\b/i],
    'Primary Language': [/primary language/i],
    Tags: [/^tags$/i],
    Price: [/price/i],
    'Vendor Name': [/vendor/i],
    Rules: [/rules/i],
    'Only Link Insertion Allowed': [/only_link_insertion/i, /olia/i, /only link insertion/i],
    'Writing Service Not Allowed': [/writing_service/i, /wsna/i, /writing service/i],
    'Foreign Anchor Text Allowed': [/foreign_anchor/i, /fata/i, /foreign anchor/i],
    'Is Discourage Search Engines': [/is_discourage_search/i, /idse/i, /discourage search/i],
    Blacklisted: [/blacklisted/i],
    'Article Min Max Length': [/article min[- ]?max length/i],
    'Article Min Length': [/article min length/i],
    'Article Max Length': [/article max length/i],
    'Website Note': [/website note/i, /website_note/i]
  },
  BULK_UPDATE: {
    ADDED_BY_ME_TAB: /added by me/i,
    VIEW_BUTTON: /^view$/i,
    NOT_FOUND_PAGE: /oops|page is not found|not founded/i,
    DETAIL_BREADCRUMB: /bulk publishers details|bulk edit #/i,
    UPDATED_FIELD: /updated field/i,
    OLD_VALUE: /old value/i,
    NEW_VALUE: /new value/i,
    UPDATED_BY: /updated by/i,
    ARTICLE_MIN_MAX_OLD_MIN: /O\s*A\s*Min\s*Length/i,
    ARTICLE_MIN_MAX_NEW_MIN: /N\s*A\s*Min\s*Length/i,
    ARTICLE_MIN_MAX_OLD_MAX: /O\s*A\s*Max\s*Length/i,
    ARTICLE_MIN_MAX_NEW_MAX: /N\s*A\s*Max\s*Length/i,
    VENDOR_DETAIL_WEBSITE: /^website$/i,
    VENDOR_DETAIL_OLD_VENDOR: /^old vendor name$/i,
    VENDOR_DETAIL_NEW_VENDOR: /^new vendor name$/i
  },
  MESSAGES: {
    SUCCESS:
      /bulk update|updated successfully|successfully updated|websites? (updated|saved)|update (completed|successful)|saved successfully|success/i,
    DUPLICATE_UPDATE: /unchanged|already|duplicate|no change|same value/i
  },
  VALIDATION: {
    GENERIC_ERROR: /error|failed|invalid|required/i
  },
  STATUS_TABS: {
    ALL: /^all$/i,
    PUBLISH: /^publish$/i,
    DISABLE: /^disable$/i,
    DRAFT: /^draft$/i
  }
};
