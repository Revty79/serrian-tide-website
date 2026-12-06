"use client";

import type { PackageAsset } from "@/features/map-rendering/artwork-package";
import { spriteAnimationLabel, spriteDirections, spriteEquipmentSlots, spriteLayerOrder, spriteLocomotion, standardSpriteClips, standardSpriteColumns, type SpriteArtwork, type SpriteMovementStandard } from "./sprite-artwork";

export const spriteBodyFamilies = {
  humanoid: "Humanlike",
  elflike: "Elflike",
  stocky: "Short and broad",
  "half-elven": "Human and elven ancestry",
  "half-orcish": "Human and orc ancestry",
  "winged-elf": "Small winged elf",
  gnome: "Gnome",
  goblin: "Goblin",
  smallfolk: "Smallfolk",
  bestial: "Bestial humanoid",
  "beast-form": "Large upright beast form",
  orcish: "Orcish",
  draconic: "Draconic humanoid",
  serpentine: "Serpentine",
  primate: "Primate",
  quadruped: "Four-legged creature",
  arachnid: "Arachnid",
  flying: "Flying creature",
  unusual: "Unusual creature",
} as const;

export function starterSpriteArtwork(): SpriteArtwork {
  return {
    kind: "complete", bodyFamily: "humanoid", alignment: "human-standard-v1", locomotion: "none",
    visualWidth: 1, visualHeight: 1.4, clips: [{ direction: "south", motion: "idle", frames: [0], milliseconds: 180 }],
  };
}

export function SpriteArtworkEditor({ asset, change, frozen }: { asset: PackageAsset & { sprite: SpriteArtwork }; change: (asset: PackageAsset) => void; frozen: boolean }) {
  const sprite = asset.sprite;
  function patch(next: SpriteArtwork) { change({ ...asset, sprite: next }); }
  function layout(value: "single" | "directions" | SpriteMovementStandard) {
    const legacyClips: SpriteArtwork["clips"] = spriteDirections.flatMap((direction, index) => {
      const idle = index * 3;
      return [
        { direction, motion: "idle", frames: [idle], milliseconds: 180 },
        { direction, motion: "move", frames: [idle + 1, idle, idle + 2, idle], milliseconds: 140 },
      ];
    });
    const movementStandard = value === "single" || value === "directions" ? undefined : value;
    const clips = movementStandard ? standardSpriteClips(movementStandard) : value === "single" ? starterSpriteArtwork().clips : legacyClips;
    const columns = movementStandard ? standardSpriteColumns : value === "single" ? 1 : 3;
    const rows = value === "single" ? 1 : clips.length / 2;
    const width = Math.floor(asset.width / columns), height = Math.floor(asset.height / rows);
    change({ ...asset, slicing: { columns, rows, width, height, spacing: 0, margin: 0, framePixels: 128 },
      frames: Array.from({ length: columns * rows }, (_, index) => ({ index, name: `Pose ${index + 1}`, category: "Sprites", subcategory: "", tags: [], anchor: [.5, .875], footprint: [1, 1] })),
      sprite: { ...sprite, locomotion: value === "single" ? "none" : sprite.locomotion === "none" ? "walk" : sprite.locomotion, movementStandard, clips },
    });
  }
  return <fieldset disabled={frozen} className="my-3 grid gap-3">
    <legend className="font-semibold">Sprite setup</legend>
    <label>Sprite role <select aria-label="Sprite role" className="st-control" onChange={event => {
      const { bodyFamily, alignment, locomotion, visualWidth, visualHeight, clips, palette, movementStandard } = sprite;
      const shared = { bodyFamily, alignment, locomotion, visualWidth, visualHeight, clips, palette, movementStandard };
      if (event.target.value === "gear") patch({ ...shared, kind: "layer", component: "equipment", equipment: { slot: "torso", state: "worn" } });
      else if (event.target.value === "layer") patch({ ...shared, kind: "layer", component: "clothing" });
      else if (event.target.value === "body") patch({ ...shared, kind: "body" });
      else patch({ ...shared, kind: "complete" });
    }} value={sprite.kind === "layer" && sprite.equipment ? "gear" : sprite.kind}><option value="complete">Complete sprite</option><option value="body">Customizable body</option><option value="layer">Appearance component</option><option value="gear">Equipped item</option></select></label>
    <label>Body family <input className="st-control" list="sprite-body-families" value={sprite.bodyFamily} onChange={event => patch({ ...sprite, bodyFamily: event.target.value })} /></label>
    <datalist id="sprite-body-families">{Object.entries(spriteBodyFamilies).map(([key, name]) => <option key={key} value={key}>{name}</option>)}</datalist>
    {sprite.kind === "layer" && !sprite.equipment && <label>Component category <select aria-label="Component category" className="st-control" value={sprite.component} onChange={event => patch({ ...sprite, component: event.target.value as typeof sprite.component })}>
      {spriteLayerOrder.map(value => <option key={value} value={value}>{value.replaceAll("-", " ")}</option>)}
    </select></label>}
    {sprite.kind === "layer" && sprite.equipment && <EquipmentLayerFields sprite={{ ...sprite, equipment: sprite.equipment }} patch={patch} />}
    {sprite.kind === "complete" && <label>Creature type <input className="st-control" value={sprite.creatureType ?? ""} onChange={event => patch({ ...sprite, creatureType: event.target.value || undefined })} /></label>}
    <label>Palette name <input className="st-control" value={sprite.palette ?? ""} onChange={event => patch({ ...sprite, palette: event.target.value || undefined })} /></label>
    <p className="text-sm">Animation setup: {spriteAnimationLabel(sprite)}. Official mobile artwork needs a complete movement sheet.</p>
    <label>Set up common frames <select aria-label="Set up common frames" className="st-control" value="" onChange={event => layout(event.target.value as "single" | "directions" | SpriteMovementStandard)}>
      <option value="" disabled>Choose a layout</option><option value="cardinal-v1">Standard four directions, six poses per row</option>
      <option value="eight-direction-v1">Standard eight directions, six poses per row</option><option value="single">One idle pose</option>
      <option value="directions">Four directions with movement, three frames per direction</option>
    </select></label>
    <label>Movement style <select aria-label="Movement style" className="st-control" value={sprite.locomotion} onChange={event => patch({ ...sprite, locomotion: event.target.value as SpriteArtwork["locomotion"] })}>
      {spriteLocomotion.map(value => <option key={value} value={value}>{value === "none" ? "Static artwork" : value}</option>)}
    </select></label>
    <details><summary>Alignment and custom frame timing</summary>
      <p>Use the same alignment name, pose timing and anchors for a body and its matching components. Visual dimensions describe how the artwork is drawn.</p>
      <label>Alignment name <input className="st-control" value={sprite.alignment} onChange={event => patch({ ...sprite, alignment: event.target.value })} /></label>
      {(["visualWidth", "visualHeight"] as const).map((key, index) => <label key={key}>Visual {index ? "height" : "width"} <input className="st-control w-24" type="number" min={0.1} max={16} step={0.1} value={sprite[key]} onChange={event => patch({ ...sprite, [key]: Number(event.target.value) })} /></label>)}
      <label>Frame time in milliseconds <input className="st-control w-24" type="number" min={80} max={5000} value={sprite.clips.find(clip => clip.motion === "move")?.milliseconds ?? sprite.clips[0].milliseconds} onChange={event => patch({ ...sprite, clips: sprite.clips.map(clip => ({ ...clip, milliseconds: Number(event.target.value) })) })} /></label>
    </details>
  </fieldset>;
}

