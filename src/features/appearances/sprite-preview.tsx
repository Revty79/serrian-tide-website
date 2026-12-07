"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { allSpriteDirections, exactSpriteClip, spriteAnimationLabel, spriteClip, spriteLayersForDirection, type SpriteArtwork, type SpriteDirection, type SpriteMotion, type SpriteSheetLayout } from "./sprite-artwork";
import { fitSpriteBounds, visibleSpriteBounds } from "./sprite-visible-bounds";
import styles from "./sprite-preview.module.css";

export type SpritePreviewLayer = Pick<SpriteSheetLayout, "slicing"> & { name: string; sprite: SpriteArtwork; imageUrl: string };
const directionNames: Record<SpriteDirection, string> = {
  south: "Front", west: "Left", east: "Right", north: "Back",
  southwest: "Southwest", southeast: "Southeast", northwest: "Northwest", northeast: "Northeast",
};

async function measureSpriteLayer(layer: SpritePreviewLayer) {
  const {columns,rows,framePixels}=layer.slicing;
  const image=document.createElement("img");
  image.src=layer.imageUrl;
  await image.decode();
  const canvas=document.createElement("canvas");
  canvas.width=columns*framePixels; canvas.height=rows*framePixels;
  const context=canvas.getContext("2d");
  if (!context || image.naturalWidth!==canvas.width || image.naturalHeight!==canvas.height) throw Error("The sprite sheet could not be measured.");
  context.drawImage(image,0,0);
  const visible=layer.sprite.clips.filter(clip=>layer.sprite.kind!=="layer" || !layer.sprite.hiddenFacings?.includes(clip.direction));
  const frames=new Set(visible.flatMap(clip=>clip.frames));
  return {framePixels,bounds:visibleSpriteBounds(context.getImageData(0,0,canvas.width,canvas.height).data,framePixels,columns,frames)};
}

