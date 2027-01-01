# MapMore for ACF

A map field type for Advanced Custom Fields and Secure Custom Fields: markers, routes, polygons, rectangles and circles.
User documentation and the changelog are in [readme.txt](readme.txt).

Until 1.0 this plugin was called *Advanced Custom Fields: MapMore* (`acf-field-type-mapmore`).
See [readme.txt](readme.txt) for how to upgrade.

## Development

Requires Docker, Node.js 22.13+, PHP 7.4+ and Composer.

```sh
composer install
npm ci
npm run env -- start --wp=7.2 --php=8.3 --acf=scf
```

Log in as `admin` / `password`. Posts use the block editor, pages the classic one, and both have a demo field group.

| Option | Values |
| --- | --- |
| `--wp` | `6.2`, `7.2`, `nightly`, … |
| `--php` | `7.4` – `8.5` |
| `--acf` | `scf`, `acf` or a path to an unzipped plugin such as ACF PRO |
| `--graphql` | also installs WPGraphQL and WPGraphQL for ACF |

Each combination is a separate site and they can run side by side.
Other commands take the same options: `url`, `stop`, `destroy`, `run … -- cli wp plugin list`.

### Checks

```sh
composer lint && composer analyse && composer test
npm run lint && npm test
npm run env -- run -- cli --env-cwd=wp-content/plugins/mapmore-for-acf vendor/bin/phpunit -c phpunit-integration.xml
WP_URL=$(npm run -s env -- url) npm run test:e2e
```

### Google Maps test

Needs a real key with the Maps JavaScript API, so it does not run in CI. Run it after every change of `assets/js/editor.js` or of the map libraries. The key must allow the address of the test site, e.g. `http://localhost:9427`.

On macOS, copy the key and save it to the Keychain once:

```bash
security add-generic-password -U -a "$USER" -s mapmore-google-maps-key -w "$(pbpaste | tr -d '[:space:]')"
```

Then, with a test site running:

```bash
WP_URL=$(npm run -s env -- url) npm run test:google
```

Elsewhere, set the `GOOGLE_MAPS_KEY` variable instead. Never commit the key.

### Map libraries

`assets/vendor` is built from the npm packages `leaflet`, `terra-draw` and its two adapters.
To update them, change the versions in `package.json` and run `npm install && npm run vendor`.

### Release

`scripts/build.sh` creates `dist/mapmore-for-acf.zip`.

## Support

The plugin is free. If it saved you some work, you can [buy me a coffee](https://buymeacoffee.com/rozklad).

## License

GPL-2.0-or-later. Versions before 1.0 were released under MIT.
The bundled libraries are listed in [assets/vendor/LICENSES.txt](assets/vendor/LICENSES.txt).
