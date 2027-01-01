<?php
/**
 * Demo field group: the map on its own, in a group, in a repeater and in flexible content.
 *
 * Loaded as a must-use plugin by the local test environment.
 *
 * @package MapMoreForAcf
 */

// Posts use the block editor, pages the classic one, so both can be tested.
add_filter(
	'use_block_editor_for_post_type',
	static function ( $enabled, $post_type ) {
		return 'page' === $post_type ? false : $enabled;
	},
	10,
	2
);

// Lets the browser tests write and read raw database values, such as those damaged by version 0.x.
add_action(
	'rest_api_init',
	static function () {
		register_rest_route(
			'mapmore-test/v1',
			'/meta/(?P<post>\d+)/(?P<key>\w+)',
			array(
				'methods'             => 'GET, POST',
				'permission_callback' => static function () {
					return current_user_can( 'manage_options' );
				},
				'callback'            => static function ( $request ) {
					if ( 'POST' === $request->get_method() ) {
						update_post_meta( $request['post'], $request['key'], wp_slash( $request['value'] ) );
						update_post_meta( $request['post'], '_' . $request['key'], 'field_' . $request['key'] );
					}
					return array( 'value' => get_post_meta( $request['post'], $request['key'], true ) );
				},
			)
		);
	}
);

add_action(
	'acf/init',
	static function () {
		$map = static function ( $key, $label, $extra = array() ) {
			return array_merge(
				array(
					'key'    => 'field_' . $key,
					'name'   => $key,
					'label'  => $label,
					'type'   => 'mapmore',
					'height' => 300,
				),
				$extra
			);
		};

		$locations = array();
		foreach ( array( 'post', 'page' ) as $post_type ) {
			$locations[] = array(
				array(
					'param'    => 'post_type',
					'operator' => '==',
					'value'    => $post_type,
				),
			);
		}

		acf_add_local_field_group(
			array(
				'key'                => 'group_map_demo',
				'title'              => 'Map demo',
				'show_in_rest'       => 1,
				'show_in_graphql'    => 1,
				'graphql_field_name' => 'mapDemo',
				'location'           => $locations,
				'fields'             => array(
					$map( 'map_plain', 'Plain' ),
					$map( 'map_multiple', 'Multiple shapes', array( 'multiple' => 1 ) ),
					$map( 'map_geojson', 'GeoJSON', array( 'return_format' => 'geojson' ) ),
					array(
						'key'        => 'field_map_group',
						'name'       => 'map_group',
						'label'      => 'Group',
						'type'       => 'group',
						'sub_fields' => array( $map( 'inner', 'In group' ) ),
					),
					array(
						'key'          => 'field_map_rows',
						'name'         => 'map_rows',
						'label'        => 'Repeater',
						'type'         => 'repeater',
						'layout'       => 'block',
						'button_label' => 'Add row',
						'sub_fields'   => array( $map( 'row', 'In row' ) ),
					),
					array(
						'key'          => 'field_map_flexible',
						'name'         => 'map_flexible',
						'label'        => 'Flexible content',
						'type'         => 'flexible_content',
						'button_label' => 'Add layout',
						'layouts'      => array(
							'layout_map' => array(
								'key'        => 'layout_map',
								'name'       => 'map',
								'label'      => 'Map',
								'display'    => 'block',
								'sub_fields' => array( $map( 'in_layout', 'In layout' ) ),
							),
						),
					),
				),
			)
		);

		// The browser tests replace this placeholder with a real key.
		if ( is_admin() ) {
			acf_update_setting( 'mapmore_google_api_key', 'placeholder' );
		}
		acf_add_local_field_group(
			array(
				'key'        => 'group_map_google',
				'title'      => 'Google Maps demo',
				'menu_order' => 1,
				'location'   => array( $locations[1] ),
				'fields'     => array(
					$map( 'google_one', 'Google', array( 'map_provider' => 'google' ) ),
					$map(
						'google_many',
						'Google, multiple shapes',
						array(
							'map_provider' => 'google',
							'multiple'     => 1,
						)
					),
				),
			)
		);
	}
);
