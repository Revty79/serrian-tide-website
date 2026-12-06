# Serrian Tide sprite artwork

Sprites describe how an entity looks. Race, Creature and Character records remain authoritative for size, anatomy, ability and equipment. The artwork's width and height describe presentation around its placement anchor. Mechanical occupied space uses the actual rules and the three-by-three-foot tactical grid when a later interface places the entity on a map.

## Prepare a sheet

Use a still PNG or WebP with real alpha transparency. Retain the original master outside the normalized runtime sheet. A 128 by 128 square makes room for tall ears, broad limbs, equipment and coils. Artwork smaller than the frame leaves transparent padding. Work at a consistent pixel density with a slightly overhead three-quarter view and use nearest-neighbor sampling for previews and output. Complete sprites may use different source dimensions and select 32, 64 or 128 normalized pixels. Use larger visual extents for a wider creature without changing its occupied area.

For an initial four-direction walking sheet, put every frame in the same-sized cell and align the figure's contact point consistently. Leave transparent gutters where necessary and enter the expected margin and spacing in the artwork manager. The common frame layout uses 12 cells.

| Row | Left column | Center column | Right column |
| --- | --- | --- | --- |
| South | Idle | First step | Second step |
| West | Idle | First step | Second step |
| East | Idle | First step | Second step |
| North | Idle | First step | Second step |

The walking loop plays first step, idle, second step, idle at approximately 140–145 ms per frame. An idle sequence can have one frame. Slithering, crawling, floating, quadrupedal movement and flying may use their own poses and timing. A sprite needs one south-facing idle pose. A request for an unavailable movement plays the idle pose in that direction if it exists, then falls back to south idle. A complete static sprite uses one full frame.

Feet, the underside of a coil, or the landing point beneath a flying creature provide a useful anchor. The common anchor is halfway across and seven-eighths down the frame. Custom sheets can record a different normalized anchor for each frame. Place overhanging horns, tails and wings above or around the anchor, keeping the full subject inside the frame.

## Body families and parts

A **Customizable body** declares one compatible body family and alignment name. A component must match that body’s normalized frame size, grid, placement anchors, visual dimensions, direction frames and timing. A humanlike shirt aligns only to its specific matching registration. Make separate pieces for a different rig, including serpentine or wide-shouldered bodies. Keep the opaque artwork on the relevant part of the frame and leave the rest transparent.

The component order runs from art behind the body through coloration, markings, tails, wings, ears, clothing, armor, hair, facial hair, horns, crests, accessories and equipment artwork. Each category holds one selected part. Give palettes recognizable names and preview adjacent colors on light and dark backgrounds. Choosing cosmetic armor or equipment artwork leaves the entity’s actual gear alone. A **Complete sprite** contains the whole finished appearance and has its own frames and alignment.

## Upload and share

1. Open **Manage my artwork** and choose an image or a sprite package with **Browse files**, or drop it on the same control.
2. For an image, choose a sprite role, body family, movement and common frame layout. In the combined Atlas artwork manager, first select **Use this artwork for character or creature sprites**. Use the slicing and frame controls for a different source layout. Enter the source, creator and license.
3. Select **Validate and preview**. Confirm transparency, facing, movement and alignment in the preview. Select **Import collection** when the result looks right. Each uploaded collection starts private.
4. The collection owner can offer a recipient viewing, new use, or new use and source export. The source license also needs to allow the intended use. The appropriate artwork administrator handles official publication. Seeing a sprite attached to a saved figure grants access to that view alone.

## Portable format

An artwork ZIP uses the existing manifest and exact checksummed `images/` files, with package version 3 for sprites. Use a stable UUID and increment its numeric version for a deliberate change. Attach complete license and credit metadata to every version. The manifest records the sprite role, body family, alignment, visual dimensions, locomotion, optional palette and ordered frame indices with timing. It also records each frame's anchor and describes all source slices. The renderer can consume the format without Phaser. The standard artwork limits continue to apply, and a sprite sheet has a 64-frame limit.

Retain the original transparent files, editable master and generation or drawing record. The normalization step produces an inert PNG at the working grid’s exact size. Portable source export follows collection, recipient and license permissions. The official master [starter package](/sprites/serrian-starter-sprites-v1.zip) uses project-owned artwork reserved to that built-in edition. New editions and private assets use their own identifiers.

The [sprite workshop ZIP](/sprites/sprite-workshop-example-v1.zip) contains an importable example with independent identifiers. Open its `manifest.json` next to the images to compare the frame grid, anchor and artwork rights. The [starter inventory](../../data/sprites/starter-v1/manifest.json) lists every official sheet, normalized frame and documented source. The original source images and processing notes are stored alongside the inventory.

## Find and apply a sprite

- **Heavens → Races → Appearance** sets the body family, compatible parts and optional starting body. Expand **Compatible components and existing forms** to set the family for a saved rules form.
- **Realms → Character → Appearance** lets you choose a complete sprite or a customizable body. Open **Customize parts** for matching clothing and other options. Use **Save Character** during creation and **Save appearance** on an established Character.
- **Heavens → NPCs** has the same sprite controls on the NPC record. A Creature-derived NPC can use the original Creature’s artwork when its source permits new use.
- **Heavens → Creatures → Appearance** sets the Creature’s default. Use **Clear this sprite** to return to the fallback.
- **Add a form appearance** creates another named picture. **Link to an existing form** associates it with a form already recorded for that entity. Select the name under **Preview appearance** to see it without changing the active rules form.
