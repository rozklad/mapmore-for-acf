<?php
/**
 * Integration tests run in the WordPress test suite provided by wp-env.
 *
 * @package MapMoreForAcf
 */

$mapmore_for_acf_root  = dirname( __DIR__ );
$mapmore_for_acf_suite = getenv( 'WP_TESTS_DIR' );

require $mapmore_for_acf_root . '/vendor/autoload.php';
define( 'WP_TESTS_CONFIG_FILE_PATH', __DIR__ . '/wp-tests-config.php' );
define( 'WP_TESTS_PHPUNIT_POLYFILLS_PATH', $mapmore_for_acf_root . '/vendor/yoast/phpunit-polyfills' );
require $mapmore_for_acf_suite . '/includes/functions.php';

tests_add_filter(
	'muplugins_loaded',
	static function () use ( $mapmore_for_acf_root ) {
		foreach ( array( 'secure-custom-fields/secure-custom-fields.php', 'advanced-custom-fields/acf.php', 'advanced-custom-fields-pro/acf.php', 'wp-graphql/wp-graphql.php', 'wpgraphql-acf/wpgraphql-acf.php' ) as $plugin ) {
			if ( file_exists( WP_PLUGIN_DIR . '/' . $plugin ) ) {
				require_once WP_PLUGIN_DIR . '/' . $plugin;
			}
		}
		require_once $mapmore_for_acf_root . '/mapmore-for-acf.php';
		require_once $mapmore_for_acf_root . '/tests/fixtures/mu-plugins/demo-fields.php';
	}
);

require $mapmore_for_acf_suite . '/includes/bootstrap.php';
