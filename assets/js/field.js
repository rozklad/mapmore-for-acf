/* global acf, mapmoreForAcf, mapmoreForAcfData */
/** Connects the editor to ACF. */
( function () {
	'use strict';

	const MapField = acf.Field.extend( {
		type: 'mapmore',
		editor: null,
		observer: null,

		$control() {
			return this.$( '.mapmore-for-acf' );
		},

		$input() {
			return this.$( '.mapmore-for-acf > input[type="hidden"]' );
		},

		initialize() {
			const find = ( name ) => this.$( `.mapmore-for-acf__${ name }` ).get( 0 );
			const toolbar = find( 'toolbar' );
			const help = find( 'help' );
			const config = JSON.parse( this.$control().attr( 'data-config' ) );

			// A duplicated row arrives with a copy of the original map and its possibly changed value.
			toolbar.replaceChildren();
			const old = find( 'map' );
			const container = document.createElement( 'div' );
			container.className = 'mapmore-for-acf__map';
			container.style.height = old.style.height;
			old.replaceWith( container );
			if ( ! this.$input().prop( 'disabled' ) ) {
				config.shapes = JSON.parse( this.$input().val() || '[]' );
				config.damaged = false;
			}

			if ( config.error ) {
				help.textContent = config.error;
				help.classList.add( 'is-problem' );
				return;
			}

			// Nothing is requested from the map service until the map can be seen.
			this.observer = new IntersectionObserver( ( entries ) => {
				if ( ! entries.some( ( entry ) => entry.isIntersecting ) ) {
					return;
				}
				this.observer.disconnect();
				mapmoreForAcf
					.createEditor( { container, toolbar, help, config, onChange: ( shapes ) => this.store( shapes ) } )
					.then( ( editor ) => {
						if ( this.removed ) {
							editor.destroy();
						} else {
							this.editor = editor;
						}
					} )
					.catch( ( error ) => {
						window.console.error( error );
						help.textContent = mapmoreForAcfData.text.loadFailed;
						help.classList.add( 'is-problem' );
					} );
			} );
			this.observer.observe( container );
		},

		store( shapes ) {
			this.$input().prop( 'disabled', false );
			acf.val( this.$input(), shapes.length ? JSON.stringify( shapes ) : '' );
		},

		onRemove() {
			this.removed = true;
			if ( this.observer ) {
				this.observer.disconnect();
			}
			if ( this.editor ) {
				this.editor.destroy();
				this.editor = null;
			}
		},
	} );

	acf.registerFieldType( MapField );
} )();
