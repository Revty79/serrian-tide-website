# Complete directional sprite movement

The owner requires complete north, south, east and west idle and movement cycles for newly produced official mobile Characters, NPCs, creatures and alternate forms. Motion must fit the actual anatomy. Modular bodies, physical details, clothing and equipment must remain registered in every frame. Actual equipment changes drive visible layers through the existing equipment state.

## Portable sheet layout

Use six square poses per row on a transparent PNG or WebP with no margin or gutter. Use the same normalized ground anchor and frame dimensions throughout. Begin with the south, west, east and north rows in that order. The optional eight-direction profile appends southwest, southeast, northwest and northeast. The later engine can choose cardinal or diagonal clips from the same explicit facing data. Four directions provide the familiar and compact baseline. Diagonal poses can make diagonal travel easier to read in an eventual eight-way game, and every compatible layer would need the extra poses. [RPG Maker MZ asset standards](https://rpgmakerofficial.com/product/MZ_help-en/01_11_01.html) · [Godot 2D movement](https://docs.godotengine.org/en/stable/tutorials/2d/2d_movement.html)

| Pose | Walk example | Flight example |
| --- | --- | --- |
| 1 | Neutral stance | Neutral wing position |
| 2 | Left foot forward | Downstroke |
| 3 | Passing stance | Downstroke recovery |
| 4 | Right foot forward | Upstroke |
| 5 | Passing stance | Upstroke recovery |
| 6 | Secondary idle pose | Perch motion or hover recovery |

The movement loop plays poses 1, 2, 3, 1, 4, 5. The idle loop plays 1 and 6. The shared first pose connects the loops. The layout uses default intervals of 105 ms and 480 ms respectively. Matching modular layers must use the same intervals and anchors. Use pose changes appropriate to slithering, crawling, four-legged walking, primate locomotion, flying and floating. Handheld gear is drawn at the selected frame's grip. Layer setup can put that gear in front or behind for specific facings, and equipment can hide covered parts.

In Artwork, choose the standard layout and the appropriate movement style. Preview each facing using **Play idle** and **Play movement**. Validation checks the grid, exact frame sequences, common anchor, visible pixels and transparency. A standard full figure needs at least three visibly distinct poses per movement cycle. Repeating an entire movement direction under a new name fails validation. Assess the anatomy, attachment placement and apparent foot or wing movement by watching the rendered cycle at gameplay size.

Existing static or partial sheets remain available for saved appearances. The editor identifies them as still images or limited animation. They do not establish official animated coverage.

## Customize a Character

In **Realms → Character → Appearance**, choose a body that fits the selected race. Use **Customize parts** to change the registered clothing, complexion, hair or other applicable details. A body change keeps parts that fit the new body's poses. Use **Save Character** during creation or **Save appearance** for an existing Character.

NPCs can start from a complete preset. A Creature's **Appearance** tab shows its saved default or lets an authorized creator choose a new one. A named alternate appearance can link to the exact existing rules form. Available animated defaults appear when you select the form. Previewing a form leaves the active rules form as saved.

## Attach artwork to equipment

In **Heavens → Equipment**, open the item and select **Appearance**. Choose **Assign equipment artwork**. The selected layer describes its matching body alignment, displayed slot and the Equipment state in which it appears. Choose another layer for a different body or slot. Selecting a replacement for the same body alignment and slot updates that variant together with its saved revision.

A Character or NPC displays eligible artwork when the existing equipment controls mark the item Equipped, Worn or Wielded as required by the layer. The equipment controls continue to enforce ownership and rules. A missing or incompatible image leaves that item's state and statistics in place. In the Inventory sprite preview, expand **Equipped items without visible artwork** to see those entries. Private item artwork requires current artwork permission from the viewing account.

## Prepare further artwork

In **Admin → Official artwork & tilesets**, expand **Sprite authoring guide and examples** for the current [step-by-step guide and dimension table](../../public/sprites/workshop/sprite-authoring-guide.md). The ten example archives use independent collection and asset IDs. The downloads include both body foundations, hairstyles, facial hair, coloration, clothing, accessories, equipment, creatures, NPC presets and alternate forms. Owners can also upload the PNG from any of those packages as an individual sprite.

Select **Match an existing body** when uploading a part or equipment layer. It copies the exact frame registration and lets the validated preview play the new layer over the chosen body. The **Uploaded artwork only** filter in appearance choosers makes published artwork easy to find. An intentionally hidden facing can be entirely transparent, for example a beard seen from the back. Visible facings retain the existing image validation.

Keep the original source master, prompt or production notes and the normalized PNG. Export a version 3 portable package through Artwork to retain its manifest, artwork references and rights. Produce layers against the exact body alignment. Use the same pose positions and timing, then preview the composed result in each direction. Equipment artwork uses the same standard with a displayed slot and eligible equipment state. Cloaks, head coverings and held articles can specify direction-dependent order or conceal covered cosmetic detail.

- [Directional figure package](../../public/sprites/serrian-directional-sprites-v1.zip)
- [Equipment and physical appearance parts](../../public/sprites/serrian-directional-parts-v1.zip)
- [Directional wardrobe layers](../../public/sprites/serrian-directional-wardrobes-v1.zip)
- [Directional wardrobe layers for compact bodies](../../public/sprites/serrian-compact-wardrobes-v1.zip)
- [Importable workshop example with a compatible body and hair layer](../../public/sprites/serrian-movement-workshop-example-v1.zip)
- [ImageGen originals and prompts](../../data/sprites/movement-v1/source)
