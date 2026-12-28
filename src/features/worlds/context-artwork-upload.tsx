"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import Image from "next/image";
import { GuidedField } from "@/components/field-guidance";
import { ARTWORK_LIMITS, artworkPackage, type ArtworkLicense, type ArtworkPackage, type PackageAsset } from "@/features/map-rendering/artwork-package";
import { libraryImage } from "@/features/appearances/sprite-library-chooser";
import { SpritePreview } from "@/features/appearances/sprite-preview";
import { spriteDirections, spriteEquipmentSlots, type SpriteArtwork } from "@/features/appearances/sprite-artwork";
import type { SpriteReference } from "@/features/appearances/sprite-appearance";
import { spriteWorkshopDirectory } from "@/features/appearances/sprite-workshop-examples";
import { artworkApi } from "./artwork-client";
import { buildContextArtwork, connectionPieces, ownArtworkLicense, recognizedSpriteGrid, suggestedMapGrids, type ArtworkFile, type ArtworkGrid, type ArtworkPurpose } from "./artwork-intake";

type Picked = { file: File; source: ArtworkFile; assetId: string; collectionId: string; name: string };
type UploadOperation = {
  previewId: string; importId: string; publishId: string;
  manifest?: ArtworkPackage; imported?: { ref: SpriteReference; asset: PackageAsset }; published?: boolean;
};
export type ContextArtworkResult = NonNullable<UploadOperation["imported"]>;
const secondary = "st-button is-secondary";
const checkLabel = "flex! items-start gap-2";
const checkBox = "mt-1 size-4! min-w-4! shrink-0";

export async function readImage(file: File, scanAlpha=true): Promise<Picked> {
  if (file.size < 12 || file.size > ARTWORK_LIMITS.imageBytes) throw Error("Choose a PNG, WebP or JPEG image up to 8 MiB.");
  const bytes = await file.arrayBuffer();
  const signature = new Uint8Array(bytes, 0, 12);
  const isPng = [137,80,78,71,13,10,26,10].every((byte,index) => signature[index] === byte);
  const ext = isPng ? "png" : signature[0] === 255 && signature[1] === 216 ? "jpg"
    : String.fromCharCode(...signature.subarray(0,4)) === "RIFF" && String.fromCharCode(...signature.subarray(8,12)) === "WEBP" ? "webp" : undefined;
  if (!ext) throw Error("Choose a PNG, WebP or JPEG image.");
  const image = await createImageBitmap(file).catch(() => { throw Error("This file could not be opened as a still image."); });
  try {
    const { width, height } = image;
    if (width > 8192 || height > 8192 || width * height > ARTWORK_LIMITS.pixels) throw Error("Choose an image up to 8,192 pixels per side and 16 million pixels overall.");
    let hasTransparency = false;
    if (scanAlpha && ext !== "jpg") {
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = Math.min(64,height);
      const context = canvas.getContext("2d",{willReadFrequently:true});
      if (context) for (let y = 0; y < height && !hasTransparency; y += canvas.height) {
        const rows = Math.min(canvas.height,height-y);
        context.clearRect(0,0,width,rows);
        context.drawImage(image,0,y,width,rows,0,0,width,rows);
        const rgba = context.getImageData(0,0,width,rows).data;
        for (let pixel = 3; pixel < rgba.length; pixel += 4) if (rgba[pixel] === 0) { hasTransparency = true; break; }
      }
    }
    const assetId = crypto.randomUUID();
    const sha256 = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes))).map(byte => byte.toString(16).padStart(2,"0")).join("");
    return {
      file, assetId, collectionId: crypto.randomUUID(), name: file.name.replace(/\.[^.]+$/,"").replaceAll(/[_-]+/g," ").trim().slice(0,100),
      source: { file: { path: `images/${assetId}.${ext}`, sha256, bytes: file.size }, width, height, hasTransparency },
    };
  } finally { image.close(); }
}

