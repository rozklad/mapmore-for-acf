<?php
/**
 * Map field type.
 *
 * @package MapMoreForAcf
 */

namespace MapMoreForAcf;

defined( 'ABSPATH' ) || exit;

/**
 * ACF field type "mapmore". The value is stored as a JSON list of shapes, see Shapes.
 */
class MapField extends \acf_field {

	private const DEFAULT_HEIGHT = 400;
	private const DEFAULT_LAT    = 50.0665797;
	private const DEFAULT_LNG    = 13.794696;
	private const DEFAULT_ZOOM   = 4;

	private const OSM_URL         = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
	private const OSM_ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

	/**
	 * Plugin URL with a trailing slash.
	 *
	 * @var string
	 */
	private $url;

	/**
	 * Constructor.
	 *
	 * @param string $url Plugin URL with a trailing slash.
	 */
	public function __construct( string $url ) {
		$this->url = $url;
		parent::__construct();
	}

	/**
	 * Sets up the field type.
	 *
	 * @return void
	 */
	public function initialize() {
		$this->name        = 'mapmore';
		$this->label       = __( 'MapMore', 'mapmore-for-acf' );
		$this->description = __( 'A map for drawing markers, routes, polygons, rectangles and circles.', 'mapmore-for-acf' );
		$this->category    = 'advanced';
		$this->defaults    = array(
			'multiple'         => 0,
			'return_format'    => 'shape',
			'map_provider'     => 'osm',
			'tile_url'         => '',
			'tile_attribution' => '',
			'center_lat'       => '',
			'center_lng'       => '',
			'zoom'             => '',
			'height'           => '',
		);
	}

	/**
	 * Renders the field settings in the field group editor.
	 *
	 * @param array $field Field settings.
	 * @return void
	 */
	public function render_field_settings( $field ) {
		acf_render_field_setting(
			$field,
			array(
				'label'        => __( 'Multiple Shapes', 'mapmore-for-acf' ),
				'instructions' => __( 'Allow more than one shape on the map. get_field() then returns a list.', 'mapmore-for-acf' ),
				'type'         => 'true_false',
				'name'         => 'multiple',
				'ui'           => 1,
			)
		);

		acf_render_field_setting(
			$field,
			array(
				'label'        => __( 'Return Format', 'mapmore-for-acf' ),
				'instructions' => __( 'The value returned by get_field().', 'mapmore-for-acf' ),
				'type'         => 'radio',
				'name'         => 'return_format',
				'layout'       => 'horizontal',
				'choices'      => array(
					'shape'   => __( 'Shape', 'mapmore-for-acf' ),
					'geojson' => __( 'GeoJSON', 'mapmore-for-acf' ),
				),
			)
		);

		acf_render_field_setting(
			$field,
			array(
				'label'        => __( 'Map', 'mapmore-for-acf' ),
				'instructions' => $this->with_warning(
					__( 'The map images are loaded from the chosen service by the browser of everyone who edits this field.', 'mapmore-for-acf' ),
					$this->provider_problem( $field )
				),
				'type'         => 'select',
				'name'         => 'map_provider',
				'choices'      => array(
					'osm'    => __( 'OpenStreetMap', 'mapmore-for-acf' ),
					'custom' => __( 'Custom tile server', 'mapmore-for-acf' ),
					'google' => __( 'Google Maps (needs an API key)', 'mapmore-for-acf' ),
				),
			)
		);

		$only_custom = array(
			array(
				array(
					'field'    => 'map_provider',
					'operator' => '==',
					'value'    => 'custom',
				),
			),
		);

		acf_render_field_setting(
			$field,
			array(
				'label'        => __( 'Tile URL', 'mapmore-for-acf' ),
				'instructions' => __( 'Address with {z}, {x} and {y}.', 'mapmore-for-acf' ),
				'type'         => 'text',
				'name'         => 'tile_url',
				'placeholder'  => 'https://tiles.example.com/{z}/{x}/{y}.png',
				'conditions'   => $only_custom,
			)
		);

		acf_render_field_setting(
			$field,
			array(
				'label'        => __( 'Tile Attribution', 'mapmore-for-acf' ),
				'instructions' => __( 'Credit shown in the corner of the map. Links are allowed.', 'mapmore-for-acf' ),
				'type'         => 'text',
				'name'         => 'tile_attribution',
				'conditions'   => $only_custom,
			)
		);

		acf_render_field_setting(
			$field,
			array(
				'label'        => __( 'Center', 'mapmore-for-acf' ),
				'instructions' => __( 'Center of an empty map.', 'mapmore-for-acf' ),
				'type'         => 'text',
				'name'         => 'center_lat',
				'prepend'      => 'lat',
				'placeholder'  => (string) self::DEFAULT_LAT,
			)
		);

		acf_render_field_setting(
			$field,
			array(
				'label'        => __( 'Center', 'mapmore-for-acf' ),
				'instructions' => '',
				'type'         => 'text',
				'name'         => 'center_lng',
				'prepend'      => 'lng',
				'placeholder'  => (string) self::DEFAULT_LNG,
				'_append'      => 'center_lat',
			)
		);

		acf_render_field_setting(
			$field,
			array(
				'label'        => __( 'Zoom', 'mapmore-for-acf' ),
				'instructions' => __( 'Zoom of an empty map, from 1 to 19.', 'mapmore-for-acf' ),
				'type'         => 'number',
				'name'         => 'zoom',
				'min'          => 1,
				'max'          => 19,
				'placeholder'  => (string) self::DEFAULT_ZOOM,
			)
		);

		acf_render_field_setting(
			$field,
			array(
				'label'        => __( 'Height', 'mapmore-for-acf' ),
				'instructions' => '',
				'type'         => 'number',
				'name'         => 'height',
				'min'          => 200,
				'append'       => 'px',
				'placeholder'  => (string) self::DEFAULT_HEIGHT,
			)
		);
	}

