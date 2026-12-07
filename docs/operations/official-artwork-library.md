# Official Artwork Library redesign

## Starting audit

The assignment starts on synchronized main at `14325bc7475b537c6c888c584de33612e40413bd`. The Admin route currently mounts the same import-first `ArtworkManager` as the private Artwork page. Search returns collections, the administrator chooses a collection from a dropdown, and only then sees its assets. Existing contextual uploads in Race, Character, NPC, Creature, Item, Equipment and Atlas already use the shared intake services. Admin will retain that workshop for imports, licensing, immutable editions and package export.

| Existing capability | Finding and planned correction |
| --- | --- |
| Official and private collections | `artwork_collection`, immutable collection editions, publications, exact members and grants govern both libraries. The Admin gallery will query official collections only and the private entry will keep its existing authorization and interface. |
| Asset types | Portable format 1 includes Atlas tiles, objects and illustrations. Format 2 includes construction kits/templates with exact dependencies. Format 3 includes body foundations, modular sprites, creature/NPC sprites, portraits and equipped layers. Saved frame categories, sprite classifications and registration metadata can drive browse filters without changing artwork records. Release-bundled editions are sealed separately from uploaded art. |
| Current previews | The Sprite preview already knows direction, timing, layering and registration. The Atlas runtime already has a cardinal-neighbor frame convention and exact placement geometry. The inspector will render the actual image and these saved definitions. |
| Archive and replacement | Sprite retirement creates an immutable availability edition and saves the current version pins. Atlas asset heads have an archive flag. Entire collection archive and an update of a published edition are separate operations. Admin actions need an explicit review of the actual scope and version before committing. |
| Usage and ownership | Current visible assignments report a limited subset of exact-version appearances and owned maps. Indexed sprite and Atlas map pins, construction use and legacy Atlas composition pins can support authoritative aggregate observations. Private record titles and identifiers must follow the existing record readers. Some inferred, external or older uses lack complete coverage and must be labeled accordingly. |
| Storage, rights and recovery | The same private artwork store contains original and normalized bytes and the source-rights registry governs review, use and export. Backup/restore inventories the configured artwork root alongside PostgreSQL. The redesign will keep all original bytes, IDs, versions, licensing and storage entry points. |

## Delivery register

| Work | Status |
| --- | --- |
| Source and prior workflow audit | Complete. The searchable gallery opens first, with the selected artwork inspector beside it and a link to the collection workshop. |
| Gallery, previews and accessibility | The gallery, modular motion inspection, expanded Atlas preview, and responsive desktop and emulated phone layout are implemented. |
| Server-side usage, safe archive and restore, and version review | Implemented. The owned storage and portable-library regression passed from ledger 174 through 192. |
| Owned browser, storage/recovery and large-library verification | The gallery and Admin replacement journeys have passed in owned Windows Chromium and PostgreSQL 18. Hosted production-image and paired restoration checks are part of release qualification. |
| Exact-source hosted and updater qualification | Confirm the source, workflow results, digest, and installed updater receipt in the release delivery. |

## Administration workflow

| Before | Redesigned workflow |
| --- | --- |
| Search by collection and open a dropdown before seeing the artwork. | Open **Admin → Official artwork & tilesets**, then browse categories or search names. Filter by collection, compatibility and status. The gallery requests small images independently of the inspector. |
| Open the collection editor to inspect an asset. | Select a picture to see its saved file, sprite poses, compatible bodies or Atlas tile arrangement. Open **Expand preview** to adjust size, contrast and frame display. |
| Delete a sprite from choices through a browser confirmation, or archive a collection from its workshop. | Open **Archive artwork** or the collection availability panel. Confirm the listed thumbnail, scope and recorded usage. Find it again under **Archived artwork** and review restoration. |
| Published, original and revised versions were grouped in the import editor. | See current availability and version history in the inspector. Open the collection workshop to compare saved and proposed editions, register a new draft and separately publish it. |

## Scope of the usage report

The server counts saved appearance pins, current and retained Atlas map revisions, placed constructions, legacy map compositions, and World source or rights references. Administrative summaries leave private record titles and identifiers out. The separate exact-version assignment reader still applies the record's authority before showing a name. Counts can overlap across sources. Fallback appearances, external package copies, and some embedded legacy references are outside the report's coverage. Empty results describe the checked records only.

Admin availability changes use the existing collection revisions and artwork operation receipts. The server checks the selected scope and recorded references again under write locks before applying it. A mixed or stale request fails as one batch, leaving the affected entries available for a fresh review. Artwork in another collection is refused when a global per-image archive could affect that collection. Built-in editions are sealed with the website release. Kits follow collection availability. There is no permanent artwork deletion operation.

## Verification and limitations

