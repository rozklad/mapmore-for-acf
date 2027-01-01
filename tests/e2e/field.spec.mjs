import { expect, test } from '@playwright/test';

const PIXEL = Buffer.from( 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mN88f/DfwAJgAPnqkrR2gAAAABJRU5ErkJggg==', 'base64' );
const stored = {
	marker: '[{"lat":50.08804123456789,"lng":14.42076,"type":"marker"}]',
	circle: '[{"lat":49.19522,"lng":16.60796,"type":"circle","radius":200000}]',
	polygon: '[{"path":[{"lat":50.1,"lng":14.2},{"lat":50.2,"lng":14.6},{"lat":49.9,"lng":14.5}],"type":"polygon"}]',
	polyline: '[{"path":[{"lat":50.08804,"lng":14.42076},{"lat":49.19522,"lng":16.60796}],"type":"polyline"}]',
	rectangle: '[{"bounds":{"south":48.55,"west":12.09,"north":51.06,"east":18.87},"type":"rectangle"}]',
};

const field = ( page, key ) => page.locator( `.acf-field[data-key="field_${ key }"]:not(.acf-clone *)` );
const input = ( scope ) => scope.locator( '.mapmore-for-acf > input' );
const button = ( scope, action ) => scope.locator( `[data-action="${ action }"]` );
const shapes = async ( scope ) => JSON.parse( ( await input( scope ).inputValue() ) || '[]' );

async function newPage( page, title ) {
	await page.goto( '/wp-admin/post-new.php?post_type=page', { waitUntil: 'domcontentloaded' } );
	// Leaving the title of a new post starts an autosave, which blocks the Publish button for a moment.
	const autosaved = page.waitForResponse( ( response ) => response.url().includes( 'admin-ajax.php' ) && /wp_autosave/.test( decodeURIComponent( response.request().postData() ?? '' ) ) );
	await page.locator( '#title' ).fill( title );
	await page.locator( '#title' ).blur();
	await autosaved;
}

async function publish( page ) {
	const saved = page.waitForEvent( 'framenavigated', {
		predicate: ( frame ) => /post\.php\?post=\d+.*message=/.test( frame.url() ),
		timeout: 20_000,
	} );
	await page.locator( '#publish' ).click();
	await saved;
	await page.waitForLoadState( 'domcontentloaded' );
}

/** Scrolls to the map and waits until it can be used. */
async function open( scope ) {
	// After a reload the browser can still return to the previous scroll position, so scroll again if needed.
	await expect( async () => {
		await scope.locator( '.mapmore-for-acf__map' ).evaluate( ( element ) => element.scrollIntoView( { block: 'center' } ) );
		await expect( button( scope, 'clear' ) ).toBeVisible( { timeout: 1000 } );
	} ).toPass( { timeout: 10_000 } );
}

/** Clicks points given as parts of the map width and height. */
async function click( scope, ...points ) {
	const mouse = scope.page().mouse;
	const box = await scope.locator( '.mapmore-for-acf__map' ).boundingBox();
	for ( const [ x, y ] of points ) {
		await mouse.move( box.x + box.width * x, box.y + box.height * y, { steps: 3 } );
		await mouse.down();
		await mouse.up();
	}
}

async function drag( scope, from, to ) {
	const mouse = scope.page().mouse;
	const box = await scope.locator( '.mapmore-for-acf__map' ).boundingBox();
	await mouse.move( box.x + box.width * from[ 0 ], box.y + box.height * from[ 1 ], { steps: 3 } );
	await mouse.down();
	await mouse.move( box.x + box.width * to[ 0 ], box.y + box.height * to[ 1 ], { steps: 12 } );
	await mouse.up();
}

const DRAWINGS = {
	marker: [ [ 0.5, 0.5 ] ],
	linestring: [ [ 0.3, 0.3 ], [ 0.5, 0.6 ], [ 0.7, 0.4 ], [ 0.7, 0.4 ] ],
	polygon: [ [ 0.3, 0.3 ], [ 0.6, 0.3 ], [ 0.5, 0.7 ], [ 0.3, 0.3 ] ],
	rectangle: [ [ 0.3, 0.3 ], [ 0.6, 0.7 ] ],
	circle: [ [ 0.5, 0.5 ], [ 0.6, 0.5 ] ],
};

async function drawShape( scope, mode ) {
	await open( scope );
	await button( scope, mode ).click();
	await click( scope, ...DRAWINGS[ mode ] );
	// The drawn shape is selected right away.
	await expect( button( scope, 'select' ) ).toHaveAttribute( 'aria-pressed', 'true' );
	await expect( button( scope, 'remove' ) ).toBeEnabled();
}

/** Reads or writes the database directly. */
async function meta( page, key, value ) {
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

let errors;
let tiles;
test.beforeEach( async ( { page } ) => {
	errors = [];
	tiles = 0;
	page.on( 'pageerror', ( error ) => errors.push( error.message ) );
	page.on( 'dialog', ( dialog ) => dialog.accept() );
	// Tests must not load the public OpenStreetMap server.
	await page.route( 'https://tile.openstreetmap.org/**', ( route ) => {
		tiles++;
		return route.fulfill( { contentType: 'image/png', body: PIXEL } );
	} );
} );
test.afterEach( () => expect( errors ).toEqual( [] ) );

test( 'draws every shape, saves and reloads it', async ( { page } ) => {
	test.slow();
	await newPage( page, 'draw' );
	const map = field( page, 'map_multiple' );
	for ( const mode of Object.keys( DRAWINGS ) ) {
		await drawShape( map, mode );
	}
	const drawn = await shapes( map );
	expect( drawn.map( ( shape ) => shape.type ) ).toEqual( [ 'marker', 'polyline', 'polygon', 'rectangle', 'circle' ] );
	expect( drawn[ 1 ].path ).toHaveLength( 3 );
	expect( drawn[ 2 ].path ).toHaveLength( 3 );
	expect( drawn[ 4 ].radius ).toBeGreaterThan( 1000 );

	await publish( page );
	expect( JSON.parse( await meta( page, 'map_multiple' ) ) ).toEqual( drawn );
	await open( map );
	await expect( map.locator( '.leaflet-marker-pane img, .leaflet-pane img[src*="marker.png"]' ) ).toHaveCount( 1 );
	await expect( map.locator( 'path.leaflet-interactive, .leaflet-pane svg path' ) ).toHaveCount( 4 );
} );

test( 'a new shape replaces the old one', async ( { page } ) => {
	await newPage( page, 'single' );
	const map = field( page, 'map_plain' );
	await drawShape( map, 'marker' );
	await drawShape( map, 'rectangle' );
	expect( ( await shapes( map ) ).map( ( shape ) => shape.type ) ).toEqual( [ 'rectangle' ] );
	await button( map, 'remove' ).click();
	await expect( input( map ) ).toHaveValue( '' );
	await expect( button( map, 'clear' ) ).toBeDisabled();
} );

for ( const [ type, value ] of Object.entries( stored ) ) {
	test( `old data: ${ type } is shown and saved again without a change`, async ( { page } ) => {
		test.slow();
		await newPage( page, `old ${ type }` );
		await publish( page );
		// Healthy, and damaged by two saves in version 0.x.
		for ( const before of [ value, JSON.stringify( JSON.stringify( value ) ) ] ) {
			await meta( page, 'map_plain', before );
			await page.reload( { waitUntil: 'domcontentloaded' } );
			const map = field( page, 'map_plain' );
			await open( map );
			await expect( map.locator( type === 'marker' ? 'img[src*="marker.png"]' : '.leaflet-pane svg path' ) ).toHaveCount( 1 );
			await expect( button( map, 'clear' ) ).toBeEnabled();
			await publish( page );
			expect( await meta( page, 'map_plain' ) ).toBe( value );
		}
	} );
}

test( 'a value that cannot be read survives saving', async ( { page } ) => {
	await newPage( page, 'unreadable' );
	await publish( page );
	await meta( page, 'map_plain', 'Prague "&quot;' );
	await page.reload( { waitUntil: 'domcontentloaded' } );
	const map = field( page, 'map_plain' );
	await open( map );
	await expect( map.locator( '.mapmore-for-acf__help' ) ).toContainText( 'cannot be shown' );
	await publish( page );
	expect( await meta( page, 'map_plain' ) ).toBe( 'Prague "&quot;' );
	await drawShape( map, 'marker' );
	await publish( page );
	expect( JSON.parse( await meta( page, 'map_plain' ) )[ 0 ].type ).toBe( 'marker' );
} );

test( 'a shape across the 180th meridian is kept', async ( { page } ) => {
	const value = '[{"type":"rectangle","bounds":{"south":-20,"west":170,"north":-10,"east":-170}}]';
	await newPage( page, 'meridian' );
	await publish( page );
	await meta( page, 'map_multiple', value );
	await page.reload( { waitUntil: 'domcontentloaded' } );
	const map = field( page, 'map_multiple' );
	await open( map );
	await expect( map.locator( '.mapmore-for-acf__help' ) ).toContainText( 'cannot be edited' );
	await drawShape( map, 'marker' );
	await publish( page );
	const saved = JSON.parse( await meta( page, 'map_multiple' ) );
	expect( saved[ 0 ] ).toEqual( JSON.parse( value )[ 0 ] );
	expect( saved[ 1 ].type ).toBe( 'marker' );
} );

test( 'moves and resizes a circle', async ( { page } ) => {
	await newPage( page, 'circle' );
	const map = field( page, 'map_plain' );
	await drawShape( map, 'circle' );
	const [ drawn ] = await shapes( map );

	await drag( map, [ 0.5, 0.5 ], [ 0.5, 0.25 ] );
	await expect.poll( async () => ( await shapes( map ) )[ 0 ].lat ).toBeGreaterThan( drawn.lat + 1 );
	const [ moved ] = await shapes( map );
	expect( moved.radius ).toBe( drawn.radius );
	expect( moved.lng ).toBeCloseTo( drawn.lng, 1 );

	// A smaller circle on the map now, because the scale grows to the north: find its eastern handle.
	const edge = await map.locator( '.leaflet-pane svg path' ).first().evaluate( ( path ) => {
		const box = path.getBoundingClientRect();
		const area = path.closest( '.mapmore-for-acf__map' ).getBoundingClientRect();
		return [ ( box.right - 2 - area.left ) / area.width, ( box.top + box.height / 2 - area.top ) / area.height ];
	} );
	await drag( map, edge, [ edge[ 0 ] + 0.1, edge[ 1 ] ] );
	await expect.poll( async () => ( await shapes( map ) )[ 0 ].radius ).toBeGreaterThan( drawn.radius * 1.3 );
	const [ resized ] = await shapes( map );
	expect( [ resized.lat, resized.lng ] ).toEqual( [ moved.lat, moved.lng ] );
} );

test( 'moves a polygon and its point, deletes it with the keyboard', async ( { page } ) => {
	await newPage( page, 'polygon' );
	const map = field( page, 'map_plain' );
	await drawShape( map, 'polygon' );
	const [ drawn ] = await shapes( map );
	await drag( map, [ 0.5, 0.7 ], [ 0.5, 0.9 ] );
	const south = ( shape ) => Math.min( ...shape.path.map( ( point ) => point.lat ) );
	await expect.poll( async () => south( ( await shapes( map ) )[ 0 ] ) ).toBeLessThan( south( drawn ) - 1 );
	const north = ( shape ) => shape.path.filter( ( point ) => point.lat > south( shape ) );
	expect( north( ( await shapes( map ) )[ 0 ] ) ).toEqual( north( drawn ) );

	await drag( map, [ 0.45, 0.4 ], [ 0.55, 0.4 ] );
	await expect.poll( async () => ( await shapes( map ) )[ 0 ].path[ 0 ].lng ).toBeGreaterThan( drawn.path[ 0 ].lng + 1 );
	await page.keyboard.press( 'Delete' );
	await expect( input( map ) ).toHaveValue( '' );
} );

test( 'repeater rows, including a duplicated one', async ( { page } ) => {
	test.slow();
	await newPage( page, 'repeater' );
	const repeater = page.locator( '.acf-field[data-key="field_map_rows"]' );
	test.skip( ( await repeater.locator( '.acf-repeater' ).count() ) === 0, 'Repeater is not part of free ACF' );
	const add = repeater.locator( '.acf-actions [data-event="add-row"]' );
	const rows = repeater.locator( '.acf-row:not(.acf-clone)' );
	await add.click();
	await drawShape( rows.nth( 0 ), 'marker' );
	await add.click();
	await drawShape( rows.nth( 1 ), 'rectangle' );
	// The icon only shows while hovering the row edge.
	await rows.nth( 1 ).locator( '[data-event="duplicate-row"]' ).first().dispatchEvent( 'click' );
	await expect( rows ).toHaveCount( 3 );
	await open( rows.nth( 2 ) );
	await expect( rows.nth( 2 ).locator( '.leaflet-map-pane' ) ).toHaveCount( 1 );
	await expect( rows.nth( 2 ).locator( '.leaflet-pane svg path' ) ).toHaveCount( 1 );
	await expect( button( rows.nth( 2 ), 'marker' ) ).toHaveCount( 1 );
	await drawShape( rows.nth( 2 ), 'circle' );
	await publish( page );
	for ( const [ index, type ] of [ 'marker', 'rectangle', 'circle' ].entries() ) {
		expect( ( await shapes( rows.nth( index ) ) )[ 0 ].type ).toBe( type );
	}
} );

test( 'group and flexible content', async ( { page } ) => {
	await newPage( page, 'nested' );
	const group = field( page, 'inner' );
	await drawShape( group, 'marker' );
	const flexible = page.locator( '.acf-field[data-key="field_map_flexible"]' );
	const hasFlexible = ( await flexible.locator( '.acf-flexible-content' ).count() ) > 0;
	const layout = flexible.locator( '.values > .layout' );
	if ( hasFlexible ) {
		await flexible.locator( '.acf-actions [data-name="add-layout"], .acf-actions [data-event="add-layout"]' ).last().click();
		// With a single layout some versions add it directly, others show a menu.
		const choice = page.locator( '.acf-fc-popup a[data-layout="map"]' );
		await choice.or( layout ).first().waitFor();
		if ( await choice.count() ) {
			await choice.click();
		}
		await drawShape( layout, 'polygon' );
	}
	await publish( page );
	expect( ( await shapes( group ) )[ 0 ].type ).toBe( 'marker' );
	if ( hasFlexible ) {
		expect( ( await shapes( layout ) )[ 0 ].type ).toBe( 'polygon' );
	}
} );

test( 'nothing is requested until a map is visible', async ( { page } ) => {
	await page.setViewportSize( { width: 1280, height: 400 } );
	const requests = [];
	page.on( 'request', ( request ) => requests.push( request.url() ) );
	await page.goto( '/wp-admin/post-new.php?post_type=page', { waitUntil: 'load' } );
	await page.evaluate( () => window.scrollTo( 0, 0 ) );
	expect( tiles ).toBe( 0 );
	expect( requests.filter( ( url ) => url.includes( 'mapmore-for-acf/assets/vendor' ) ) ).toEqual( [] );
	await open( field( page, 'map_plain' ) );
	await expect.poll( () => tiles ).toBeGreaterThan( 0 );
} );

test( 'works in the block editor', async ( { page } ) => {
	await page.goto( '/wp-admin/post-new.php', { waitUntil: 'domcontentloaded' } );
	const close = page.getByRole( 'button', { name: 'Close', exact: true } );
	await page.addLocatorHandler( close, () => close.click() );
	const map = field( page, 'map_plain' );
	await map.waitFor( { state: 'attached' } );
	// WordPress 7 keeps the meta box panel collapsed.
	const panel = page.getByRole( 'button', { name: 'Meta Boxes' } );
	if ( ( await panel.count() ) && ( await panel.getAttribute( 'aria-expanded' ) ) === 'false' ) {
		// The middle of the button is covered by a resize handle.
		await panel.click( { position: { x: 40, y: 12 } } );
	}
	await drawShape( map, 'marker' );
	expect( ( await shapes( map ) )[ 0 ].type ).toBe( 'marker' );
} );
