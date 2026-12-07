# Author sprites for Serrian Tide

Use **Admin → Official artwork & tilesets** to make sprites available to players. Use **My artwork & tilesets** for private artwork and sharing with specific accounts. Both accept individual sheets and portable ZIPs.

## Draw the sheet

| Setting | Value |
| --- | --- |
| File | A still PNG or WebP with an alpha channel. Use full transparency around the sprite. |
| Frame grid | Six square frames across. For four directions, use four rows ordered front (south), left (west), right (east), back (north). |
| Frame size | The examples use 64 × 64 pixels per frame and a 384 × 256 pixel sheet. For 32 or 128 pixel frames, use 192 × 128 or 768 × 512 pixels respectively. |
| Margins and spacing | Zero. Leave transparent space within a frame and keep the subject within its bounds. |
| Optional diagonal layout | Append southwest, southeast, northwest and northeast in that order. A 64 pixel eight-direction sheet is 384 × 512 pixels. |
| Common anchor | The workshop bodies use x = 0.5 and y = 0.875 measured from the upper left of each frame, or (32, 56) at 64 pixels. Use this origin for the character's position. Preserve the same anchor in every pose. |
| Normalized resolution | 32, 64 or 128 pixels. The body and parts must use the same normalized resolution. A larger source may be reduced during import. Inspect both the source and the resulting pixels. |

Each row has six poses in this order.

1. Neutral stance or resting wing position.
2. First reach, step, body bend or stroke.
3. First passing pose or recovery.
4. Opposite reach, step, body bend or stroke.
5. Opposite passing pose or recovery.
6. Secondary idle pose.

The idle loop plays poses **1, 6** at **480 ms** per pose. The movement loop plays **1, 2, 3, 1, 4, 5** at **105 ms** per pose. A full figure needs at least three visually different movement poses in each facing. Draw movement that fits the anatomy, including individual limb steps, a slither, knucklewalking, wing strokes, or a float cycle. Each direction has its own view. The first neutral pose belongs to both cycles.

## Upload a new body or full sprite

1. Select **Browse files** and choose the sheet. In the official manager, check **Use this artwork for character or creature sprites**.
2. Name the collection and the asset. Give body bases descriptive names, such as **Masculine, broad** or **Feminine, athletic**, so creators can recognize their shapes.
3. Set **Sprite role** to **Customizable body** for a modular base, or **Complete sprite** for a creature, ready-made NPC or alternate form. Set the **Body family** to the race's body family when the asset should appear for that race. Open **Alignment and custom frame timing** to give a new set of poses its own alignment name, such as `your-broad-body-v1`. Body family and alignment names use lowercase letters, numbers and dashes.
4. Select the appropriate standard layout under **Set up common frames**, then set **Movement style**. Under **Sheet slicing**, confirm the source dimensions and the normalized **Frame pixels**. The visual width and height in the alignment details describe how much space the sprite occupies at display scale.

## Upload a part that fits a body

1. Use the exact body sheet as a drawing guide. Draw on a separate transparent layer across every pose. Export only the new part. Keep wrists, head, torso and other attachment points aligned as the body moves.
2. Choose **Appearance component** for hair, facial hair, coloration, clothing, armor used as a cosmetic, accessories or anatomy details. Select the matching component category. Choose **Equipped item** if the piece should follow a real item from the equipment inventory.
3. Select **Match an existing body** and choose the body you drew over. The editor copies family, alignment, frames, timing, anchor, visual dimensions and normalized resolution. A part may fit more than one body if those settings and the drawn positions match. A different fit needs its own layer.
4. For equipment, set where it appears and when it should show, such as **off hand** when **Wielded**. Draw the item relative to the grip in each individual pose. Use **Layer order by direction** to choose where it passes behind or in front of the body. Select which features a covering item conceals.
5. For a layer completely out of sight from a direction, choose **Hidden in this facing** and leave that entire row transparent. A beard can disappear when viewed from behind. All other directions need visible layer pixels in their active frames and transparency around them.

Normal appearance order starts with the body and then follows the categories in the editor, beginning with coloration and markings, followed by anatomy details, clothes, armor, hair, facial hair, head adornments, accessories and equipment. The **Behind** category and per-facing **Behind body** settings draw behind the body. **In front** moves the layer above the ordinary stack.

## Validate, preview and publish

1. Enter the creator and license name and complete **Source and usage rights**. Supply the source, copyright, credits and terms and review what you may share, modify and export. Check the original artwork declaration only for work you have authority to claim.
2. Select **Validate and preview**. Check the preview in all four facings with **Play idle** and **Play movement**. If you matched a body, the preview shows the layer over that body. Look at grips, feet, loose clothing and attachment points throughout the cycle.
3. Select **Import collection**. For official artwork, select **Review license and publish**. New published components are available in the matching website libraries. To find them quickly, select **Uploaded artwork only** in the sprite chooser.
4. For an existing character, open **Realms → Character → Appearance**, choose the matching body, and use **Customize parts**. Pick the category and select the new artwork. Select **Save appearance**. Character creation uses **Save Character**.
5. For equipment, open the item in **Heavens → Equipment → Appearance** and choose **Assign equipment artwork**. The layer displays on a compatible wearer when the item enters the selected equipment state. Creature sprites are assigned in **Heavens → Creatures → Appearance**. Choose complete sprites for NPCs in their appearance editor. Use **Add a form appearance** to select a separate sprite for an alternate form.

## Portable packages

Each example ZIP is an importable artwork collection. Keep one unmodified to practice import and export. A version 3 package contains `manifest.json` at the ZIP root and the declared files in `images/`. The manifest includes stable collection and asset UUIDs, version numbers, image dimensions, SHA-256 hashes, exact byte counts, frame grid, anchors, sprite role, frame sequences and source rights. The downloadable package specification contains the full JSON schema.

For a new asset, upload its PNG through the website and export the resulting collection to get a package with its own IDs and file hashes. Keep an exported collection and its original masters together. Update an existing collection through **Prepare collection update**, which preserves the versions used by saved appearances.

Use **Delete sprite** in the artwork library to retire an uploaded sprite. This creates a new collection version with the optional `retiredSpriteIds` list. The IDs and files for earlier appearances stay intact. Use **Restore sprite** to return the artwork to the choices. Prepare later updates from the current version so they carry its retirement list forward.

| Importable example | Compatible body or destination |
| --- | --- |
| [Body foundations](body-foundations.zip) | Both humanoid foundations, masculine broad and feminine athletic |
| [Hairstyles](hairstyles.zip) | Broad humanoid body |
| [Facial hair](facial-hair.zip) | Broad humanoid body |
| [Coloration](coloration.zip) | Broad humanoid body |
| [Clothing](clothing.zip) | Broad humanoid body |
| [Accessories](accessories.zip) | Slender feminine elven body |
| [Equipment layers](equipment.zip) | Broad humanoid body, off hand |
| [Creature sprites](creature.zip) | Creature appearance |
| [NPC presets](npc-preset.zip) | NPC complete appearance |
| [Alternate forms](alternate-form.zip) | Alternate form appearance |
