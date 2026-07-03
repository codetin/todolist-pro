(function (root) {
  'use strict';
  const api = {};
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.TodoLogic = api;
  }
})(typeof self !== 'undefined' ? self : this);
