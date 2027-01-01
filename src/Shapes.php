<?php
/**
 * Stored map shapes.
 *
 * @package MapMoreForAcf
 */

namespace MapMoreForAcf;

defined( 'ABSPATH' ) || exit;

/**
 * Reads, checks and converts the stored value: a JSON list of shapes.
 *
 * The format comes from version 0.x and must not change:
 * marker {type, lat, lng}, circle {type, lat, lng, radius in metres},
 * polygon and polyline {type, path: [{lat, lng}]}, rectangle {type, bounds: {south, west, north, east}}.
 */
final class Shapes {

	/**
	 * Version 0.x encoded the whole value again on every save, so it can be wrapped several times.
	 */
	private const MAX_LAYERS = 10;

	/**
	 * Returns the shapes as objects, an empty list for no value, or null when the value is not readable.
	 *
	 * @param mixed $value JSON text without slashes, or a list of shapes, or a single shape.
	 * @return \stdClass[]|null
	 */
	public static function decode( $value ): ?array {
		if ( null !== $value && ! is_scalar( $value ) ) {
			$value = (string) wp_json_encode( $value );
		}
		if ( is_string( $value ) && '' !== $value ) {
			$value = json_decode( self::unwrap( $value ) );
			if ( JSON_ERROR_NONE !== json_last_error() ) {
				return null;
			}
		}

		if ( null === $value || '' === $value || false === $value ) {
			return array();
		}
		if ( $value instanceof \stdClass ) {
			$value = array( $value );
		}
		if ( ! is_array( $value ) ) {
			return null;
		}
		foreach ( $value as $shape ) {
			if ( ! $shape instanceof \stdClass ) {
				return null;
			}
		}
		return $value;
	}

	/**
	 * Returns stored JSON text in its original form, without the extra layers added by version 0.x.
	 *
	 * A readable or completely unknown value is returned as it is.
	 *
	 * @param string $json Stored value.
	 */
	public static function repair( string $json ): string {
		$shapes = self::decode( $json );
		if ( null === $shapes ) {
			return $json;
		}
		if ( ! $shapes ) {
			return '';
		}
		return self::unwrap( $json );
	}

	/**
	 * Returns JSON text to be stored, or null when the value is not valid.
	 *
	 * Text that is valid already is kept to the last digit.
	 *
	 * @param mixed $value JSON text without slashes, or a list of shapes, or a single shape.
	 */
	public static function to_storage( $value ): ?string {
		$shapes = self::decode( $value );
		if ( null === $shapes || null !== self::find_error( $shapes ) ) {
			return null;
		}
		if ( ! $shapes ) {
			return '';
		}
		$normalized = array_map( array( self::class, 'with_numbers' ), $shapes );
		$json       = is_string( $value ) ? self::unwrap( $value ) : '';
		if ( is_array( json_decode( $json ) ) && self::encode( $normalized ) === self::encode( $shapes ) ) {
			return $json;
		}
		return self::encode( $normalized );
	}

	/**
	 * Returns an error message for the first invalid shape.
	 *
	 * Unfinished paths with too few points are accepted, because version 0.x could store them
	 * and a post with such a value has to stay editable.
	 *
	 * @param \stdClass[] $shapes Shapes.
	 */
	public static function find_error( array $shapes ): ?string {
		foreach ( $shapes as $shape ) {
			switch ( $shape->type ?? null ) {
				case 'marker':
					$valid = self::is_point( $shape );
					break;
				case 'circle':
					$valid = self::is_point( $shape ) && self::is_number( $shape->radius ?? null, 0, INF );
					break;
				case 'polygon':
				case 'polyline':
					$path  = $shape->path ?? null;
					$valid = is_array( $path ) && $path && count( $path ) === count( array_filter( $path, array( self::class, 'is_point' ) ) );
					break;
				case 'rectangle':
					$bounds = $shape->bounds ?? null;
					$valid  = $bounds instanceof \stdClass
						&& self::is_number( $bounds->south ?? null, -90, 90 )
						&& self::is_number( $bounds->north ?? null, -90, 90 )
						&& self::is_number( $bounds->west ?? null, -180, 180 )
						&& self::is_number( $bounds->east ?? null, -180, 180 )
						&& $bounds->south <= $bounds->north;
					break;
				default:
					return __( 'The map contains a shape of an unknown type.', 'mapmore-for-acf' );
			}
			if ( ! $valid ) {
				/* translators: %s: Shape type, e.g. "circle". */
				return sprintf( __( 'The map contains a shape with invalid coordinates: %s.', 'mapmore-for-acf' ), $shape->type );
			}
		}
		return null;
	}

