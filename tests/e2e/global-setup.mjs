import { chromium } from '@playwright/test';

/** Logs in once, every test reuses the session. */
export default async function globalSetup( config ) {
	const { baseURL, storageState } = config.projects[ 0 ].use;
	const browser = await chromium.launch();
	const page = await browser.newPage( { baseURL } );
	await page.goto( '/wp-login.php' );
	await page.locator( '#user_login' ).fill( 'admin' );
	await page.locator( '#user_pass' ).fill( 'password' );
	await page.locator( '#wp-submit' ).click();
	await page.waitForURL( /wp-admin/, { waitUntil: 'commit' } );
	await page.context().storageState( { path: storageState } );
	await browser.close();
}