type EquipmentLayer = Extract<SpriteArtwork, { kind: "layer" }>;
function EquipmentLayerFields({ sprite, patch }: { sprite: EquipmentLayer & { equipment: NonNullable<EquipmentLayer["equipment"]> }; patch: (sprite: SpriteArtwork) => void }) {
  const { equipment } = sprite;
  return <div className="grid gap-2">
    <label>Where the item appears <select className="st-control" value={equipment.slot} onChange={event => patch({ ...sprite, equipment: { ...equipment, slot: event.target.value as typeof equipment.slot } })}>
      {spriteEquipmentSlots.map(slot => <option key={slot} value={slot}>{slot.replaceAll("-", " ")}</option>)}
    </select></label>
    <label>Show when <select className="st-control" value={equipment.state} onChange={event => patch({ ...sprite, equipment: { ...equipment, state: event.target.value as typeof equipment.state } })}>
      <option value="worn">Worn</option><option value="wielded">Wielded</option><option value="equipped">Equipped</option>
    </select></label>
    {(["hair", "facial-hair", "crest", "ears", "clothing"] as const).map(part => <label key={part}>
      <input type="checkbox" checked={equipment.occludes?.includes(part) ?? false} onChange={event => {
        const prior = equipment.occludes ?? [];
        patch({ ...sprite, equipment: { ...equipment, occludes: event.target.checked ? [...prior, part] : prior.filter(value => value !== part) } });
      }} /> Hide {part.replaceAll("-", " ")}
    </label>)}
    <details><summary>Layer order by direction</summary>
      <p>Choose whether a particular view puts the item in front of or behind the body. Each frame uses the body’s registered grips and position.</p>
      {spriteDirections.map(facing => <label key={facing}>{facing} <select className="st-control" value={sprite.placement?.[facing] ?? ""} onChange={event => {
        const placement = { ...sprite.placement };
        if (event.target.value) placement[facing] = event.target.value as "behind" | "in-front";
        else delete placement[facing];
        patch({ ...sprite, placement });
      }}><option value="">Default order</option><option value="behind">Behind body</option><option value="in-front">In front</option></select></label>)}
    </details>
  </div>;
}