	/**
	 * Converts a shape to a GeoJSON feature.
	 *
	 * GeoJSON has no circle, so it becomes a point with a radius property.
	 *
	 * @param \stdClass $shape Valid shape.
	 * @return array<string, mixed>
	 */
	public static function to_feature( \stdClass $shape ): array {
		$properties = array( 'type' => $shape->type );

		switch ( $shape->type ) {
			case 'polyline':
				$geometry = array(
					'type'        => 'LineString',
					'coordinates' => array_map( array( self::class, 'to_position' ), $shape->path ),
				);
				break;
			case 'polygon':
				$ring = array_map( array( self::class, 'to_position' ), $shape->path );
				if ( end( $ring ) !== $ring[0] ) {
					$ring[] = $ring[0];
				}
				$geometry = array(
					'type'        => 'Polygon',
					'coordinates' => array( $ring ),
				);
				break;
			case 'rectangle':
				$bounds   = $shape->bounds;
				$geometry = array(
					'type'        => 'Polygon',
					'coordinates' => array(
						array(
							array( $bounds->west, $bounds->south ),
							array( $bounds->east, $bounds->south ),
							array( $bounds->east, $bounds->north ),
							array( $bounds->west, $bounds->north ),
							array( $bounds->west, $bounds->south ),
						),
					),
				);
				break;
			default:
				$geometry = array(
					'type'        => 'Point',
					'coordinates' => self::to_position( $shape ),
				);
				if ( 'circle' === $shape->type ) {
					$properties['radius'] = $shape->radius;
				}
		}

		return array(
			'type'       => 'Feature',
			'properties' => $properties,
			'geometry'   => $geometry,
		);
	}

	/**
	 * Removes the extra layers of encoding, leaving the innermost text untouched.
	 *
	 * @param string $json JSON text.
	 */
	private static function unwrap( string $json ): string {
		for ( $layer = 0; $layer < self::MAX_LAYERS; $layer++ ) {
			$inner = json_decode( $json );
			if ( ! is_string( $inner ) || '' === $inner ) {
				break;
			}
			$json = $inner;
		}
		return $json;
	}

	/**
	 * Encodes shapes the way they are stored.
	 *
	 * @param \stdClass[] $shapes Shapes.
	 */
	private static function encode( array $shapes ): string {
		return (string) wp_json_encode( array_values( $shapes ) );
	}

	/**
	 * Returns a copy with numeric strings, e.g. from an import, turned into numbers.
	 *
	 * @param \stdClass $shape Valid shape.
	 */
	private static function with_numbers( \stdClass $shape ): \stdClass {
		$copy = clone $shape;
		foreach ( get_object_vars( $copy ) as $key => $value ) {
			if ( 'path' === $key && is_array( $value ) ) {
				$copy->path = array_map( array( self::class, 'with_numbers' ), $value );
			} elseif ( 'bounds' === $key && $value instanceof \stdClass ) {
				$copy->bounds = self::with_numbers( $value );
			} elseif ( is_string( $value ) && is_numeric( $value ) && in_array( $key, array( 'lat', 'lng', 'radius', 'south', 'west', 'north', 'east' ), true ) ) {
				$copy->$key = $value + 0;
			}
		}
		return $copy;
	}

	/**
	 * Converts a point to a GeoJSON position.
	 *
	 * @param \stdClass $point Point.
	 * @return array<int, int|float>
	 */
	private static function to_position( \stdClass $point ): array {
		return array( $point->lng, $point->lat );
	}

	/**
	 * Whether the value has valid coordinates.
	 *
	 * @param mixed $value Value.
	 */
	private static function is_point( $value ): bool {
		return $value instanceof \stdClass
			&& self::is_number( $value->lat ?? null, -90, 90 )
			&& self::is_number( $value->lng ?? null, -180, 180 );
	}

	/**
	 * Whether the value is a finite number in the range.
	 *
	 * @param mixed $value Value.
	 * @param float $min   Minimum.
	 * @param float $max   Maximum.
	 */
	private static function is_number( $value, float $min, float $max ): bool {
		return ! is_bool( $value ) && is_numeric( $value ) && is_finite( (float) $value ) && $value >= $min && $value <= $max;
	}
}