function ArtworkPreview({ asset, src }: { asset: PackageAsset; src: string }) {
  const { slicing: grid } = asset;
  const sliced = grid.columns * grid.rows > 1;
  const footprint = !asset.sprite && !asset.illustration && asset.kind === "object-sheet" ? asset.frames[0]?.footprint : undefined;
  if (footprint) {
    const [columns, rows] = footprint;
    const cell = 160 / Math.max(columns, rows);
    return <div className="relative inline-grid items-end overflow-hidden rounded border border-[var(--st-border)] bg-black/25"
      style={{ width: columns * cell, height: rows * cell }}>
      <Image unoptimized src={src} alt={`Preview of ${asset.name}`} width={asset.width} height={asset.height}
        className="absolute inset-0 h-full w-full object-contain object-bottom" style={{ imageRendering: "pixelated" }} />
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,#ffffff55_1px,transparent_1px),linear-gradient(to_bottom,#ffffff55_1px,transparent_1px)]"
        style={{ backgroundSize: `${cell}px ${cell}px` }} />
    </div>;
  }
  return <div className="relative inline-block max-w-full overflow-hidden rounded border border-[var(--st-border)]">
    <Image unoptimized src={src} alt={`Preview of ${asset.name}`} width={asset.width} height={asset.height}
      className="block h-auto max-h-80 w-auto max-w-full rounded object-contain" style={asset.illustration ? undefined : { imageRendering:"pixelated" }} />
    {sliced && <div className="pointer-events-none absolute inset-0" aria-hidden="true">
      {asset.frames.map(frame => <span key={frame.index} className="absolute border border-white/45" style={{
        left: `${100 * (grid.margin + frame.index % grid.columns * (grid.width + grid.spacing)) / asset.width}%`,
        top: `${100 * (grid.margin + Math.floor(frame.index / grid.columns) * (grid.height + grid.spacing)) / asset.height}%`,
        width: `${100 * grid.width / asset.width}%`,
        height: `${100 * grid.height / asset.height}%`,
      }}/>)}
    </div>}
  </div>;
}

function tilePreview(asset: PackageAsset, src: string, index: number) {
  const { width, height, spacing, margin, columns } = asset.slicing;
  const x = margin + (index % columns) * (width + spacing);
  const y = margin + Math.floor(index / columns) * (height + spacing);
  return { backgroundImage:`url("${src}")`, backgroundSize:`${100 * asset.width / width}% ${100 * asset.height / height}%`,
    backgroundPosition:`${asset.width === width ? 0 : 100*x/(asset.width-width)}% ${asset.height === height ? 0 : 100*y/(asset.height-height)}%`,
    imageRendering:"pixelated" as const };
}

const template: Record<ArtworkPurpose["kind"], string | undefined> = {
  portrait: undefined, map: undefined, body: "body-foundations", creature: "creature",
  preset: "npc-preset", form: "alternate-form", part: undefined, equipment: "equipment",
};

