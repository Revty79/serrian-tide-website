"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { spriteClip, spriteDirections, type SpriteArtwork, type SpriteDirection, type SpriteSheetLayout } from "./sprite-artwork";
import styles from "./sprite-preview.module.css";

export type SpritePreviewLayer = Pick<SpriteSheetLayout, "slicing"> & { name: string; sprite: SpriteArtwork; imageUrl: string };
const directionNames: Record<SpriteDirection, string> = { south: "Front", west: "Left", east: "Right", north: "Back" };

export function SpritePreview({ layers, label, controls = false, thumbnail = false }: { layers: readonly SpritePreviewLayer[]; label: string; controls?: boolean; thumbnail?: boolean }) {
  const [direction, setDirection] = useState<SpriteDirection>("south");
  const [moving, setMoving] = useState(false);
  const [tick, setTick] = useState(0);
  const [failed, setFailed] = useState<string>();
  const base = layers.find(part => part.sprite.kind !== "layer") ?? layers[0];
  const active = base ? spriteClip(base.sprite, direction, moving ? "move" : "idle") : undefined;
  const interval = active?.milliseconds;
  const playing = moving && (active?.frames.length ?? 0) > 1;
  useEffect(() => {
    if (!playing || !interval) return;
    const timer = window.setInterval(() => setTick(value => value + 1), interval);
    return () => window.clearInterval(timer);
  }, [playing, interval]);

  if (!base) return <div className={styles.frame}>No sprite assigned</div>;
  const directions = spriteDirections.filter(value => base.sprite.clips.some(clip => clip.direction === value));
  const canMove = base.sprite.clips.some(clip => clip.direction === direction && clip.motion === "move" && clip.frames.length > 1);
  const unavailable = layers.some(layer => layer.imageUrl === failed);
  return <div className={styles.preview} data-thumbnail={thumbnail || undefined}>
    <div className={styles.frame} data-thumbnail={thumbnail || undefined} role={label && !unavailable ? "img" : undefined} aria-label={unavailable ? undefined : label || undefined}>
      {unavailable ? <p>Sprite image unavailable</p> : layers.map(part => {
        const clip = spriteClip(part.sprite, direction, moving ? "move" : "idle");
        const selectedFrame = clip.frames[(playing ? tick : 0) % clip.frames.length];
        const { columns, rows, framePixels } = part.slicing;
        const column = selectedFrame % columns, row = Math.floor(selectedFrame / columns);
        return <Image unoptimized alt="" aria-hidden="true" key={part.imageUrl} className={styles.layer} src={part.imageUrl} onError={() => setFailed(part.imageUrl)}
          width={columns * framePixels} height={rows * framePixels}
          style={{ width: `${columns * 100}%`, height: `${rows * 100}%`, left: `${-column * 100}%`, top: `${-row * 100}%` }} />;
      })}
    </div>
    {controls && !unavailable && <div className={styles.controls}>
      {directions.length > 1 && <label>Facing <select className="st-control" value={directions.includes(direction) ? direction : "south"} onChange={event => {
        setDirection(event.target.value as SpriteDirection); setTick(0);
      }}>{directions.map(value => <option key={value} value={value}>{directionNames[value]}</option>)}</select></label>}
      {canMove && <button type="button" className="st-button is-secondary" aria-pressed={moving} onClick={() => {
        setMoving(value => !value); setTick(0);
      }}>{moving ? "Pause movement" : "Play movement"}</button>}
    </div>}
  </div>;
}
