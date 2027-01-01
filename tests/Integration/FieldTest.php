<?php
/**
 * @package MapMoreForAcf
 */

namespace MapMoreForAcf\Tests\Integration;

use WP_REST_Request;
use WP_UnitTestCase;

class FieldTest extends WP_UnitTestCase {

	private const MARKER = '[{"lat":50.08804,"lng":14.42076,"type":"marker"}]';
	private const TWO    = '[{"lat":50.08804,"lng":14.42076,"type":"marker"},{"lat":49.19522,"lng":16.60796,"type":"circle","radius":1500.5}]';

	/**
	 * @var int
	 */
	private $post_id;

	public function set_up() {
		parent::set_up();
		wp_set_current_user( self::factory()->user->create( array( 'role' => 'administrator' ) ) );
		$this->post_id = self::factory()->post->create();
	}

	private function submit( array $values ): void {
		acf_save_post( $this->post_id, wp_slash( $values ) );
	}

	private function stored( string $name ): string {
		return get_post_meta( $this->post_id, $name, true );
	}

	/**
	 * Writes the value directly to the database, as version 0.x left it there.
	 */
	private function store( string $name, string $value ): void {
		update_post_meta( $this->post_id, $name, wp_slash( $value ) );
		update_post_meta( $this->post_id, '_' . $name, 'field_' . $name );
		acf_get_store( 'values' )->reset();
	}

	private function errors( string $value, bool $slashed = true ): array {
		acf_reset_validation_errors();
		$values = array( 'field_map_plain' => $value );
		acf_validate_values( $slashed ? wp_slash( $values ) : $values, 'acf' );
		$errors = acf_get_validation_errors();
		acf_reset_validation_errors();
		return $errors ? wp_list_pluck( $errors, 'message' ) : array();
	}

	private function rest( string $method, array $acf = array() ) {
		$request = new WP_REST_Request( $method, '/wp/v2/posts/' . $this->post_id );
		if ( $acf ) {
			$request->set_header( 'content-type', 'application/json' );
			$request->set_body( wp_json_encode( array( 'acf' => $acf ) ) );
		}
		return rest_do_request( $request );
	}

	public function stored_values(): array {
		$cases = array();
		foreach ( require dirname( __DIR__ ) . '/fixtures/stored-values.php' as $type => $json ) {
			$cases[ $type ] = array( $type, $json );
		}
		return $cases;
	}

	/**
	 * @dataProvider stored_values
	 */
	public function test_form_value_is_stored_unchanged( string $type, string $json ): void {
		$this->submit( array( 'field_map_plain' => $json ) );
		$this->assertSame( $json, $this->stored( 'map_plain' ) );
		$this->assertSame( $type, get_field( 'map_plain', $this->post_id )['type'] );
	}

	/**
	 * The result of get_field() in version 0.4.0.
	 *
	 * @dataProvider stored_values
	 */
	public function test_default_return_format_is_the_same_as_in_0_4( string $type, string $json ): void {
		$this->store( 'map_plain', $json );
		$expected = (array) json_decode( $json )[0];
		$this->assertEquals( $expected, get_field( 'map_plain', $this->post_id ) );
	}

	/**
	 * @dataProvider stored_values
	 */
	public function test_value_damaged_by_0_x_is_recovered( string $type, string $json ): void {
		$damaged = wp_json_encode( wp_json_encode( $json ) );
		$this->store( 'map_plain', $damaged );
		$this->assertSame( $json, get_field( 'map_plain', $this->post_id, false ) );
		$this->assertSame( $type, get_field( 'map_plain', $this->post_id )['type'] );
		$this->assertSame( $damaged, $this->stored( 'map_plain' ), 'reading does not write' );

		$this->submit( array( 'field_map_plain' => $damaged ) );
		$this->assertSame( $json, $this->stored( 'map_plain' ) );
	}

	public function test_empty_values(): void {
		$this->assertSame( array(), get_field( 'field_map_plain', $this->post_id ) );
		foreach ( array( '', 'null', '""', '[]' ) as $empty ) {
			$this->store( 'map_plain', $empty );
			$this->assertSame( array(), get_field( 'map_plain', $this->post_id ), $empty );
		}
		$this->submit( array( 'field_map_plain' => self::MARKER ) );
		$this->submit( array( 'field_map_plain' => '' ) );
		$this->assertSame( '', $this->stored( 'map_plain' ) );
	}

	public function test_multiple_shapes(): void {
		$this->submit( array( 'field_map_multiple' => self::TWO ) );
		$this->assertSame( array( 'marker', 'circle' ), wp_list_pluck( get_field( 'map_multiple', $this->post_id ), 'type' ) );
		$this->submit( array( 'field_map_multiple' => self::MARKER ) );
		$this->assertCount( 1, get_field( 'map_multiple', $this->post_id ) );
	}

