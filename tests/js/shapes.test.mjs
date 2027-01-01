import assert from 'node:assert/strict';
import test from 'node:test';
import '../../assets/js/shapes.js';

const { toFeature, fromFeature, boundsOf, distance } = globalThis.mapmoreForAcf;
const close = ( actual, expected, tolerance ) => assert.ok( Math.abs( actual - expected ) <= tolerance, `${ actual } is not close to ${ expected }` );

const shapes = {
	marker: { type: 'marker', lat: 50.08804, lng: 14.42076 },
	polyline: { type: 'polyline', path: [ { lat: 50.1, lng: 14.2 }, { lat: 49.2, lng: 16.6 } ] },
	polygon: { type: 'polygon', path: [ { lat: 50.1, lng: 14.2 }, { lat: 50.2, lng: 14.6 }, { lat: 49.9, lng: 14.5 } ] },
	rectangle: { type: 'rectangle', bounds: { south: 48.55, west: 12.09, north: 51.06, east: 18.87 } },
};

for ( const [ name, shape ] of Object.entries( shapes ) ) {
	test( `${ name } survives the conversion`, () => assert.deepEqual( fromFeature( toFeature( shape ) ), shape ) );
}

test( 'an already closed polygon is not closed twice', () => {
	const path = [ ...shapes.polygon.path, shapes.polygon.path[ 0 ] ];
	assert.equal( toFeature( { type: 'polygon', path } ).geometry.coordinates[ 0 ].length, 4 );
} );

test( 'coordinates are rounded for Terra Draw', () => {
	assert.deepEqual( toFeature( { type: 'marker', lat: 50.123456789123, lng: 16.60796000000001 } ).geometry.coordinates, [ 16.60796, 50.123456789 ] );
} );

for ( const [ lat, radius ] of [ [ 0, 100 ], [ 50, 1500 ], [ 50, 200000 ], [ -70, 50000 ] ] ) {
	const shape = { type: 'circle', lat, lng: 14, radius };
	const feature = toFeature( shape );

	test( `circle at ${ lat }, ${ radius } m: every point is on the edge`, () => {
		for ( const [ lng, pointLat ] of feature.geometry.coordinates[ 0 ] ) {
			close( distance( shape, { lat: pointLat, lng } ), radius, radius / 1e5 + 0.001 );
		}
	} );

	test( `circle at ${ lat }, ${ radius } m: moving keeps the radius`, () => {
		// What Terra Draw does: every point moves by the same distance on the picture.
		const y = ( value ) => Math.log( Math.tan( Math.PI / 4 + ( value * Math.PI ) / 360 ) );
		const move = ( value ) => ( ( 2 * Math.atan( Math.exp( y( value ) + 0.1 ) ) - Math.PI / 2 ) * 180 ) / Math.PI;
		const moved = { ...feature, geometry: { type: 'Polygon', coordinates: [ feature.geometry.coordinates[ 0 ].map( ( [ lng, l ] ) => [ lng + 3, move( l ) ] ) ] } };
		const result = fromFeature( moved, 'dragFeature', { shape, feature } );
		assert.equal( result.radius, radius );
		close( result.lng, 17, 1e-8 );
		close( result.lat, move( lat ), 1e-8 );
	} );

	test( `circle at ${ lat }, ${ radius } m: resizing keeps the center`, () => {
		const bigger = toFeature( { ...shape, radius: radius * 1.5 } );
		const result = fromFeature( bigger, 'dragCoordinateResize', { shape, feature } );
		assert.deepEqual( [ result.lat, result.lng ], [ lat, 14 ] );
		close( result.radius, radius * 1.5, radius * 0.02 );
	} );
}

test( 'unknown properties of a shape are kept', () => {
	const shape = { ...shapes.marker, label: 'Prague' };
	assert.equal( fromFeature( toFeature( { ...shape, lat: 10 } ), 'dragFeature', { shape, feature: toFeature( shape ) } ).label, 'Prague' );
} );

test( 'bounds of several shapes', () => {
	assert.equal( boundsOf( [] ), null );
	assert.deepEqual( boundsOf( [ toFeature( shapes.marker ), toFeature( shapes.polyline ) ] ), { south: 49.2, west: 14.2, north: 50.1, east: 16.6 } );
} );