	/**
	 * Renders the map.
	 *
	 * @param array $field Field settings and value.
	 * @return void
	 */
	public function render_field( $field ) {
		$value  = is_string( $field['value'] ) ? $field['value'] : (string) Shapes::to_storage( $field['value'] );
		$shapes = Shapes::decode( $value );
		$known  = null !== $shapes && null === Shapes::find_error( $shapes );

		$config = array(
			'editable' => empty( $field['disabled'] ) && empty( $field['readonly'] ),
			'multiple' => ! empty( $field['multiple'] ),
			'shapes'   => $known ? $shapes : array(),
			'damaged'  => ! $known,
			'center'   => array(
				'lat' => $this->number( $field['center_lat'], -85, 85, self::DEFAULT_LAT ),
				'lng' => $this->number( $field['center_lng'], -180, 180, self::DEFAULT_LNG ),
			),
			'zoom'     => $this->number( $field['zoom'], 1, 19, self::DEFAULT_ZOOM ),
		) + $this->provider_config( $field );

		// A disabled input is not submitted, so a value that cannot be read stays in the database until the map is changed.
		printf(
			'<div class="mapmore-for-acf" data-config="%1$s"><input type="hidden" name="%2$s" value="%3$s"%4$s><div class="mapmore-for-acf__toolbar" role="toolbar"></div><div class="mapmore-for-acf__map" style="height:%5$dpx"></div><p class="mapmore-for-acf__help" aria-live="polite"></p></div>',
			esc_textarea( (string) wp_json_encode( $config ) ),
			esc_attr( $field['name'] ),
			esc_textarea( $value ),
			$known && $config['editable'] ? '' : ' disabled',
			absint( $this->number( $field['height'], 200, 2000, self::DEFAULT_HEIGHT ) )
		);
	}

	/**
	 * Loads the field script. The map libraries are loaded by the script, only when a map is visible.
	 *
	 * @return void
	 */
	public function input_admin_enqueue_scripts() {
		$js = $this->url . 'assets/js/';
		wp_enqueue_style( 'mapmore-for-acf', $this->url . 'assets/css/field.css', array(), Plugin::VERSION );
		wp_enqueue_script( 'mapmore-for-acf-shapes', $js . 'shapes.js', array(), Plugin::VERSION, true );
		wp_enqueue_script( 'mapmore-for-acf-editor', $js . 'editor.js', array( 'mapmore-for-acf-shapes' ), Plugin::VERSION, true );
		wp_enqueue_script( 'mapmore-for-acf', $js . 'field.js', array( 'acf-input', 'mapmore-for-acf-editor' ), Plugin::VERSION, true );
		wp_localize_script(
			'mapmore-for-acf-shapes',
			'mapmoreForAcfData',
			array(
				'vendor' => add_query_arg( 'ver', Plugin::VERSION, $this->url . 'assets/vendor/maps.js' ),
				'styles' => add_query_arg( 'ver', Plugin::VERSION, $this->url . 'assets/vendor/maps.css' ),
				'marker' => $this->url . 'assets/images/marker.png',
				'text'   => array(
					'select'         => __( 'Select and edit', 'mapmore-for-acf' ),
					'marker'         => __( 'Marker', 'mapmore-for-acf' ),
					'linestring'     => __( 'Route', 'mapmore-for-acf' ),
					'polygon'        => __( 'Polygon', 'mapmore-for-acf' ),
					'rectangle'      => __( 'Rectangle', 'mapmore-for-acf' ),
					'circle'         => __( 'Circle', 'mapmore-for-acf' ),
					'remove'         => __( 'Delete shape', 'mapmore-for-acf' ),
					'clear'          => __( 'Clear map', 'mapmore-for-acf' ),
					'helpSelect'     => __( 'Click a shape to select it, then drag it or its points. Right-click a point to remove it.', 'mapmore-for-acf' ),
					'helpEmpty'      => __( 'Choose a shape above and draw it on the map.', 'mapmore-for-acf' ),
					'helpMarker'     => __( 'Click the map to place the marker.', 'mapmore-for-acf' ),
					'helpLinestring' => __( 'Click to add points. Click the last point again to finish.', 'mapmore-for-acf' ),
					'helpPolygon'    => __( 'Click to add points. Click the first point to finish.', 'mapmore-for-acf' ),
					'helpRectangle'  => __( 'Click one corner, then the opposite one.', 'mapmore-for-acf' ),
					'helpCircle'     => __( 'Click the center, then the edge.', 'mapmore-for-acf' ),
					'damaged'        => __( 'The saved value cannot be shown on the map. It stays unchanged until you draw a new shape.', 'mapmore-for-acf' ),
					'notEditable'    => __( 'Some saved shapes cannot be edited here, for example those crossing the 180th meridian. They stay unchanged.', 'mapmore-for-acf' ),
					'loadFailed'     => __( 'The map could not be loaded. The saved value stays unchanged.', 'mapmore-for-acf' ),
					'tilesFailed'    => __( 'Some map images could not be loaded.', 'mapmore-for-acf' ),
				),
			)
		);
	}