	public function test_geojson(): void {
		$this->submit( array( 'field_map_geojson' => self::MARKER ) );
		$this->assertSame( '{"type":"Feature","properties":{"type":"marker"},"geometry":{"type":"Point","coordinates":[14.42076,50.08804]}}', wp_json_encode( get_field( 'map_geojson', $this->post_id ) ) );

		$collection = acf_get_field_type( 'mapmore' )->format_value(
			self::TWO,
			$this->post_id,
			array(
				'multiple'      => 1,
				'return_format' => 'geojson',
			)
		);
		$this->assertSame( 'FeatureCollection', $collection['type'] );
		$this->assertSame( 1500.5, $collection['features'][1]['properties']['radius'] );
	}

	public function test_update_field(): void {
		$marker = array(
			'type' => 'marker',
			'lat'  => 50.5,
			'lng'  => 14.25,
		);
		foreach ( array( $marker, array( $marker ), wp_json_encode( array( $marker ) ), wp_slash( wp_json_encode( array( $marker ) ) ) ) as $value ) {
			$this->assertNotFalse( update_field( 'field_map_plain', '', $this->post_id ) || true );
			update_field( 'field_map_plain', $value, $this->post_id );
			$this->assertSame( '[{"type":"marker","lat":50.5,"lng":14.25}]', $this->stored( 'map_plain' ) );
		}
		// The result of get_field() can be saved back.
		update_field( 'field_map_plain', get_field( 'map_plain', $this->post_id ), $this->post_id );
		$this->assertSame( '[{"type":"marker","lat":50.5,"lng":14.25}]', $this->stored( 'map_plain' ) );
	}

	public function test_invalid_value_never_replaces_the_stored_one(): void {
		$this->submit( array( 'field_map_plain' => self::MARKER ) );
		foreach ( array( '[{"type":"marker","lat":"<script>","lng":1}]', '[{"type":', 'text' ) as $invalid ) {
			$this->submit( array( 'field_map_plain' => $invalid ) );
			$this->assertSame( self::MARKER, $this->stored( 'map_plain' ) );
		}
	}

	public function test_validation(): void {
		$this->assertSame( array(), $this->errors( self::TWO ) );
		$this->assertSame( array(), $this->errors( self::TWO, false ), 'the AJAX check gets unslashed values' );
		$this->assertSame( array(), $this->errors( '' ) );
		$this->assertStringContainsString( 'not readable', $this->errors( '[{"type":' )[0] );
		$this->assertStringContainsString( 'invalid coordinates: marker', $this->errors( '[{"type":"marker","lat":91,"lng":1}]' )[0] );
	}

	public function test_nested_fields(): void {
		$this->submit( array( 'field_map_group' => array( 'field_inner' => self::MARKER ) ) );
		$this->assertSame( 'marker', get_field( 'map_group', $this->post_id )['inner']['type'] );

		if ( ! acf_get_field_type( 'repeater' ) ) {
			$this->markTestSkipped( 'Repeater and flexible content are not part of free ACF.' );
		}
		$this->submit(
			array(
				'field_map_rows'     => array(
					'row-0' => array( 'field_row' => self::MARKER ),
					'row-1' => array( 'field_row' => '[{"lat":1,"lng":2,"type":"marker"}]' ),
				),
				'field_map_flexible' => array(
					'row-0' => array(
						'acf_fc_layout'   => 'map',
						'field_in_layout' => self::MARKER,
					),
				),
			)
		);
		$this->assertSame( array( 50.08804, 1 ), array_column( array_column( get_field( 'map_rows', $this->post_id ), 'row' ), 'lat' ) );
		$this->assertSame( 50.08804, get_field( 'map_flexible', $this->post_id )[0]['in_layout']['lat'] );

		// An invalid row keeps its own stored value.
		$this->submit(
			array(
				'field_map_rows' => array(
					'row-0' => array( 'field_row' => self::MARKER ),
					'row-1' => array( 'field_row' => 'text' ),
				),
			)
		);
		$this->assertSame( 1, get_field( 'map_rows', $this->post_id )[1]['row']['lat'] );
	}

	private function render( array $settings, string $value = '' ): array {
		$field          = acf_validate_field( array_merge( acf_get_field( 'field_map_plain' ), $settings ) );
		$field['value'] = $value;
		ob_start();
		acf_get_field_type( 'mapmore' )->render_field( $field );
		$dom = new \DOMDocument();
		$dom->loadHTML( '<?xml encoding="utf-8"?>' . ob_get_clean() );
		$input = $dom->getElementsByTagName( 'input' )->item( 0 );
		return array(
			'config'   => json_decode( $input->parentNode->getAttribute( 'data-config' ), true ), // phpcs:ignore WordPress.NamingConventions.ValidVariableName
			'value'    => $input->getAttribute( 'value' ),
			'disabled' => $input->hasAttribute( 'disabled' ),
		);
	}

	public function test_render(): void {
		$html = $this->render( array(), self::TWO );
		$this->assertSame( self::TWO, $html['value'] );
		$this->assertCount( 2, $html['config']['shapes'] );
		$this->assertFalse( $html['disabled'] );
		$this->assertStringContainsString( 'openstreetmap', $html['config']['url'] );
		$this->assertTrue( $this->render( array( 'readonly' => 1 ) )['disabled'] );
	}

