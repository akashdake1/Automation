module.exports = {
  NAV: {
    GPL_PUBLISHERS: /GPL Publishers/i,
    VENDORS: /^[•\s]*Vendors$/i,
    VENDORS_PATH: '/gpl/vendors',
    VENDORS_PATHS: ['/gpl/vendors', '/gpl/vendor', '/gpl/publisher-vendors']
  },
  BUTTONS: {
    ADD_VENDOR: /add vendor/i,
    CREATE: /^create$/i,
    UPDATE: /^update(\s+vendor)?$/i,
    SAVE: /^save$/i,
    DELETE: /^delete$/i,
    CANCEL: /cancel/i,
    CLOSE: /close/i,
    SELECT_TYPE: /Select Type/i,
    SELECT_PAYMENT_METHOD: /Select Payment Method/i
  },
  GRID: {
    SEARCH: /Search Vendor name, email and contact channel/i,
    VENDOR_NAME_COLUMN: /Vendor Name/i,
    ACTION_COLUMN: /^Action$/i,
    DATA_ROW_NAME: /^Row \d+$/i,
    RESULTS_TEXT: /Showing \d+-\d+ of \d+ Results/i
  },
  FIELDS: {
    VENDOR_NAME_LABEL: /Vendor Name/i,
    VENDOR_NAME_INPUT: /Enter Vendor Name here/i,
    CONTACT_CHANNEL: /Contact Channel/i,
    PRIMARY_EMAIL_LABEL: /Primary Email/i,
    PRIMARY_EMAIL_INPUT: /Enter Primary Email here/i,
    TYPE_LABEL: /^Type\s*\*?$/i,
    WHATSAPP_LABEL: /WhatsApp/i,
    WHATSAPP_INPUT: /^Whatsapp$/i,
    FACEBOOK_LABEL: /Facebook/i,
    FACEBOOK_INPUT: /^Facebook$/i,
    MS_TEAMS_LABEL: /Ms Teams/i,
    MS_TEAMS_INPUT: /Microsoft Teams/i,
    PHONE_LABEL: /Phone/i,
    PHONE_INPUT: /^Phone$/i,
    PAYPAL_LABEL: /Paypal/i,
    PAYPAL_INPUT: /^Paypal$/i,
    TELEGRAM_LABEL: /Telegram/i,
    TELEGRAM_INPUT: /^Telegram$/i,
    MASTER_SHEET_LABEL: /Master Sheet/i,
    MASTER_SHEET_INPUT: /^Master Sheet$/i,
    PAYMENT_METHOD_LABEL: /Payment Method/i,
    NOTE_LABEL: /^Note\s*\*?$/i,
    NOTE_INPUT: /Enter Text here/i
  },
  CONTACT_CHANNEL_OPTIONS: ['Email', 'MS Team'],
  DROPDOWN: {
    TYPE_VALUES: ['Admin', 'Select Type'],
    PAYMENT_VALUES: ['PayPal', 'Select Payment Method']
  },
  DIALOG: {
    ADD_VENDOR_TITLE: /Add Vendor/i,
    VENDOR_FORM_TITLE: /Add Vendor|Update Vendor|Edit Vendor/i,
    DELETE_CONFIRMATION: /delete confirmation/i
  },
  TOAST: {
    SUCCESS:
      /vendor.{0,30}(created|saved|added|updated|deleted).{0,30}successfully|successfully.{0,30}(created|saved|added|updated|deleted)/i,
    CREATED:
      /vendor.{0,30}(created|saved|added).{0,30}successfully|successfully.{0,30}(created|saved|added)/i,
    UPDATED: /vendor.{0,30}updated.{0,30}successfully|successfully.{0,30}updated/i,
    DELETED: /vendor.{0,30}deleted.{0,30}successfully|successfully.{0,30}deleted/i,
    DUPLICATE: /duplicate|already exists|not allowed/i
  },
  VALIDATION: {
    DUPLICATE_EMAIL: /duplicate|already exists|not allowed/i
  }
};