export function SpritePreview({ layers, label, controls = false, thumbnail = false, characterSheet = false, inspection = false }: { layers: readonly SpritePreviewLayer[]; label: string; controls?: boolean; thumbnail?: boolean; characterSheet?: boolean; inspection?:boolean }) {
  const [direction, setDirection] = useState<SpriteDirection>("south");
  const [motion, setMotion] = useState<SpriteMotion>();
  const [tick, setTick] = useState(0);
  const [paused, setPaused] = useState(true);
  const [speed, setSpeed] = useState(1);
  const [failed, setFailed] = useState<string[]>([]);
  const [measured,setMeasured]=useState<{layers:readonly SpritePreviewLayer[]; fit:ReturnType<typeof fitSpriteBounds>}>();
  const base = layers.find(part => part.sprite.kind !== "layer") ?? layers[0];
  const directions = base ? allSpriteDirections.filter(value => exactSpriteClip(base.sprite, value, "idle")) : [];
  const facing = directions.includes(direction) ? direction : "south";
  const active = base ? spriteClip(base.sprite, facing, motion ?? "idle") : undefined;
  const interval = active?.milliseconds;
  const playing = (inspection ? !paused : !!motion) && (active?.frames.length ?? 0) > 1;
  useEffect(() => {
    if (!playing || !interval) return;
    const timer = window.setInterval(() => setTick(value => value + 1), interval / speed);
    return () => window.clearInterval(timer);
  }, [playing, interval, speed]);
  useEffect(()=>{
    if (!characterSheet || !layers.length) return;
    let current=true;
    // Use one crop for all poses so turning or moving never shifts the viewport.
    void Promise.all(layers.map(measureSpriteLayer)).then(bounds=>{
      if(current)setMeasured({layers,fit:fitSpriteBounds(bounds)});
    },()=>{});
    return()=>{current=false;};
  },[characterSheet,layers]);

  if (!base) return <div className={styles.frame}>No sprite assigned</div>;
  const canMove = (exactSpriteClip(base.sprite, facing, "move")?.frames.length ?? 0) > 1;
  const canIdle = (exactSpriteClip(base.sprite, facing, "idle")?.frames.length ?? 0) > 1;
  const unavailable = failed.includes(base.imageUrl);
  const fit=characterSheet&&measured?.layers===layers ? measured.fit : null;
  return <div className={styles.preview} data-thumbnail={thumbnail || undefined} data-character-sheet={characterSheet || undefined} data-inspection={inspection||undefined}>
    <div className={styles.frame} data-thumbnail={thumbnail || undefined} role={label && !unavailable ? "img" : undefined} aria-label={unavailable ? undefined : label || undefined}>
      {unavailable ? <p>Sprite image unavailable</p> : spriteLayersForDirection(layers.filter(layer => !failed.includes(layer.imageUrl)), facing).map(part => {
        const clip = spriteClip(part.sprite, facing, motion ?? "idle");
        const selectedFrame = clip.frames[(inspection || playing ? tick : 0) % clip.frames.length];
        const { columns, rows, framePixels } = part.slicing;
        const column = selectedFrame % columns, row = Math.floor(selectedFrame / columns);
        return <Image unoptimized alt="" aria-hidden="true" key={part.imageUrl} className={styles.layer} src={part.imageUrl} onError={() => setFailed(values => [...values, part.imageUrl])}
          width={columns * framePixels} height={rows * framePixels}
          style={{
            width:`${columns*100}%`,height:`${rows*100}%`,
            left:`${100*((fit?.left??0)-column*(fit?.scale??1))}%`,
            top:`${100*((fit?.top??0)-row*(fit?.scale??1))}%`,
            transform:fit ? `scale(${fit.scale})` : undefined, transformOrigin:fit ? "top left" : undefined,
          }} />;
      })}
    </div>
    {controls && !unavailable && <div className={styles.controls}>
      {directions.length > 1 && <label>Facing <select className="st-control" aria-label="Facing" value={facing} onChange={event => {
        setDirection(event.target.value as SpriteDirection); setTick(0);
      }}>{directions.map(value => <option key={value} value={value}>{directionNames[value]}</option>)}</select></label>}
      {inspection && <>
        <label>Animation <select aria-label="Animation" className="st-control" value={motion??"idle"} onChange={event=>{setMotion(event.target.value as SpriteMotion);setTick(0);setPaused(true);}}>
          <option value="idle">Idle</option><option value="move" disabled={!canMove}>Movement</option>
        </select></label>
        <button type="button" className="st-button is-secondary" disabled={(active?.frames.length??0)<2} onClick={()=>setPaused(value=>!value)}>{paused?"Play animation":"Pause animation"}</button>
        <label>Speed <select aria-label="Speed" className="st-control" value={speed} onChange={event=>setSpeed(Number(event.target.value))}>
          <option value="0.5">Half speed</option><option value="1">Normal</option><option value="2">Double speed</option>
        </select></label>
        <label>Pose <select aria-label="Pose" className="st-control" value={tick%(active?.frames.length??1)} onChange={event=>{setTick(Number(event.target.value));setPaused(true);}}>
          {active?.frames.map((frame,index)=><option key={`${frame}:${index}`} value={index}>{index+1}</option>)}
        </select></label>
      </>}
      {!inspection && canIdle && <button type="button" className="st-button is-secondary" aria-pressed={motion === "idle"} onClick={() => {
        setMotion(value => value === "idle" ? undefined : "idle"); setTick(0);
      }}>{motion === "idle" ? "Pause idle" : "Play idle"}</button>}
      {!inspection && canMove && <button type="button" className="st-button is-secondary" aria-pressed={motion === "move"} onClick={() => {
        setMotion(value => value === "move" ? undefined : "move"); setTick(0);
      }}>{motion === "move" ? "Pause movement" : "Play movement"}</button>}
      <small>{spriteAnimationLabel(base.sprite)}</small>
      {layers.some(layer => failed.includes(layer.imageUrl)) && <small role="status">Some appearance parts are unavailable.</small>}
    </div>}
  </div>;
}
