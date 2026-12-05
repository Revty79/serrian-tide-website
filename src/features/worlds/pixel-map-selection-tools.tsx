"use client";

const actions = [
  ["all", "Select entire layer", "Select all squares on this layer. Use a smaller area if the layer is too large to select at once."],
  ["none", "Deselect all", "Remove the selection outline and leave the artwork in place."],
  ["finish-polygon", "Finish area selection", "Close the outline you drew and select the artwork inside it."],
  ["copy", "Copy selection", "Copy the selected artwork. Use Paste to place a copy."],
  ["cut", "Cut selection", "Remove the selected artwork and keep a copy that you can paste."],
  ["clear", "Erase selected squares", "Remove paint from the selected squares on this layer."],
  ["rotate", "Rotate selection", "Turn the selected artwork a quarter turn clockwise."],
  ["mirrorX", "Flip left to right", "Reflect the selected artwork across its vertical center."],
  ["mirrorY", "Flip top to bottom", "Reflect the selected artwork across its horizontal center."],
] as const;

export function PixelMapSelectionTools({ disabled, count, polygon, clipboard, additive, onAdditive, onAction }: {
  disabled: boolean;
  count: number;
  polygon: number;
  clipboard: boolean;
  additive: boolean;
  onAdditive: (value: boolean) => void;
  onAction: (action: string) => void;
}) {
  return <details>
    <summary className="st-button is-secondary">Selection actions</summary>
    <div className="absolute left-0 top-full z-40 mt-1 max-h-[45dvh] w-full max-w-lg overflow-auto rounded-2xl border border-white/20 bg-[var(--st-surface)] p-4 shadow-2xl">
      <fieldset disabled={disabled}>
        <p>{count} selected cells · {polygon} corners drawn</p>
        <label title="Keep the squares you already selected when you select more."><input type="checkbox" checked={additive} onChange={event => onAdditive(event.target.checked)}/> Add to selection</label>
        <div className="mt-2 flex flex-wrap gap-2">
          {actions.map(([action, label, description]) => <button type="button" className="st-button is-secondary" key={action} title={description} onClick={event => {
            onAction(action);
            const menu = event.currentTarget.closest("details");
            if (menu) menu.open = false;
          }}>{label}</button>)}
        </div>
        <p>{clipboard ? "Artwork copied. Choose Paste and click where you want to put it." : "Select artwork on the map to copy, move, or change it. Map rules and notes stay on their original squares."}</p>
      </fieldset>
    </div>
  </details>;
}
