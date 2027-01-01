import { expect, test } from '@playwright/test';
import { button, click, drag, DRAWINGS, drawShape, field, input, meta, newPage, open, publish, shapes, stored } from './helpers.mjs';

// Runs only with a real key: npm run test:google. See README.md.
const KEY = process.env.GOOGLE_MAPS_KEY;

test.skip( ! KEY, 'GOOGLE_MAPS_KEY is not set' );
// A trace would contain the key.
test.use( { trace: 'off' } );

test.beforeEach( async ( { page } ) => {
	page.on( 'dialog', ( dialog ) => dialog.accept() );
	// WordPress only knows a placeholder, the real key is added on the way to Google.
	await page.route( 'https://maps.googleapis.com/maps/api/js?*', ( route ) => {
		const url = new URL( route.request().url() );
		url.searchParams.set( 'key', KEY );
		return route.continue( { url: url.href } );
	} );
} );

/** Waits until the map is drawn and has stopped moving. */
async function live( map ) {
	await open( map );
	await expect( map.locator( '.gm-style' ).first() ).toBeVisible();
	await map.page().waitForTimeout( 2500 );
	await expect( map.locator( '.gm-err-container' ) ).toHaveCount( 0 );
}

test( 'draw all, save, reload', async ( { page } ) => {
	test.slow();
	await newPage( page, 'google draw' );
	const map = field( page, 'google_many' );
	await live( map );
	for ( const mode of Object.keys( DRAWINGS ) ) {
		await drawShape( map, mode );
	}
	const drawn = await shapes( map );
	expect( drawn.map( ( s ) => s.type ) ).toEqual( [ 'marker', 'polyline', 'polygon', 'rectangle', 'circle' ] );
	expect( drawn[ 1 ].path ).toHaveLength( 3 );
	expect( drawn[ 2 ].path ).toHaveLength( 3 );
	await publish( page );
	expect( JSON.parse( await meta( page, 'google_many' ) ) ).toEqual( drawn );
	await live( map );
} );

test( 'old values unchanged', async ( { page } ) => {
	test.setTimeout( 120_000 );
	await newPage( page, 'google old' );
	await publish( page );
	for ( const [ type, value ] of Object.entries( stored ) ) {
		await meta( page, 'google_one', JSON.stringify( value ) );
		await page.reload( { waitUntil: 'domcontentloaded' } );
		const map = field( page, 'google_one' );
		await live( map );
		await publish( page );
		expect( await meta( page, 'google_one' ), type ).toBe( value );
	}
} );

test( 'circle move and resize', async ( { page } ) => {
	await newPage( page, 'google circle' );
	const map = field( page, 'google_one' );
	await live( map );
	await drawShape( map, 'circle' );
	const [ drawn ] = await shapes( map );
	await page.waitForTimeout( 500 );
	await drag( map, [ 0.6, 0.5 ], [ 0.7, 0.5 ] );
	await expect.poll( async () => ( await shapes( map ) )[ 0 ].radius ).toBeGreaterThan( drawn.radius * 1.3 );
	const [ resized ] = await shapes( map );
	expect( [ resized.lat, resized.lng ] ).toEqual( [ drawn.lat, drawn.lng ] );
	await drag( map, [ 0.5, 0.5 ], [ 0.5, 0.3 ] );
	await expect.poll( async () => ( await shapes( map ) )[ 0 ].lat ).toBeGreaterThan( drawn.lat + 1 );
	expect( ( await shapes( map ) )[ 0 ].radius ).toBe( resized.radius );
} );

test( 'polygon point, move, keyboard delete', async ( { page } ) => {
	await newPage( page, 'google polygon' );
	const map = field( page, 'google_one' );
	await live( map );
	await drawShape( map, 'polygon' );
	await page.waitForTimeout( 500 );
	const [ drawn ] = await shapes( map );
	const south = ( s ) => Math.min( ...s.path.map( ( p ) => p.lat ) );
	await drag( map, [ 0.5, 0.7 ], [ 0.5, 0.85 ] );
	await expect.poll( async () => south( ( await shapes( map ) )[ 0 ] ) ).toBeLessThan( south( drawn ) - 1 );
	const [ reshaped ] = await shapes( map );
	await drag( map, [ 0.45, 0.4 ], [ 0.55, 0.4 ] );
	await expect.poll( async () => ( await shapes( map ) )[ 0 ].path[ 0 ].lng ).toBeGreaterThan( reshaped.path[ 0 ].lng + 1 );
	await page.keyboard.press( 'Delete' );
	await expect( input( map ) ).toHaveValue( '' );
} );

test( 'replace, delete button, two maps, OSM beside', async ( { page } ) => {
	await page.route( 'https://tile.openstreetmap.org/**', ( route ) => route.abort() );
	await newPage( page, 'google mix' );
	const one = field( page, 'google_one' );
	const many = field( page, 'google_many' );
	const osm = field( page, 'map_plain' );
	await live( one );
	await drawShape( one, 'marker' );
	await drawShape( one, 'rectangle' );
	expect( ( await shapes( one ) ).map( ( s ) => s.type ) ).toEqual( [ 'rectangle' ] );
	await live( many );
	await drawShape( many, 'marker' );
	await drawShape( osm, 'marker' );
	await open( one );
	await click( one, [ 0.45, 0.5 ] );
	await button( one, 'remove' ).click();
	await expect( input( one ) ).toHaveValue( '' );
	expect( await shapes( many ) ).toHaveLength( 1 );
} );
