=== MapMore for ACF ===
Contributors: rozklad
Donate link: https://buymeacoffee.com/rozklad
Tags: acf, map, openstreetmap, polygon, geojson
Requires at least: 6.2
Tested up to: 7.2
Requires PHP: 7.4
Stable tag: 1.0.0
License: GPLv2 or later
License URI: https://www.gnu.org/licenses/gpl-2.0.html

A map field for Advanced Custom Fields and Secure Custom Fields. Draw markers, routes, polygons, rectangles and circles.

== Description ==

Adds a map field type where editors can draw more than a single pin:

* markers
* routes
* polygons
* rectangles
* circles with a radius in metres

Features:

* One shape per field, or as many as you need.
* `get_field()` returns a simple PHP array or GeoJSON.
* OpenStreetMap without any API key, your own tile server, or Google Maps with your key.
* Works in groups, repeaters, flexible content, the classic and the block editor.
* REST API and WPGraphQL for ACF.

The plugin needs Advanced Custom Fields (free or PRO) or Secure Custom Fields. It is not made by or affiliated with the authors of these plugins.

= Using the value =

By default `get_field()` returns the shape as an array:

`$shape = get_field( 'area' );
if ( $shape && 'circle' === $shape['type'] ) {
	echo esc_html( $shape['lat'] . ', ' . $shape['lng'] . ', ' . $shape['radius'] . ' m' );
}`

* marker: `type`, `lat`, `lng`
* circle: `type`, `lat`, `lng`, `radius` in metres
* route (`polyline`) and `polygon`: `type`, `path`, a list of objects with `lat` and `lng`
* rectangle: `type`, `bounds`, an object with `south`, `west`, `north` and `east`

An empty field returns an empty array. With "Multiple Shapes" turned on you get a list of these arrays.

= Showing the map on your website =

The plugin does not add any map to your website. Set the return format to GeoJSON and give it to a library of your choice, for example Leaflet:

`<div id="map" style="height: 400px"></div>
<script>
const map = L.map( 'map' );
L.tileLayer( 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: '&copy; OpenStreetMap contributors' } ).addTo( map );
const shapes = L.geoJSON( <?php echo wp_json_encode( get_field( 'area' ) ); ?>, {
	pointToLayer: ( feature, point ) => feature.properties.radius ? L.circle( point, { radius: feature.properties.radius } ) : L.marker( point ),
} ).addTo( map );
map.fitBounds( shapes.getBounds() );
</script>`

GeoJSON has no circles, so a circle is a point with a `radius` property.

== External services ==

The map images in the administration come from the service chosen in the field settings. They are requested by the browser of the person editing the field, only when the map is visible on the screen. The service receives their IP address, browser details, the address of your website and the part of the map they look at. The shapes they draw are not sent anywhere by this plugin.

= OpenStreetMap (default) =

Images are loaded from tile.openstreetmap.org, run by the OpenStreetMap Foundation. The service is free and without a guarantee. For heavy use choose another tile server.
[Tile usage policy](https://operations.osmfoundation.org/policies/tiles/), [terms of use](https://osmfoundation.org/wiki/Terms_of_Use), [privacy policy](https://osmfoundation.org/wiki/Privacy_Policy).

= Custom tile server =

Images are loaded from the address you enter. Please check the terms of its provider.

= Google Maps =

Used only when you choose it and set your own API key. The Google Maps JavaScript API is loaded from maps.googleapis.com with your key.
[Terms of service](https://cloud.google.com/maps-platform/terms), [privacy policy](https://policies.google.com/privacy).

== Installation ==

1. Install and activate Advanced Custom Fields or Secure Custom Fields.
2. Install and activate MapMore for ACF.
3. Add a field and choose the type MapMore.

== Frequently Asked Questions ==

= How do I upgrade from "Advanced Custom Fields: MapMore" 0.x? =

1. Back up your database.
2. Deactivate the old plugin.
3. Install and activate MapMore for ACF.
4. Check your maps and delete the old plugin.

Fields and data stay as they are. `get_field()` returns the same as before. Existing fields use OpenStreetMap after the upgrade. To keep Google Maps, choose it in the field settings.

= My map was empty after saving in version 0.x. Is the data lost? =

Usually not. The old version wrapped the value in another layer on every save. This version reads such values and stores them correctly the next time you save the post.

= How do I use Google Maps? =

Choose Google Maps in the field settings and set the key in your theme or plugin:

`add_action( 'acf/init', function () {
	acf_update_setting( 'google_api_key', 'YOUR_KEY' );
} );`

The setting `mapmore_google_api_key` from version 0.x works too. Restrict the key to your website in the Google Cloud console.

= Can a shape cross the 180th meridian? =

Such shapes cannot be drawn or edited. If you already have one, it is kept unchanged.

= Where is the source code? =

On [GitHub](https://github.com/rozklad/mapmore-for-acf). The file `assets/vendor/maps.js` is built from [Leaflet](https://github.com/Leaflet/Leaflet) and [Terra Draw](https://github.com/JamesLMilner/terra-draw) by `npm run vendor`.

== Screenshots ==

1. Several shapes in one field. The selected circle can be moved or resized.
2. Field settings.

== Changelog ==

= 1.0.0 =
* New name and a complete rewrite. Google removed the drawing tools used by the old version.
* New: OpenStreetMap or your own tile server, no API key needed.
* New: multiple shapes, GeoJSON, REST API and WPGraphQL.
* Fixed: saving a post without touching the map emptied the field. Damaged values are recovered.
* Fixed: several maps on one page, repeaters and flexible content.
* Removed: support for ACF 4 and the marker icons, whose choice was never saved.

= 0.4.0 =
* Testing environment.

== Upgrade Notice ==

= 1.0.0 =
Complete rewrite with OpenStreetMap. Deactivate the old plugin "Advanced Custom Fields: MapMore" first.
