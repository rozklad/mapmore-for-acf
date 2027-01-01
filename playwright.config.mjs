import { defineConfig } from '@playwright/test';

export default defineConfig( {
	globalSetup: './tests/e2e/global-setup.mjs',
	testDir: 'tests/e2e',
	outputDir: 'test-results',
	timeout: 30_000,
	fullyParallel: true,
	workers: 3,
	retries: process.env.CI ? 1 : 0,
	reporter: process.env.CI ? [ [ 'github' ], [ 'html', { open: 'never' } ] ] : 'list',
	use: {
		baseURL: process.env.WP_URL ?? 'http://localhost:8888',
		storageState: '.cache/e2e-session.json',
		actionTimeout: 10_000,
		screenshot: 'only-on-failure',
		trace: 'retain-on-failure',
		viewport: { width: 1280, height: 1000 },
	},
} );
