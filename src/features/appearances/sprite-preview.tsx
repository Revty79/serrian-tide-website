"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { allSpriteDirections, exactSpriteClip, spriteAnimationLabel, spriteClip, spriteLayersForDirection, type SpriteArtwork, type SpriteDirection, type SpriteMotion, type SpriteSheetLayout } from "./sprite-artwork";
import styles from "./sprite-preview.module.css";

export type SpritePreviewLayer = Pick<SpriteSheetLayout, "slicing"> & { name: string; sprite: SpriteArtwork; imageUrl: string };
const directionNames: Record<SpriteDirection, string> = {
  south: "Front", west: "Left", east: "Right", north: "Back",
  southwest: "Southwest", southeast: "Southeast", northwest: "Northwest", northeast: "Northeast",
};

export function SpritePreview({ layers, label, controls = false, thumbnail = false, characterSheet = false }: { layers: readonly SpritePreviewLayer[]; label: string; controls?: boolean; thumbnail?: boolean; characterSheet?: boolean }) {
  const [direction, setDirection] = useState<SpriteDirection>("south");
  const [motion, setMotion] = useState<SpriteMotion>();
  const [tick, setTick] = useState(0);
  const [failed, setFailed] = useState<string[]>([]);
  const base = layers.find(part => part.sprite.kind !== "layer") ?? layers[0];
  const directions = base ? allSpriteDirections.filter(value => exactSpriteClip(base.sprite, value, "idle")) : [];
  const facing = directions.includes(direction) ? direction : "south";
  const active = base ? spriteClip(base.sprite, facing, motion ?? "idle") : undefined;
  const interval = active?.milliseconds;
  const playing = !!motion && (active?.frames.length ?? 0) > 1;
  useEffect(() => {
    if (!playing || !interval) return;
    const timer = window.setInterval(() => setTick(value => value + 1), interval);
    return () => window.clearInterval(timer);
  }, [playing, interval]);

  if (!base) return <div className={styles.frame}>No sprite assigned</div>;
  const canMove = (exactSpriteClip(base.sprite, facing, "move")?.frames.length ?? 0) > 1;
  const canIdle = (exactSpriteClip(base.sprite, facing, "idle")?.frames.length ?? 0) > 1;
  const unavailable = failed.includes(base.imageUrl);
  return <div className={styles.preview} data-thumbnail={thumbnail || undefined} data-character-sheet={characterSheet || undefined}>
    <div className={styles.frame} data-thumbnail={thumbnail || undefined} role={label && !unavailable ? "img" : undefined} aria-label={unavailable ? undefined : label || undefined}>
      {unavailable ? <p>Sprite image unavailable</p> : spriteLayersForDirection(layers.filter(layer => !failed.includes(layer.imageUrl)), facing).map(part => {
        const clip = spriteClip(part.sprite, facing, motion ?? "idle");
        const selectedFrame = clip.frames[(playing ? tick : 0) % clip.frames.length];
        const { columns, rows, framePixels } = part.slicing;
        const column = selectedFrame % columns, row = Math.floor(selectedFrame / columns);
        return <Image unoptimized alt="" aria-hidden="true" key={part.imageUrl} className={styles.layer} src={part.imageUrl} onError={() => setFailed(values => [...values, part.imageUrl])}
          width={columns * framePixels} height={rows * framePixels}
          style={{ width: `${columns * 100}%`, height: `${rows * 100}%`, left: `${-column * 100}%`, top: `${-row * 100}%` }} />;
      })}
    </div>
    {controls && !unavailable && <div className={styles.controls}>
      {directions.length > 1 && <label>Facing <select className="st-control" aria-label="Facing" value={facing} onChange={event => {
        setDirection(event.target.value as SpriteDirection); setTick(0);
      }}>{directions.map(value => <option key={value} value={value}>{directionNames[value]}</option>)}</select></label>}
      {canIdle && <button type="button" className="st-button is-secondary" aria-pressed={motion === "idle"} onClick={() => {
        setMotion(value => value === "idle" ? undefined : "idle"); setTick(0);
      }}>{motion === "idle" ? "Pause idle" : "Play idle"}</button>}
      {canMove && <button type="button" className="st-button is-secondary" aria-pressed={motion === "move"} onClick={() => {
        setMotion(value => value === "move" ? undefined : "move"); setTick(0);
      }}>{motion === "move" ? "Pause movement" : "Play movement"}</button>}
      <small>{spriteAnimationLabel(base.sprite)}</small>
      {layers.some(layer => failed.includes(layer.imageUrl)) && <small role="status">Some appearance parts are unavailable.</small>}
    </div>}
  </div>;
}
