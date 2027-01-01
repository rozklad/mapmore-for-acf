import { expect } from '@playwright/test';

export const stored = {
	marker: '[{"lat":50.08804123456789,"lng":14.42076,"type":"marker"}]',
	circle: '[{"lat":49.19522,"lng":16.60796,"type":"circle","radius":200000}]',
	polygon: '[{"path":[{"lat":50.1,"lng":14.2},{"lat":50.2,"lng":14.6},{"lat":49.9,"lng":14.5}],"type":"polygon"}]',
	polyline: '[{"path":[{"lat":50.08804,"lng":14.42076},{"lat":49.19522,"lng":16.60796}],"type":"polyline"}]',
	rectangle: '[{"bounds":{"south":48.55,"west":12.09,"north":51.06,"east":18.87},"type":"rectangle"}]',
};

export const field = ( page, key ) => page.locator( `.acf-field[data-key="field_${ key }"]:not(.acf-clone *)` );
export const input = ( scope ) => scope.locator( '.mapmore-for-acf > input' );
export const button = ( scope, action ) => scope.locator( `[data-action="${ action }"]` );
export const shapes = async ( scope ) => JSON.parse( ( await input( scope ).inputValue() ) || '[]' );

export async function newPage( page, title ) {
	await page.goto( '/wp-admin/post-new.php?post_type=page', { waitUntil: 'domcontentloaded' } );
	// Leaving the title of a new post starts an autosave, which blocks the Publish button for a moment.
	const autosaved = page.waitForResponse( ( response ) => response.url().includes( 'admin-ajax.php' ) && /wp_autosave/.test( decodeURIComponent( response.request().postData() ?? '' ) ) );
	await page.locator( '#title' ).fill( title );
	await page.locator( '#title' ).blur();
	await autosaved;
}

export async function publish( page ) {
	const saved = page.waitForEvent( 'framenavigated', {
		predicate: ( frame ) => /post\.php\?post=\d+.*message=/.test( frame.url() ),
		timeout: 20_000,
	} );
	await page.locator( '#publish' ).click();
	await saved;
	await page.waitForLoadState( 'domcontentloaded' );
}

/** Scrolls to the map and waits until it can be used. */
export async function open( scope ) {
	// After a reload the browser can still return to the previous scroll position, so scroll again if needed.
	await expect( async () => {
		await scope.locator( '.mapmore-for-acf__map' ).evaluate( ( element ) => element.scrollIntoView( { block: 'center' } ) );
		await expect( button( scope, 'clear' ) ).toBeVisible( { timeout: 1000 } );
	} ).toPass( { timeout: 10_000 } );
}

/** Clicks points given as parts of the map width and height. */
export async function click( scope, ...points ) {
	const mouse = scope.page().mouse;
	const box = await scope.locator( '.mapmore-for-acf__map' ).boundingBox();
	for ( const [ x, y ] of points ) {
		await mouse.move( box.x + box.width * x, box.y + box.height * y, { steps: 3 } );
		await mouse.down();
		await mouse.up();
	}
}

export async function drag( scope, from, to ) {
	const mouse = scope.page().mouse;
	const box = await scope.locator( '.mapmore-for-acf__map' ).boundingBox();
	await mouse.move( box.x + box.width * from[ 0 ], box.y + box.height * from[ 1 ], { steps: 3 } );
	await mouse.down();
	await mouse.move( box.x + box.width * to[ 0 ], box.y + box.height * to[ 1 ], { steps: 12 } );
	await mouse.up();
}

export const DRAWINGS = {
	marker: [ [ 0.5, 0.5 ] ],
	linestring: [ [ 0.3, 0.3 ], [ 0.5, 0.6 ], [ 0.7, 0.4 ], [ 0.7, 0.4 ] ],
	polygon: [ [ 0.3, 0.3 ], [ 0.6, 0.3 ], [ 0.5, 0.7 ], [ 0.3, 0.3 ] ],
	rectangle: [ [ 0.3, 0.3 ], [ 0.6, 0.7 ] ],
	circle: [ [ 0.5, 0.5 ], [ 0.6, 0.5 ] ],
};

export async function drawShape( scope, mode ) {
	await open( scope );
	await button( scope, mode ).click();
	await click( scope, ...DRAWINGS[ mode ] );
	// The drawn shape is selected right away.
	await expect( button( scope, 'select' ) ).toHaveAttribute( 'aria-pressed', 'true' );
	await expect( button( scope, 'remove' ) ).toBeEnabled();
}

/** Reads or writes the database directly. */
export async function meta( page, key, value ) {
	return page.evaluate( async ( [ name, data ] ) => {
		const post = document.querySelector( '#post_ID' ).value;
		const nonce = await ( await fetch( window.ajaxurl + '?action=rest-nonce' ) ).text();
		const response = await fetch( `/?rest_route=/mapmore-test/v1/meta/${ post }/${ name }`, {
			method: data === undefined ? 'GET' : 'POST',
			headers: { 'X-WP-Nonce': nonce, 'Content-Type': 'application/json' },
			body: data === undefined ? undefined : JSON.stringify( { value: data } ),
		} );
		return ( await response.json() ).value;
	}, [ key, value ] );
}
