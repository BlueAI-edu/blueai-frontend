// Jest stand-in for `import { ReactComponent } from './x.svg'`.
// CRA 5's own SVG transform builds React 18 elements by hand, which React 19 refuses to render.
const React = require('react');

const SvgStub = React.forwardRef(function SvgStub(props, ref) {
  return React.createElement('svg', { ...props, ref });
});

module.exports = { __esModule: true, default: 'test-file-stub.svg', ReactComponent: SvgStub };
