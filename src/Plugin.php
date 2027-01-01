<?php
/**
 * Plugin bootstrap.
 *
 * @package MapMoreForAcf
 */

namespace MapMoreForAcf;

defined( 'ABSPATH' ) || exit;

/**
 * Connects the field type to ACF, WPGraphQL and the admin.
 */
final class Plugin {

	public const VERSION = '1.0.0';

	private const DONATE_URL = 'https://buymeacoffee.com/rozklad';

	/**
	 * Main plugin file.
	 *
	 * @var string
	 */
	private $file;

	/**
	 * Registered field type, null when ACF is missing or the old version is active.
	 *
	 * @var MapField|null
	 */
	private $field;

	/**
	 * Constructor.
	 *
	 * @param string $file Main plugin file.
	 */
	public function __construct( string $file ) {
		$this->file = $file;
	}

	/**
	 * Registers all WordPress hooks.
	 */
	public function register_hooks(): void {
		add_action( 'acf/include_field_types', array( $this, 'register_field_type' ) );
		add_action( 'wpgraphql/acf/register_field_types', array( $this, 'register_graphql_type' ) );
		add_filter( 'rest_dispatch_request', array( $this, 'validate_rest_request' ), 10, 2 );
		add_action( 'admin_notices', array( $this, 'render_notices' ) );
		add_filter( 'plugin_row_meta', array( $this, 'add_row_meta' ), 10, 2 );
	}

	/**
	 * Registers the field type, unless the old version of this plugin already does.
	 */
	public function register_field_type(): void {
		if ( self::is_legacy_active() ) {
			return;
		}
		$this->field = new MapField( plugin_dir_url( $this->file ) );
		acf_register_field_type( $this->field );
	}

	/**
	 * Exposes the field in WPGraphQL as a JSON string.
	 *
	 * @param object $registry WPGraphQL for ACF field type registry.
	 */
	public function register_graphql_type( $registry ): void {
		$registry->register_field_type(
			'mapmore',
			array(
				'graphql_type' => 'String',
				'resolve'      => function ( $root, $args, $context, $info, $field_type, $field_config ) {
					$value = $field_config->resolve_field( $root, $args, $context, $info );
					// Inside a repeater the value is already formatted, elsewhere it is the stored text.
					if ( is_string( $value ) && null !== $this->field ) {
						$value = $this->field->format_value( $value, 0, $field_config->get_acf_field() );
					}
					return $value ? wp_json_encode( $value ) : null;
				},
			)
		);
	}

	/**
	 * Refuses invalid map values in REST requests, after the permission check.
	 *
	 * ACF offers the acf/validate_rest_value filter for this, but free ACF never runs it.
	 *
	 * @param mixed            $result  Response when another filter handled the request, otherwise null.
	 * @param \WP_REST_Request $request Request.
	 * @return mixed
	 */
	public function validate_rest_request( $result, $request ) {
		$values = 'GET' === $request->get_method() || null !== $result ? null : $request->get_param( 'acf' );
		if ( ! is_array( $values ) || null === $this->field ) {
			return $result;
		}

		foreach ( $values as $name => $value ) {
			$field = acf_get_field( $name );
			$valid = $field && 'mapmore' === $field['type'] ? $this->field->validate_rest_value( true, $value, $field ) : true;
			if ( is_wp_error( $valid ) ) {
				return $valid;
			}
		}
		return $result;
	}

	/**
	 * Explains on the Plugins screen why the field type is not available.
	 */
	public function render_notices(): void {
		$screen = get_current_screen();
		if ( ! $screen || 'plugins' !== $screen->id || ! current_user_can( 'activate_plugins' ) ) {
			return;
		}

		if ( self::is_legacy_active() ) {
			$message = __( 'MapMore for ACF is paused because its old version, "Advanced Custom Fields: MapMore", is still active. Deactivate the old version. Your fields and data stay as they are.', 'mapmore-for-acf' );
		} elseif ( ! class_exists( 'ACF' ) ) {
			$message = __( 'MapMore for ACF needs Advanced Custom Fields or Secure Custom Fields to be active.', 'mapmore-for-acf' );
		} else {
			return;
		}

		printf( '<div class="notice notice-warning is-dismissible"><p>%s</p></div>', esc_html( $message ) );
	}

	/**
	 * Adds the donation link to the plugin row.
	 *
	 * @param string[] $links Row links.
	 * @param string   $file  Plugin the row belongs to.
	 * @return string[]
	 */
	public function add_row_meta( $links, $file ) {
		if ( plugin_basename( $this->file ) === $file ) {
			$links[] = sprintf(
				'<a href="%s" target="_blank" rel="noopener">%s</a>',
				esc_url( self::DONATE_URL ),
				esc_html__( 'Buy me a coffee', 'mapmore-for-acf' )
			);
		}
		return $links;
	}

	/**
	 * Whether the pre-1.0 plugin (acf-field-type-mapmore) is loaded.
	 */
	private static function is_legacy_active(): bool {
		return function_exists( 'acf_field_type_mapmore' );
	}
}
