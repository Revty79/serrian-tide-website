export type Box = { x: number; y: number; width: number; height: number };
export type Bounds = {width:number; height:number};
export type Placement = Box & { dock: "free"|"left"|"right"|"bottom"; pinned:boolean; folded:boolean; opacity:number };
export type Layout = {
  view:"Narrative"|"Table"|"Map"; motion:"2D"|"3D"|"Instant"; shortcuts:string[]; collapsed:boolean;
  open:string[]; minimized:string[]; boxes:Record<string,Placement>;
};

export function defaultLayout(role:"god"|"player"): Layout {
  return { view:"Narrative", motion:"2D", collapsed:false, open:[], minimized:[], boxes:{},
    shortcuts:role === "god" ? ["rolls","ledger","checks","scenes","encounters","requests","shops","notes","chat","closeout"]
      : ["status","equipment","skills","spells","abilities","rolls","ledger","alerts","shop","history","chat"] };
}

export function clamp(n:number, min:number, max:number) {
  return Math.max(Math.min(min,max),Math.min(max,n));
}

export function initialPlacement(index:number, tray=false): Placement {
  return { x:24+index%5*36, y:18+index%5*36, width:tray ? 900 : 540, height:tray ? 420 : 475,
    pinned:false, folded:false, opacity:96, dock:tray?"bottom":"free" };
}
export function visibleBox(box:Placement, area:Bounds): Box {
  const w = Math.max(area.width,1), h = Math.max(area.height,1);
  const width = box.dock === "bottom" ? w : clamp(box.width,312,w);
  const height = box.folded ? Math.min(52,h) : box.dock === "left" || box.dock === "right" ? h : clamp(box.height,175,h);
  const x = box.dock === "right" ? w-width : box.dock === "free" ? clamp(box.x,0,w-width) : 0;
  const y = box.dock === "bottom" ? h-height : box.dock === "free" ? clamp(box.y,0,h-height) : 0;
  return {x,y,width,height};
}

export function snap(box: Box, area: Bounds):Placement["dock"] {
  if (box.x <= 8) return "left";
  if (area.width-box.x-box.width <= 8) return "right";
  return area.height-box.y-box.height <= 8 ? "bottom" : "free";
}

// Decode from an allowlist on both read and write. No arbitrary strings, URLs,
// labels, request payloads, player identifiers or campaign data round-trip.
export function safeLayout(raw:unknown, role:"god"|"player", allowed:readonly string[]): Layout {
  const result = defaultLayout(role);
  if (!raw || typeof raw !== "object") return result;
  const data = raw as Partial<Layout>;
  const list = (ids: unknown) => Array.isArray(ids)
    ? [...new Set(ids.filter((id): id is string => typeof id === "string" && allowed.includes(id)))] : [];
  if (data.view === "Table" || data.view === "Map") result.view = data.view;
  if (data.motion === "Instant" || data.motion === "3D") result.motion = data.motion;
  result.collapsed = data.collapsed === true;
  if (Array.isArray(data.shortcuts)) result.shortcuts = list(data.shortcuts);
  result.open = list(data.open);
  result.minimized = list(data.minimized).filter(id => result.open.includes(id));
  for (const id of allowed) {
    const box = data.boxes?.[id];
    if (!box || typeof box !== "object") continue;
    const clean = initialPlacement(0);
    for (const k of ["x","y","width","height","opacity"] as const) {
      if (Number.isFinite(box[k])) clean[k] = Math.round(clamp(box[k],0,16384));
    }
    clean.opacity = clamp(clean.opacity,76,100);
    clean.folded = box.folded === true;
    clean.pinned = box.pinned === true;
    if (box.dock === "left" || box.dock === "right" || box.dock === "bottom") clean.dock = box.dock;
    result.boxes[id] = clean;
  }
  return result;
}

export function raise(layout: Layout, id:string, expand=true): Layout {
  const box = layout.boxes[id] ?? initialPlacement(layout.open.length,id === "rolls");
  return {...layout, open:[...layout.open.filter(item=>item!==id),id], minimized:layout.minimized.filter(item=>item!==id),
    boxes:{...layout.boxes,[id]:expand ? {...box, folded:false} : box}};
}
