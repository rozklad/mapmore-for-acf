/**
 * Converts between stored shapes and the GeoJSON features used by Terra Draw.
 *
 * Terra Draw knows a circle only as a polygon with many points, so its center and radius are derived here.
 */
( function ( root ) {
	'use strict';

	// Terra Draw refuses coordinates with more decimal places. Nine are less than a millimetre.
	const PRECISION = 9;
	// The sphere used by Google Maps, where the stored radii come from.
	const EARTH_RADIUS = 6378137;
	const CIRCLE_POINTS = 64;

	const radians = ( degrees ) => ( degrees * Math.PI ) / 180;
	const degrees = ( value ) => ( value * 180 ) / Math.PI;
	const round = ( value ) => Number( value.toFixed( PRECISION ) );
	const toPosition = ( point ) => [ round( point.lng ), round( point.lat ) ];
	const toPoint = ( position ) => ( { lat: position[ 1 ], lng: position[ 0 ] } );
	const isSame = ( a, b ) => a[ 0 ] === b[ 0 ] && a[ 1 ] === b[ 1 ];

	// Vertical position in the map projection, in degrees like longitude.
	const toMercator = ( lat ) => degrees( Math.log( Math.tan( Math.PI / 4 + radians( lat ) / 2 ) ) );
	const fromMercator = ( y ) => degrees( 2 * Math.atan( Math.exp( radians( y ) ) ) - Math.PI / 2 );

	function distance( a, b ) {
		const dLat = radians( b.lat - a.lat );
		const dLng = radians( b.lng - a.lng );
		const h = Math.sin( dLat / 2 ) ** 2 + Math.cos( radians( a.lat ) ) * Math.cos( radians( b.lat ) ) * Math.sin( dLng / 2 ) ** 2;
		return 2 * EARTH_RADIUS * Math.asin( Math.sqrt( h ) );
	}

	function circleRing( { lat, lng, radius } ) {
		const angle = radius / EARTH_RADIUS;
		const ring = [];
		for ( let i = 0; i < CIRCLE_POINTS; i++ ) {
			const bearing = Math.PI / 2 - ( 2 * Math.PI * i ) / CIRCLE_POINTS;
			const sin = Math.sin( radians( lat ) ) * Math.cos( angle ) + Math.cos( radians( lat ) ) * Math.sin( angle ) * Math.cos( bearing );
			const dLng = Math.atan2(
				Math.sin( bearing ) * Math.sin( angle ) * Math.cos( radians( lat ) ),
				Math.cos( angle ) - Math.sin( radians( lat ) ) * sin
			);
			ring.push( [ round( lng + degrees( dLng ) ), round( degrees( Math.asin( sin ) ) ) ] );
		}
		return [ ...ring, ring[ 0 ] ];
	}

	function extent( ring ) {
		const lngs = ring.map( ( position ) => position[ 0 ] );
		const lats = ring.map( ( position ) => position[ 1 ] );
		return { west: Math.min( ...lngs ), east: Math.max( ...lngs ), south: Math.min( ...lats ), north: Math.max( ...lats ) };
	}

	/** Returns the feature for a stored shape. Terra Draw decides whether it can be edited. */
	function toFeature( shape ) {
		const feature = ( mode, type, coordinates, properties = {} ) => ( {
			type: 'Feature',
			geometry: { type, coordinates },
			properties: { mode, ...properties },
		} );

		switch ( shape.type ) {
			case 'marker':
				return feature( 'marker', 'Point', toPosition( shape ) );
			case 'circle':
				return feature( 'circle', 'Polygon', [ circleRing( shape ) ], { radiusKilometers: shape.radius / 1000 } );
			case 'polyline':
				return feature( 'linestring', 'LineString', shape.path.map( toPosition ) );
			case 'polygon': {
				const ring = shape.path.map( toPosition );
				return feature( 'polygon', 'Polygon', [ isSame( ring[ 0 ], ring[ ring.length - 1 ] ) && ring.length > 1 ? ring : [ ...ring, ring[ 0 ] ] ] );
			}
			case 'rectangle': {
				const { south, west, north, east } = shape.bounds;
				const corners = [ [ west, south ], [ east, south ], [ east, north ], [ west, north ], [ west, south ] ];
				return feature( 'rectangle', 'Polygon', [ corners.map( ( corner ) => corner.map( round ) ) ] );
			}
		}
		throw new Error( `Unknown shape: ${ shape.type }` );
	}

	/** Finds the center and radius of a circle after it was drawn, moved or resized. */
	function toCircle( ring, action, previous ) {
		if ( previous && action === 'dragFeature' ) {
			// The map moves the picture, so a circle dragged to the north would shrink. Keep its real radius.
			const before = previous.feature.geometry.coordinates[ 0 ][ 0 ];
			const dy = toMercator( ring[ 0 ][ 1 ] ) - toMercator( before[ 1 ] );
			return {
				lat: round( fromMercator( toMercator( previous.shape.lat ) + dy ) ),
				lng: round( previous.shape.lng + ring[ 0 ][ 0 ] - before[ 0 ] ),
				radius: previous.shape.radius,
			};
		}

		const now = extent( ring );
		if ( previous ) {
			const before = extent( previous.feature.geometry.coordinates[ 0 ] );
			return {
				lat: previous.shape.lat,
				lng: previous.shape.lng,
				radius: ( previous.shape.radius * ( now.east - now.west ) ) / ( before.east - before.west ),
			};
		}

		const center = {
			lat: round( fromMercator( ( toMercator( now.north ) + toMercator( now.south ) ) / 2 ) ),
			lng: round( ( now.west + now.east ) / 2 ),
		};
		return { ...center, radius: distance( center, { lat: center.lat, lng: now.east } ) };
	}

	/**
	 * Returns the stored shape for a drawn or edited feature.
	 *
	 * @param {Object} feature    GeoJSON feature.
	 * @param {string} [action]   What the user did, as named by Terra Draw.
	 * @param {Object} [previous] The shape and feature before the edit.
	 */
	function fromFeature( feature, action, previous ) {
		const { coordinates } = feature.geometry;
		const kept = previous ? previous.shape : {};

		switch ( feature.properties.mode ) {
			case 'marker':
				return { ...kept, type: 'marker', ...toPoint( coordinates ) };
			case 'circle':
				return { ...kept, type: 'circle', ...toCircle( coordinates[ 0 ], action, previous ) };
			case 'linestring':
				return { ...kept, type: 'polyline', path: coordinates.map( toPoint ) };
			case 'polygon':
				return { ...kept, type: 'polygon', path: coordinates[ 0 ].slice( 0, -1 ).map( toPoint ) };
			case 'rectangle':
				return { ...kept, type: 'rectangle', bounds: extent( coordinates[ 0 ] ) };
		}
		throw new Error( `Unknown mode: ${ feature.properties.mode }` );
	}

	/** Returns the area covered by features, or null when there are none. */
	function boundsOf( features ) {
		const positions = features.flatMap( ( { geometry } ) => {
			const { type, coordinates } = geometry;
			return type === 'Point' ? [ coordinates ] : type === 'Polygon' ? coordinates[ 0 ] : coordinates;
		} );
		return positions.length ? extent( positions ) : null;
	}

	root.mapmoreForAcf = { toFeature, fromFeature, boundsOf, distance };
} )( globalThis );
