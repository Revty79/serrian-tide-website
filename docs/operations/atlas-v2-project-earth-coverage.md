# Project Earth native coverage

Major Pass 5 includes a new, private contemporary Earth built with the current Atlas tools. The [construction assignment](../architecture/atlas-v2-major-pass-5-project-earth.md) and [functional coverage extension](../architecture/atlas-v2-major-pass-5-earth-functional-coverage.md) govern the exercise. This register starts with the implemented controls and persistence paths. Native acceptance requires a saved Earth example and a repeat through the rendered interface.

## Visible Worlds sections

| Section | Existing controls and record relationships | Earth exercise | Native result |
| --- | --- | --- | --- |
| World registry and Overview | World name, introduction, description, classification, tags, cover, owner, edit, archive, restore, private access, author notes | Create the private Earth World through the registry. Save and reopen its introduction and associated maps. | Fresh private World and description saved through the owner's verified local session. Full Overview coverage remains open. |
| Regions | Continent, island and location records with place, region or local-area scope, parent selection, search, edit and archive | Associate the continents, United States, states, Utah counties and Sevier settlements with their drawn geography. | Seven continents, all 50 states, D.C., 29 Utah counties and Sevier settlement locations saved. The Richfield and Salina Town records are nested inside Sevier County. |
| History | Historical eras and entries, approximate and exact time, author notes, search, context, typed links and Atlas appearances | Relate a dated Richfield or Salina entry to an earlier saved appearance. | Pending |
| Chronology | Dating systems, display preferences, eras, source dates and historical context | Establish the chosen Gregorian presentation and verify another display where supported. | Pending |
| Calendars | Calendar definitions, versions, epochs and day references, months, leap rules, assigned dates, adoptions and reforms | Author the modern calendar and retain dated history through a representative change or separate continuity. | Pending |
| Timelines | Primary and alternate timelines, scope, snapshots, archive and recovery, date interpretation | Create a bounded alternate presentation and compare isolated history with the primary World. | Pending |
| Peoples | Species, peoples, origins, cultures, civilizations, language, population, beliefs, traditions and relationships | Populate appropriate human and wildlife species, representative peoples, languages, beliefs, cultural practices and settlement relationships. | Pending |
| Individuals | Individuals, role and location associations, public and protected details, History and NPC relationships | Create and locate representative fictional individuals attached to the authored places. Verify the existing explicit NPC association without developing gameplay. | Pending |
| Politics | Polities, governments, institutions, offices, appointments, claims, agreements and conflicts | Represent the United States, Utah and relevant county institutions and relationships. Verify illustrative claims or conflicts in an identified exercise when contemporary content is unsuitable. | Pending |
| Organizations | Organizations, roles, memberships, assignments and networks | Record representative civic, commercial, transport and volunteer organizations in the authored settlements. | Pending |
| Cosmology | Cosmological frameworks, realms, celestial bodies, principles, relationships, sky cycles, observations and calendar links | Relate the Milky Way, Solar System, Earth and an illustrative sky example to their native Atlas maps. | Pending |
| Lore, Stories and Legends | Typed Story records, account and date fields, narrator context, associated places and historical pins | Write a short local account with related people, geography and History. | Pending |
| Towns | Town profiles, places, buildings, businesses, offerings, recorded entrances, settlement memberships and relationships | Create Richfield and Salina. Associate representative public buildings, shops and connected interiors. | Two Town profiles and nine Atlas structure associations saved. Richfield's profile opened the exact saved settlement map. Commerce and resident coverage remain open. |
| Atlas | Current pixel maps, exact saved appearances, entrances, map history and all authoring controls below | Construct and navigate E1 through E9. | E1 overview and all seven E2 continental maps saved and reopened. Regional authoring underway. |
| Campaigns and Source updates | World–Campaign association, source releases, independent continuity labels, dependencies and selective adoption | Use private, owned Campaign fixtures where applicable. Prove retained Earth identity while testing authorized copies. | Pending |
| Gameplay | Campaign-only materialization and existing authoring bridges | Verify existing record associations and permissions. New graphical gameplay, combat and movement mechanics are outside this assignment. | Pending applicable association checks |
| Sources and rights and Manage access | Origin and attribution records, ordinary and protected projections, exact versions, invitation, editing grant, lease and revocation | Record the Earth reference sources. Invite an owned reviewer, exercise normal collaboration, and confirm that ordinary readers cannot see protected content. | Pending |

