/**
 * Runs wp-env for a chosen WordPress / PHP / ACF combination.
 *
 *   npm run env -- start --wp=6.2 --php=7.4 --acf=scf
 *   npm run env -- run   --wp=6.2 --php=7.4 --acf=scf -- cli wp plugin list
 *   npm run env -- stop  --wp=6.2 --php=7.4 --acf=scf
 *
 * Every combination gets its own config file, so several can run side by side.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve( dirname( fileURLToPath( import.meta.url ) ), '..' );
const argv = process.argv.slice( 2 );
const split = argv.indexOf( '--' );
const own = split === -1 ? argv : argv.slice( 0, split );
const passthrough = split === -1 ? [] : argv.slice( split + 1 );
const command = own.find( ( arg ) => ! arg.startsWith( '--' ) ) ?? 'start';

const options = { wp: '7.2', php: '8.3', acf: 'scf', plugin: '.', port: '', graphql: '' };
for ( const arg of own.filter( ( item ) => item.startsWith( '--' ) ) ) {
	const [ key, value = '1' ] = arg.slice( 2 ).split( '=' );
	if ( ! ( key in options ) ) {
		throw new Error( `Unknown option --${ key }` );
	}
	options[ key ] = value;
}

const ACF_PLUGINS = {
	scf: 'https://downloads.wordpress.org/plugin/secure-custom-fields.zip',
	acf: 'https://downloads.wordpress.org/plugin/advanced-custom-fields.zip',
};

/** Resolves "6.2" to the newest 6.2.x release. */
async function coreUrl( version ) {
	if ( version === 'nightly' ) {
		return 'https://wordpress.org/nightly-builds/wordpress-latest.zip';
	}
	const response = await fetch( 'https://api.wordpress.org/core/version-check/1.7/' );
	const { offers } = await response.json();
	const match = offers.find(
		( offer ) => offer.version === version || offer.version.startsWith( `${ version }.` )
	);
	return `https://downloads.wordpress.org/release/wordpress-${ match?.version ?? version }.zip`;
}

/** Stable port per combination, so parallel environments do not collide. */
function portFor( name ) {
	let hash = 0;
	for ( const char of name ) {
		hash = ( hash * 31 + char.charCodeAt( 0 ) ) % 900;
	}
	return 9100 + hash;
}

const label = options.plugin === '.' ? '' : '-alt';
const name = `wp${ options.wp }-php${ options.php }-${ basename( options.acf ) }${ options.graphql ? '-graphql' : '' }${ label }`;
const dir = join( root, '.wp-env' );
const file = join( dir, `${ name }.json` );

if ( command === 'start' || ! existsSync( file ) ) {
	// A local path (e.g. an unzipped ACF PRO) is accepted besides "acf" and "scf".
	const acf = ACF_PLUGINS[ options.acf ] ?? resolve( options.acf );
	const plugins = [ acf, resolve( root, options.plugin ) ];
	if ( options.graphql ) {
		plugins.push(
			'https://downloads.wordpress.org/plugin/wp-graphql.zip',
			'https://downloads.wordpress.org/plugin/wpgraphql-acf.zip'
		);
	}
	mkdirSync( dir, { recursive: true } );
	writeFileSync(
		file,
		JSON.stringify(
			{
				core: await coreUrl( options.wp ),
				phpVersion: options.php,
				port: Number( options.port || portFor( name ) ),
				plugins,
				testsEnvironment: false,
				mappings: { 'wp-content/mu-plugins': join( root, 'tests/fixtures/mu-plugins' ) },
				config: { WP_DEBUG: true, WP_DEBUG_LOG: true, WP_DEBUG_DISPLAY: false, SCRIPT_DEBUG: true },
			},
			null,
			2
		)
	);
}

if ( command === 'url' ) {
	process.stdout.write( `http://localhost:${ JSON.parse( readFileSync( file, 'utf8' ) ).port }\n` );
	process.exit( 0 );
}

const args = [ 'wp-env', command, ...( command === 'run' ? [] : passthrough ), `--config=${ file }` ];
if ( command === 'run' ) {
	args.splice( 2, 0, ...passthrough );
}
const result = spawnSync( 'npx', args, { cwd: root, stdio: 'inherit' } );
process.exit( result.status ?? 1 );
