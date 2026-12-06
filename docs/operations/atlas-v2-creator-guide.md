# Making maps in Atlas

Open your World and select **Atlas**. If you see **Viewing saved work**, choose **Start editing**. Editing control belongs to the tab that holds it. When you finish, save your changes and choose **Release control** so another editor can take over.

## Start a map

1. Open **Create a map** and name it. Use **Map type** to decide how the map will be used. **Planet or world**, **Continent** and **Region** suit geography. **Settlement** is for streets and buildings. **Ship, station or vehicle**, **Underground** and the sky map types have tools for their setting.
2. Choose a starting terrain and size. A large ocean works well for a world map. A small blank map works well for an interior. Enter physical units and dimensions only when those distances are known. A **Tactical map** always uses squares that represent three feet on each side.
3. Select **Create map**. Use **Full Screen** when you want more room. Collapse **Artwork and layers** or **Properties panel** whenever you need the space. **Browse tools** lists the available tools. A question mark opens help for the nearby controls.

## Find artwork and draw terrain

- Use **Search all built-in artwork** for a named piece or subject, such as pine, railway or kitchen. Open **Filter artwork** to narrow by collection, category or genre. Select a thumbnail to use that artwork. The result count lists the pieces installed on your server.
- **Find tiles** searches the working palette. Use **Recent artwork** to return to pieces you just used. To choose an uploaded collection, open **Artwork library**, choose **Artwork collection**, and select its artwork version.
- Choose a floor or ground tile and then **Brush**. Drag to paint. **Fill** previews an area change before you apply it. For a coastline, lake or larger shape, choose **Fill by points**, click its corners, and choose **Fill outlined area**. Select **Add points only** when nearby corner handles get in your way.
- On geographic maps, choose **Illustrated terrain** for recognizable trees and relief at overview scales. Choose a terrain illustration suited to the area, then outline it on a terrain layer. Use separate layers for roads, labels and regional boundaries.
- For roads, rivers, rail and pipes, use **Draw route**. Choose suitable artwork and a path width, click along the route, then finish it. Matching connected artwork can join at shared endpoints. Use **Move junction** to move the shared meeting point or **Move corner** to adjust one path.

## Mark regions and link maps

Draw each place's actual boundary with **Draw region**. Close the outline and name it. **Move corner** adjusts a single point. Associate the shape with the correct **Feature World record** if the place already exists in Worlds. Keep boundaries and terrain on their own layers so either can be hidden.

From a detailed map, open **Parent map and footprint**. Choose its parent and the feature, object or square that should open this map. Apply the link and save. On the parent, use **Open connected map** and click the saved footprint. Try its edge as well as its center. A matching World record can also offer **Find in Atlas**.

## Build a settlement and a furnished house

1. Draw the streets before placing buildings. Choose building artwork, enter a name in **New structure name**, then use **Place structure**. The footprint preview shows how much ground it occupies. Save the settlement.
2. Select the named structure and choose **Create interior map**. On the new floor, choose a floor material and use **Draw room**. Drag across the room or click two opposite corners. Use a distinctive floor material for a kitchen or bath. Review any intended overlap with the foundation before accepting it.
3. For a rectangular room, select the floor and choose **Add walls around room**. To build an irregular shape, choose a wall piece, select **Draw wall**, click the corners and finish the path. Use **Lay floor inside walls** on a closed outline. Walls on the same layer join when their material and endpoints match.
4. Choose a door or window and use **Place door** or **Place window** beside a straight wall. Atlas fits compatible pieces into the wall. Give long openings their own span by dragging along a wall. Check the interior with **Fit floor plan**. The grid is subtler when the plan fits the screen and clearer when you zoom in. Use **Grid** above the canvas to hide it for a clean view.
5. Add a furnishings layer. Choose furniture in Artwork, then use **Object** and click where it belongs. Use a piece's normal dimensions unless you intend to change its footprint. Leave clear access to doors and stairs. After placement, select it in **Objects and connected maps** to adjust its position, size, rotation or mirror.

## Add floors, entrances and special environments

- From an attached interior, open **Add a level**. Name the new floor and choose its order. An upper floor has a positive order and a basement has a negative order. The level list opens each floor. Draw a stair landing on each side of the connection.
- Open **Entrances and passages** and choose **Add entrance**. Enter its name and starting square. Choose the destination map and landing square, then save. Choose the direction you intend. Test the departure and arrival from the live controls, and test the reverse trip when you made the connection two-way.
- For a cave, mine or utility tunnel, draw passages and rooms on an **Underground** map. Select appropriate walls, floors, cave or pipe artwork. Connect a surface opening or a basement stair with an entrance. **Area properties** can record restrictions or hazards. Mark protected features when their location should be visible only to authors.
- For a vehicle, place and save its exterior as a named structure. Use its attached interior and add decks or other levels there. Use matched seats, fittings and deck artwork. A door, hatch or gangway needs an entrance to its destination. Verify the actual arrival square.

## Work with layers, appearances and saved history

- Choose **Active layer** before drawing. **Add layer** adds one above it. **Rename or manage layer** gives it a name. Use **Move up**, **Move down** or the top and bottom buttons to control what covers what. Use **Hide layer** to inspect work below it and **Lock layer** to protect it from edits. To move selected items together, use the object selection controls and **Move to layer**.
- Open **Map appearances** and choose **Create an appearance** to make a new version of the saved location. Name it and optionally choose a historical era or record. Use **Open appearance** to switch between versions. Choose which appearance is active in the current timeline. **Map visibility** is beside **Save map**. System Canon is managed at World level.
- **Save map** writes a version to the database. Use **Undo** and **Redo** while you work. **Saved history and checkpoints** opens a saved revision or gives an important save a name. Restoring a version makes a new save and retains the earlier history.
- If a save was interrupted, check **Device recovery** on the same account and browser. Read the recovery notice and retry the retained request where offered. Keep any other tab's draft until its status is understood. A saved World version or a verified backup is needed for recovery beyond the browser.

## Bring artwork in or take a map out

- Open **Manage my artwork**, then **Browse files**. Choose an image, sprite sheet or supported artwork ZIP. Enter its source and license. For a sheet, check the slices, frame names, footprints and anchors. Choose **Validate and preview**, inspect the artwork, then **Import collection**. If Atlas reports a source-rights hold, review the exact edition's rights in the artwork manager. Return to **Artwork library** and choose **Refresh artwork**. Sharing access is a separate action.
- Save the intended revision and open **Export or print map**. Choose the area, output format and audience. For images, choose PNG, JPEG or SVG. For print, choose PDF and the paper size and orientation. For a tactical map at a specific cell size, choose **Tile at exact tactical scale**, enter the printed width of a cell, then print the PDF at **100%** or **Actual size**.
- Open **Download editable map** and choose **Download map ZIP** for an editable copy. To open a copy, use **Import editable map**, **Browse map packages** and **Preview map import**. Review its artwork requirements before **Import as a new map**. A single-map ZIP preserves its editable map content. The original World's relationships and full history are preserved through the World recovery workflow.