- The owned artwork database exercised the migration prefix from 174 to the existing ledger 192, native-size original and normalized files, rights review, private access and revocation, portable package reimport, exact member versions, source World and two independent Campaign copies. This change adds no migration. The library uses the previously reviewed Atlas and sprite tables.
- A native sprite export reimported in an independent environment and passed paired database and artwork restoration. The receipt verifies the 192-entry migration ledger, both stored objects, one exact appearance pin, and the rendered image checksum.
- The Admin journey imported an individual transparent image through the browser, placed it on a saved map, compared a real different replacement beside the saved picture, published a new edition, and archived the collection. The map still referenced and displayed version 1. The existing spritesheet and portable collection workflow passed in the same browser run.
- The construction journey exported an owned kit and template directly from Atlas, published both, placed the kit, and opened its actual saved arrangement and aggregate placement count in the gallery. The town map retained the exact kit reference.
- Twenty-seven focused tests passed across artwork intake, sprite composition and registration, portable packages, construction versions, and map geometry. The complete TypeScript input set and changed application files passed typecheck and lint.
- The gallery fixture added 2,048 synthetic listing records in 128 separate collections and one licensed image with a protected Atlas dependency. The browser measured a 36-entry page and searched the separate collection picker. The fixture deliberately shares validated image bytes across listing records. Measurements describe a local owned development server and headless Chromium run. Capacity for thousands of distinct large masters remains unmeasured. [Measured timings](../screenshots/official-artwork-library/results.json)
  First decoded thumbnail took 1.63 seconds, name search 0.87 seconds, category filtering 0.88 seconds, the next page and scroll 1.28 seconds, and selecting the tile through the protected-usage display 0.28 seconds.
- Archive tests check a stale confirmation after a new map reference, protected map display through retirement, actor and origin restrictions, reversible exact identities, and a two-item batch after a filter change. The usage review exposes counts and categories. Linked records are limited to the underlying record reader's authority. Some older and external uses remain unknown.
- Batch review accepts up to 24 explicitly selected entries. Collection archive review shows current and historical members and refuses more than 512 unique entries. Assets and kits preserve their original collection rights and IDs. Edition editing supports tags and collection metadata. Moving existing identities between collections is outside the current rights model. Bundled artwork is managed through the application release, and kits follow their collection's availability.
- Phone evidence uses a 390-pixel emulated touch viewport. Hands-on device and owner application acceptance remain separate.
- The historical migration-0154 artwork harness stopped at its initial row comparison. Its two fixtures disagreed about source-rights, authentication and terrain tables before the artwork operations. The current owned Atlas and sprite fixtures supply the relevant artwork and recovery evidence.

## Screenshots from the owned browser

| Workflow | Evidence |
| --- | --- |
| Three-pane desktop gallery | [Desktop gallery](../screenshots/official-artwork-library/desktop-gallery.png) |
| Actual modular artwork animated over a compatible body | [Modular motion controls](../screenshots/official-artwork-library/modular-motion.png) |
| Atlas neighbor rules and protected map counts | [Connection preview and usage](../screenshots/official-artwork-library/connected-and-usage.png) |
| Actual saved kit arrangement | [Construction kit preview](../screenshots/official-artwork-library/construction-kit.png) |
| Explicit review before changing artwork availability | [Archive review](../screenshots/official-artwork-library/archive-confirmation.png) · [Restore review](../screenshots/official-artwork-library/restore-confirmation.png) |
| Existing image and proposed replacement | [Version comparison](../screenshots/official-artwork-library/replacement-comparison.png) |
| Emulated phone inspection | [Phone inspector](../screenshots/official-artwork-library/phone-inspector.png) |

## Owner update and review

After the release delivery confirms eligibility, run `serrian-update` on the managed website host. Then open **Admin → Official artwork & tilesets**. Find a hairstyle using **Hairstyles** and search, select a compatible body, then play movement and change the facing. Find a test Atlas asset and inspect its usage. Review the archive, open **Archived artwork**, and review restoration. Use the collection workshop when you want to compare a replacement or publish an edition. The workshop also retains exact-version exports and package documentation.

## Portable artwork contracts

Use **Download package specification** in the collection workshop for the current manifest schema. Image masters can be PNG, WebP or JPEG where the selected asset type permits them. Sprites use transparent PNG or WebP, explicit grid slicing, ordered direction and motion clips, and shared frame registration for modular parts. Atlas packages support individual assets, sheets and cardinal connection masks. Construction packages pin their exact artwork and arrangement. A compatible external authoring tool can supply these packages through the existing validated import path. [Sprite authoring](../../public/sprites/workshop/sprite-authoring-guide.md) · [Atlas package and geometry](../architecture/atlas-v2-artwork.md)
