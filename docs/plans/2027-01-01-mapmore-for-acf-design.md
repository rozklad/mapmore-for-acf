# MapMore for ACF: plán přepisu

Stav: schváleno 1. 1. 2027, přepis ve větvi `feat/rewrite`. Nálezy jsou ze čtení kódu, pokud není uvedeno jinak.

## Proč přepis

- Kreslení stojí na Google Drawing Library. Google ji v květnu 2026 vypnul a jako náhradu uvádí Terra Draw.
- **Uložení beze změny rozbije hodnotu (#13).** Skrytý input hodnotu znovu zakóduje, takže z pole v JSON je řetězec s JSONem uvnitř. Mapa se pak ukáže prázdná a `get_field()` na PHP 8 skončí chybou `TypeError` (ověřeno v PHP na ukázkové hodnotě). Původní tvar v hodnotě zůstává a jde obnovit.
- Tlačítka mají pevné HTML id a input se hledá podle jména pole, takže dvě mapy na stránce nebo repeater nefungují správně.
- Při více tvarech by se úpravy zapsaly vždy k poslednímu (sdílená proměnná `key` ve smyčce).
- Výběr ikony markeru se nikdy neukládal, v kódu je označený `@wip`.

## Rozhodnutí

| Téma | Volba |
|---|---|
| Název | MapMore for ACF, slug `mapmore-for-acf` (k 1. 1. 2027 na wp.org volný) |
| Typ pole | zůstává `mapmore`, uložená data se hromadně nepřepisují |
| Mapy | Leaflet 1.9 + OpenStreetMap jako výchozí, Google volitelně s vlastním klíčem |
| Kreslení | Terra Draw 1.x s adaptéry pro Leaflet a Google (MIT) |
| Verze | WP 6.2+, PHP 7.4+, ACF i SCF, ACF 4 končí |
| Repozitář | převést na účet rozklad, přejmenovat na `mapmore-for-acf` |
| Ikony Noun Project | odstranit, žádná náhrada v 1.0.0 (výběr se nikdy neukládal) |

## Data a kompatibilita

Uložená hodnota je řetězec: JSON pole objektů.

| Tvar | Uložené vlastnosti |
|---|---|
| marker | `type`, `lat`, `lng` |
| circle | `type`, `lat`, `lng`, `radius` v metrech |
| polygon, polyline | `type`, `path`: seznam `{lat, lng}` |
| rectangle | `type`, `bounds`: `{south, west, north, east}` |

- Formát zůstává. Terra Draw pracuje s GeoJSON, převod tam a zpět je v jednom souboru JS a má vlastní testy.
- **Kruh:** Terra Draw ho drží jako polygon a poloměr v `radiusKilometers`. Ukládat se bude dál střed a poloměr v metrech. Otevření a uložení beze změny nesmí poloměr posunout, proto se nezměněný tvar ukládá v původní podobě.
- **Poškozené hodnoty:** při čtení dekódovat opakovaně (nejvýš 5x), dokud nevznikne pole. Prázdné varianty (`""`, `"\"\""`, `null`, `false`) znamenají prázdné pole. Oprava se do databáze zapíše až při uložení příspěvku.
- **`get_field()`** vrací dál první tvar jako PHP pole. Vnitřní `path` a `bounds` zůstanou objekty jako dnes, jinak by se rozbily šablony s `->lat`.
- Nastavení `height`, `center_lat`, `center_lng`, `zoom` i klíč přes `mapmore_google_api_key` fungují dál.

## Funkce 1.0.0

1. Marker, kruh, polygon, trasa, obdélník: nakreslit, upravit, smazat.
2. Volba "více tvarů" (#14). Vypnutá = dnešní chování. Zapnutá = `get_field()` vrací seznam tvarů.
3. Návratový formát: výchozí dnešní podoba, nebo GeoJSON.
4. Volba mapového podkladu: OpenStreetMap, vlastní URL dlaždic s uvedením autorů, Google.
5. Kontrola hodnoty na serveru: typ, rozsah souřadnic, počet bodů. Neplatná úprava ukáže chybu a nic nepřepíše.
6. REST API a WPGraphQL jako u JSON pluginu.

Mimo 1.0.0: vlastní ikony markerů, hledání adres, hotová mapa pro web. V readme bude krátká ukázka zobrazení na webu.

## Externí služby

- Leaflet i Terra Draw jsou přibalené v pluginu, nic se nenačítá z CDN.
- OSM dlaždice: pravidla OSMF plugin výslovně neřeší. Vyžadují viditelné uvedení autorů a správný Referer, doporučují možnost změnit URL bez aktualizace. Přístup můžou kdykoli omezit a zvlášť upozorňují služby, které vybírají dary. Proto je vlastní URL už v 1.0.0.
- wp.org chce popsat externí služby v readme a nekontaktovat servery bez souhlasu. Jestli stačí, že si správce přidá mapové pole, pravidla neříkají. Mapa se proto načte jen na stránce s tímto polem, nastavení řekne, odkud se bere, a readme odkáže na podmínky OSM a Google. Případné výhrady vyřešíme v review.

## Postup

1. **Základ:** nástroje a struktura z JSON pluginu, pole zatím jen čte a vrací stará data.
2. **Testy starých dat první:** ukázky všech tvarů včetně poškozených hodnot, teprve potom nový kód.
3. **Převodník** mezi uloženým formátem a GeoJSON.
4. **Editor** s Leafletem, potom více tvarů, potom adaptér pro Google.
5. **Serverová část:** kontrola, návratové formáty, REST, GraphQL.
6. **Grafika** podle společného manuálu (`docs/pixel-art-style.md` v projektu rozklad.dev).
7. **Vydání:** CI, Plugin Check, upgrade ze 0.4.0, GitHub, odpovědi na #13, #14 a #15. Na wp.org až po schválení JSON pluginu.

## Ověření

- Každý tvar: otevřít stará data, uložit beze změny, hodnota v databázi je stejná.
- Poškozená hodnota: mapa ukáže tvar a `get_field()` ho vrátí.
- Dvě mapy na stránce, group, repeater, flexible content, klasický i blokový editor.
- Kruh u pólu a tvary přes 180. poledník: buď fungují, nebo je omezení v readme.
- Google adaptér ručně s vlastním klíčem, klíč nikdy do repozitáře ani CI.
- Matice WP 6.2 až nightly, PHP 7.4 až 8.5, ACF i SCF jako u JSON pluginu.

## Rizika

- **Velikost:** Terra Draw má asi 260 kB nekomprimovaně. Načítat jen tam, kde je pole.
- **Google:** adaptér jde otestovat jen s účtem a klíčem. Když se zdrží, přesune se do 1.1.0.
- **Neznámá stará data:** ukázky jsou odvozené z kódu. Pomohla by reálná hodnota z webu, kde plugin běží.
