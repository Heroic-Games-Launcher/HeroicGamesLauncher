const React = require('react')

// Stand-in for CSS imports (side effect only) and for assets imported with
// `?react`, which are rendered as components.
function MockAsset() {
  return React.createElement('svg')
}

module.exports = MockAsset
module.exports.default = MockAsset
