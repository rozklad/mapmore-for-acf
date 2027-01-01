/** Bundles the map libraries from node_modules to assets/vendor. Run after changing their versions. */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = resolve( dirname( fileURLToPath( import.meta.url ) ), '..' );
const packages = [ 'leaflet', 'terra-draw', 'terra-draw-leaflet-adapter', 'terra-draw-google-maps-adapter' ];
const read = ( name, file ) => readFileSync( join( root, 'node_modules', name, file ), 'utf8' );
const version = ( name ) => JSON.parse( read( name, 'package.json' ) ).version;
const banner = `/*! ${ packages.map( ( name ) => `${ name } ${ version( name ) }` ).join( ', ' ) }. Licenses: LICENSES.txt */`;

const options = {
	absWorkingDir: root,
	bundle: true,
	minify: true,
	legalComments: 'none',
	target: 'es2020',
	loader: { '.png': 'dataurl' },
};

// One private bundle: other plugins may load their own Leaflet as window.L.
await build( {
	...options,
	stdin: {
		resolveDir: root,
		contents: `
			export * as leaflet from 'leaflet/dist/leaflet-src.esm.js';
			export * from 'terra-draw';
			export { TerraDrawLeafletAdapter } from 'terra-draw-leaflet-adapter';
			export { TerraDrawGoogleMapsAdapter } from 'terra-draw-google-maps-adapter';
		`,
	},
	format: 'iife',
	globalName: 'mapmoreForAcfVendor',
	banner: { js: banner },
	outfile: 'assets/vendor/maps.js',
} );
await build( { ...options, entryPoints: [ 'node_modules/leaflet/dist/leaflet.css' ], banner: { css: banner }, outfile: 'assets/vendor/maps.css' } );

writeFileSync(
	join( root, 'assets/vendor/LICENSES.txt' ),
	packages.map( ( name ) => {
		const { repository, license } = JSON.parse( read( name, 'package.json' ) );
		const url = ( repository.url ?? repository ).replace( /^git\+/, '' ).replace( /^git:/, 'https:' );
		// The terra-draw packages are published without their license file.
		const text = name === 'leaflet' ? read( name, 'LICENSE' ) : readFileSync( join( root, 'scripts/terra-draw-license.txt' ), 'utf8' );
		return `${ name } ${ version( name ) } (${ license })\n${ url }\n\n${ text.trim() }\n`;
	} ).join( `\n${ '-'.repeat( 70 ) }\n\n` )
);
