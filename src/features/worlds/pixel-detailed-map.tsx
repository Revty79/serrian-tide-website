"use client";

import { useEffect, useRef, useState } from "react";
import { anchorFootprint, type MapAnchor, type MapFootprint } from "@/features/map-rendering/map-connections";
import { emptyMap, mapDocument, type MapDocument } from "@/features/map-rendering/map-document";
import { hasGeographicTerrain, MAP_FAMILY_BOUNDS, MAP_FAMILY_LABELS, type MapFamily } from "@/features/map-rendering/map-family";
import type { MapGeographicFeature } from "@/features/map-rendering/map-geography";
import { PixelWorldLocationPicker } from "./pixel-world-location-picker";

type Picker = Pick<Parameters<typeof PixelWorldLocationPicker>[0], "worldId" | "suffix" | "api">;
const detailedFamilies: readonly MapFamily[] = ["continental", "regional", "settlement", "local", "building"];

export function PixelDetailedMap({ parent, document, anchor, feature, availableFamilies, dirty, disabled, worldId, suffix, api, onCreate }: Picker & {
  parent: { id: string; name: string };
  document: MapDocument;
  anchor: MapAnchor | undefined;
  feature: MapGeographicFeature | undefined;
  availableFamilies: readonly MapFamily[];
  dirty: boolean;
  disabled: boolean;
  onCreate: (name: string, geographyId: string | null, document: MapDocument) => void;
}) {
  const families = detailedFamilies.filter(family => availableFamilies.includes(family));
  const preferred = document.family === "world" ? "continental" : document.family === "continental" ? "regional" : document.family === "regional" ? "settlement" : "local";
  const [family, setFamily] = useState<MapFamily>(families.includes(preferred) ? preferred : families[0] ?? "local");
  const [name, setName] = useState(feature?.name ? `${feature.name} detail`.slice(0, 160) : "");
  const [location, setLocation] = useState(feature?.geographyId ?? null);
  const [width, setWidth] = useState(256);
  const [height, setHeight] = useState(192);
  const [inheritScale, setInheritScale] = useState(true);
  const [open, setOpen] = useState(false);
  const [error,setError]=useState("");
  const footprint = anchor && anchorFootprint(document, anchor);
  const bounds = footprint?.bounds;
  const limit = MAP_FAMILY_BOUNDS[family];
  const extent = bounds && { width: bounds.x1 - bounds.x0, height: bounds.y1 - bounds.y0 };
  const parentScale = extent && extent.width > 0 && extent.height > 0 && document.calibration;
  const valid = name.trim() && Number.isInteger(width) && Number.isInteger(height) && width > 0 && width <= limit.width && height > 0 && height <= limit.height;

  function create() {
    if (disabled || dirty || !valid || !anchor || !bounds) return;
    const child = emptyMap(crypto.randomUUID(), family, width, height);
    child.parent = { mapId: parent.id, anchor };
    if (document.constructionVersion === 2) child.constructionVersion = 2;
    if (hasGeographicTerrain(family)) child.geographicView = { presentation: "illustrated" };
    if (inheritScale && parentScale && extent) child.calibration = {
      unit: parentScale.unit,
      x: extent.width * parentScale.x / width,
      y: extent.height * parentScale.y / height,
    };
    const result=mapDocument.safeParse(child);
    if(!result.success){setError(result.error.issues[0]?.message??"Check the new map's dimensions and scale.");return;}
    setError("");
    onCreate(name.trim(), location, result.data);
  }

  return <details className="mt-4" onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>Create a detailed map</summary>
    {open && <>
      <p className="text-sm">Select a saved region or geographic feature to mark where the new map opens. Both maps can be edited independently.</p>
      {!bounds && <p className="text-sm">Choose a feature in Geographic construction or select a rectangle on the canvas.</p>}
      {dirty && <p className="text-sm">Save the parent map before creating its detail map.</p>}
      {footprint && <>
        <FootprintPreview footprint={footprint}/>
        <fieldset className="space-y-2" disabled={disabled || dirty}>
          <legend>{feature?.name || "Selected footprint"} on {parent.name}</legend>
          <label>Detail map name<input className="st-control" value={name} maxLength={160} onChange={event => setName(event.target.value)}/></label>
          <label>Detail map type<select aria-label="Detail map type" className="st-control" value={family} onChange={event => setFamily(event.target.value as MapFamily)}>
            {families.map(value => <option key={value} value={value}>{MAP_FAMILY_LABELS[value]}</option>)}
          </select></label>
          <div className="grid grid-cols-2 gap-2">
            <label>Detail width<input className="st-control" type="number" min={1} max={limit.width} value={width} onChange={event => setWidth(event.target.valueAsNumber || 0)}/></label>
            <label>Detail height<input className="st-control" type="number" min={1} max={limit.height} value={height} onChange={event => setHeight(event.target.valueAsNumber || 0)}/></label>
          </div>
          {parentScale && <label><input type="checkbox" checked={inheritScale} onChange={event => setInheritScale(event.target.checked)}/> Match the physical size of this footprint</label>}
          <PixelWorldLocationPicker worldId={worldId} suffix={suffix} api={api} value={location} onChange={setLocation} label="Detail map World location" disabled={disabled || dirty} allowCreate={false}/>
          <button type="button" className="st-button" disabled={!valid || !families.length} onClick={create}>Create linked detail map</button>
        </fieldset>
      </>}
      {error&&<p role="alert">{error}</p>}
    </>}
  </details>;
}

export function FootprintPreview({footprint}: {footprint:MapFootprint}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!canvas.current || !ctx) return;
    const {bounds,points,closed}=footprint;
    const { width, height } = canvas.current;
    const scale = Math.min((width - 24) / Math.max(bounds.x1 - bounds.x0, 1), (height - 24) / Math.max(bounds.y1 - bounds.y0, 1));
    const x = (point: number) => width / 2 + (point - (bounds.x0 + bounds.x1) / 2) * scale;
    const y = (point: number) => height / 2 + (point - (bounds.y0 + bounds.y1) / 2) * scale;
    ctx.fillStyle = "#1b2b39";
    ctx.fillRect(0, 0, width, height);
    ctx.strokeStyle = "#dac382";
    ctx.fillStyle = "#3c6859";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    if (points.length === 1) ctx.arc(x(points[0].x), y(points[0].y), 4, 0, Math.PI * 2);
    else for (const [index, point] of points.entries()) {
      if (index) ctx.lineTo(x(point.x), y(point.y));
      else ctx.moveTo(x(point.x), y(point.y));
    }
    if (closed || points.length === 1) {
      ctx.closePath();
      ctx.fill("evenodd");
    }
    ctx.stroke();
  }, [footprint]);
  return <canvas ref={canvas} width={256} height={120} className="my-2 max-w-full rounded" aria-label="Parent footprint preview" role="img"/>;
}