The [typed-family register](../architecture/atlas-v2-content-coverage.json) identifies 33 versioned lore families and their exact storage authority. Current visible section sources are [Worlds workspace](../../src/features/worlds/world-workspace.tsx), [Regions](../../src/features/worlds/region-definitions-workspace.tsx), [Peoples and typed workshops](../../src/features/worlds/peoples-workspace.tsx), and [Towns](../../src/features/worlds/world-town-workspace.tsx). Review these alongside the [World tables](../../src/db/world-schema.ts), [typed lore and relationships](../../src/db/world-peoples-schema.ts), [geography tables](../../src/db/world-geographic-schema.ts), [town and commerce tables](../../src/db/world-town-commerce-schema.ts), and [map tables](../../src/db/world-pixel-map-schema.ts). Retired scientific terrain and earlier graphical Atlas engines are outside the exercise. Historical rows stay intact.

## Atlas capabilities

| Native workflow | Planned Earth use | Native result |
| --- | --- | --- |
| Create, find, open, rename, describe, archive, restore and select map type | Galaxy, Star system, Constellation, Sky chart, Planet or world, Continent, Region, Settlement, Underground, Building, Interior, Ship/station/vehicle, Local area and Tactical map. Check each after reopening. | Pending all 14 families |
| Artwork collection, category, named piece, global search, recent artwork, built-in reference and library | Browse geographic and local packs, apply correct pins, use exact cave artwork, import owned art, apply a named kit and create a template. | Pending |
| Brush, Erase, reset terrain, bucket Fill, Fill by points, Line, Rectangle, Outline, Sample and brush size | Coastlines, inland water, broad biomes, state/county work and detailed surfaces. Recheck exact fill reviews and undo. | Pending |
| Draw route, snap, move junction, route widths, corner properties, transitions and curving | Sevier River, highways, rail, utility pipes and branching local streets. Use the join setting and exact manual pieces. | Pending |
| Draw boundary, Draw label, Draw marker, select feature, move feature and move vertex | Coastlines, political boundaries, labels, settlements, cave entrances and celestial markers. | Pending |
| Layers, rename, hide, lock, opacity, order, duplicate and remove | Separate terrain, water, roads, boundaries, labels, structures, furnishings and publicly visible details. Verify locked and protected edits. | Pending |
| Object, move, remove, rotate, mirror, size, anchors and sample placed artwork | Buildings, trees, furnishings, industrial infrastructure, vehicles and symbolic markers. | Pending |
| Structure and footprint placement, association, duplication and relocation | Named civic and private sites, mobile exteriors with interiors and saved relocation. | Pending |
| Selection, additive point, rectangle and polygon selection, copy, paste, cut, grouped editing and reusable kits | A representative street and furnished room. Preserve members, exact orientation, group anchors and recovery. | Pending |
| Room, wall, corridor, door, window, opening, stairs, floor references and levels | Home, shop, office, restaurant, civic building, warehouse and a connected ground floor, upper floor and basement. | Pending |
| Map dimensions, resize anchors, separate map scale, grid and physical units | Appropriate illustrative world scale, regional and detailed local calibration, and exactly 3 ft tactical cells. | Pending |
| Full Screen, toolbar, panel toggles, mouse/keyboard/touch gestures, zoom, fit, center, minimap and focus | Sustained large-map and local authoring, desktop and bounded phone-size review. | Pending |
| Map hierarchy, associated World records, explicit entrances, one-way and two-way travel, arrivals, return and archive | Galaxy to Earth, Earth to seven continents, Utah and Sevier branch, settlement grounds, buildings, floors, underground links and vehicles. | Pending |
| Passability, barriers, cover, hazard, interactions and hidden fields | A private fictional underground exercise and selected public and restricted room and map records. | Pending |
| Historical appearances, comparison, associated history, archive, restore, independent edits | Richfield earlier town plan and current counterpart, a remodeled interior and a seasonal or night appearance. | Pending |
| Checkpoints, revision preview and restore, undo/redo, browser drafts, failed and committed acknowledgement recovery | Actual saves, browser reload and verified original-request recovery on owned Earth material. | Pending |
| Collaboration, access, source rights and private art grants | Owned creator and reviewer, invite, handoff, revocation and exact access after reopen. | Pending |
| PNG, JPEG, SVG, PDF, tactical tiled print and editable-package transfer | World overview, Utah detail and a tactical floor. Retain policy-appropriate exact art and assembly dependencies. | Pending |
| Paired environment backup, independent restoration, source publication and updater proof | Owner-review Earth with complete matching database and private roots. Reopen content from a restored copy and qualify the final exact application source. | Pending |

