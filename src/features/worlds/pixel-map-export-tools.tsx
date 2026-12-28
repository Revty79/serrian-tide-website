"use client";
import { PixelMapHelp } from "./pixel-map-help";

import { useEffect, useRef, useState } from "react";
import { defaultPixelExportRendering, pixelExportDetailFits, pixelExportSize, pixelMapExportOptions, type PixelExportBounds, type PixelMapExportOptions } from "@/features/map-rendering/pixel-map-export";
import type { MapDocument } from "@/features/map-rendering/map-document";
import { worldClientUrl, worldRequestActor } from "./world-editor-credentials";

type Props = {
  worldId: string; actorId: string; mapId: string; revision: number; document: MapDocument;
  canReferee: boolean; mapProtected: boolean; dirty: boolean; suffix: string;
  viewArea: () => PixelExportBounds | undefined; selectionArea: () => PixelExportBounds | undefined;
};
type AreaMode = "entire" | "view" | "selection" | "custom";
const baseOptions = {
  audience: "player", format: "png", layers: [], longEdge: 1536, quality: 90,
  grid: false, labels: true, title: true, scale: true, legend: false, background: "white",
  paper: "Letter", orientation: "landscape", marginsMm: 12, print: "fit", cellMm: 25.4,
} satisfies Partial<PixelMapExportOptions>;

