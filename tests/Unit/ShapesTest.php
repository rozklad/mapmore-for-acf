<?php
/**
 * @package MapMoreForAcf
 */

namespace MapMoreForAcf\Tests\Unit;

use MapMoreForAcf\Shapes;
use PHPUnit\Framework\TestCase;

class ShapesTest extends TestCase {

	public function stored_values(): array {
		$cases = array();
		foreach ( require dirname( __DIR__ ) . '/fixtures/stored-values.php' as $type => $json ) {
			$cases[ $type ] = array( $json );
		}
		return $cases;
	}

	/**
	 * What version 0.x did on every save without a change.
	 */
	private function damage( string $json, int $times ): string {
		for ( $i = 0; $i < $times; $i++ ) {
			$json = wp_json_encode( $json );
		}
		return $json;
	}

	/**
	 * @dataProvider stored_values
	 */
	public function test_valid_values_keep_every_digit( string $json ): void {
		$this->assertSame( $json, Shapes::repair( $json ) );
		$this->assertSame( $json, Shapes::to_storage( $json ) );
	}

	/**
	 * @dataProvider stored_values
	 */
	public function test_damaged_values_are_recovered( string $json ): void {
		foreach ( array( 1, 2, 5 ) as $times ) {
			$damaged = $this->damage( $json, $times );
			$this->assertSame( $json, Shapes::repair( $damaged ), "$times saves" );
			$this->assertSame( $json, Shapes::to_storage( $damaged ), "$times saves" );
		}
	}

	/**
	 * @dataProvider empty_values
	 */
	public function test_empty_values( $value ): void {
		$this->assertSame( array(), Shapes::decode( $value ) );
		$this->assertSame( '', Shapes::to_storage( $value ) );
	}

	public function empty_values(): array {
		return array( array( null ), array( false ), array( '' ), array( '[]' ), array( '""' ), array( '"\"\""' ), array( 'null' ), array( 'false' ), array( '"null"' ), array( array() ) );
	}

	/**
	 * @dataProvider unreadable_values
	 */
	public function test_unreadable_values_are_left_alone( string $value ): void {
		$this->assertNull( Shapes::decode( $value ) );
		$this->assertNull( Shapes::to_storage( $value ) );
		$this->assertSame( $value, Shapes::repair( $value ) );
	}

	public function unreadable_values(): array {
		return array( array( 'Prague' ), array( '[{"type":' ), array( '5' ), array( 'true' ), array( '[1,2]' ), array( '["marker"]' ) );
	}

	public function test_php_values(): void {
		$marker = array(
			'type' => 'marker',
			'lat'  => 50.5,
			'lng'  => '14.25',
		);
		$json   = '[{"type":"marker","lat":50.5,"lng":14.25}]';
		$this->assertSame( $json, Shapes::to_storage( $marker ) );
		$this->assertSame( $json, Shapes::to_storage( (object) $marker ) );
		$this->assertSame( $json, Shapes::to_storage( array( $marker ) ) );
		$this->assertSame( '[{"type":"polyline","path":[{"lat":1.5,"lng":2}]}]', Shapes::to_storage( '[{"type":"polyline","path":[{"lat":"1.5","lng":"2"}]}]' ) );
	}

	/**
	 * @dataProvider invalid_shapes
	 */
	public function test_invalid_shapes( string $json ): void {
		$this->assertNotNull( Shapes::find_error( Shapes::decode( $json ) ) );
		$this->assertNull( Shapes::to_storage( $json ) );
	}

	public function invalid_shapes(): array {
		return array(
			'no type'            => array( '[{"lat":1,"lng":1}]' ),
			'unknown type'       => array( '[{"type":"star","lat":1,"lng":1}]' ),
			'type of wrong type' => array( '[{"type":["marker"],"lat":1,"lng":1}]' ),
			'no longitude'       => array( '[{"type":"marker","lat":1}]' ),
			'latitude too big'   => array( '[{"type":"marker","lat":90.1,"lng":1}]' ),
			'longitude too big'  => array( '[{"type":"marker","lat":1,"lng":-180.5}]' ),
			'not a number'       => array( '[{"type":"marker","lat":"<script>","lng":1}]' ),
			'boolean'            => array( '[{"type":"marker","lat":true,"lng":1}]' ),
			'negative radius'    => array( '[{"type":"circle","lat":1,"lng":1,"radius":-5}]' ),
			'no radius'          => array( '[{"type":"circle","lat":1,"lng":1}]' ),
			'empty path'         => array( '[{"type":"polygon","path":[]}]' ),
			'bad point'          => array( '[{"type":"polyline","path":[{"lat":1,"lng":1},null]}]' ),
			'no bounds'          => array( '[{"type":"rectangle"}]' ),
			'swapped bounds'     => array( '[{"type":"rectangle","bounds":{"south":5,"north":1,"west":1,"east":2}}]' ),
			'second is invalid'  => array( '[{"type":"marker","lat":1,"lng":1},{"type":"marker"}]' ),
		);
	}

	public function test_rectangle_across_the_180th_meridian_is_valid(): void {
		$json = '[{"type":"rectangle","bounds":{"south":-20,"west":170,"north":-10,"east":-170}}]';
		$this->assertSame( $json, Shapes::to_storage( $json ) );
	}

	/**
	 * @dataProvider features
	 */
	public function test_geojson( string $json, string $geometry, array $properties ): void {
		$feature = Shapes::to_feature( Shapes::decode( $json )[0] );
		$this->assertSame( 'Feature', $feature['type'] );
		$this->assertSame( $geometry, wp_json_encode( $feature['geometry'] ) );
		$this->assertSame( $properties, $feature['properties'] );
	}

	public function features(): array {
		return array(
			'marker'         => array( '[{"type":"marker","lat":50,"lng":14}]', '{"type":"Point","coordinates":[14,50]}', array( 'type' => 'marker' ) ),
			'circle'         => array(
				'[{"type":"circle","lat":50,"lng":14,"radius":120.5}]',
				'{"type":"Point","coordinates":[14,50]}',
				array(
					'type'   => 'circle',
					'radius' => 120.5,
				),
			),
			'polyline'       => array( '[{"type":"polyline","path":[{"lat":1,"lng":2},{"lat":3,"lng":4}]}]', '{"type":"LineString","coordinates":[[2,1],[4,3]]}', array( 'type' => 'polyline' ) ),
			'polygon'        => array( '[{"type":"polygon","path":[{"lat":1,"lng":2},{"lat":3,"lng":4},{"lat":5,"lng":0}]}]', '{"type":"Polygon","coordinates":[[[2,1],[4,3],[0,5],[2,1]]]}', array( 'type' => 'polygon' ) ),
			'closed polygon' => array( '[{"type":"polygon","path":[{"lat":1,"lng":2},{"lat":3,"lng":4},{"lat":5,"lng":0},{"lat":1,"lng":2}]}]', '{"type":"Polygon","coordinates":[[[2,1],[4,3],[0,5],[2,1]]]}', array( 'type' => 'polygon' ) ),
			'rectangle'      => array( '[{"type":"rectangle","bounds":{"south":1,"west":2,"north":3,"east":4}}]', '{"type":"Polygon","coordinates":[[[2,1],[4,1],[4,3],[2,3],[2,1]]]}', array( 'type' => 'rectangle' ) ),
		);
	}
}
