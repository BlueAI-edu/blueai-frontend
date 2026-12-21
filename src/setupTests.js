// Jest setup, loaded before every test (Create React App convention).
// Adds DOM matchers such as toBeInTheDocument() and toBeDisabled().
import '@testing-library/jest-dom';

// react-router 7 uses TextEncoder, which Jest 27's jsdom does not provide.
import { TextEncoder, TextDecoder } from 'util';
if (!global.TextEncoder) global.TextEncoder = TextEncoder;
if (!global.TextDecoder) global.TextDecoder = TextDecoder;
