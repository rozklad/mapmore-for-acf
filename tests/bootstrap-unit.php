<?php
/**
 * Unit tests run without WordPress.
 *
 * @package MapMoreForAcf
 */

define( 'ABSPATH', __DIR__ );
require dirname( __DIR__ ) . '/vendor/autoload.php';

// phpcs:disable
function wp_json_encode( $value, $flags = 0 ) {
	return json_encode( $value, $flags );
}
function __( $text ) {
	return $text;
}
// phpcs:enable