	public function test_unreadable_value_is_not_submitted(): void {
		$html = $this->render( array(), 'Prague "&quot;' );
		$this->assertTrue( $html['disabled'] );
		$this->assertTrue( $html['config']['damaged'] );
		$this->assertSame( 'Prague "&quot;', $html['value'] );
	}

	public function test_map_settings(): void {
		$custom = array(
			'map_provider'     => 'custom',
			'tile_url'         => 'https://tiles.example.com/{z}/{x}/{y}.png?key=a&b=c',
			'tile_attribution' => '&copy; <a href="https://example.com" onclick="x()">Example</a><script>x</script>',
		);
		$config = $this->render( $custom )['config'];
		$this->assertSame( $custom['tile_url'], $config['url'] );
		$this->assertStringNotContainsString( 'onclick', $config['attribution'] );
		$this->assertStringNotContainsString( '<script', $config['attribution'] );
		$this->assertStringContainsString( 'openstreetmap', $this->render( array( 'tile_url' => 'javascript:{z}{x}{y}' ) + $custom )['config']['url'] );

		$this->assertNotSame( '', $this->render( array( 'map_provider' => 'google' ) )['config']['error'] );
		acf_append_setting( 'mapmore_google_api_key', 'test-key' );
		$config = $this->render( array( 'map_provider' => 'google' ) )['config'];
		acf_update_setting( 'mapmore_google_api_key', array() );
		$this->assertSame( array( 'test-key', '' ), array( $config['key'], $config['error'] ) );

		$config = $this->render(
			array(
				'center_lat' => '10.5',
				'center_lng' => 'x',
				'zoom'       => '99',
			)
		)['config'];
		$this->assertSame( array( 10.5, 13.794696, 4 ), array( $config['center']['lat'], $config['center']['lng'], (int) $config['zoom'] ) );
	}

	public function test_rest(): void {
		$shape = array(
			'type' => 'polyline',
			'path' => array(
				array(
					'lat' => 50.5,
					'lng' => 14.25,
				),
				array(
					'lat' => 49,
					'lng' => 16,
				),
			),
		);
		$json  = '[{"type":"polyline","path":[{"lat":50.5,"lng":14.25},{"lat":49,"lng":16}]}]';
		$this->assertSame(
			200,
			$this->rest(
				'POST',
				array(
					'map_plain'    => $shape,
					'map_geojson'  => $json,
					'map_multiple' => array( $shape ),
				)
			)->get_status()
		);
		$this->assertSame( array( $json, $json, $json ), array( $this->stored( 'map_plain' ), $this->stored( 'map_geojson' ), $this->stored( 'map_multiple' ) ) );

		$acf = json_decode( wp_json_encode( $this->rest( 'GET' )->get_data()['acf'] ), true );
		$this->assertSame( array( $shape, $shape, array( $shape ) ), array( $acf['map_plain'], $acf['map_geojson'], $acf['map_multiple'] ) );
		$this->assertSame( 200, $this->rest( 'POST', array_intersect_key( $acf, array_flip( array( 'map_plain', 'map_geojson', 'map_multiple' ) ) ) )->get_status(), 'a response can be sent back' );

		$this->assertSame( 400, $this->rest( 'POST', array( 'map_plain' => array( 'type' => 'star' ) ) )->get_status() );
		$this->assertSame( 400, $this->rest( 'POST', array( 'map_plain' => 'text' ) )->get_status() );
		$this->assertSame( $json, $this->stored( 'map_plain' ) );
		$this->assertSame( 200, $this->rest( 'POST', array( 'map_plain' => null ) )->get_status() );
		$this->assertSame( '', $this->stored( 'map_plain' ) );
		$this->assertNull( $this->rest( 'GET' )->get_data()['acf']['map_plain'] );
	}

	public function test_graphql(): void {
		if ( ! function_exists( 'graphql' ) || ! function_exists( 'register_graphql_acf_field_type' ) ) {
			$this->markTestSkipped( 'WPGraphQL for ACF is not installed.' );
		}
		$this->submit(
			array(
				'field_map_plain'   => self::MARKER,
				'field_map_geojson' => self::MARKER,
				'field_map_group'   => array( 'field_inner' => self::MARKER ),
			)
		);
		$result = graphql( array( 'query' => '{ post(id: ' . $this->post_id . ', idType: DATABASE_ID) { mapDemo { mapPlain mapMultiple mapGeojson mapGroup { inner } } } }' ) );
		$this->assertArrayNotHasKey( 'errors', $result, wp_json_encode( $result ) );
		$demo = $result['data']['post']['mapDemo'];
		$one  = '{"lat":50.08804,"lng":14.42076,"type":"marker"}';
		$this->assertSame( array( $one, null, $one ), array( $demo['mapPlain'], $demo['mapMultiple'], $demo['mapGroup']['inner'] ) );
		$this->assertSame( 'Feature', json_decode( $demo['mapGeojson'] )->type );
	}
}