export function PixelMapExportTools(props: Props) {
  const entire = { x: 0, y: 0, width: props.document.width, height: props.document.height };
  const [mode, setMode] = useState<AreaMode>("entire");
  const [options, setOptions] = useState<PixelMapExportOptions>({
    ...baseOptions, mapId: props.mapId, revision: props.revision, area: entire,
    audience: props.canReferee && props.mapProtected ? "referee" : "player",
    rendering: defaultPixelExportRendering(props.document.family, entire),
  });
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);
  const visualLayers=[...props.document.layers,...(props.document.images??[]).filter(p=>options.audience==="referee"||!p.protected)];
  const size = pixelExportSize(options.area, options.longEdge);

  function update<K extends keyof PixelMapExportOptions>(key: K, value: PixelMapExportOptions[K]) {
    setOptions(previous => ({ ...previous, ...key==="audience"?{layers:[]}: {}, ...key==="audience"||key==="rendering"?{information:false}:{}, [key]: value }));
  }

  function chooseArea(next: AreaMode) {
    try {
      const area = next === "view" ? props.viewArea() : next === "selection" ? props.selectionArea() : next === "entire" ? entire : options.area;
      if (!area) throw Error(next === "selection" ? "Select map cells before exporting a selection." : "Wait for the map view to open.");
      setError("");
      setMode(next);
      setOptions(previous => ({ ...previous, area, rendering: defaultPixelExportRendering(props.document.family, area) }));
    } catch (failure) {
      setError((failure as Error).message);
    }
  }

  async function download() {
    setError("");
    setStatus("");
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    try {
      const exact = pixelMapExportOptions.parse({ ...options, mapId: props.mapId, revision: props.revision });
      const url = worldClientUrl(`/api/worlds/${props.worldId}/pixel-maps/export?${props.suffix}&options=${encodeURIComponent(JSON.stringify(exact))}`);
      if (worldRequestActor(url) !== props.actorId) throw Error("The signed-in account changed. Reopen Atlas before exporting.");
      const response = await fetch(url, { credentials: "same-origin", cache: "no-store", signal: controller.signal, headers: { "X-World-Actor": props.actorId } });
      if (!response.ok) throw Error((await response.json()).error ?? "Atlas could not prepare the export.");
      if (response.headers.get("X-World-Actor") !== props.actorId || worldRequestActor(url) !== props.actorId) throw Error("This result belongs to a different signed-in account.");
      const bytes = await response.blob();
      const file = window.URL.createObjectURL(bytes);
      const link = window.document.createElement("a");
      link.href = file;
      link.download = response.headers.get("Content-Disposition")?.match(/filename="([^"]+)"/)?.[1] ?? `atlas-map.${exact.format}`;
      link.click();
      setTimeout(() => window.URL.revokeObjectURL(file), 1_000);
      setStatus("Export downloaded.");
    } catch (failure) {
      if (controller.signal.aborted) setStatus("Export canceled.");
      else setError((failure as Error).message);
    } finally {
      if (request.current === controller) request.current = null;
      setBusy(false);
    }
  }

  const cellFields = (["x", "y", "width", "height"] as const).map(key => <label key={key}>
    {{ x: "First column", y: "First row", width: "Width in cells", height: "Height in cells" }[key]}
    <input type="number" min={key === "width" || key === "height" ? 1 : 0} className="st-control w-24"
      value={options.area[key]} onChange={event => update("area", { ...options.area, [key]: Number(event.target.value) })}/>
  </label>);
  return <details className="mt-2">
    <summary>Export or print map</summary>
    <PixelMapHelp topic="exporting or printing">
      <p>Choose who will see the map, then choose how much to include. Use an image for a handout or a PDF to print.</p>
      <p>Choose the player view to omit protected details. If you need drawn squares to print at a specific size, choose tiled PDF and print the pages at 100 percent.</p>
    </PixelMapHelp>
    <p>Export saved revision {props.revision}.{props.dirty ? " Save your changes first to include them." : ""}</p>
    {props.mapProtected && options.audience === "player" && <p>A protected location is available for authorized referee export. Player exports require a location that players can open.</p>}
    <fieldset disabled={busy} className="flex flex-wrap items-end gap-2">
      <label>Export format<select aria-label="Export format" className="st-control" value={options.format} onChange={event => update("format", event.target.value as PixelMapExportOptions["format"])}>
        <option value="png">PNG</option><option value="jpeg">JPEG</option><option value="svg">SVG with embedded map image</option><option value="pdf">PDF print pages</option>
      </select></label>
      <label>Export area<select aria-label="Export area" className="st-control" value={mode} onChange={event => chooseArea(event.target.value as AreaMode)}>
        <option value="entire">Entire saved appearance</option><option value="view">Current canvas view</option><option value="selection">Selected area bounds</option><option value="custom">Set cell bounds</option>
      </select></label>
      {props.canReferee && <label>Export audience<select aria-label="Export audience" className="st-control" value={options.audience} onChange={event => update("audience", event.target.value as PixelMapExportOptions["audience"])}>
        <option value="player">Player-safe</option><option value="referee">G.O.D. referee</option>
      </select></label>}
      <label>Map detail<select aria-label="Map detail" className="st-control" value={options.rendering} onChange={event => update("rendering", event.target.value as PixelMapExportOptions["rendering"])}>
        <option value="detail" disabled={!pixelExportDetailFits(options.area)}>Detailed cells</option><option value="overview">{props.document.geographicView?.presentation==="illustrated"?"Illustrated overview":"Cartographic overview"}</option>
      </select></label>
      {mode === "custom" && cellFields}
      {mode === "view" && <button type="button" className="st-button is-secondary" onClick={() => chooseArea("view")}>Capture canvas view again</button>}
    </fieldset>
    {mode === "view" && <p>Captured {options.area.width} by {options.area.height} cells starting at column {options.area.x}, row {options.area.y}.</p>}
    {options.rendering === "overview" && <p>{props.document.geographicView?.presentation==="illustrated"?"Overview uses this map's illustrated terrain.":"Overview draws simplified terrain."} {pixelExportDetailFits(options.area) ? "Choose Detailed cells to keep the individual tiles." : "Choose a smaller area to export exact cells."}</p>}
    <details className="mt-2">
      <summary>Export settings</summary>
      <fieldset className="flex flex-wrap items-end gap-2" disabled={busy}>
        <label>Longest edge in pixels<input type="number" className="st-control w-28" min={256} max={4096} value={options.longEdge} onChange={event => update("longEdge", Number(event.target.value))}/></label>
        {options.format === "jpeg" && <label>JPEG quality<input type="number" className="st-control w-24" min={55} max={100} value={options.quality} onChange={event => update("quality", Number(event.target.value))}/></label>}
        <label>Export background<select aria-label="Export background" className="st-control" value={options.background} onChange={event => update("background", event.target.value as PixelMapExportOptions["background"])}>
          <option value="white">White</option><option value="dark">Dark</option><option value="transparent" disabled={options.format === "pdf" || options.format === "jpeg"}>Transparent</option>
        </select></label>
        {(["grid", "labels", "title", "scale", "legend"] as const).map(key => <label key={key}><input type="checkbox" checked={options[key]} onChange={event => update(key, event.target.checked)}/> {{ grid: "Cell grid", labels: "Map labels", title: "Map title", scale: "Cell scale", legend: "Map legend" }[key]}</label>)}
      </fieldset>
      <fieldset disabled={busy}>
        <legend>Layers to export</legend>
        {options.audience==="referee"&&options.rendering==="detail"&&<label><input type="checkbox" checked={!!options.information} onChange={e=>update("information",e.target.checked)}/> Include gameplay overlay</label>}
        <label><input type="checkbox" checked={!options.layers.length} onChange={event => update("layers", event.target.checked ? [] : visualLayers.filter(layer => layer.visible).map(layer => layer.id))}/> Use saved visible layers</label>
        {visualLayers.filter(layer => layer.visible || options.audience === "referee").map(layer => <label key={layer.id} className="block">
          <input type="checkbox" checked={options.layers.length ? options.layers.includes(layer.id) : layer.visible} onChange={event => {
            const current = options.layers.length ? options.layers : visualLayers.filter(layer => layer.visible).map(layer => layer.id);
            const next = event.target.checked ? [...current, layer.id] : current.filter(id => id !== layer.id);
            if (next.length) update("layers", next);
          }}/> {layer.name}
        </label>)}
      </fieldset>
    </details>
    {options.format === "pdf" && <fieldset className="flex flex-wrap items-end gap-2" disabled={busy}>
      <label>Paper size<select aria-label="Paper size" className="st-control" value={options.paper} onChange={event => update("paper", event.target.value as PixelMapExportOptions["paper"])}>{["Letter", "Legal", "A4", "A3"].map(value => <option key={value}>{value}</option>)}</select></label>
      <label>Orientation<select aria-label="Orientation" className="st-control" value={options.orientation} onChange={event => update("orientation", event.target.value as PixelMapExportOptions["orientation"])}><option value="landscape">Landscape</option><option value="portrait">Portrait</option></select></label>
      <label>Margins in mm<input type="number" min={5} max={35} className="st-control w-24" value={options.marginsMm} onChange={event => update("marginsMm", Number(event.target.value))}/></label>
      <label>Print layout<select aria-label="Print layout" className="st-control" value={options.print} onChange={event => update("print", event.target.value as PixelMapExportOptions["print"])}><option value="fit">Fit on one page</option><option value="tiled" disabled={props.document.family !== "tactical" || options.rendering !== "detail"}>Tile at exact tactical scale</option></select></label>
      {options.print === "tiled" && <label>Printed cell width in mm<input aria-label="Printed cell width in mm" type="number" min={5} max={50} step=".1" className="st-control w-24" value={options.cellMm} onChange={event => update("cellMm", Number(event.target.value))}/><span className="block">Each cell represents 3 by 3 feet. Print PDF pages at 100%.</span></label>}
    </fieldset>}
    {options.format !== "pdf" && <p>Map area {size.width}×{size.height} pixels. Required artwork credits are included.</p>}
    <button type="button" className="st-button" disabled={busy || props.mapProtected && options.audience === "player"} onClick={() => void download()}>{options.format === "pdf" ? "Download print PDF" : "Download map image"}</button>
    {busy && <button type="button" className="st-button is-secondary" onClick={() => request.current?.abort()}>Cancel export</button>}
    {status && <p role="status">{status}</p>}
    {error && <p role="alert">{error}</p>}
  </details>;
}
