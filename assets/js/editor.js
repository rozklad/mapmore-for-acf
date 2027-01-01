/* global google, mapmoreForAcf, mapmoreForAcfData, mapmoreForAcfVendor */
/** The map, its toolbar and the drawn shapes. Knows nothing about ACF. */
( function () {
	'use strict';

	const { toFeature, fromFeature, boundsOf } = mapmoreForAcf;
	const { text, marker, vendor, styles } = mapmoreForAcfData;

	const DRAWING_MODES = [ 'marker', 'linestring', 'polygon', 'rectangle', 'circle' ];
	const COLOR = '#d63638';
	const WORLD = { south: -85, west: -180, north: 85, east: 180 };
	const ICONS = {
		select: '<path d="M5 3l11 7-5 1-2 5z"/>',
		marker: '<path d="M10 2a5 5 0 0 0-5 5c0 4 5 11 5 11s5-7 5-11a5 5 0 0 0-5-5zm0 7a2 2 0 1 1 0-4 2 2 0 0 1 0 4z"/>',
		linestring: '<path d="M3 16l4-9 6 5 4-8" fill="none" stroke="currentColor" stroke-width="2"/>',
		polygon: '<path d="M10 3l7 5-3 9H6L3 8z" fill="none" stroke="currentColor" stroke-width="2"/>',
		rectangle: '<path d="M3 5h14v10H3z" fill="none" stroke="currentColor" stroke-width="2"/>',
		circle: '<circle cx="10" cy="10" r="7" fill="none" stroke="currentColor" stroke-width="2"/>',
	};

	function once( create ) {
		let promise;
		return ( ...args ) => {
			promise = promise ?? create( ...args );
			// A failed download can be tried again by the next map.
			promise.catch( () => ( promise = undefined ) );
			return promise;
		};
	}

	function loadScript( src ) {
		return new Promise( ( resolve, reject ) => {
			const script = document.createElement( 'script' );
			Object.assign( script, { src, async: true, onload: resolve, onerror: () => reject( new Error( `Cannot load ${ src }` ) ) } );
			document.head.append( script );
		} );
	}

	const loadVendor = once( async () => {
		const link = document.createElement( 'link' );
		const styled = new Promise( ( resolve ) => ( link.onload = link.onerror = resolve ) );
		Object.assign( link, { rel: 'stylesheet', href: styles } );
		document.head.append( link );
		await Promise.all( [ styled, loadScript( vendor ) ] );
	} );

	/** Loads Google Maps, unless the page (e.g. the ACF Google Map field) does so already. */
	const loadGoogle = once( async ( key ) => {
		const ready = () => window.google?.maps?.Map && window.google.maps.Data;
		if ( ! ready() && ! document.querySelector( 'script[src*="maps.googleapis.com/maps/api/js"]' ) ) {
			await loadScript( `https://maps.googleapis.com/maps/api/js?v=quarterly&key=${ encodeURIComponent( key ) }` );
		}
		for ( let wait = 0; ! ready(); wait++ ) {
			if ( wait > 100 ) {
				throw new Error( 'Google Maps did not start' );
			}
			await new Promise( ( resolve ) => setTimeout( resolve, 100 ) );
		}
	} );

	async function createTileMap( container, config, showProblem ) {
		const { leaflet, TerraDrawLeafletAdapter } = mapmoreForAcfVendor;
		const map = leaflet.map( container, {
			center: config.center,
			zoom: config.zoom,
			minZoom: 1,
			maxBounds: [ [ WORLD.south, WORLD.west ], [ WORLD.north, WORLD.east ] ],
			maxBoundsViscosity: 1,
			// Scrolling the page must not zoom the map, unless the map is in use.
			scrollWheelZoom: false,
		} );
		map.attributionControl.setPrefix( '<a href="https://leafletjs.com">Leaflet</a>' );
		map.on( 'focus', () => map.scrollWheelZoom.enable() );
		map.on( 'blur', () => map.scrollWheelZoom.disable() );
		leaflet.tileLayer( config.url, { attribution: config.attribution, maxZoom: 19, noWrap: true } )
			.once( 'tileerror', () => showProblem( text.tilesFailed ) )
			.addTo( map );

		const resize = new ResizeObserver( () => map.invalidateSize() );
		resize.observe( container );

		return {
			adapter: new TerraDrawLeafletAdapter( { lib: leaflet, map } ),
			fit: ( { south, west, north, east } ) => map.fitBounds( [ [ south, west ], [ north, east ] ], { maxZoom: 14, padding: [ 30, 30 ], animate: false } ),
			destroy() {
				resize.disconnect();
				map.remove();
			},
		};
	}

	async function createGoogleMap( container, config ) {
		await loadGoogle( config.key );
		const { TerraDrawGoogleMapsAdapter } = mapmoreForAcfVendor;
		// The adapter finds the map by its id.
		container.id = container.id || `mapmore-${ crypto.getRandomValues( new Uint32Array( 1 ) )[ 0 ] }`;
		const map = new google.maps.Map( container, {
			center: config.center,
			zoom: config.zoom,
			clickableIcons: false,
			disableDefaultUI: true,
			zoomControl: true,
			gestureHandling: 'cooperative',
			restriction: { latLngBounds: WORLD },
		} );
		// The adapter needs the elements that Google adds later, and a map that knows its size.
		await new Promise( ( resolve, reject ) => {
			const timer = setTimeout( () => reject( new Error( 'Google Maps did not start' ) ), 15000 );
			google.maps.event.addListenerOnce( map, 'idle', () => {
				clearTimeout( timer );
				resolve();
			} );
		} );
		return {
			adapter: new TerraDrawGoogleMapsAdapter( { lib: google.maps, map } ),
			fit( bounds ) {
				google.maps.event.addListenerOnce( map, 'idle', () => map.getZoom() > 14 && map.setZoom( 14 ) );
				map.fitBounds( bounds, 30 );
			},
			destroy: () => google.maps.event.clearInstanceListeners( map ),
		};
	}

	/**
	 * Creates the drawing modes.
	 *
	 * @param {Function} isCircle Whether the shape with the given id is a circle.
	 */
	function createModes( isCircle ) {
		const v = mapmoreForAcfVendor;
		const area = { fillColor: COLOR, fillOpacity: 0.25, outlineColor: COLOR, outlineWidth: 2 };
		const points = { draggable: true, midpoints: true, deletable: true };
		// A circle can be resized by any of its many points, but only four of them are drawn.
		const handleOpacity = ( { properties } ) => ( properties.index % 16 && isCircle( properties.selectionPointFeatureId ) ? 0 : 1 );
		const markerImage = { markerUrl: marker, markerWidth: 30, markerHeight: 40 };
		return [
			new v.TerraDrawSelectMode( {
				flags: {
					marker: { feature: { draggable: true } },
					linestring: { feature: { draggable: true, coordinates: points } },
					polygon: { feature: { draggable: true, coordinates: points } },
					rectangle: { feature: { draggable: true, coordinates: { resizable: 'opposite' } } },
					circle: { feature: { draggable: true, coordinates: { resizable: 'center-fixed' } } },
				},
				styles: {
					selectedPolygonColor: COLOR,
					selectedPolygonFillOpacity: 0.4,
					selectedPolygonOutlineColor: COLOR,
					selectedPolygonOutlineWidth: 3,
					selectedLineStringColor: COLOR,
					selectedLineStringWidth: 5,
					selectedMarkerUrl: marker,
					selectedMarkerWidth: 36,
					selectedMarkerHeight: 48,
					selectionPointColor: '#ffffff',
					selectionPointOutlineColor: COLOR,
					selectionPointOutlineWidth: 2,
					selectionPointWidth: 5,
					selectionPointOpacity: handleOpacity,
					selectionPointOutlineOpacity: handleOpacity,
					midPointColor: COLOR,
					midPointOutlineColor: '#ffffff',
					midPointOutlineWidth: 1,
					midPointWidth: 4,
				},
			} ),
			new v.TerraDrawMarkerMode( { styles: markerImage } ),
			new v.TerraDrawLineStringMode( { styles: { lineStringColor: COLOR, lineStringWidth: 3, closingPointColor: COLOR } } ),
			new v.TerraDrawPolygonMode( { styles: { ...area, closingPointColor: COLOR } } ),
			new v.TerraDrawRectangleMode( { styles: area } ),
			new v.TerraDrawCircleMode( { styles: area } ),
			new v.TerraDrawRenderMode( { modeName: 'view', styles: {} } ),
		];
	}

	/**
	 * Creates the editor.
	 *
	 * @param {Object}   options
	 * @param {Element}  options.container Element for the map.
	 * @param {Element}  options.toolbar   Element for the buttons.
	 * @param {Element}  options.help      Element for instructions and problems.
	 * @param {Object}   options.config    Settings made by MapField::render_field().
	 * @param {Function} options.onChange  Called with the list of shapes after every edit.
	 */
	async function createEditor( { container, toolbar, help, config, onChange } ) {
		let problem = config.damaged ? text.damaged : '';
		let mode = config.editable ? 'select' : 'view';
		let selected = null;
		let destroyed = false;
		// Every shape on the map. One that Terra Draw cannot edit has no id and is only kept.
		let items = [];
		const buttons = {};

		function render() {
			const key = mode === 'select' && ! items.length ? 'helpEmpty' : `help${ mode[ 0 ].toUpperCase() }${ mode.slice( 1 ) }`;
			help.textContent = [ problem, config.editable ? text[ key ] : '' ].filter( Boolean ).join( ' ' );
			help.classList.toggle( 'is-problem', problem !== '' );
			for ( const [ name, button ] of Object.entries( buttons ) ) {
				if ( name in ICONS ) {
					button.setAttribute( 'aria-pressed', String( name === mode ) );
				}
			}
			if ( buttons.remove ) {
				buttons.remove.disabled = selected === null;
				buttons.clear.disabled = ! items.length;
			}
		}

		function showProblem( message ) {
			if ( ! problem ) {
				problem = message;
				render();
			}
		}

		await loadVendor();
		const create = config.provider === 'google' ? createGoogleMap : createTileMap;
		const map = await create( container, config, showProblem );
		const draw = new mapmoreForAcfVendor.TerraDraw( { adapter: map.adapter, modes: createModes( ( id ) => draw.getSnapshotFeature( id )?.properties.mode === 'circle' ) } );

		function changed() {
			problem = '';
			onChange( items.map( ( item ) => item.shape ) );
			render();
		}

		function setMode( name ) {
			mode = name;
			selected = null;
			draw.setMode( name );
			render();
		}

		function remove( ids ) {
			items = items.filter( ( item ) => ! ids.includes( item.id ) );
			const present = ids.filter( ( id ) => id !== null && draw.hasFeature( id ) );
			if ( present.length ) {
				draw.removeFeatures( present );
			}
		}

		function addShapes( shapes ) {
			items = shapes.map( ( shape ) => {
				const id = draw.getFeatureId();
				const feature = { ...toFeature( shape ), id };
				const crossesMeridian = shape.type === 'rectangle' && shape.bounds.west > shape.bounds.east;
				const isEditable = ! crossesMeridian && draw.addFeatures( [ feature ] )[ 0 ].valid;
				return { id: isEditable ? id : null, shape, feature };
			} );
			if ( items.some( ( item ) => item.id === null ) ) {
				showProblem( text.notEditable );
			}
			const bounds = boundsOf( items.filter( ( item ) => item.id !== null ).map( ( item ) => item.feature ) );
			if ( bounds ) {
				map.fit( bounds );
			}
		}

		function onFinish( id, { action } ) {
			const feature = draw.getSnapshotFeature( id );
			const item = items.find( ( candidate ) => candidate.id === id );
			const shape = fromFeature( feature, action, item );

			if ( item ) {
				Object.assign( item, { shape, feature } );
			} else {
				if ( ! config.multiple ) {
					remove( items.map( ( other ) => other.id ) );
					items = [];
				}
				items.push( { id, shape, feature } );
			}
			changed();

			// Terra Draw is still finishing its own work.
			setTimeout( () => {
				if ( destroyed || ! draw.hasFeature( id ) ) {
					return;
				}
				if ( shape.type === 'circle' ) {
					redrawCircle( id );
				}
				if ( ! item ) {
					setMode( 'select' );
					draw.selectFeature( id );
				}
			} );
		}

		/** Replaces the edited picture of a circle with the exact one. */
		function redrawCircle( id ) {
			const item = items.find( ( candidate ) => candidate.id === id );
			const { geometry } = toFeature( item.shape );
			try {
				draw.updateFeatureGeometry( id, geometry );
				item.feature = { ...item.feature, geometry };
			} catch {
				// Too close to a pole or the 180th meridian. The shape itself is right.
			}
		}

		function addButton( name, onClick ) {
			const button = document.createElement( 'button' );
			button.type = 'button';
			button.className = 'button mapmore-for-acf__button';
			button.dataset.action = name;
			if ( name in ICONS ) {
				button.innerHTML = `<svg viewBox="0 0 20 20" width="20" height="20" fill="currentColor" aria-hidden="true">${ ICONS[ name ] }</svg>`;
			}
			button.append( Object.assign( document.createElement( 'span' ), { textContent: text[ name ] } ) );
			button.addEventListener( 'click', onClick );
			buttons[ name ] = button;
			toolbar.append( button );
		}

		await new Promise( ( resolve ) => {
			draw.on( 'ready', resolve );
			draw.start();
		} );

		addShapes( config.shapes );

		if ( config.editable ) {
			draw.on( 'finish', onFinish );
			draw.on( 'select', ( id ) => {
				selected = id;
				render();
			} );
			draw.on( 'deselect', () => {
				selected = null;
				render();
			} );
			// The Delete key is handled by Terra Draw.
			draw.on( 'change', ( ids, type ) => {
				if ( type === 'delete' && items.some( ( item ) => ids.includes( item.id ) ) ) {
					items = items.filter( ( item ) => ! ids.includes( item.id ) );
					selected = null;
					changed();
				}
			} );

			for ( const name of [ 'select', ...DRAWING_MODES ] ) {
				addButton( name, () => setMode( name === mode ? 'select' : name ) );
			}
			addButton( 'remove', () => {
				remove( [ selected ] );
				selected = null;
				changed();
			} );
			addButton( 'clear', () => {
				setMode( 'select' );
				remove( items.map( ( item ) => item.id ) );
				items = [];
				changed();
			} );
		}
		setMode( mode );

		return {
			destroy() {
				destroyed = true;
				draw.stop();
				map.destroy();
			},
		};
	}

	mapmoreForAcf.createEditor = createEditor;
} )();