export function ContextArtworkUpload({ actorId, action, destination, purpose, allowOfficial, disabled, embedded, onUploaded }: {
  actorId: string; action: string; destination: string; purpose: ArtworkPurpose; allowOfficial?: boolean; disabled?: boolean; embedded?: boolean;
  onUploaded: (artwork: ContextArtworkResult) => Promise<void> | void;
}) {
  const heading = useId();
  const [open,setOpen] = useState(false);
  const [picked,setPicked] = useState<Picked>();
  const [src,setSrc] = useState("");
  const [name,setName] = useState("");
  const [error,setError] = useState("");
  const [notice,setNotice] = useState("");
  const [work,setWork] = useState<"reading" | "saving">();
  const [confirmOriginal,setConfirmOriginal] = useState(false);
  const [official,setOfficial] = useState(false);
  const [still,setStill] = useState(false);
  const [creator,setCreator] = useState("");
  const [directLicense,setDirectLicense] = useState<ArtworkLicense>();
  const [grid,setGrid] = useState<ArtworkGrid>();
  const [size,setSize] = useState<[number,number]>([1,1]);
  const [connections,setConnections] = useState<number[]>();
  const [turns,setTurns] = useState<number[]>();
  const [confirmedConnections,setConfirmedConnections] = useState(false);
  const [movement,setMovement] = useState<SpriteArtwork["locomotion"]>();
  const [slot,setSlot] = useState<typeof spriteEquipmentSlots[number]>();
  const [hiddenFacings,setHiddenFacings] = useState<Extract<SpriteArtwork,{kind:"layer"}>["hiddenFacings"]>();
  const [started,setStarted] = useState(false);
  const [locked,setLocked] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const operation = useRef<UploadOperation | null>(null);
  const pending = useRef(false);
  const lastApply = useRef(onUploaded);
  useLayoutEffect(()=>{lastApply.current=onUploaded;},[onUploaded]);
  useEffect(() => { if (src) return () => URL.revokeObjectURL(src); },[src]);
  const body = purpose.kind === "part" || purpose.kind === "equipment" ? purpose.body : undefined;
  const spritesheet = picked ? recognizedSpriteGrid(picked.source.width,picked.source.height) : null;
  const map = purpose.kind === "map" ? purpose : undefined;
  const choices = picked && map?.use !== "object" ? suggestedMapGrids(picked.source.width,picked.source.height) : [];
  const license = directLicense ?? ownArtworkLicense(creator.trim() || (official ? "Serrian Tide" : "Original creator"), official);
  const detectedGrid = picked && still ? { columns:1,rows:1,width:picked.source.width,height:picked.source.height,spacing:0,margin:0 } : grid;
  const configured: ArtworkPurpose = map ? { ...map, placementSize:size, connectionFrames:connections,connectionTurns:turns }
    : purpose.kind==="equipment" ? {...purpose,equipment:{...purpose.equipment,slot:slot ?? purpose.equipment.slot}}
    : purpose.kind==="part" ? {...purpose,hiddenFacings}
    : "locomotion" in purpose && movement ? {...purpose,locomotion:movement}
    : purpose;
  let prepared: ReturnType<typeof buildContextArtwork> | undefined;
  let issue = "";
  if (picked) {
    try { prepared = buildContextArtwork({ source:picked.source, name:name.trim() || "Untitled artwork", purpose:configured, collectionId:picked.collectionId, assetId:picked.assetId, license, grid:detectedGrid }); }
    catch (failure) { issue = failure instanceof Error ? failure.message : "Check the image and its intended use."; }
  }
  const blocked = disabled || !!work;
  const incomplete = !name.trim() || !prepared || !!issue || (!confirmOriginal && !directLicense)
    || (map?.use === "tiles" && !grid && choices.length !== 1) || (map?.use === "connected" && (!grid && choices.length !== 1 || !confirmedConnections))
    || (!!prepared?.asset.sprite?.movementStandard && "locomotion" in configured && configured.locomotion === "none")
    || (!!prepared?.asset.sprite && !!official && !prepared.asset.sprite.movementStandard);
  const partLink = purpose.kind === "part" ? ({ hair:"hairstyles", "facial-hair":"facial-hair", clothing:"clothing", coloration:"coloration", accessory:"accessories" } as Record<string,string>)[purpose.component] : undefined;
  const example = partLink ?? template[purpose.kind];

  async function choose(file: File) {
    if (pending.current || locked || disabled) return;
    pending.current = true;
    setWork("reading"); setError(""); setNotice(""); setStarted(false);
    try {
      const next = await readImage(file);
      operation.current = null;
      setPicked(next); setSrc(URL.createObjectURL(next.file)); setName(next.name); setGrid(undefined); setConnections(undefined); setTurns(undefined); setConfirmedConnections(false); setStill(false);
    } catch (failure) { setError(failure instanceof Error ? failure.message : "This file could not be opened."); }
    finally { pending.current = false; setWork(undefined); }
  }

  async function save() {
    if (pending.current || blocked || !picked || !prepared || (!locked && incomplete)) return;
    pending.current = true;
    setWork("saving"); setError(""); setNotice("Checking and saving your artwork…"); setStarted(true);
    const run = operation.current ?? { previewId:crypto.randomUUID(), importId:crypto.randomUUID(), publishId:crypto.randomUUID() };
    operation.current = run;
    try {
      if (!run.manifest) {
        const form = new FormData();
        form.set("image",picked.file);
        form.set("manifest",JSON.stringify(artworkPackage.parse(prepared.manifest)));
        const query = new URLSearchParams({ requestId:run.previewId, official:official?"1":"0", original:confirmOriginal && !directLicense?"1":"0", sprite:purpose.kind==="map"?"0":"1" });
        const checked = await artworkApi<{ stage:{ manifest:ArtworkPackage } | null }>(actorId,`/api/artwork/imports?${query}`,"POST",form);
        if (!checked.stage) throw Error("The website could not finish checking this file.");
        run.manifest = checked.stage.manifest;
        setLocked(true);
      }
      if (!run.imported) {
        const saved = await artworkApi<{ id:string; version:number }>(actorId,"/api/artwork/collections","POST",{
          action:"commit", requestId:run.importId, previewId:run.previewId, manifest:run.manifest,
        });
        const asset = run.manifest.assets[0];
        run.imported = { ref:{ collectionId:saved.id, collectionVersion:saved.version, assetId:asset.id, assetVersion:asset.version }, asset };
      }
      if (official && !run.published) {
        await artworkApi(actorId,"/api/artwork/collections","POST",{
          action:"publish", requestId:run.publishId, collectionId:run.imported.ref.collectionId, revision:1, version:1, reviewedLicense:true,
        });
        run.published = true;
      }
      setNotice("Artwork saved. Adding it here…");
      await lastApply.current(run.imported);
      setNotice("Artwork saved and added.");
      setPicked(undefined); setSrc(""); setLocked(false); setStarted(false); setOpen(false);
      dialog.current?.close();
      operation.current = null;
    } catch (failure) {
      const explanation = failure instanceof Error ? failure.message : "Try this action again.";
      setError(run.imported ? `Your artwork is saved in the library. ${explanation}` : explanation);
      setNotice("");
      if (!run.manifest && !explanation.includes("could not be reached")) operation.current = null;
    } finally { pending.current = false; setWork(undefined); }
  }

  const contents = (open||embedded) && <section aria-labelledby={heading} className="min-w-0 space-y-3 p-2">
      {embedded ? <h4 id={heading} className="sr-only">{destination}</h4> : <header className="flex items-start justify-between gap-3">
        <div><h4 className="font-semibold">{action}</h4><p id={heading} className="text-sm">{destination}</p></div>
        <button type="button" className={secondary} disabled={!!work} onClick={()=>dialog.current?.close()}>Close</button>
      </header>}
      <div className="grid gap-2 rounded-lg border border-dashed border-[var(--st-border)] p-3" onDragOver={event => event.preventDefault()} onDrop={event => {
        event.preventDefault();
        if (event.dataTransfer.files.length !== 1) { setError("Drop one image at a time."); return; }
        void choose(event.dataTransfer.files[0]);
      }}>
        <input type="file" hidden aria-label="Choose artwork file" accept=".png,.webp,.jpg,.jpeg" ref={input} onChange={event => {
          const file = event.currentTarget.files?.[0];
          if (file) void choose(file);
          event.currentTarget.value = "";
        }} />
        <button type="button" className={secondary} disabled={blocked || locked} onClick={() => input.current?.click()}>{picked ? "Choose a different image" : "Choose image"}</button>
        {picked ? <p className="break-words text-sm">{picked.file.name} · {picked.source.width} × {picked.source.height} pixels</p> : <p className="text-sm">Or drop one PNG, WebP or JPEG here.</p>}
        {work === "reading" && <p role="status">Opening image…</p>}
      </div>
      {example && <a className="text-sm underline" download href={`${spriteWorkshopDirectory}/${example}.zip`}>Download an artwork template</a>}
      {picked && <>
        <label className="block">Artwork name <input className="st-control" maxLength={100} value={name} disabled={blocked||locked} onChange={event => setName(event.target.value)}/></label>
        {body ? <p className="text-sm">Matched to {body.name}. Check the fit as the body turns and moves.</p> : spritesheet && prepared?.asset.sprite?.movementStandard ? <p role="status">Recognized {spritesheet.grid.rows === 4 ? "four" : "eight"} directions with six poses per row. Check that the sprite faces the right way as you switch views.</p> : prepared?.asset.sprite ? <p className="text-sm">This image will be a still sprite.</p> : null}
        {spritesheet && !still && ("locomotion" in configured && configured.locomotion==="none" || purpose.kind==="creature" || purpose.kind==="form") && "locomotion" in configured && <label>How does it move?
          <select className="st-control" disabled={blocked||locked} value={configured.locomotion} onChange={event=>setMovement(event.target.value as SpriteArtwork["locomotion"])}>
            <option value="none" disabled>Choose a movement style</option><option value="walk">Walks on two legs</option><option value="quadruped">Walks on four legs</option>
            <option value="slither">Slithers</option><option value="primate">Moves like a primate</option><option value="crawl">Crawls</option><option value="fly">Flies</option><option value="float">Floats</option>
          </select>
        </label>}
        {configured.kind==="equipment" && <GuidedField label="Where this item appears" help="The suggested position comes from the item. Check the preview to see how it fits in each direction.">
          <select className="st-control" disabled={blocked||locked}
          value={configured.equipment.slot} onChange={event=>setSlot(event.target.value as typeof spriteEquipmentSlots[number])}>
          {spriteEquipmentSlots.map(value=><option key={value} value={value}>{value.replaceAll("-"," ")}</option>)}
        </select></GuidedField>}
        {map?.use === "object" && <div className="flex flex-wrap gap-2">
          <GuidedField label="Width in map squares" help="Drag the chosen object around the map before placing it. Its footprint controls how many squares it occupies.">
            <input aria-label="Width in map squares" className="st-control w-20" type="number" min={1} max={32} value={size[0]} disabled={blocked||locked} onChange={event => setSize([Math.min(32,Math.max(1,Math.trunc(Number(event.target.value)))),size[1]])}/>
          </GuidedField>
          <label>Height in map squares <input className="st-control w-20" type="number" min={1} max={32} value={size[1]} disabled={blocked||locked} onChange={event => setSize([size[0],Math.min(32,Math.max(1,Math.trunc(Number(event.target.value))))])}/></label>
        </div>}
        {map && map.use !== "object" && <label>How is the sheet divided? <select aria-label="How is the sheet divided?" className="st-control" disabled={blocked||locked} value={grid ? choices.findIndex(choice => choice.columns===grid.columns&&choice.rows===grid.rows) : choices.length === 1 ? 0 : -1}
          onChange={event => { setGrid(choices[Number(event.target.value)]);setConnections(undefined);setTurns(undefined);setConfirmedConnections(false); }}>
          <option value={-1} disabled>{choices.length ? "Choose the matching preview" : "Adjust the grid in Advanced settings"}</option>
          {choices.map((choice,index) => <option value={index} key={index}>{choice.columns} across × {choice.rows} down</option>)}
        </select></label>}
        {src && prepared && (prepared.asset.sprite ? <SpritePreview layers={[
          ...(body ? [{ ...body, imageUrl:libraryImage(body.ref) }] : []),
          { name, sprite:prepared.asset.sprite, slicing:prepared.asset.slicing, imageUrl:src },
        ]} label={`Preview of ${name || "the sprite"}`} controls/> : <ArtworkPreview asset={prepared.asset} src={src}/>)}
        {issue && <p role="alert">{issue}</p>}
        {map?.use === "connected" && prepared && prepared.asset.frames.length >= 2 && src && <details open>
          <summary>Match the connected pieces</summary>
          <p className="text-sm">Check the picture beside each turn, end or junction. Change a piece if the preview is wrong.</p>
          <div className="grid gap-2 sm:grid-cols-2">{connectionPieces.map((label,index) => {
            const frame = connections?.[index] ?? Math.min(index,prepared.asset.frames.length-1);
            return <label className="grid grid-cols-[2.5rem_minmax(0,1fr)] items-center gap-2" key={label}>
              <span aria-hidden="true" className="h-9 w-9 rounded border border-[var(--st-border)]" style={{...tilePreview(prepared.asset,src,frame),transform:`rotate(${(turns?.[index]??0)*90}deg)`}}/>
              <span>{label}<select className="st-control" value={frame} disabled={blocked||locked} onChange={event => {
                const next = connections ? [...connections] : connectionPieces.map((_,n)=>Math.min(n,prepared.asset.frames.length-1));
                next[index] = Number(event.target.value); setConnections(next); setConfirmedConnections(false);
              }}>{prepared.asset.frames.map(piece => <option value={piece.index} key={piece.index}>Piece {piece.index+1}</option>)}</select>
                <select aria-label={`Rotation for ${label.toLowerCase()}`} className="st-control" value={turns?.[index]??0} disabled={blocked||locked} onChange={event=>{
                  const next=turns?[...turns]:connectionPieces.map(()=>0);
                  next[index]=Number(event.target.value);setTurns(next);setConfirmedConnections(false);
                }}><option value={0}>As drawn</option><option value={1}>Turn right</option><option value={2}>Turn around</option><option value={3}>Turn left</option></select>
              </span>
            </label>;
          })}</div>
          <label className={checkLabel}><input type="checkbox" className={checkBox} disabled={blocked||locked} checked={confirmedConnections} onChange={event => {
            setConfirmedConnections(event.target.checked);
            if(event.target.checked&&!connections)setConnections(connectionPieces.map((_,index)=>Math.min(index,prepared.asset.frames.length-1)));
          }}/> The previews show the right pieces and directions</label>
        </details>}
        {allowOfficial && <label className={checkLabel}><input type="checkbox" className={checkBox} disabled={blocked||locked} checked={official} onChange={event => setOfficial(event.target.checked)}/> Publish in the official library</label>}
        {!directLicense && <label className={checkLabel}><input type="checkbox" className={checkBox} disabled={blocked||locked} checked={confirmOriginal} onChange={event => setConfirmOriginal(event.target.checked)}/> {official ? "I confirm this is original Serrian Tide artwork" : "I created this artwork"}</label>}
        <details>
          <summary>Advanced settings</summary>
          <label>Creator credit <input className="st-control" maxLength={160} value={creator} disabled={blocked||locked} onChange={event => setCreator(event.target.value)} placeholder={official?"Serrian Tide":"Your name (optional)"}/></label>
          {!body && prepared?.asset.sprite && <label><input type="checkbox" checked={still} disabled={blocked||locked} onChange={event => setStill(event.target.checked)}/> Use the whole file as one still image</label>}
          {configured.kind==="part" && <div className="space-y-2">
            <p className="text-sm">Hide the artwork where that view is fully transparent.</p>
            {spriteDirections.filter(direction=>configured.body.sprite.clips.some(clip=>clip.direction===direction)).map(direction=><label className="block" key={direction}>
              <input type="checkbox" disabled={blocked||locked} checked={hiddenFacings?.includes(direction) ?? false} onChange={event=>{
                const current=hiddenFacings ?? [];
                setHiddenFacings(event.target.checked?[...current,direction]:current.filter(value=>value!==direction));
              }}/> Hidden from the {direction}
            </label>)}
          </div>}
          {map && map.use !== "object" && <div className="grid grid-cols-2 gap-2">
            {(["columns","rows","margin","spacing"] as const).map(key => {
              const current = grid ?? prepared?.asset.slicing;
              return <label key={key}>{key === "columns" ? "Pieces across" : key === "rows" ? "Pieces down" : key === "margin" ? "Border in pixels" : "Gap between pieces"}<input type="number" min={key==="rows"||key==="columns"?1:0} max={key==="rows"||key==="columns"?64:256}
                className="st-control" value={current?.[key] ?? 0} disabled={blocked||locked} onChange={event=>{
                  const next={ ...(current ?? {columns:1,rows:1,margin:0,spacing:0}),[key]:Number(event.target.value) };
                  setGrid({ ...next,width:(picked.source.width-next.margin*2-next.spacing*(next.columns-1))/next.columns,height:(picked.source.height-next.margin*2-next.spacing*(next.rows-1))/next.rows });
                  setConnections(undefined);setTurns(undefined);setConfirmedConnections(false);
                }}/></label>;
            })}
          </div>}
          <label className="block"><input type="checkbox" disabled={blocked||locked} checked={!!directLicense} onChange={event => {
            setConfirmOriginal(false);
            setDirectLicense(event.target.checked ? { ...license, creator:"", name:"", source:"", terms:"", copyright:"", credits:"", cost:"unknown", recipients:false, export:false } : undefined);
          }}/> Enter different source and license details</label>
          {directLicense && <div className="grid gap-2">
            {(["creator","name","url","source","terms","copyright","credits"] as const).map(field => <label key={field}>License {field}<input className="st-control" disabled={blocked||locked} value={directLicense[field]} onChange={event=>setDirectLicense({...directLicense,[field]:event.target.value})}/></label>)}
            <label>License cost <select className="st-control" disabled={blocked||locked} value={directLicense.cost} onChange={event => setDirectLicense({ ...directLicense,cost:event.target.value as ArtworkLicense["cost"] })}><option value="unknown">Needs review</option><option value="no-cost">Free</option><option value="purchased">Purchased</option></select></label>
            {(["display","modify","recipients","export"] as const).map(field => <label key={field}><input type="checkbox" disabled={blocked||locked} checked={directLicense[field]} onChange={event=>setDirectLicense({...directLicense,[field]:event.target.checked})}/> License permits {field}</label>)}
          </div>}
        </details>
        {official && prepared?.asset.sprite && !prepared.asset.sprite.movementStandard && <p className="text-sm">Official sprites need complete directional movement. Use the template or keep this as private artwork.</p>}
        <button type="button" className="st-button" disabled={blocked||(!locked&&incomplete)} onClick={()=>void save()}>
          {locked && started ? "Retry adding artwork" : official ? "Publish and add artwork" : "Save and add artwork"}
        </button>
      </>}
      {error && <p role="alert">{error}</p>}
      {notice&&<p role="status" className="text-sm">{notice}</p>}
    </section>;
  return <div className="grid gap-2">
    {!embedded&&<button type="button" className={secondary} aria-expanded={open} disabled={disabled||!!work}
      onClick={()=>{setOpen(true);dialog.current?.showModal();}}>{action}</button>}
    {!open&&!embedded&&notice&&<p role="status" className="text-sm">{notice}</p>}
    {embedded ? contents : <dialog ref={dialog} aria-label={action} onClose={()=>setOpen(false)} onCancel={event=>{if(work)event.preventDefault();}}
      className="m-auto max-h-[88vh] w-[min(37rem,calc(100vw-1.5rem))] overflow-y-auto rounded-xl border border-[var(--st-border)] bg-[var(--st-surface)] p-3 text-[var(--st-text)] backdrop:bg-black/70">
      {contents}
    </dialog>}
  </div>;
}
