module.exports = {
  NAV: {
    GPL_PUBLISHERS: /GPL Publishers/i,
    CATEGORY_LIST: /^[•\s]*Category List$/i,
    CATEGORY_LIST_PATH: '/gpl/category-list',
    CATEGORY_LIST_PATHS: [
      '/gpl/category-list',
      '/gpl/categories',
      '/gpl/category',
      '/gpl/publisher-categories',
      '/gpl/publisher-category-list'
    ]
  },
  BUTTONS: {
    ADD_CATEGORY: /add category/i,
    EDIT_CATEGORY: /edit category/i,
    DELETE_CATEGORY: /delete category/i,
    CREATE: /^create$/i,
    UPDATE: /^update(\s+category)?$/i,
    SAVE: /^save$/i,
    DELETE: /^delete(\s+category)?$/i,
    CANCEL: /cancel/i,
    CLOSE: /close/i
  },
  GRID: {
    SEARCH: /Search here|Search category|Search/i,
    CATEGORY_ID_COLUMN: /Category\s*Id|Category\s*ID/i,
    NAME_COLUMN: /Category Name/i,
    SLUG_COLUMN: /^Slug$/i,
    ACTION_COLUMN: /^Action$/i,
    DATA_ROW_NAME: /^Row \d+$/i
  },
  FIELDS: {
    CATEGORY_ID: /Category\s*Id|Category\s*ID/i,
    NAME: /Category Name|^Name$/i,
    SLUG: /^Slug$/i,
    CATEGORY_ID_PLACEHOLDER: /Enter Category\s*Id here|Enter Category\s*ID here/i,
    NAME_PLACEHOLDER: /Enter Name here|Enter Category Name here/i,
    SLUG_PLACEHOLDER: /Enter Slug here/i
  },
  DIALOG: {
    ADD_CATEGORY_TITLE: /Add Category/i,
    CATEGORY_FORM_TITLE: /Add Category|Update Category|Edit Category/i,
    DELETE_CONFIRMATION: /Delete Category|delete confirmation|Are you sure.*delete/i
  },
  TOAST: {
    CREATED:
      /category.{0,30}(created|saved|added).{0,30}successfully|successfully.{0,30}(created|saved|added)/i,
    UPDATED: /category.{0,30}updated.{0,30}successfully|successfully.{0,30}updated/i,
    DELETED: /category.{0,30}deleted.{0,30}successfully|successfully.{0,30}deleted/i,
    DUPLICATE: /duplicate|already exists|not allowed/i
  }
};
