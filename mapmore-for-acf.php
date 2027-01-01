<?php
/**
 * Plugin Name:       MapMore for ACF
 * Plugin URI:        https://github.com/rozklad/mapmore-for-acf
 * Description:       Adds a map field type to Advanced Custom Fields and Secure Custom Fields. Draw markers, routes, polygons, rectangles and circles.
 * Version:           1.0.0
 * Requires at least: 6.2
 * Requires PHP:      7.4
 * Author:            rozklad
 * Author URI:        https://rozklad.dev
 * License:           GPLv2 or later
 * License URI:       https://www.gnu.org/licenses/gpl-2.0.html
 * Text Domain:       mapmore-for-acf
 *
 * @package MapMoreForAcf
 */

defined( 'ABSPATH' ) || exit;

spl_autoload_register(
	static function ( $class_name ) {
		$prefix = 'MapMoreForAcf\\';
		if ( 0 !== strpos( $class_name, $prefix ) ) {
			return;
		}
		$file = __DIR__ . '/src/' . str_replace( '\\', '/', substr( $class_name, strlen( $prefix ) ) ) . '.php';
		if ( is_readable( $file ) ) {
			require $file;
		}
	}
);

( new MapMoreForAcf\Plugin( __FILE__ ) )->register_hooks();