	/**
	 * Loads the style for warnings in the field settings.
	 *
	 * @return void
	 */
	public function field_group_admin_enqueue_scripts() {
		wp_enqueue_style( 'mapmore-for-acf', $this->url . 'assets/css/field.css', array(), Plugin::VERSION );
	}

	/**
	 * Recovers values damaged by version 0.x. The database is changed only when the post is saved.
	 *
	 * @param mixed      $value   Stored value.
	 * @param int|string $post_id Post ID.
	 * @param array      $field   Field settings.
	 * @return mixed
	 */
	public function load_value( $value, $post_id, $field ) {
		return is_string( $value ) ? Shapes::repair( $value ) : $value;
	}

	/**
	 * Validates a submitted value.
	 *
	 * @param bool|string $valid Current result, or an error message.
	 * @param mixed       $value Form input, slashed or not.
	 * @param array       $field Field settings.
	 * @param string      $input Input name.
	 * @return bool|string
	 */
	public function validate_value( $valid, $value, $field, $input ) {
		if ( true !== $valid ) {
			return $valid;
		}
		return $this->find_error( $this->unslash( $value ) ) ?? $valid;
	}

	/**
	 * Validates a value sent to the REST API.
	 *
	 * @param bool|\WP_Error $valid Current result.
	 * @param mixed          $value JSON text, a list of shapes or a single shape.
	 * @param array          $field Field settings.
	 * @return bool|\WP_Error
	 */
	public function validate_rest_value( $valid, $value, $field ) {
		$error = true === $valid ? $this->find_error( $value ) : null;
		return null === $error ? $valid : new \WP_Error(
			'rest_invalid_param',
			$error,
			array(
				'status' => 400,
				'param'  => $field['name'],
			)
		);
	}

	/**
	 * Converts the value to JSON text before it is saved.
	 *
	 * ACF does not validate drafts and update_field() calls, so an invalid value is stopped here:
	 * the stored one is kept.
	 *
	 * @param mixed      $value   Value to save.
	 * @param int|string $post_id Post ID.
	 * @param array      $field   Field settings.
	 * @return string|null
	 */
	public function update_value( $value, $post_id, $field ) {
		if ( null === $value ) {
			return null;
		}
		$json = Shapes::to_storage( $this->unslash( $value ) );
		if ( null === $json ) {
			$stored = acf_get_metadata( $post_id, $field['name'] );
			$json   = is_string( $stored ) ? $stored : '';
		}
		return wp_slash( $json );
	}

	/**
	 * Formats the value for templates.
	 *
	 * @param mixed      $value   Stored value.
	 * @param int|string $post_id Post ID.
	 * @param array      $field   Field settings.
	 * @return array
	 */
	public function format_value( $value, $post_id, $field ) {
		$shapes = Shapes::decode( $value );
		if ( ! $shapes || null !== Shapes::find_error( $shapes ) ) {
			return array();
		}
		$multiple = ! empty( $field['multiple'] );

		if ( 'geojson' === ( $field['return_format'] ?? 'shape' ) ) {
			$features = array_map( array( Shapes::class, 'to_feature' ), $shapes );
			return $multiple ? array(
				'type'     => 'FeatureCollection',
				'features' => $features,
			) : $features[0];
		}

		// Only the outer level is an array. Templates made for version 0.x read $value['path'][0]->lat.
		$shapes = array_map( 'get_object_vars', $shapes );
		return $multiple ? $shapes : $shapes[0];
	}