## Geographic references

- Natural Earth public-domain generalized land, coastlines, rivers and lakes will guide global and continental shapes. [Natural Earth data and terms](https://www.naturalearthdata.com/about/)
- The Census cartographic boundary files will guide the national, state and county shapes. Separate geographic framing will keep Alaska, Hawaii and the federal district distinct. [U.S. Census Bureau cartographic boundary files](https://www.census.gov/geographies/mapping-files/2025/geo/carto-boundary-file.html)
- Utah’s web map data and state water plan will guide Utah and Sevier County geography. Depict underground sites through fictional layouts. [Utah Geospatial Resource Center](https://api.mapserv.utah.gov/) · [Utah State Water Plan](https://le.utah.gov/interim/2026/pdf/00003199.pdf)
- NASA’s Solar System facts provide the major celestial names and bodies for an illustrative sky and Solar System. [NASA Solar System facts](https://science.nasa.gov/solar-system/solar-system-facts/)

## Defects and evidence

Record the creator task, exact reproduction, expected outcome, observed outcome, severity, cause, correction, source commit, regression, successful native retry and remaining limitation for each discovery. Add the exact Earth map and World record identities as native workflows are completed.

### E1 point entry at the wrap seam

On a 32,768 × 16,384 world map, draw Antarctica across the east–west seam with **Fill by points**. After reaching the southern boundary on the east edge, click its counterpart on the west edge. The isolated native authoring attempt remained at 59 points instead of adding the new corner. The nearby-point hit box recognized the repeated handle at the seam. This blocked completing the outline at fit zoom.

Use **Add points only** to enter a series of corners without dragging nearby handles, or hold Shift for an individual click. Clear the checkbox to move a point again. Exact duplicates in the same map copy are ignored. The owned large-map browser check adds adjacent corners both ways, removes the last corner and verifies that the remaining draft survives a reload. The fresh owner World completed and saved all 86 Antarctica corners using the visible tool. The existing handle behavior remains the default for editing a sketch. At fit zoom, one screen pixel still spans multiple cells, so very close points may require zooming in.

### E1 planetary save and local transfer

The private owner World reopened its 32,768 × 16,384 overview at revision 46. It retained 44 geographic features and five named layers, including land and ice, terrain and vegetation, inland water, and geographic labels. The approximate 40,075 × 20,004 km calibration and east–west wrapping match the illustrative overview. The map reopened with its grid off. A local focused Chromium sample with actual keyboard panning across the saved planet measured 18.1 ms p95 over 89 frame intervals and reported an 89 MiB JavaScript heap. This is one browser sample. The exact release and physical-device checks remain outstanding.

The owner downloaded an editable ZIP through the website. The private file passed ZIP integrity checks. The isolated workshop imported it through the visible file chooser as a new map, then reloaded and reopened all five layers and 44 features. A map package has no World identity, lore, connection graph or private storage backup.

### E1 physical scale display

At fit zoom on the authored planet, comparable distances appeared as `2,000 km horizontally` and `1,997,000 m vertically`. The scale now chooses familiar units for each direction independently, while keeping the calibrated distances and on-screen bar length. The owned wide-world browser fixture uses unequal horizontal and vertical calibration and checks the kilometre labels for both directions.

### E2 continental navigation

North America, South America, Europe, Africa, Asia, Australia and Oceania, and Antarctica each have a distinct World geography definition and calibrated continental map. The overview opened North America through the footprint on the canvas and each of the other six through the Connected maps panel. The overview breadcrumb returned from every map. The reopened North American map retained 14 features. Each of the other six retained four or five features. These maps use generalized coastlines and selected terrain areas. Additional local labeling and the full connected regional walkthrough remain open.

### E3 geographic outline controls

While drawing the first U.S. boundaries, the point count, finish, remove and cancel controls were below the fold in Properties. Creators lost access to them with that panel hidden. Routes, boundaries, labels and markers now offer those controls in the toolbar beside the canvas, with instructions and a live point count. The original layer's visibility and lock still apply. An owned browser finished a label with Properties hidden, reopened Properties to name it, then completed and saved a four-point boundary. The owner World exercised the new controls during national boundary work.

### E3 national regions and the map finder

The lower 48 outlines and the distinct District of Columbia label were saved through native map gestures. Each is associated with its World region. The rendered national map reopened with all 48 state boundaries in the original map. An authoring automation retry created a second map while the catalog was still loading. The duplicate was identified, renamed and archived through Map management. Its six boundaries were redrawn on the original map, and subsequent work uses the original map identity.

The Regions page still said Atlas was coming soon and offered no map link for North America. **Find in Atlas** now opens the matching live map from a saved current-timeline region or linked feature. The real North America record reopened its exact saved map in a new tab. The owned check covers the separate feature-linked case and confirms that dated and ordinary-knowledge requests withhold current positions. Earlier map metadata has been retained. Full dated appearance navigation is still open.

The national map also reached the existing eight-layer limit. Add layer had been disabled without explaining why. The layer panel now reports the limit and directs the creator to an existing layer. State and city names can share a label layer. The same eight-layer limit remains enforced by the document, renderer and database.

### Utah, Sevier County, and the town-to-interior walkthrough

Alaska and Hawaiʻi are authored as separate calibrated maps linked from the lower 48. Utah retains its 29 named county boundaries and World region links, the Great Salt Lake and Utah Lake, regional terrain, representative settlements, highways and the Sevier River. The Sevier County map has the valley and plateau, riverside farming, transport, a crossing and six settlements. The Richfield and Salina maps retain 17 named structures, roads and public spaces. Civic, commercial and residential locations are illustrative. [U.S. Census Bureau cartographic boundary files](https://www.census.gov/geographies/mapping-files/2025/geo/carto-boundary-file.html) · [Utah's Online Public Library on Sevier County geography](https://onlinelibrary.utah.gov/utah/counties/sevier-county/)

The civic hall has a separate grounds map, furnished ground floor, upper floor and basement. Native door and stair records link those floors. The basement links to fictional service tunnels with joining pipes and protected valve access. The regional cave marker links to a separate cave map with two-way surface access and a hidden one-way utility connection. The full route and return walkthrough remains open.

The new Richfield Town profile initially stayed blank after Save and close, though its values reopened after a reload. Multiple callbacks could refresh the previously selected Town. Refreshes now use the selected identity at the time of the request. The obsolete Atlas banner was removed from the active Town profile. Salina saved and immediately reopened in the normal interface. A second Richfield record made during the authoring retry was identified and archived, while the first record received its region and structure links. The authored population entries retain their 2020 Census dates. [Richfield Census QuickFacts](https://www.census.gov/quickfacts/fact/table/richfieldcityutah/POP060220) · [Utah incorporated-place Census table](https://tigerweb.geo.census.gov/tigerwebmain/Files/bas26/tigerweb_bas26_incplace_2020_tab20_ut.html)

**Find in Atlas** originally omitted the current Richfield settlement map even with saved Town links on its structures. Discovery now reads the exact current map's structure associations. The Richfield profile opens its saved map in a separate tab and keeps the original profile open. Existing ordinary-knowledge and dated restrictions still apply.

### One Earth at wide fit

With both side panels hidden, the fitted map could see more than 360 degrees and display a second Australia along the left edge. The wrapped viewport now shows at most one width of the saved world. Widescreen fit shows all seven continents in one centered view. Native zoom removes the side margins when the canvas fills, and the geographic coordinates and east–west pan behavior remain available.
