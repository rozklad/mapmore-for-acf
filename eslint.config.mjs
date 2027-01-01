import js from '@eslint/js';
import globals from 'globals';

export default [
	{ ignores: [ 'assets/vendor/', 'vendor/', 'dist/', 'playwright-report/', 'test-results/' ] },
	js.configs.recommended,
	{ files: [ 'assets/js/**' ], languageOptions: { sourceType: 'script', globals: globals.browser } },
	{ files: [ '**/*.mjs' ], languageOptions: { globals: globals.node } },
	// Functions passed to page.evaluate() run in the browser.
	{ files: [ 'tests/e2e/**' ], languageOptions: { globals: globals.browser } },
];