	/**
	 * Formats the value for the REST API. It is always made of shapes, so it can be sent back.
	 *
	 * @param mixed      $value   Stored value.
	 * @param int|string $post_id Post ID.
	 * @param array      $field   Field settings.
	 * @return array|null
	 */
	public function format_value_for_rest( $value, $post_id, array $field ) {
		$shapes = $this->format_value( $value, $post_id, array( 'return_format' => 'shape' ) + $field );
		return $shapes ? $shapes : null;
	}

	/**
	 * Describes the value in the REST API.
	 *
	 * @param array $field Field settings.
	 * @return array
	 */
	public function get_rest_schema( array $field ) {
		return array(
			'type'     => array( 'object', 'array', 'string', 'null' ),
			'required' => ! empty( $field['required'] ),
		);
	}

	/**
	 * Returns an error message for an invalid value.
	 *
	 * @param mixed $value Value without slashes.
	 */
	private function find_error( $value ): ?string {
		$shapes = Shapes::decode( $value );
		return null === $shapes ? __( 'The map value is not readable.', 'mapmore-for-acf' ) : Shapes::find_error( $shapes );
	}

	/**
	 * Removes slashes from form input. ACF passes the value slashed on save, but unslashed in its AJAX check.
	 *
	 * Slashed JSON with a string or a key in it is never valid JSON, so the two cannot be confused.
	 *
	 * @param mixed $value Value.
	 * @return mixed
	 */
	private function unslash( $value ) {
		if ( ! is_string( $value ) ) {
			return $value;
		}
		json_decode( $value );
		return JSON_ERROR_NONE === json_last_error() ? $value : wp_unslash( $value );
	}

	/**
	 * Describes where the map comes from.
	 *
	 * @param array $field Field settings.
	 * @return array<string, mixed>
	 */
	private function provider_config( array $field ): array {
		if ( 'google' === $field['map_provider'] ) {
			return array(
				'provider' => 'google',
				'key'      => $this->google_key(),
				'error'    => $this->provider_problem( $field ),
			);
		}
		$custom = 'custom' === $field['map_provider'] && '' === $this->provider_problem( $field );
		return array(
			'provider'    => 'tiles',
			'url'         => $custom ? trim( $field['tile_url'] ) : self::OSM_URL,
			'attribution' => $custom ? wp_kses( $field['tile_attribution'], array( 'a' => array( 'href' => true ) ) ) : self::OSM_ATTRIBUTION,
		);
	}

	/**
	 * Describes a problem with the chosen map.
	 *
	 * @param array $field Field settings.
	 */
	private function provider_problem( array $field ): string {
		$provider = $field['map_provider'] ?? 'osm';
		if ( 'google' === $provider && '' === $this->google_key() ) {
			return __( 'Google Maps needs an API key, which is not set. See the plugin description.', 'mapmore-for-acf' );
		}
		if ( 'custom' === $provider && ! preg_match( '#^https?://(?=.*\{z\})(?=.*\{x\})(?=.*\{-?y\})#', (string) $field['tile_url'] ) ) {
			return __( 'The tile URL is not complete, so OpenStreetMap is used.', 'mapmore-for-acf' );
		}
		return '';
	}

	/**
	 * Returns the Google Maps key set for this plugin in version 0.x, or the one set for ACF.
	 */
	private function google_key(): string {
		foreach ( array( 'mapmore_google_api_key', 'google_api_key' ) as $setting ) {
			// acf_append_setting(), recommended in version 0.x, stores a list.
			$key = acf_get_setting( $setting );
			$key = is_array( $key ) ? reset( $key ) : $key;
			if ( is_string( $key ) && '' !== $key ) {
				return $key;
			}
		}
		return '';
	}

	/**
	 * Returns a number from the settings, or the default when it is missing or out of range.
	 *
	 * @param mixed     $value         Setting.
	 * @param int       $min           Minimum.
	 * @param int       $max           Maximum.
	 * @param int|float $default_value Default.
	 */
	private function number( $value, int $min, int $max, $default_value ): float {
		return (float) ( is_numeric( $value ) && $value >= $min && $value <= $max ? $value : $default_value );
	}

	/**
	 * Appends a warning to setting instructions.
	 *
	 * @param string $instructions Instructions.
	 * @param string $warning      Warning or an empty string.
	 */
	private function with_warning( string $instructions, string $warning ): string {
		if ( '' === $warning ) {
			return $instructions;
		}
		return $instructions . '<br><strong class="mapmore-for-acf-warning">' . esc_html( $warning ) . '</strong>';
	}
}
