# Atlas V2 — Major Pass 3 Supplement: Full-Screen Workspace and Input Control

Incorporate this mandatory usability correction into Major Pass 3A before expanding the world and settlement construction tools.

## 1. Correct the existing input problem

The owner reports that while editing a map, moving the pointer outside the mapping area can cause the entire webpage to move or scroll unexpectedly.

Investigate and correct the underlying pointer, wheel, keyboard, scrolling and camera interaction behavior.

- Painting, dragging, selecting and panning must not unintentionally move the surrounding webpage.
- Pointer movement outside the canvas must not cause uncontrolled camera movement or continued painting.
- Correctly capture, release or cancel active editing gestures.
- Handle pointer release outside the canvas, lost focus and interrupted gestures safely.
- Prevent map keyboard shortcuts from interfering with text fields or unrelated website controls.
- Preserve intentional scrolling within artwork palettes and properties panels.

Correct this behavior in both normal and full-screen editing modes.

## 2. Full-screen editing mode

Add a clearly visible Full Screen or Expand Workspace button directly within the Atlas editor.

Activating it must expand the complete mapmaking workspace to occupy the available screen.

Support browser-native full screen where available, with a viewport-filling workspace fallback where native full screen is unavailable or refused.

Full screen must include the entire editing environment, not merely the rendered canvas.

Temporarily hide unrelated website navigation, page content and surrounding panels that consume unnecessary screen space.

Provide an obvious Exit Full Screen control and support Escape to exit safely.

## 3. Dedicated workspace layout

The expanded workspace must retain convenient access to:

- Map canvas.
- Painting and editing toolbar.
- Artwork and tileset library.
- Layers.
- Object and tool properties.
- Selection tools.
- Undo and redo.
- Save controls and save status.
- Map navigation and minimap.
- Grid and zoom controls.
- Coordinates and physical scale.
- History and recovery controls.
- Future world, regional and settlement construction tools.

Use collapsible side panels and maximize the usable map area.

Panels must scroll independently without moving the canvas or entire workspace.

Keep frequently used controls immediately accessible without requiring the user to scroll down a webpage.

Maintain the established Serrian Tide appearance.

## 4. Camera and input behavior

Provide predictable, consistent map navigation.

- Mouse wheel over the canvas controls map zoom rather than webpage scrolling.
- Support deliberate camera panning through an appropriate mouse gesture or Space + drag.
- Painting and camera movement must remain distinct actions.
- Clicking or scrolling within a sidebar must not unintentionally move or edit the map.
- Entering or leaving full screen must preserve the active map, selected artwork, active layer, current tool, camera position, zoom, selections and unsaved edits.
- Resizing the browser or changing workspace mode must correctly resize the renderer without corrupting logical coordinates.

Prevent duplicate canvases, event listeners, stuck pointer states and renderer resource leaks.

Do not disable normal website scrolling globally. Restrict input and scroll containment to the appropriate active workspace.

## 5. Compatibility and accessibility

Maintain normal embedded editing mode as an available option.

Support ordinary desktop and laptop displays, responsive smaller screens and appropriate touch interaction.

Restore normal webpage scrolling and navigation after leaving full screen.

Preserve keyboard accessibility, visible focus indicators and an accessible exit mechanism.

Reuse the existing shared renderer and editor rather than creating a second independent map editor.

## 6. Acceptance testing

Use the actual browser-based Atlas interface to verify:

- Entering and exiting full screen repeatedly.
- Painting near every canvas edge.
- Dragging the pointer outside the canvas during editing.
- Releasing the pointer outside the canvas.
- Zooming without moving the surrounding webpage.
- Deliberate panning.
- Independent scrolling of artwork and layer panels.
- Switching tools and layers.
- Preserving unsaved edits, camera position and undo history across workspace transitions.
- Browser resizing and Escape behavior.
- Saving and reopening maps created in full-screen mode.
- Operation with representative large maps.
- Renderer cleanup and absence of duplicated event handlers.
- Continued normal website behavior after exiting the editor.

Include actual screenshots and test results in the Major Pass 3 completion report.

## 7. Scope

This is a focused Atlas usability correction, not a general website redesign.

Preserve all existing Major Pass 3 requirements, artwork functionality, permissions, map history, Campaign continuity, deployment safeguards and practical scalability targets.

Continue exclusively on main. Do not modify Production without authorization.

Complete this correction early in Major Pass 3A and retain it throughout subsequent development and final qualification.