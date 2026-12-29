const React = require('react')

// Stands in for assets imported with `?react`, which are rendered as
// components.
function MockReactAsset() {
  return React.createElement('svg')
}

module.exports = MockReactAsset
module.exports.default = MockReactAsset
