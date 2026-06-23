module.exports = {
  NAV: {
    GPL_PUBLISHERS: /GPL Publishers/i,
    ADDON: /^[•\s]*Addon$/i,
    ADDON_PATH: '/gpl/addon',
    ADDON_PATHS: ['/gpl/addon', '/gpl/addons', '/gpl/addon-list']
  },
  BUTTONS: {
    ADD_ADDON: /add addon/i,
    EDIT_ADDON: /edit addon/i,
    DELETE_ADDON: /delete addon/i,
    CREATE: /^create$/i,
    UPDATE: /^update(\s+addon)?$/i,
    SAVE: /^save$/i,
    DELETE: /^delete(\s+addon)?$/i,
    CANCEL: /cancel/i,
    CLOSE: /close/i,
    SELECT_TYPE: /Select Type|Type/i
  },
  GRID: {
    SEARCH: /Search here|Search addon|Search/i,
    LABEL_COLUMN: /Label/i,
    NAME_COLUMN: /^Name$/i,
    TYPE_COLUMN: /^Type$/i,
    ACTION_COLUMN: /^Action$/i
  },
  FIELDS: {
    LABEL: /^Label$/i,
    NAME: /^Name$/i,
    TYPE: /^Type$/i,
    LABEL_PLACEHOLDER: /Enter Label here/i,
    NAME_PLACEHOLDER: /Enter Name here/i
  },
  DIALOG: {
    ADD_ADDON_TITLE: /Add Addon/i,
    ADDON_FORM_TITLE: /Add Addon|Update Addon|Edit Addon/i,
    DELETE_CONFIRMATION: /Delete Addon|delete confirmation|Are you sure.*delete/i
  },
  TOAST: {
    CREATED:
      /addon.{0,30}(created|saved|added).{0,30}successfully|successfully.{0,30}(created|saved|added)/i,
    UPDATED: /addon.{0,30}updated.{0,30}successfully|successfully.{0,30}updated/i,
    DELETED: /addon.{0,30}deleted.{0,30}successfully|successfully.{0,30}deleted/i,
    DUPLICATE: /duplicate|already exists|not allowed/i
  }
};
