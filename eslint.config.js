import js from '@eslint/js';
import globals from 'globals';

export default [
    js.configs.recommended,
    { files: ['src/js/*.js'], languageOptions: { sourceType: 'script', globals: globals.browser } },
    { files: ['sw.js'], languageOptions: { sourceType: 'script', globals: globals.serviceworker } },
    // The tests also hold functions that run in the browser.
    { files: ['*.config.js', 'tests/*.js'], languageOptions: { globals: { ...globals.node, ...globals.browser } } }
];
