module.exports = {
  NAV: {
    GPL_PUBLISHERS: /GPL Publishers/i,
    PRICES_ADMIN: /^[•\s]*Prices \(Admin\)$/i,
    PRICES_ADMIN_PATH: '/gpl/prices-admin',
    PRICES_ADMIN_PATHS: [
      '/gpl/prices-admin',
      '/gpl/prices',
      '/gpl/admin-prices',
      '/gpl/publisher-prices-admin'
    ]
  },
  BUTTONS: {
    ADD_PRICE: /add price/i,
    EDIT_PRICE: /edit price/i,
    DELETE_PRICE: /delete price/i,
    CREATE: /^create$/i,
    UPDATE: /^update(\s+price)?$/i,
    SAVE: /^save$/i,
    DELETE: /^delete(\s+price)?$/i,
    CANCEL: /cancel/i,
    CLOSE: /close/i
  },
  GRID: {
    SEARCH: /Search here/i,
    ADMIN_PRICE_COLUMN: /Admin Price/i,
    BUYER_PRICE_COLUMN: /Buyer Price/i,
    RESELLER_PRICE_COLUMN: /Reseller Price/i,
    ACTION_COLUMN: /^Action$/i,
    DATA_ROW_NAME: /^Row \d+$/i
  },
  FIELDS: {
    ADMIN_PRICE: /^Admin Price$/i,
    BUYER_PRICE: /^Buyer Price$/i,
    RESELLER_PRICE: /^Reseller Price$/i,
    ADMIN_PRICE_PLACEHOLDER: /Enter Admin Price here/i,
    BUYER_PRICE_PLACEHOLDER: /Enter Buyer Price here/i,
    RESELLER_PRICE_PLACEHOLDER: /Enter Reseller Price here/i
  },
  DIALOG: {
    ADD_PRICE_TITLE: /Add Price/i,
    PRICE_FORM_TITLE: /Add Price|Update Price|Edit Price/i,
    DELETE_CONFIRMATION: /Delete Price|delete confirmation|Are you sure.*delete/i
  },
  TOAST: {
    CREATED:
      /price.{0,30}(created|saved|added).{0,30}successfully|successfully.{0,30}(created|saved|added)/i,
    UPDATED: /price.{0,30}updated.{0,30}successfully|successfully.{0,30}updated/i,
    DELETED: /price.{0,30}deleted.{0,30}successfully|successfully.{0,30}deleted/i,
    DUPLICATE: /duplicate|already exists|not allowed/i
  }
};
