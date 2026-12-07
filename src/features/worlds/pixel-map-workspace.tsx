"use client";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import Image from "next/image";
import {PixelGeographicConstruction} from "./pixel-geographic-construction";
import {PixelWorldLocationPicker} from "./pixel-world-location-picker";
import {portableConstruction,constructionTransfer,instantiateTemplate,placeConstructionKit,rotateConstructionKit,type ConstructionDefinition,type ConstructionPin} from "@/features/map-rendering/map-construction-library";
import {PixelMapParentTools} from "./pixel-map-parent-tools";
import type {MapCamera} from "@/features/map-rendering/model";
import {PixelMapMechanicsFields} from "./pixel-map-mechanics-fields";
import {PixelFloorPlanTools} from "./pixel-floor-plan-tools";
import {extendFloorPath,floorPlanName,floorPlanRoleFor,floorPlanToolIsHidden,floorRectangle,openingRectangle,supportsFloorPlans,type FloorPlanTool} from "@/features/map-rendering/floor-plan";
import {PixelStructureTools} from "./pixel-structure-tools";
import {snapStructure,structureBounds,structurePlacement,duplicateStructure} from "@/features/map-rendering/map-structures";
import {PixelMapScale} from "./pixel-map-scale";
import {constructionTools,featurePointer,finishFeature,floorPlanPointer,moveTerrainOutlinePoint,terrainOutlinePointAt,type ConstructionTool} from "@/features/map-rendering/map-construction";
import type {MapConstructionSketch} from "@/features/map-rendering/map-geography";
import { CardPanel } from "@/components/cards";
import { PixelMapHelp } from "./pixel-map-help";
import { MapCanvas } from "@/features/map-rendering/map-surface";
import { emptyMap, mapDocument, mapReader, type MapChunk, type MapDocument, type MapObject, type MapTileValue } from "@/features/map-rendering/map-document";
import { canonicalMapJson,draftTile, paintMap, type MapAutotile, type MapDraft, type PaintTool } from "@/features/map-rendering/map-edit";
import type { MapPoint, MapPointer, MapSurface,MapRenderObject } from "@/features/map-rendering/model";
import { worldApi,SaveError } from "./client-api";
import {worldRequestActor} from "./world-editor-credentials";
import {MapUndo,objectContainsPoint,changeLayer,selectCells,copySelection,clearSelection,pasteSelection,transformClipboard,resizePlan,resizeMap,type MapSelection,type MapClipboard,type ResizeAnchor} from "@/features/map-rendering/map-operations";
import {pixelMapCommand,type PixelMapCommand} from "@/features/map-rendering/map-commands";
import {usePixelMapRecovery} from "./pixel-map-recovery";
import {PixelMapHistory} from "./pixel-map-history";
import { PixelMapAppearanceTools } from "./pixel-map-appearance-tools";
import { PixelMapObjectGroup } from "./pixel-map-object-group";
import { PixelMapProtectedAreas } from "./pixel-map-protected-areas";
import { PixelMapExportTools } from "./pixel-map-export-tools";
import { pixelExportViewBounds } from "@/features/map-rendering/pixel-map-export";
import { PixelMapPackageExport, PixelMapPackageImport } from "./pixel-map-package-tools";
import { reviewProtectedConstruction } from "@/features/map-rendering/map-edit-protection";
import {PixelMapAdvanced} from "./pixel-map-advanced";
import { PixelDetailedMap } from "./pixel-detailed-map";
import { TerrainIllustrationPicker } from "./pixel-geographic-style";
import {PixelMapLayers} from "./pixel-map-layers";
import {PixelMapLevelTools,type LevelChoice,type NewMapLevel} from "./pixel-map-level-tools";
import {PixelMapTransitionTools} from "./pixel-map-transition-tools";
import {PixelStructureRelocation} from "./pixel-structure-relocation";
import {PixelBundledArtwork} from "./pixel-bundled-artwork";
import {bundledArtwork,bundledArtworkById,bundledArtworkImage,bundledArtworkPin,type BundledArtworkPack} from "@/features/map-rendering/bundled-artwork";
import {levelReferenceOutlines,supportsMapLevels} from "@/features/map-rendering/map-levels";
import {anchorFootprint,connectedMapAt,regionAt,type MapAnchor,type MapFootprint} from "@/features/map-rendering/map-connections";
import styles from "./pixel-map-workspace.module.css";
import {PixelArtworkLibrary} from "./pixel-artwork-library";
import type {PackageAsset} from "@/features/map-rendering/artwork-package";
import {PixelMapSelectionTools} from "./pixel-map-selection-tools";
import {MapBodyCache,missingAreaWindows,type MapCellArea} from "@/features/map-rendering/map-body-cache";
import type {MapChunkOverview} from "@/features/map-rendering/map-overview";
import {hasGeographicTerrain,isCelestialFamily,isGeographicOverview,MAP_FAMILIES,MAP_FAMILY_BOUNDS,MAP_FAMILY_LABELS} from "@/features/map-rendering/map-family";
import { starterTerrainTile, type GeographicPresentation, type TerrainIllustration } from "@/features/map-rendering/geographic-presentation";
import {wrappedMapAreas} from "@/features/map-rendering/map-wrap";
import {useAtlasWorkspace} from "./use-atlas-workspace";
import {starterFrame,starterFrameIsObject,starterRoads,starterNetworkRoads} from "@/features/map-rendering/starter-artwork";
import {useWorldResourcePermission} from "./world-permission-context";
import {mapToolGuidance} from "./pixel-map-tool-guidance";

type CalibrationUnit=NonNullable<MapDocument["calibration"]>["unit"];
type MapRecord = { id: string; worldId: string; name: string; description: string; geographyId: string | null; revision: number; archived: boolean; protected: boolean; creatorId: string; authorId: string; document: MapDocument; bodies: Record<string, MapChunk>; windowed?:boolean;overviews?:Record<string,MapChunkOverview>;locationId?:string;appearanceReadOnly?:boolean };
type MapIndex = { ready: boolean; appearances?:boolean;largeMaps?:boolean;construction?:boolean;structures?:boolean;connections?:boolean;floorPlans?:boolean;levels?:boolean;entrances?:boolean;celestial?:boolean;bundled?:boolean;bundledArtwork?:string[]; records: { id: string; name: string; revision: number; width: number; height: number; family: string }[]; hasMore: boolean };
const tools = ["brush", "erase", "object", "fill", "line", "rectangle", "outline", "sample", "move-object", "remove-object", "select", "select-rectangle", "select-polygon", "paste", "move-selection", "reset", "structure", "place-kit", "open-map"] as const;
type Tool = typeof tools[number]|ConstructionTool|FloorPlanTool|"select-region";
const button = "st-button";

export function PixelMapWorkspace({ worldId, worldName, contextLabel, actorId, canEdit, review, ordinary, timeline, historyOptions, onDirty }: { worldId: string; worldName: string; contextLabel: string; actorId: string; canEdit: boolean; review: boolean; ordinary: boolean; timeline: { id: string; archived: boolean }; historyOptions: { id: string; kind: "era" | "entry"; label: string }[]; onDirty: (dirty: boolean) => void }) {
 const workspaceRef = useRef<HTMLElement>(null);
 const {expanded:workspaceExpanded,enter:enterWorkspace,exit:exitWorkspace} = useAtlasWorkspace(workspaceRef);
 const [paletteOpen,setPaletteOpen]=useState(true),[propertiesOpen,setPropertiesOpen]=useState(true);
 const [toolsExpanded,setToolsExpanded]=useState(false);
 const toolShelf=useRef<HTMLDivElement>(null);
 const suffix = `review=${review ? 1 : 0}&ordinary=${ordinary ? 1 : 0}`, api = `/api/worlds/${worldId}/pixel-maps`, [index, setIndex] = useState<MapIndex>(), [archived, setArchived] = useState(false), [offset, setOffset] = useState(0);
 const [kit,setKit]=useState<{definition:ConstructionDefinition;pin:ConstructionPin}>();
 const [mapSearch,setMapSearch]=useState("");
 type Connection={id:string;name:string;bounds:{x0:number;y0:number;x1:number;y1:number}};
 type MapConnections={ancestors:Connection[];children:(Connection&{anchor:MapAnchor;footprint:MapFootprint})[];levels:LevelChoice[];hasMore:boolean};
 const [connections,setConnections]=useState<MapConnections>(),[connectionOffset,setConnectionOffset]=useState(0);
 const [levelOverlay,setLevelOverlay]=useState<{id:string;document:MapDocument}>();
 const [origins,setOrigins]=useState<{id:string;name:string;camera:MapCamera}[]>([]);const pendingCamera=useRef<MapCamera|null>(null);
 const [saved, setSaved] = useState<MapRecord>(), [draft, setDraft] = useState<MapDraft>(), [name, setName] = useState(""), [description, setDescription] = useState(""), [geographyId, setGeographyId] = useState<string | null>(null), [protectedMap, setProtectedMap] = useState(true), [dirty, setDirty] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState(""), [notice, setNotice] = useState("");
 const [newName, setNewName] = useState(""), [newFamily, setNewFamily] = useState<MapDocument["family"]>("local"), [newWidth, setNewWidth] = useState(64), [newHeight, setNewHeight] = useState(64), [tool, setTool] = useState<Tool>("brush"), [size, setSize] = useState(1), [pickedFrame, setFrame] = useState(0), [pickedArtwork, setArtwork] = useState("starter"), [layer, setLayer] = useState(""), [objectWidth, setObjectWidth] = useState(1), [objectHeight, setObjectHeight] = useState(1), [selectedObject, setSelectedObject] = useState<string>(), [coordinates, setCoordinates] = useState<MapPoint>({ x: 0, y: 0 }), [gridSetting, setGridSetting] = useState<{ mapId: string; enabled: boolean }>(), [zoom, setZoom] = useState(1), [navigator, setNavigator] = useState<MapPoint>({ x: 32, y: 32 });
 const activePin = draft?.document.artwork.find(pin => pin.id === pickedArtwork);
 const artwork = activePin?.id ?? draft?.document.artwork[0]?.id ?? pickedArtwork;
 const frame = activePin && pickedFrame < activePin.columns * activePin.rows ? pickedFrame : 0;
 const geographicOverview=isGeographicOverview(draft?.document.family);
 const celestial=isCelestialFamily(draft?.document.family);
 const newCelestial=isCelestialFamily(newFamily);
 const mapFamilyAvailabilityId = useId();
 function selectNewMapType(family: MapDocument["family"]) {
  const sky = isCelestialFamily(family);
  setNewFamily(family);
  setNewWidth(value => Math.min(value, MAP_FAMILY_BOUNDS[family].width));
  setNewHeight(value => Math.min(value, MAP_FAMILY_BOUNDS[family].height));
  if (sky !== newCelestial) {
    setNewUnit("none");
    setNewBackground("blank");
    setNewPhysicalWidth(sky ? 1 : 1000000);
    setNewPhysicalHeight(sky ? 1 : 1000000);
  }
 }
 const grid=gridSetting&&gridSetting.mapId===saved?.id?gridSetting.enabled:!geographicOverview;
 const[structureName,setStructureName]=useState(""),[structureClass,setStructureClass]=useState("Building"),[structureSnap,setStructureSnap]=useState(true),[structureStep,setStructureStep]=useState(1),[structureStamp,setStructureStamp]=useState<MapObject>(),[placementNotice,setPlacementNotice]=useState("");
 const structureDragStart=useRef<MapPoint|null>(null);
 const terrainPointDrag = useRef<{ sketch: MapConstructionSketch; index: number; start: MapPoint } | null>(null);
 const terrainSketch = draft?.sketch?.kind === "terrain" && !draft.sketch.floorPlan ? draft.sketch : undefined;
 const geographicSketch = draft?.sketch && draft.sketch.kind !== "terrain" && !draft.sketch.floorPlan ? draft.sketch : undefined;
 const [closeNewBoundary,setCloseNewBoundary]=useState(false);
 const drawingRegion=tool==="construct-boundary"&&(geographicSketch?.kind==="boundary"?!!geographicSketch.closed:closeNewBoundary);
 const editableOutline=tool==="construct-terrain"?terrainSketch:drawingRegion?geographicSketch:undefined;
 const geographicTool = tool === "construct-route" || tool === "construct-boundary" || tool === "construct-label" || tool === "construct-marker";
 const geographicPath = geographicSketch ? geographicSketch.kind === "route" || geographicSketch.kind === "boundary" : tool === "construct-route" || tool === "construct-boundary";
 const geographicLayer = geographicSketch && draft?.document.layers.find(entry => entry.id === geographicSketch.layer);
 const terrainLayer = terrainSketch && draft?.document.layers.find(entry => entry.id === terrainSketch.layer);
 const [protectionOutlines, setProtectionOutlines] = useState(false);
 const [groupPreview, setGroupPreview] = useState<{ document: MapDocument; objects: MapObject[] }>();
 const [editPreview, setEditPreview] = useState<{ draft: MapDraft; document: MapDocument; action: string; help: string }>();
 const editReview = useRef<HTMLElement>(null);
 useEffect(() => { if (editPreview) editReview.current?.focus({ preventScroll: true }); }, [editPreview]);
 const[newSettlementType,setNewSettlementType]=useState("village");
 const bodyCache=useRef(new MapBodyCache()),loadingWindows=useRef(false);
 const [areaLoading,setAreaLoading]=useState(false);
 const operation=useRef<AbortController|null>(null),[progress,setProgress]=useState("");
 const [preparingFill,setPreparingFill]=useState(false);
 const [addOutlinePointsOnly,setAddOutlinePointsOnly]=useState(false);
 const surface = useRef<MapSurface | null>(null), stroke = useRef<MapPoint[]>([]), originalRequest = useRef<Record<string, unknown> | null>(null), generation = useRef(0), mounted = useRef(true);
 const [pendingCommand,setPendingCommand]=useState<PixelMapCommand|null>(null),[remoteRevision,setRemoteRevision]=useState<number|null>(null),[retainedRequest,setRetainedRequest]=useState(false),[drawingVersion,setDrawingVersion]=useState(0);
 const [undoHistory]=useState(()=>new MapUndo()),[selection,setSelection]=useState<MapSelection>(),[clipboard,setClipboard]=useState<MapClipboard>(),[addSelection,setAddSelection]=useState(false),[polygon,setPolygon]=useState<MapPoint[]>([]);
 const [recentTiles,setRecentTiles]=useState<{artwork:string;version:number;frame:number;name:string}[]>([]);
 const [artMetadata,setArtMetadata]=useState<Record<string,PackageAsset>>({}),[palettePage,setPalettePage]=useState(0),[paletteSearch,setPaletteSearch]=useState(""),[paletteCategory,setPaletteCategory]=useState(""),[autoTerrain,setAutoTerrain]=useState(true);
 const [browsingArtwork,setBrowsingArtwork]=useState<string>();
 const [planPreview,setPlanPreview]=useState<{start?:MapPoint;end:MapPoint}>();
 const [terrainBrush, setTerrainBrush] = useState<{ mapId?: string; illustration?: TerrainIllustration }>({});
 const[selectedFeature,setSelectedFeature]=useState<string>(),[routeWidth,setRouteWidth]=useState(3),[snapRoutes,setSnapRoutes]=useState(true);
 const chosenRegion=(tool==="select-region"||tool==="move-vertex")&&draft?.document.geography?.find(feature=>feature.id===selectedFeature&&feature.kind==="boundary"&&feature.closed&&feature.visible);
 const[newUnit,setNewUnit]=useState<"none"|CalibrationUnit>("none"),[newPhysicalWidth,setNewPhysicalWidth]=useState(1000000),[newPhysicalHeight,setNewPhysicalHeight]=useState(1000000),[newWrap,setNewWrap]=useState(false),[newBackground,setNewBackground]=useState("blank");
 const[hiddenLabels,setHiddenLabels]=useState(0);
 const [minimap,setMinimap]=useState<string|null>(null);
 const mapApi=useCallback(async<T,>(url:string,method="GET",body?:unknown,signal?:AbortSignal):Promise<T>=>{if(worldRequestActor(url)!==actorId)throw Error("The signed-in account changed. Keep this account's map draft and reload before submitting.");const result=await worldApi<T>(url,method,body,signal);if(worldRequestActor(url)!==actorId)throw Error("The signed-in account changed. This response cannot replace the original draft.");return result;},[actorId]);
 const metadataPin=draft?.document.artwork.find(a=>a.id===(browsingArtwork??artwork)),metadataAssetId=metadataPin?.id,metadataAssetVersion=metadataPin?.version,savedMapId=saved?.id;
 useEffect(()=>{if(!metadataAssetId||metadataAssetId==="starter"||bundledArtworkById(metadataAssetId)||!savedMapId)return;let active=true;void mapApi<PackageAsset>(`/api/worlds/${worldId}/pixel-artwork?id=${metadataAssetId}&version=${metadataAssetVersion}&mapId=${savedMapId}&metadata=1&${suffix}`).then(meta=>{if(active)setArtMetadata(old=>({...old,[`${metadataAssetId}:${metadataAssetVersion}`]:meta}));}).catch(e=>{if(active)setError(e.message);});return()=>{active=false;};},[metadataAssetId,metadataAssetVersion,savedMapId,worldId,suffix,mapApi]);
 const permission=useWorldResourcePermission(worldId),mayCreate=!!permission&&(permission.role==="owner"||permission.role==="editor")&&permission.protectedContent&&!review&&!ordinary;
 const editable = canEdit && !review && !ordinary && !saved?.archived && !saved?.appearanceReadOnly;
 const refreshIndex = useCallback(async () => setIndex(await mapApi<MapIndex>(`${api}?${suffix}&archived=${archived ? 1 : 0}&offset=${offset}&q=${encodeURIComponent(mapSearch)}`)), [api, suffix, archived, offset,mapSearch,mapApi]);
 useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
 useEffect(() => { const controller = new AbortController(); mapApi<MapIndex>(`${api}?${suffix}&archived=${archived ? 1 : 0}&offset=${offset}&q=${encodeURIComponent(mapSearch)}`, "GET", undefined, controller.signal).then(setIndex).catch(e => { if (!controller.signal.aborted) setError(e.message); }); return () => controller.abort(); }, [api, suffix, archived, offset,mapSearch,mapApi]);

 useEffect(() => { onDirty(dirty || retainedRequest); return () => onDirty(false); }, [dirty,retainedRequest, onDirty]);
 useEffect(() => { if (!dirty) return; const leave = (event: BeforeUnloadEvent) => { event.preventDefault(); }; const navigation = (event: Event) => { const e = event as CustomEvent<{ name: string; proceed: () => void }>; e.preventDefault(); if (window.confirm(`${e.detail.name}? This map has unsaved changes.`)) e.detail.proceed(); }; window.addEventListener("beforeunload", leave); window.addEventListener("atlas:request-navigation", navigation); return () => { window.removeEventListener("beforeunload", leave); window.removeEventListener("atlas:request-navigation", navigation); }; }, [dirty]);
 useEffect(() => { const timer = window.setInterval(() => { if (surface.current) {setZoom(surface.current.stats().camera.zoom);setHiddenLabels(surface.current.stats().declutteredLabels??0);setMinimap(surface.current.overviewImage?.()??null);} }, 300); return () => clearInterval(timer); }, []);
 useEffect(()=>{if(!saved||!index?.connections)return;let live=true;void mapApi<MapConnections>(`${api}?connections=1&id=${saved.id}&offset=${connectionOffset}&${suffix}`).then(r=>{if(live)setConnections(r);}).catch(e=>{if(live)setError(e.message);});return()=>{live=false;};},[api,saved,index?.connections,connectionOffset,suffix,mapApi]);
 const linkedChildren=useMemo(()=>{
  if(!draft)return [];
  return (connections?.children??[]).flatMap(child=>{
   if(!dirty)return [child];
   const footprint=anchorFootprint(draft.document,child.anchor);
   return footprint?[{...child,footprint}]:[];
  });
 },[connections,draft,dirty]);
 const baseReader = useMemo(() => {
  if(!draft)return;
  const rendered = editPreview?.document === draft.document ? editPreview.draft : draft;
  const revision = rendered === draft ? String(drawingVersion) : `${drawingVersion}-preview`;
  const reader={...mapReader(rendered.document,rendered.bodies,revision,(id,version)=>`/api/worlds/${worldId}/pixel-artwork?id=${id}&version=${version}&mapId=${saved?.id}&${suffix}`,saved?.overviews,!!rendered.baseChunks)};
  if(linkedChildren.length&&!reader.hideGeographicBoundaries){
   const overlayLayer=draft.document.layers.find(l=>l.visible)?.id;
   if(overlayLayer)reader.geography=[...reader.geography??[],...linkedChildren.flatMap(child=>{
    const {bounds,points,closed}=child.footprint;
    const common={id:child.id,layer:overlayLayer,name:child.name,classification:"Connected map",geographyId:null,visible:true,protected:false,minZoom:.00001,maxZoom:8};
    const label={...common,id:`label-${child.id}`,kind:"label" as const,point:{x:(bounds.x0+bounds.x1)/2,y:(bounds.y0+bounds.y1)/2},color:"#fff0a6",size:14};
    return points.length<2?[label]:[{...common,kind:"boundary" as const,closed,color:"#f2d27b",width:2,points:[...points]},label];
   })];
  }
  if (protectionOutlines && draft.document.protectedAreas?.length) {
   reader.geography = [...reader.geography ?? [], ...draft.document.protectedAreas.map(area => ({
    id: area.id, kind: "boundary" as const, layer: area.layer, name: area.name,
    classification: "Editing protection", geographyId: null, visible: true, protected: true, minZoom: .00001, maxZoom: 8,
    points: [{ x: area.x, y: area.y }, { x: area.x + area.width, y: area.y },
             { x: area.x + area.width, y: area.y + area.height }, { x: area.x, y: area.y + area.height }],
    color: "#fabc67", width: 3, closed: true,
   }))];
  }
  if (groupPreview?.document === draft.document && groupPreview.objects.length) {
   reader.geography = [...reader.geography ?? [], ...groupPreview.objects.map(object => {
    const { x0, y0, x1, y1 } = structureBounds(object);
    return {
     id: `selection-${object.id}`, kind: "boundary" as const, layer: object.layer,
     name: "", classification: "Object selection", geographyId: null, visible: true, protected: true,
     minZoom: .00001, maxZoom: 8, color: "#8edbfd", width: 2, closed: true,
     points: [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }],
    };
   })];
  }
  if(levelOverlay&&levelOverlay.id===saved?.id)reader.geography=[...reader.geography??[],...levelReferenceOutlines(levelOverlay.document,draft.document)];
  return reader;
 },[draft,worldId,saved?.id,saved?.overviews,drawingVersion,suffix,linkedChildren,levelOverlay,groupPreview,protectionOutlines,editPreview]);
 const reader = useMemo(() => {
  if(!draft||!baseReader)return baseReader;
  const sketch=draft.sketch,role=floorPlanRoleFor(tool),end=planPreview?.end;
  if (sketch?.kind === "terrain" && !sketch.floorPlan || sketch?.closed) {
   return draft.document.layers.some(layer => layer.id === sketch.layer && layer.visible)
    ? {...baseReader,terrainOutlinePoints:sketch.points} : baseReader;
  }
  if(!sketch&&chosenRegion&&draft.document.layers.some(layer=>layer.id===chosenRegion.layer&&layer.visible)){
   const points=anchorFootprint(draft.document,{kind:"feature",id:chosenRegion.id})?.points;
   if(points)return {...baseReader,terrainOutlinePoints:points,hideOutlineHandles:tool==="select-region"};
  }
  const start=sketch?.points[0]??planPreview?.start;
  let points=sketch?.points;
  if(role&&start&&end&&(!sketch||role===sketch.floorPlan)){
   if(role==="room")points=floorRectangle(start,end);
   else if(role==="opening")points=openingRectangle(start,end);
   else if(role==="wall"||role==="corridor")points=extendFloorPath(points??[start],end);
  }
  if(!points||points.length<2)return baseReader;
  return {...baseReader,geography:[...baseReader.geography??[],{id:"00000000-0000-4000-8000-000000000000",kind:"boundary" as const,layer:sketch?.layer??layer,name:"Unfinished outline",classification:"",geographyId:null,visible:true,protected:true,minZoom:.00001,maxZoom:8,points,closed:role==="room"||role==="opening",color:"#f2d27b",width:2}]};
 },[baseReader,chosenRegion,draft,layer,tool,planPreview]);
 const hydrateArea=useCallback(async(value:MapDraft,area:MapCellArea,signal?:AbortSignal):Promise<MapDraft>=>{
  signal?.throwIfAborted();if(!saved?.windowed)return value;
  const areas=value.document.wrapEastWest?wrappedMapAreas(value.document.width,area):[area];
  const scope=generation.current,baseHashes=new Set(Object.values(saved.document.chunks));
  const protectedHashes=new Set(Object.values(value.document.chunks).filter(hash=>!baseHashes.has(hash)));
  for(const[key,hash]of Object.entries(value.document.chunks)){const[,x,y]=key.split(":").map((part,i)=>i?Number(part):part);if(areas.some(area=>Number(x)*32<=area.x1&&(Number(x)+1)*32>area.x0&&Number(y)*32<=area.y1&&(Number(y)+1)*32>area.y0))protectedHashes.add(hash);}
  await bodyCache.current.add(value.bodies,protectedHashes);
  for(const window of areas.flatMap(area=>missingAreaWindows(value.document,bodyCache.current.snapshot(value.document.chunks),area))){
   const query=new URLSearchParams({...Object.fromEntries(Object.entries(window).map(([key,n])=>[key,String(n)])),id:saved.id,revision:String(saved.revision),window:"1"});
   const result=await mapApi<{revision:number;chunks:Record<string,string>;bodies:Record<string,MapChunk>}>(`${api}?${suffix}&${query}`,"GET",undefined,signal);
   if(scope!==generation.current||result.revision!==saved.revision)throw Error("The selected map changed while loading. The original draft is retained.");
   for(const[key,hash]of Object.entries(result.chunks))if(saved.document.chunks[key]!==hash)throw Error("A map window differs from its exact pinned revision.");
   await bodyCache.current.add(result.bodies,protectedHashes);
  }
  if(scope!==generation.current)throw Error("The selected map changed while loading.");
  return {...value,bodies:bodyCache.current.snapshot(value.document.chunks)};
 },[saved,api,suffix,mapApi]);
 useEffect(()=>{
  let active=true;
  async function load(){
   const current=surface.current;
   if(!active||loadingWindows.current||busy||!draft?.baseChunks||!current)return;
   const stats=current.stats();
   if(!stats.needsDetailBodies)return;
   const canvas=current.canvas(),halfX=canvas.clientWidth/(128*stats.camera.zoom),halfY=canvas.clientHeight/(128*stats.camera.zoom);
   const area={x0:stats.camera.x-halfX,y0:stats.camera.y-halfY,x1:stats.camera.x+halfX,y1:stats.camera.y+halfY};
   if(!missingAreaWindows(draft.document,draft.bodies,area).length)return;
   loadingWindows.current=true;setAreaLoading(true);
   try{const hydrated=await hydrateArea(draft,area);if(active){setAreaLoading(false);setDraft(previous=>previous?.document===draft.document?hydrated:previous);setDrawingVersion(n=>n+1);}}catch(error){if(active)setError((error as Error).message);}finally{loadingWindows.current=false;if(mounted.current)setAreaLoading(false);}
  }
  const timer=window.setInterval(()=>void load(),250);void load();return()=>{active=false;clearInterval(timer);};
 },[draft,busy,hydrateArea]);
 const recovery=usePixelMapRecovery({actorId,worldId,contextId:permission?.continuity?.contextId??"original",mapId:saved?.id,baseRevision:saved?.revision,draft,name,description,geographyId,protected:protectedMap,dirty,busy,request:pendingCommand,onRestore:async value=>{
 const version=++generation.current;setBusy(true);try{const mapId=value.scope.mapId;let latest:MapRecord|undefined;
 try{latest=await mapApi<MapRecord>(`${api}?manifest=1&${suffix}&id=${mapId}`);}catch(error){if(!(error instanceof SaveError)||error.status!==404||value.request?.action!=="create")throw error;}
 if(!mounted.current||version!==generation.current)throw Error("Another map navigation superseded this recovery. The original device copy remains retained.");
 if(!latest){setSaved(undefined);setDraft(value.draft);setName(value.name);setDescription(value.description);setGeographyId(value.geographyId);setProtectedMap(value.protected);setPendingCommand(value.request);originalRequest.current=value.request;setRetainedRequest(true);setDirty(true);setConnections(undefined);return;}
 const base=value.baseRevision===latest.revision?latest:await mapApi<MapRecord>(`${api}?manifest=1&${suffix}&id=${mapId}&revision=${value.baseRevision}`),copySource=value.request?.action==="create"?value.request.from:undefined;const originalPins=copySource?(await mapApi<MapRecord>(`${api}?manifest=1&${suffix}&id=${copySource.mapId}&revision=${copySource.revision}`)).document.chunks:base.document.chunks;if(value.draft.baseChunks&&canonicalMapJson(value.draft.baseChunks)!==canonicalMapJson(originalPins))throw Error("This recovery packet does not match its original immutable map revision.");
 if(!mounted.current||version!==generation.current)throw Error("Another map navigation superseded this recovery. The original device copy remains retained.");bodyCache.current.reset();setSaved(base);setRemoteRevision(latest.revision);setConnections(undefined);setConnectionOffset(0);setDraft(value.draft);setName(value.name);setDescription(value.description);setGeographyId(value.geographyId);setProtectedMap(value.protected);setLayer(value.draft.sketch?.layer??value.draft.document.layers[0].id);if(value.draft.sketch?.floorPlan)setTool(value.draft.sketch.hiddenFloorPlan?"plan-secret-passage":`plan-${value.draft.sketch.floorPlan}`);setPendingCommand(value.request);originalRequest.current=value.request;setRetainedRequest(!!value.request);undoHistory.reset();setDrawingVersion(n=>n+1);setDirty(true);}finally{if(mounted.current&&version===generation.current)setBusy(false);}}});
 function accept(record: MapRecord,keepUndo=false) {recovery.clearRestoreNotice();setPlanPreview(undefined);setPlacementNotice("");if(record.id!==saved?.id)setLevelOverlay(undefined);if(!keepUndo){browseArtwork(undefined);setFrame(0);setKit(undefined);setStructureStamp(undefined);setStructureName("");setStructureClass("Building");setArtMetadata({});undoHistory.reset();}setSelection(undefined);setPolygon([]);setSelectedFeature(undefined); setSaved(record); bodyCache.current.reset();setDraft({ document: record.document, bodies: record.bodies, ...(record.windowed?{baseChunks:record.document.chunks}:{}) }); setName(record.name); setDescription(record.description); setGeographyId(record.geographyId); setProtectedMap(record.protected); setLayer(previous=>keepUndo&&record.document.layers.some(l=>l.id===previous)?previous:record.document.layers[0].id); setArtwork(previous=>keepUndo&&record.document.artwork.some(a=>a.id===previous)?previous:record.document.artwork[0]?.id??"starter"); setSelectedObject(previous=>keepUndo&&record.document.objects.some(o=>o.id===previous)?previous:undefined); setDirty(false); originalRequest.current = null;setPendingCommand(null);setRemoteRevision(null);setRetainedRequest(false);setDrawingVersion(n=>n+1); generation.current++; }
 function setMapUrl(record: MapRecord, exact: boolean) {
  const url = new URL(location.href);
  url.searchParams.set("pixelMap", exact ? record.id : record.locationId ?? record.id);
  if (exact) url.searchParams.set("pixelMapExact", "1"); else url.searchParams.delete("pixelMapExact");
  if (record.locationId) url.searchParams.set("pixelMapLocation", record.locationId); else url.searchParams.delete("pixelMapLocation");
  history.replaceState(null, "", url.pathname + url.search);
 }
 async function open(mapId:string,force=false,target?:MapCamera,returning=false,exact=false){
  if(busy)return false;
  if(retainedRequest&&pendingCommand?.action==="create"&&pendingCommand.mapId!==saved?.id){setError("Retry or explicitly release the retained map creation before navigating. Export keeps its exact original request available.");return false;}
  if(!force&&(dirty||retainedRequest)&&!window.confirm("Keep this unfinished map and its exact request in device recovery, then open the selected map? It will still need an explicit database save."))return false;
  const version=++generation.current;setBusy(true);setError("");
  try{
   if((dirty||retainedRequest)&&draft)await recovery.retainCurrent();
   const record=await mapApi<MapRecord>(`${api}?manifest=1&${suffix}&id=${mapId}${exact ? "" : `&activeAppearance=1&timeline=${timeline.id}`}`);
   if(mounted.current&&version===generation.current){
    if(!returning&&saved&&saved.id!==mapId&&surface.current){const origin={id:saved.id,name,camera:surface.current.stats().camera};setOrigins(current=>[...current,origin].slice(-64));}
    pendingCamera.current=target??null;setConnections(undefined);setConnectionOffset(0);stroke.current=[];surface.current?.preview?.(null);accept(record);
    setMapUrl(record, exact);return true;
   }
   return false;
  }catch(e){setError((e as Error).message);return false;}finally{if(mounted.current)setBusy(false);}
 }
 async function returnOrigin(){const origin=origins.at(-1);if(!origin)return;const opened=await open(origin.id,false,origin.camera,true,true);if(opened)setOrigins(current=>current.slice(0,-1));}

 async function showPreviousLevel(id:string|null){
  if(!id){setLevelOverlay(undefined);return;}
  if(!saved)return;
  const version=generation.current;
  try{
   const record=await mapApi<MapRecord>(`${api}?manifest=1&${suffix}&id=${id}`);
   if(mounted.current&&version===generation.current)setLevelOverlay({id:saved.id,document:record.document});
  }catch(error){if(version===generation.current)setError((error as Error).message);}
 }

 function createLevel(input:NewMapLevel){
  if(!saved||!draft||dirty||!editable||busy||retainedRequest||!saved.document.level)return;
  const current=saved.document.level,root=connections?.levels.find(entry=>entry.id===current.rootId);
  if(!root){setError("Open the structure again before adding a level.");return;}
  try{
   const independent=input.duplicate?structuredClone(saved.document):emptyMap(crypto.randomUUID(),saved.document.family,input.width,input.height);
   independent.parent={mapId:root.id,anchor:{kind:"point",...root.level.reference}};
   independent.level={rootId:root.id,order:input.order,reference:{x:Math.min(current.reference.x,input.width-1),y:Math.min(current.reference.y,input.height-1)}};
   independent.calibration=saved.document.calibration;
   void send({action:"create",requestId:crypto.randomUUID(),mapId:crypto.randomUUID(),name:input.name,description:input.duplicate?saved.description:"",geographyId:saved.geographyId,protected:saved.protected,document:mapDocument.parse(independent),bodies:{},...(input.duplicate?{from:{mapId:saved.id,revision:saved.revision}}:{})},true);
  }catch(error){setError((error as Error).message);}
 }

 function createStructureInterior(object:MapObject){
  if(!saved||!object.structure||dirty||!editable||busy||retainedRequest)return;
  try{
   const mapId=crypto.randomUUID(),document=emptyMap(crypto.randomUUID(),object.structure.mobile?"mobile":"interior",64,48);
   document.parent={mapId:saved.id,anchor:{kind:"object",id:object.id}};
   document.level={rootId:mapId,order:0,reference:{x:0,y:0}};
   void send({action:"create",requestId:crypto.randomUUID(),mapId,name:object.structure.interior?.name??`${object.structure.name.slice(0,151)} interior`,description:"",geographyId:object.structure.geographyId,protected:saved.protected||object.structure.protected,document:mapDocument.parse(document),bodies:{}},true);
  }catch(error){setError((error as Error).message);}
 }

 useEffect(() => { const params = new URL(location.href).searchParams, mapId = params.get("pixelMap"); if (mapId && /^[a-f0-9-]{36}$/.test(mapId)) { let live=true;queueMicrotask(()=>{if(live)void open(mapId,false,undefined,false,params.get("pixelMapExact")==="1");});return()=>{live=false;}; } /* The component key freezes account/World/privacy scope. */ }, []); // eslint-disable-line react-hooks/exhaustive-deps
 async function send(command: Record<string, unknown>, retain = false) { if (busy) return; setBusy(true); setError(""); try { if(command.action==="create"&&saved&&draft&&(dirty||retainedRequest))await recovery.retainCurrent();const parsed=pixelMapCommand.parse(originalRequest.current??command);let deviceCopy:Awaited<ReturnType<typeof recovery.retainRequest>>|undefined;if (retain) {originalRequest.current=parsed;setPendingCommand(parsed);setRetainedRequest(true);deviceCopy=await recovery.retainRequest(parsed);}const result=await mapApi<{id:string;revision:number}>(api,"POST",parsed);const latest=await mapApi<MapRecord>(`${api}?manifest=1&${suffix}&id=${result.id}`);const record=latest.revision===result.revision?latest:await mapApi<MapRecord>(`${api}?manifest=1&${suffix}&id=${result.id}&revision=${result.revision}`);if((parsed.action==="save"||parsed.action==="create")&&canonicalMapJson(record.document)!==canonicalMapJson(parsed.document))throw Error("The acknowledged map differs from the original request. Preserve the retained packet and review its immutable revision.");if(mounted.current){accept(record,parsed.action==="save"||parsed.action==="checkpoint");if(latest.revision!==record.revision)setRemoteRevision(latest.revision);if(deviceCopy)await recovery.acknowledged(deviceCopy,result.revision);setMapUrl(record, true);setNotice(`Saved to database - revision ${result.revision}`);await refreshIndex();}}catch(e){setError((e as Error).message);}finally{if(mounted.current)setBusy(false);}}
 async function save() { if (!saved || !draft || !editable) return;if(draft.sketch)throw Error("Finish or cancel the retained geographic outline before saving. Its corners remain in device recovery."); const prior = new Set(Object.values(saved.document.chunks)), wanted = new Set(Object.values(draft.document.chunks)); await send({ action: "save", requestId: crypto.randomUUID(), mapId: saved.id, revision: saved.revision, name, description, geographyId, protected: protectedMap, document: mapDocument.parse(draft.document), bodies: Object.fromEntries([...wanted].filter(hash => !prior.has(hash)).map(hash => [hash, draft.bodies[hash]])) }, true); }
 function recordEdit(next:MapDraft,label="Edit map"){if(!draft||JSON.stringify([draft.document,draft.sketch])===JSON.stringify([next.document,next.sketch]))return;reviewProtectedConstruction(draft.document,next.document);undoHistory.push(label,draft);setDrawingVersion(n=>n+1);setDraft(next);setDirty(true);setNotice("Unsaved changes");}
 function change(next: MapDraft,label="Edit map") { if (!editable || busy || retainedRequest) return;try{recordEdit(next,label);}catch(failure){setError((failure as Error).message);} }
 function finishEditPreview(apply: boolean) {
  if (apply && editPreview && draft && editable && !retainedRequest && editPreview.document === draft.document) {
   try { recordEdit(editPreview.draft, editPreview.action); }
   catch (failure) { setError((failure as Error).message); }
  }
  setEditPreview(undefined);
  setBusy(false);
 }
 const canChooseDrawingTool = editable && !retainedRequest && (!busy || preparingFill || editPreview?.action === "Fill");
 const canChooseArtwork = (id: string) => canChooseDrawingTool && (!busy || !!draft?.document.artwork.some(pin => pin.id === id));
 function transitionForTile(tile: MapTileValue) {
  const version=draft?.document.artwork.find(pin=>pin.id===tile.artwork)?.version;
  if(tile.artwork==="starter"&&version===2&&starterRoads.frames.includes(tile.frame))return starterNetworkRoads;
  const asset=bundledArtworkById(tile.artwork)?.asset??artMetadata[`${tile.artwork}:${version}`];
  return asset?.autotiles.find(rule=>rule.frames.includes(tile.frame));
 }
 function chooseDrawingTool(next: Tool) {
  if (next === tool) return;
  if (editPreview?.action === "Fill") finishEditPreview(false);
  if (preparingFill) operation.current?.abort();
  stroke.current = [];
  setTool(next);
 }
 useEffect(()=>{surface.current?.highlight(selection?.cells??null);},[selection,reader]);
 useEffect(()=>{surface.current?.preview?.(null);},[tool,saved?.id,frame,artwork,draft]);
 async function advanced(action:string){if(!draft||!editable||busy||retainedRequest)return;setBusy(true);setError("");try{if(action==="undo"||action==="redo"){const next=action==="undo"?undoHistory.undo(draft):undoHistory.redo(draft);if(next===draft)return;setDraft(next);setDrawingVersion(n=>n+1);setDirty(true);setSelection(undefined);return;}
 if(action==="all"){setSelection(selectCells(draft.document,layer,[{x:0,y:0},{x:draft.document.width-1,y:draft.document.height-1}],"rectangle"));return;}
 if(action==="none"){setSelection(undefined);setPolygon([]);return;}
 if(action==="finish-polygon"){if(polygon.length<3)throw Error("Click at least three polygon corners");setSelection(selectCells(draft.document,layer,polygon,"polygon",addSelection?selection:undefined));setPolygon([]);return;}
 if(!selection?.cells.length)throw Error("Select tiles first");let x0=draft.document.width,y0=draft.document.height,x1=0,y1=0;for(const n of selection.cells){const x=n%draft.document.width,y=Math.floor(n/draft.document.width);x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y);}const workingDraft=await hydrateArea(draft,{x0,y0,x1,y1});const clip=copySelection(workingDraft,selection),origin={x:Math.min(...selection.cells.slice(0,1).map(n=>n%draft.document.width)),y:Math.floor(selection.cells[0]/draft.document.width)};let minX=draft.document.width;for(const n of selection.cells)minX=Math.min(minX,n%draft.document.width);origin.x=minX;
 if(action==="copy"||action==="cut"){setClipboard(clip);if(action==="cut")recordEdit(await clearSelection(workingDraft,selection),"Cut selection");setNotice("Artwork copied. Mechanical metadata stays on its independent cells.");return;}
 if(action==="clear"){if(window.confirm(`Clear artwork from ${selection.cells.length.toLocaleString()} selected cells? The highlighted area stays available for review and Undo retains the prior artwork.`))recordEdit(await clearSelection(workingDraft,selection),"Clear selection");return;}
 if(["rotate","mirrorX","mirrorY"].includes(action)){const changed=transformClipboard(clip,action as "rotate");recordEdit(await pasteSelection(await clearSelection(workingDraft,selection),layer,changed,origin),`${action} selection`);setSelection(undefined);}
 }catch(e){setError((e as Error).message);}finally{setBusy(false);}}
 async function layerAction(action:Parameters<typeof changeLayer>[2],title?:string){if(!draft)return;try{if(action==="remove"&&!window.confirm("Remove this layer and its artwork/objects from the draft? Undo and saved history retain recovery."))return;const next=changeLayer(draft,layer,action,title);change(next,`${action} layer`);if(!next.document.layers.some(l=>l.id===layer))setLayer(next.document.layers[0].id);if(action==="add"||action==="duplicate"){setLayer(next.document.layers[next.document.layers.findIndex(l=>l.id===layer)+1].id);}setSelection(undefined);}catch(e){setError((e as Error).message);}}
 async function resize(width:number,height:number,anchor:ResizeAnchor){
  if(!draft||!editable||busy||retainedRequest)return;
  try{
   setBusy(true);operation.current=new AbortController();setProgress("Preparing map resize");
   const simple=anchor==="north-west"&&width>=draft.document.width&&height>=draft.document.height;
   if(!simple&&Object.keys(draft.document.chunks).length>1024)throw Error("Moving or cropping this map exceeds the one-million-cell resize allowance. Northwest expansion keeps its sparse chunks intact.");
   const working=simple?draft:await hydrateArea(draft,{x0:0,y0:0,x1:draft.document.width-1,y1:draft.document.height-1},operation.current.signal);
   const plan=resizePlan(working,width,height,anchor);
   if(!window.confirm(`Resize to ${width} by ${height} from ${anchor}? Shift ${plan.dx},${plan.dy}; crop ${plan.croppedTiles} artwork cells, ${plan.croppedMetadata} metadata cells and ${plan.croppedObjects} objects and ${plan.croppedGeography} complete geographic features. Features crossing the new edge are removed as complete editable outlines. Physical cell scale stays exact. Undo and saved history retain recovery.`))return;
   const next=await resizeMap(working,width,height,anchor,operation.current.signal);operation.current.signal.throwIfAborted();recordEdit(next,"Resize map");setSelection(undefined);
  }catch(e){setError((e as Error).message);}finally{operation.current=null;setProgress("");setBusy(false);}
 }
 function structurePrototype(point:MapPoint,id="00000000-0000-4000-8000-000000000001"):MapObject{
  if(!draft)throw Error("Open a map before placing a structure.");const pin=draft.document.artwork.find(a=>a.id===artwork),meta=artwork==="starter"?starterFrame(pin!.version,frame):(bundledArtworkById(artwork)?.asset??artMetadata[`${artwork}:${pin?.version}`])?.frames.find(f=>f.index===frame);
  let object:MapObject=structureStamp?{...structuredClone(structureStamp),id,layer,x:point.x,y:point.y,width:objectWidth,height:objectHeight,structure:{...structuredClone(structureStamp.structure!),name:structureName||structureStamp.structure!.name,classification:structureClass}}:{id,layer,tile:{artwork,frame},x:point.x,y:point.y,width:objectWidth,height:objectHeight,anchorX:meta?.anchor[0]??.5,anchorY:meta?.anchor[1]??.5,turn:0,mirrorX:false,mirrorY:false,mechanics:{},placementVersion:2,structure:{name:structureName||meta?.name||"Structure",classification:structureClass,protected:false,townId:null,placeId:null,shopId:null,geographyId:null,interior:null}};
  if(structureSnap)object=snapStructure(object,structureStep);if(draft.document.wrapEastWest)object.x=((object.x%draft.document.width)+draft.document.width)%draft.document.width;return object;
 }
 function structureOverlap(object:MapObject){if(!draft)return;const check=structurePlacement(draft.document,object);if(check.outside)throw Error("The complete structure footprint must fit the map. Move the preview inward.");if(check.overlaps.length&&!window.confirm(`This footprint overlaps ${check.overlaps.length} existing structure(s). Keep the reviewed overlap?`))throw Error("Placement cancelled. The previous map draft is intact.");}
 function finishGeographicOutline(action: string) {
  if (!draft || !draft.sketch || draft.sketch.floorPlan || !editable || busy || retainedRequest) return;
  try {
   const result = finishFeature(draft);
   recordEdit(result.draft, action);
   setSelectedFeature(result.id);
   setTool(draft.sketch.closed?"select-region":"select-feature");
   setError("");
  } catch (error) { setError((error as Error).message); }
 }
 async function pointer(event: MapPointer) {
  setCoordinates(event.point);
  const planRole=floorPlanRoleFor(tool);
  if(event.phase==="move"&&draft&&planRole&&(event.buttons===1||planRole===draft.sketch?.floorPlan)){
   const point=event.point;
   const within=point.x>=0&&point.y>=0&&point.x<draft.document.width&&point.y<draft.document.height;
   const start=stroke.current[0];
   setPlanPreview(previous=>within?(previous?.end.x===point.x&&previous.end.y===point.y&&previous.start===start?previous:{start,end:point}):undefined);
  }
  if(tool==="open-map"&&event.phase==="up"){
   const child=connectedMapAt(linkedChildren,event.precise??event.point,12/(64*zoom),draft?.document.wrapEastWest?draft.document.width:undefined);
   if(child)await open(child.id);
   else setNotice("Click inside a connected region, or choose a map from Connected maps in Properties.");
   return;
  }
  if(tool==="select-region"&&event.phase==="up"&&draft&&editable&&!busy&&!originalRequest.current){
   const region=regionAt(draft.document,event.precise??event.point);
   setSelectedFeature(region?.id);
   setError("");
   return;
  }
  if(event.phase==="cancel"){setPlanPreview(undefined);stroke.current=[];structureDragStart.current=null;terrainPointDrag.current=null;surface.current?.preview?.(null);surface.current?.previewTerrainOutline?.(null);setPlacementNotice("");return;}if(!draft||!editable||busy||originalRequest.current)return;
  if(tool==="structure"&&index?.structures){try{const object=structurePrototype(event.precise??event.point),check=structurePlacement(draft.document,object);surface.current?.preview?.(object as MapRenderObject,check.outside||!!check.overlaps.length);setPlacementNotice(check.outside?"Footprint outside map":check.overlaps.length?`Overlaps ${check.overlaps.length} structure(s)`:"Structure footprint ready");}catch(e){setError((e as Error).message);}}
  if(event.phase==="down") {
   const position=event.precise??event.point;
   structureDragStart.current=position;
   terrainPointDrag.current=null;
   if ((!addOutlinePointsOnly || drawingRegion) && !event.shiftKey && editableOutline?.layer === layer
    && draft.document.layers.some(entry => entry.id === layer && entry.visible && !entry.locked)) {
    const index = terrainOutlinePointAt(editableOutline,position,12/(64*zoom),draft.document.wrapEastWest?draft.document.width:undefined);
    if (index !== undefined) terrainPointDrag.current={ sketch: editableOutline, index, start: position };
   }
  }
  const pointDrag=terrainPointDrag.current;
  if (pointDrag && (event.phase === "up" || event.phase === "move" && event.buttons === 1)) {
   const position=event.precise??event.point;
   let dx=position.x-pointDrag.start.x;
   if (draft.document.wrapEastWest) dx-=Math.round(dx/draft.document.width)*draft.document.width;
   const isDrag=Math.hypot(dx,position.y-pointDrag.start.y)*64*zoom >= 4;
   const canMove=editableOutline === pointDrag.sketch && layer === editableOutline.layer
    && draft.document.layers.some(entry => entry.id === layer && entry.visible && !entry.locked);
   const sketch=canMove && isDrag ? moveTerrainOutlinePoint(pointDrag.sketch,pointDrag.index,drawingRegion?position:event.point,draft.document) : pointDrag.sketch;
   if (event.phase === "move") {
    surface.current?.previewTerrainOutline?.(canMove ? sketch.points : null);
    return;
   }
   terrainPointDrag.current=null;
   stroke.current=[];
   surface.current?.previewTerrainOutline?.(null);
   if (sketch !== pointDrag.sketch) { recordEdit({...draft,sketch},"Move outline point"); setError(""); return; }
   if (isDrag || !canMove || terrainOutlinePointAt(sketch,position,1/(64*zoom),draft.document.wrapEastWest?draft.document.width:undefined)!==undefined) return;
   // A click beside a corner places a point. Only dragging takes over the existing corner.
   stroke.current=[event.point];
  }
  if (event.phase === "down") { stroke.current = [event.point]; if (tool === "sample") { stroke.current=[];setBusy(true);try{const working=await hydrateArea(draft,{x0:event.point.x,y0:event.point.y,x1:event.point.x,y1:event.point.y});const tile=draftTile(working,layer,event.point.x,event.point.y);setDraft(working);if(tile){pickPinnedArtwork(tile.artwork,tile.frame);setTool("brush");}}catch(error){setError((error as Error).message);}finally{setBusy(false);}return; } }
  if (event.phase === "move" && event.buttons === 1 && stroke.current.length < 32768) stroke.current.push(event.point);
  if(tool==="move-object"&&event.phase==="move"&&event.buttons===1&&stroke.current.length){const object=[...draft.document.objects].reverse().find(o=>o.layer===layer&&o.structure&&objectContainsPoint(o,stroke.current[0]));if(object){const start=structureDragStart.current??stroke.current[0],end=event.precise??event.point;let dx=end.x-start.x;if(draft.document.wrapEastWest)dx-=Math.round(dx/draft.document.width)*draft.document.width;let preview={...object,x:object.x+dx,y:object.y+end.y-start.y};if(structureSnap)preview=snapStructure(preview,structureStep);if(draft.document.wrapEastWest)preview.x=((preview.x%draft.document.width)+draft.document.width)%draft.document.width;const check=structurePlacement(draft.document,preview);surface.current?.preview?.(preview as MapRenderObject,check.outside||!!check.overlaps.length);}}
  if (event.phase !== "up" || !stroke.current.length || tool === "sample") return;
  const points = [...stroke.current, event.point]; stroke.current = [];
  if(draft.document.layers.find(entry=>entry.id===layer)?.visible===false){setError("Show the active layer before drawing on it.");return;}
  if(planRole){
   setPlanPreview(undefined);
   try{
    if(!index?.floorPlans)throw Error("Floor plans require the reviewed Atlas database update.");
    const hidden=floorPlanToolIsHidden(tool);
    if(hidden&&!permission?.canCreateWorld)throw Error("G.O.D. permission is required to draw a hidden passage.");
    const result=floorPlanPointer(draft,planRole,layer,points[0],event.point,{artwork,frame},routeWidth,hidden);
    if(result.overlaps&&!window.confirm(`This room overlaps ${result.overlaps} existing room(s). Keep the reviewed layout?`))return;
    if(result.id)setSelectedFeature(result.id);
    recordEdit(result.draft,floorPlanName(planRole));setError("");
   }catch(e){setError((e as Error).message);}
   return;
  }
  if(tool==="place-kit"){
   if(!kit)return;
   try {
    const result=placeConstructionKit(draft,kit.definition,{...kit.pin,instanceId:crypto.randomUUID()},layer,event.point);
    if (result.overlaps) {
     reviewProtectedConstruction(draft.document, result.draft.document);
     setError("");
     setBusy(true);
     setEditPreview({ draft: result.draft, document: draft.document, action: "Kit placement", help: `This placement overlaps ${result.overlaps} existing structure footprints. Review the arrangement on the canvas.` });
    } else recordEdit(result.draft,"Place construction kit");
   } catch(e) {setError((e as Error).message);}
   return;
  }
  if(constructionTools.includes(tool as ConstructionTool)){
   try{if(!index?.construction)throw Error("The geographic construction database update is required.");
    const illustration=terrainBrush.mapId===saved?.id?terrainBrush.illustration:undefined;
    const starterVersion=draft.document.artwork.find(pin=>pin.id==="starter")?.version;
    const ground=tool==="construct-terrain"&&illustration&&starterVersion?starterTerrainTile(illustration,starterVersion):undefined;
    const geographicPoints=tool==="move-vertex"&&chosenRegion?[structureDragStart.current??points[0],event.precise??event.point]:drawingRegion||tool==="select-feature"?[...points.slice(0,-1),event.precise??event.point]:points;
    const selectedTile=ground??{artwork,frame};
    const result=featurePointer(draft,tool as ConstructionTool,layer,geographicPoints,selectedTile,selectedFeature,12/(64*zoom),{routeWidth,snapRoutes,roundTerrain:geographicOverview,closedBoundary:drawingRegion,illustration,terrainProjection:event.projected,transition:autoTerrain?transitionForTile(selectedTile):undefined});setSelectedFeature(result.selected);recordEdit(result.draft,"Geographic outline");setError("");}catch(e){setError((e as Error).message);}return;
  }
  if(draft.document.wrapEastWest&&["brush","erase","reset","line"].includes(tool))for(let n=1;n<points.length;n++)points[n]={...points[n],x:points[n].x+Math.round((points[n-1].x-points[n].x)/draft.document.width)*draft.document.width};
  setBusy(true); setError("");
  let awaitingReview = false;
  const controller = new AbortController();
  operation.current = controller;
  if (tool === "fill") setPreparingFill(true);
  try {
   setProgress("Loading map area");
   const workingDraft=["structure","object","move-object","remove-object"].includes(tool)?draft:await hydrateArea(draft,{x0:Math.min(...points.map(p=>p.x))-size,y0:Math.min(...points.map(p=>p.y))-size,x1:Math.max(...points.map(p=>p.x))+size,y1:Math.max(...points.map(p=>p.y))+size},controller.signal);
   controller.signal.throwIfAborted();
   if(tool==="select"||tool==="select-rectangle"){
    setDraft(previous=>previous?.document===draft.document?workingDraft:previous);
    setSelection(selectCells(workingDraft.document,layer,tool==="select"?[event.point]:[points[0],event.point],tool==="select"?"single":"rectangle",addSelection?selection:undefined));return;
   }
   if(tool==="select-polygon"){if(polygon.length>=128)throw Error("Use at most 128 selection vertices");setPolygon([...polygon,event.point]);return;}
   if(tool==="paste"||tool==="move-selection"){const clip=tool==="move-selection"&&selection?copySelection(workingDraft,selection):clipboard;if(!clip)throw Error("Copy or select artwork first");const base=tool==="move-selection"&&selection?await clearSelection(workingDraft,selection):workingDraft;recordEdit(await pasteSelection(base,layer,clip,event.point),tool);setSelection(undefined);return;}
   if (tool === "structure" || tool === "object" || tool === "move-object" || tool === "remove-object") {
    const doc = structuredClone(workingDraft.document), point = event.point, currentLayer = doc.layers.find(l => l.id === layer); if (!currentLayer || currentLayer.locked) throw Error("Choose an unlocked layer"); if (point.x < 0 || point.y < 0 || point.x >= doc.width || point.y >= doc.height) return;
    const object = [...doc.objects].reverse().find(o => o.layer === layer && objectContainsPoint(o,{...points[0],x:points[0].x+(doc.wrapEastWest?Math.round((o.x-points[0].x)/doc.width)*doc.width:0)}));
    if(tool==="structure"){if(!index?.structures)throw Error("The reviewed settlement database update is required.");const placed=structurePrototype(event.precise??point,crypto.randomUUID());if(placed.structure?.interior)placed.structure.interior.id=crypto.randomUUID();structureOverlap(placed);doc.structuresVersion=1;doc.objects.push(placed);setSelectedObject(placed.id);surface.current?.preview?.(null);}
    else if (tool === "object") { const pin=doc.artwork.find(a=>a.id===artwork),meta=artwork==="starter"?starterFrame(pin!.version,frame):(bundledArtworkById(artwork)?.asset??artMetadata[`${artwork}:${pin?.version}`])?.frames.find(f=>f.index===frame);const id = crypto.randomUUID(); doc.objects.push({ id, layer, tile: { artwork, frame }, x: point.x, y: point.y, width: objectWidth, height: objectHeight, anchorX: meta?.anchor[0]??0.5, anchorY: meta?.anchor[1]??0.5, turn: 0, mirrorX: false, mirrorY: false, mechanics: {} }); setSelectedObject(id); }
    else if (object) { setSelectedObject(object.id); if (tool === "remove-object") doc.objects = doc.objects.filter(o => o.id !== object.id); else {if(saved?.document.objects.some(prior=>prior.id===object.id&&prior.structure?.mobile))throw Error("Use Relocate mobile structure in Properties to move the exterior and attached entrances together.");const start=object.structure?structureDragStart.current??points[0]:points[0],end=object.structure?event.precise??point:point;let dx=end.x-start.x;if(doc.wrapEastWest)dx-=Math.round(dx/doc.width)*doc.width;object.x+=dx;object.y+=end.y-start.y;if(object.structure&&structureSnap)Object.assign(object,snapStructure(object,structureStep));if(doc.wrapEastWest)object.x=((object.x%doc.width)+doc.width)%doc.width;if(object.structure)structureOverlap(object); } }
    recordEdit({ ...draft, document: mapDocument.parse(doc) },tool);
   } else {
    const connectedArtwork = new Map<string, readonly MapAutotile[]>();
    if (autoTerrain) for (const pin of workingDraft.document.artwork) {
     const rules = pin.id==="starter"&&pin.version===2 ? [starterRoads] :
      (bundledArtworkById(pin.id)?.asset??artMetadata[`${pin.id}:${pin.version}`])?.autotiles;
     if (rules?.length) connectedArtwork.set(pin.id, rules);
    }
    const signal = controller.signal;
    setProgress(tool === "fill" ? "Preparing fill preview" : "Preparing edit");
    const next = await paintMap(workingDraft, layer, tool as PaintTool, points, { artwork, frame }, size, undefined, {
     signal, onProgress:n=>setProgress(`Processing ${n.toLocaleString()} cells`),
     allowBackgroundFill: !!index?.largeMaps,
     connectedArtwork,
     readFillChunk: tool === "fill" && saved?.windowed ? async (hash, point) => {
      const loaded = await hydrateArea({ ...workingDraft, bodies: {} }, { x0: point.x, y0: point.y, x1: point.x, y1: point.y }, signal);
      if (!loaded.bodies[hash]) throw Error("A saved chunk needed for the fill is unavailable. The current draft is intact.");
      return loaded.bodies[hash];
     } : undefined,
    });
    signal.throwIfAborted();
    if (!mounted.current) return;
    if (tool === "fill") {
     const backgroundChanged = next.document.layers !== workingDraft.document.layers
      && canonicalMapJson(next.document.layers) !== canonicalMapJson(workingDraft.document.layers);
     if (!backgroundChanged && canonicalMapJson(next.document.chunks) === canonicalMapJson(workingDraft.document.chunks)) {
      const inside = event.point.x >= 0 && event.point.x < draft.document.width && event.point.y >= 0 && event.point.y < draft.document.height;
      setNotice(inside ? "The connected area already uses the selected artwork." : "Click inside the map to fill an area.");
      return;
     }
     reviewProtectedConstruction(workingDraft.document, next.document);
     awaitingReview = true;
     setEditPreview({ draft: next, document: workingDraft.document, action: "Fill", help: backgroundChanged ? "This fill sets the background across the active layer. Review it on the canvas, then apply or cancel." : "Review the replacement on the canvas. Applying the fill adds one undo step to your draft." });
    } else recordEdit(next,tool+" stroke");
   }
  } catch (e) { if (!controller.signal.aborted) setError((e as Error).message); } finally {
   operation.current = null;
   if (mounted.current) {
    setProgress("");
    if (tool === "fill") setPreparingFill(false);
    if (!awaitingReview) setBusy(false);
   }
  }
 }
 function transformObject(action:"rotate"|"mirrorX"|"mirrorY"|"remove"){if(!draft||!selectedObject)return;try{const doc=structuredClone(draft.document),object=doc.objects.find(o=>o.id===selectedObject);if(!object||doc.layers.find(l=>l.id===object.layer)?.locked)throw Error("Choose an object on an unlocked layer");if(action==="rotate")object.turn=(object.turn+1)%4;else if(action==="remove")doc.objects=doc.objects.filter(o=>o.id!==object.id);else object[action]=!object[action];if(object.structure&&action!=="remove")structureOverlap(object);change({...draft,document:mapDocument.parse(doc)},"Transform structure or object");}catch(e){setError((e as Error).message);}}

 function objectField(key:"x"|"y"|"width"|"height"|"anchorX"|"anchorY",value:number){if(!draft||!selectedObject)return;try{const doc=structuredClone(draft.document),obj=doc.objects.find(o=>o.id===selectedObject);if(!obj||doc.layers.find(l=>l.id===obj.layer)?.locked)throw Error("Choose an object on an unlocked layer");obj[key]=value;if(obj.structure)structureOverlap(obj);change({...draft,document:mapDocument.parse(doc)},"Object properties");}catch(e){setError((e as Error).message);}}
 function newMapDocument(){const document=emptyMap(crypto.randomUUID(),newFamily,newWidth,newHeight);if(hasGeographicTerrain(newFamily))document.geographicView={presentation:"illustrated"};if(index?.construction)document.constructionVersion=2;if(newFamily==="settlement"&&index?.structures){document.structuresVersion=1;document.settlementType=newSettlementType;}if(newFamily!=="tactical"&&newUnit!=="none")document.calibration={unit:newUnit,x:newPhysicalWidth/newWidth,y:newPhysicalHeight/newHeight};if(newFamily==="world"&&newWrap)document.wrapEastWest=true;if(newBackground!=="blank"&&index?.largeMaps)document.layers[0].background={artwork:"starter",frame:Number(newBackground)};if(newCelestial&&index?.bundled){const sky=bundledArtwork.find(pack=>pack.slug==="celestial")!,terrain=bundledArtwork.find(pack=>pack.slug==="terrain")!;document.artwork=[bundledArtworkPin(sky),bundledArtworkPin(terrain)];document.layers[0].background={artwork:terrain.asset.id,frame:15};}return mapDocument.parse(document);}
 function rememberTile(id:string,version:number,frame:number,name:string){
  setRecentTiles(previous=>[{artwork:id,version,frame,name},...previous.filter(value=>value.artwork!==id||value.version!==version||value.frame!==frame)].slice(0,8));
 }
 function browseArtwork(id: string | undefined, page = 0) {
  setBrowsingArtwork(id);setPaletteSearch("");setPaletteCategory("");setPalettePage(page);
 }
 function focusArtworkFrame(id:string,index:number,footprint?:readonly [number,number],keepCollection=false) {
  setArtwork(id);setFrame(index);
  if(!keepCollection)browseArtwork(undefined,Math.floor(index/32));
  if(footprint){setObjectWidth(footprint[0]);setObjectHeight(footprint[1]);}
 }
 function suggestObjectPlacement(isObject:boolean,label:string) {
  if(!busy&&isObject&&!draft?.sketch&&["brush","rectangle","outline","fill","line","construct-terrain"].includes(tool)){
   setTool("object");setNotice(`${label} selected. Click the map to place it over the terrain.`);
  }
 }
 function pickPinnedArtwork(id:string,index:number) {
  const pin=draft?.document.artwork.find(value=>value.id===id);
  if(!pin)return;
  const candidate=id==="starter"?starterFrame(pin.version,index):(bundledArtworkById(id)?.asset??artMetadata[`${id}:${pin.version}`])?.frames.find(value=>value.index===index);
  focusArtworkFrame(id,index,candidate?.footprint);
  rememberTile(id,pin.version,index,candidate?.name??`Frame ${index+1}`);
 }
 function selectArtworkAsset(asset:PackageAsset,frameIndex?:number,keepCollection=false){
  if(!draft||!canChooseArtwork(asset.id))return;
  try{
   const chosen=frameIndex===undefined?asset.frames[0]:asset.frames.find(frame=>frame.index===frameIndex);
   if(!chosen)throw Error("That artwork frame is unavailable.");
   const pinned=draft.document.artwork.find(p=>p.id===asset.id);
   if(pinned&&pinned.version!==asset.version)throw Error("This map pins an earlier artwork version. Keep it or create a separate map; versions never change silently.");
   const {framePixels,columns,rows}=asset.slicing;
   if(!pinned)recordEdit({...draft,document:mapDocument.parse({...draft.document,artwork:[...draft.document.artwork,{id:asset.id,version:asset.version,framePixels,columns,rows}]})},"Add artwork to map");
   setStructureStamp(undefined);
   setArtMetadata(old=>({...old,[`${asset.id}:${asset.version}`]:asset}));
   focusArtworkFrame(asset.id,frameIndex??0,chosen.footprint,keepCollection);
   if(frameIndex!==undefined){rememberTile(asset.id,asset.version,frameIndex,chosen.name);suggestObjectPlacement(asset.kind==="object-sheet",chosen.name);}
   setError("");
  }catch(failure){setError((failure as Error).message);}
 }
 async function addLibraryArtwork(asset:PackageAsset,direct=false){
  if(!saved||busy||!canChooseArtwork(asset.id)){
   if(direct)throw Error("Open this map for editing to add the saved artwork.");
   return;
  }
  const scope=generation.current;
  const check=new AbortController();
  operation.current=check;
  setBusy(true);
  setProgress("Checking artwork access…");
  try{
   const verified=await mapApi<PackageAsset>(`/api/worlds/${worldId}/pixel-artwork?id=${asset.id}&version=${asset.version}&mapId=${saved.id}&metadata=1&${suffix}`,"GET",undefined,check.signal);
   if(verified.id!==asset.id||verified.version!==asset.version)throw Error("Atlas could not verify the selected artwork version.");
   if(generation.current===scope){
    selectArtworkAsset(verified,direct?verified.frames[0]?.index:undefined);
    if(direct&&verified.kind==="tile-sheet")setTool("brush");
   }
  }catch(error){
   if(!check.signal.aborted&&generation.current===scope)throw error;
  }finally{
   if(operation.current===check){operation.current=null;setProgress("");setBusy(false);}
  }
 }
 function selectBuiltInFrame(index:number,pack?:BundledArtworkPack,keepCollection=false){
  if(pack){selectArtworkAsset(pack.asset,index,keepCollection);return;}
  if(!draft||!canChooseArtwork("starter"))return;
  try{
   const pinned=draft.document.artwork.find(pin=>pin.id==="starter");
   const version=pinned?.version??2;
   if(!pinned)recordEdit({...draft,document:mapDocument.parse({...draft.document,artwork:[...draft.document.artwork,{id:"starter",version,framePixels:64,columns:8,rows:8}]})},"Add starter artwork");
   const chosen=starterFrame(version,index);
   setStructureStamp(undefined);focusArtworkFrame("starter",index,chosen.footprint,keepCollection);
   rememberTile("starter",version,index,chosen.name);suggestObjectPlacement(starterFrameIsObject(version,index),chosen.name);
   setError("");
  }catch(failure){setError((failure as Error).message);}
 }
 async function exportConstruction(kind:"kit"|"template", selected?: { ids: string[]; name: string }){
  if(!draft||busy||retainedRequest||!editable)return;if(draft.sketch){setError("Finish or cancel the geographic outline before exporting a construction.");return;}
  setBusy(true);setError("");operation.current=new AbortController();
  try{let loaded=draft;if(kind==="template"){const keys=Object.keys(draft.document.chunks);if(keys.length>128)throw Error("A template supports 128 painted chunks. Make a smaller independent map copy first.");for(const[index,key]of keys.entries()){operation.current.signal.throwIfAborted();setProgress(`Loading template area ${index+1} of ${keys.length}`);const[,x,y]=key.split(":");loaded=await hydrateArea(loaded,{x0:Number(x)*32,y0:Number(y)*32,x1:Math.min(draft.document.width-1,Number(x)*32+31),y1:Math.min(draft.document.height-1,Number(y)*32+31)},operation.current.signal);}}

   if (selected) {
    const ids = new Set(selected.ids);
    const objects = loaded.document.objects.filter(object => ids.has(object.id));
    if (objects.length !== ids.size) throw Error("Refresh the arrangement before exporting its exact objects.");
    const artwork = new Set(objects.map(object => object.tile.artwork));
    const layers = new Set(objects.map(object => object.layer));
    const document = { ...loaded.document, objects, artwork: loaded.document.artwork.filter(pin => artwork.has(pin.id)), layers: loaded.document.layers.filter(layer => layers.has(layer.id)) };
    delete document.geography;
    loaded = { ...loaded, document };
   }
   const value=constructionTransfer.parse({format:"serrian-construction-transfer",version:1,kind,name:selected?.name??name,...portableConstruction(loaded.document,loaded.bodies,kind)}),text=JSON.stringify(value);if(new TextEncoder().encode(text).length>2*1024*1024)throw Error("The construction exceeds the 2 MiB portable definition allowance.");
   const url=URL.createObjectURL(new Blob([text],{type:"application/json"})),link=document.createElement("a");link.href=url;link.download=`atlas-${kind}.json`;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);setNotice("Construction exported. Add it in the artwork manager, enter its provenance and terms, then explicitly import/publish. World associations and private details are excluded.");
  }catch(e){setError((e as Error).message);}finally{operation.current=null;setProgress("");setBusy(false);}
 }
 function exportViewArea() {
  if (!saved || !surface.current) return;
  const {camera} = surface.current.stats();
  const canvas = surface.current.canvas();
  if (!canvas.clientWidth || !canvas.clientHeight) return;
  const halfX = canvas.clientWidth / (128 * camera.zoom), halfY = canvas.clientHeight / (128 * camera.zoom);
  return pixelExportViewBounds(saved.document, {
   x0: camera.x - halfX, y0: camera.y - halfY, x1: camera.x + halfX, y1: camera.y + halfY,
  });
 }
 function exportSelectionArea() {
  if (!saved || !draft || !selection?.cells.length || draft.document.width !== saved.document.width || draft.document.height !== saved.document.height) return;
  let x = saved.document.width, y = saved.document.height, right = 0, bottom = 0;
  for (const n of selection.cells) {
   const column = n % saved.document.width, row = Math.floor(n / saved.document.width);
   x = Math.min(x,column); y = Math.min(y,row); right = Math.max(right,column); bottom = Math.max(bottom,row);
  }
  return { x, y, width: right - x + 1, height: bottom - y + 1 };
 }
 const openMapSelector=<label className={styles.openMap}>Open map<select aria-label="Open map" className="st-control" value={saved?.locationId ?? saved?.id ?? ""} disabled={busy || !index?.ready} onChange={e => { if (e.target.value) void open(e.target.value); }}><option value="">Select a map</option>{saved && !index?.records.some(r => r.id === (saved.locationId ?? saved.id)) && <option value={saved.locationId ?? saved.id}>{saved.name}</option>}{index?.records.map(record => <option key={record.id} value={record.id}>{record.name} · {record.width}×{record.height}</option>)}</select></label>;
 const creationBounds=index?.largeMaps?MAP_FAMILY_BOUNDS[newFamily]:{width:1024,height:1024};
 const blockedMapFamilies = MAP_FAMILIES.filter(family => (family === "continental" && !index?.largeMaps) || (isCelestialFamily(family) && !index?.celestial));
 const availableMapFamilies = MAP_FAMILIES.filter(family => !blockedMapFamilies.includes(family));
 const mapHasTerrain = hasGeographicTerrain(draft?.document.family);
 const detailFeature = saved?.document.geography?.find(feature => feature.id === selectedFeature && feature.visible && !feature.floorPlan);
 const areaSelection = detailFeature ? undefined : exportSelectionArea();
 const detailAnchor: MapAnchor | undefined = detailFeature ? { kind: "feature", id: detailFeature.id }
  : areaSelection ? { kind: "area", ...areaSelection } : undefined;
 const selectedArt = draft?.document.artwork.find(a => a.id === artwork), object = draft?.document.objects.find(o => o.id === selectedObject);
 const activeLayer = draft?.document.layers.find(entry => entry.id === layer);
 const collectionId=browsingArtwork??artwork;
 const collectionPack=bundledArtworkById(collectionId);
 const collectionPin=draft?.document.artwork.find(pin=>pin.id===collectionId);
 const collectionArt=useMemo(()=>collectionPin??(collectionPack?bundledArtworkPin(collectionPack):
   collectionId==="starter"&&index?.bundled?{id:"starter",version:2,framePixels:64 as const,columns:8,rows:8}:undefined),
   [collectionPin,collectionPack,collectionId,index?.bundled]);
 const collectionAsset=collectionPack?.asset??(collectionArt&&artMetadata[`${collectionArt.id}:${collectionArt.version}`]);
 const allFrames=useMemo(()=>collectionArt?(collectionAsset?.frames??Array.from({length:collectionArt.columns*collectionArt.rows},(_,n)=>collectionId==="starter"
  ?starterFrame(collectionArt.version,n):{index:n,name:`Tile ${n+1}`,category:"Artwork",subcategory:"",tags:[],footprint:[1,1] as const})): [],
  [collectionArt,collectionAsset,collectionId]);
 const paletteFrames=allFrames.filter(f=>(!paletteCategory||f.category===paletteCategory)&&`${f.name} ${f.category} ${f.subcategory} ${f.tags.join(" ")}`.toLowerCase().includes(paletteSearch.toLowerCase()));
 const drawingArtwork=selectedArt&&(artwork==="starter"?starterFrame(selectedArt.version,frame).name:
   (bundledArtworkById(artwork)?.asset??artMetadata[`${artwork}:${selectedArt.version}`])?.frames.find(entry=>entry.index===frame)?.name??`Tile ${frame+1}`);
 const builtInCollections=(index?.bundled||draft?.document.artwork.some(pin=>pin.id==="starter")?[{id:"starter",name:"Village and wilderness"}]:[])
  .concat(bundledArtwork.filter(pack=>index?.bundledArtwork?.includes(`${pack.asset.id}:${pack.asset.version}`)||draft?.document.artwork.some(pin=>pin.id===pack.asset.id))
   .map(pack=>({id:pack.asset.id,name:pack.name})));
 const importedCollections=(draft?.document.artwork??[]).filter(pin=>pin.id!=="starter"&&!bundledArtworkById(pin.id));
 const categoryNames:Record<string,string>={Ground:"Ground and water",Objects:"Trees, furniture and objects",Structures:"Buildings and entrances",Paths:"Roads and paths"};
 const pointFillTool = index?.construction && <button type="button" className={button} title={mapToolGuidance["construct-terrain"]} aria-pressed={tool === "construct-terrain"}
   disabled={!canChooseDrawingTool} onClick={() => chooseDrawingTool("construct-terrain")}>Fill by points</button>;
 const linkedMapsOnCanvas = mapHasTerrain && !!connections?.children.length;
 const regionTools = (!celestial&&index?.construction || linkedMapsOnCanvas) && <div className={styles.toolGroup} role="group" aria-label="Regions and linked maps">
   {!celestial&&index?.construction&&<>
     <button type="button" className={button} title={mapToolGuidance["draw-region"]} aria-pressed={drawingRegion} disabled={!canChooseDrawingTool||!!draft?.sketch&&!draft.sketch.closed}
       onClick={()=>{setCloseNewBoundary(true);chooseDrawingTool("construct-boundary");}}>Draw region</button>
     <button type="button" className={button} title={mapToolGuidance["select-region"]} aria-pressed={tool==="select-region"} disabled={!canChooseDrawingTool||!!draft?.sketch}
       onClick={()=>chooseDrawingTool("select-region")}>Select region</button>
   </>}
   {linkedMapsOnCanvas&&<button type="button" className={button} title={mapToolGuidance["open-map"]} aria-pressed={tool==="open-map"} disabled={busy}
     onClick={()=>chooseDrawingTool("open-map")}>Open connected map</button>}
 </div>;
 const tileTools=tools.filter(value=>(value!=="reset"||draft?.document.constructionVersion===2)
   &&(value!=="structure"||index?.structures)&&(value!=="place-kit"||kit)&&(value!=="open-map"||!linkedMapsOnCanvas));
 const drawingButton = (value: typeof tools[number]) => <button key={value} className={button} title={mapToolGuidance[value]} aria-pressed={tool===value}
   disabled={value==="open-map"?busy:!canChooseDrawingTool} onClick={()=>chooseDrawingTool(value)}>
   {value==="place-kit"?"Place kit":value==="open-map"?"Open connected map":value==="structure"?"Place structure":value==="reset"?"Reset to base terrain":value.replaceAll("-"," ")}
 </button>;
 const featureTools = index?.construction && <div className={styles.toolGroup} role="group" aria-label="Draw paths and features">
   {constructionTools.filter(value => value !== "construct-terrain").map(value => <button key={value} className={button} title={mapToolGuidance[value]} aria-pressed={tool===value&&(value!=="construct-boundary"||!drawingRegion)} disabled={!canChooseDrawingTool||value==="construct-boundary"&&!!geographicSketch?.closed} onClick={()=>{if(value==="construct-boundary")setCloseNewBoundary(false);chooseDrawingTool(value);}}>{value === "move-vertex" ? "Move corner" : value.replace("construct-","Draw ").replaceAll("-"," ")}</button>)}
 </div>;
 return <section ref={workspaceRef} className={`${styles.workspace} space-y-4`} data-expanded={workspaceExpanded || undefined} role={workspaceExpanded?"dialog":undefined} aria-modal={workspaceExpanded?true:undefined} aria-label="Atlas V2 mapmaker" onKeyDownCapture={event=>{const target=event.target instanceof Element?event.target.closest('[role="region"]'):null;if(!target?.getAttribute("aria-label")?.startsWith("Map canvas:"))return;if(event.key==="Escape"){setSelection(undefined);setPolygon([]);setSelectedObject(undefined);return;}if(!(event.ctrlKey||event.metaKey))return;const key=event.key.toLowerCase();if(!["z","y","s","c","x","v","a"].includes(key))return;event.preventDefault();event.stopPropagation();if(key==="s")void save().catch(e=>setError(e.message));else if(key==="v")setTool("paste");else void advanced(key==="z"?event.shiftKey?"redo":"undo":key==="y"?"redo":key==="c"?"copy":key==="x"?"cut":"all");}}>
  <CardPanel className={`${styles.introduction} ${styles.library}`}>
    <div className={styles.sectionHeading}>
      <div><h2>Atlas · {worldName}</h2><p className={styles.secondaryText}>{contextLabel}</p></div>
      <PixelMapHelp topic="finding and making maps">
        <p>Open a saved map by name, or choose Create a map to start. Give it a name, choose the kind of place you’re drawing, and use the suggested settings to get started.</p>
        <p>After it opens, pick artwork in <strong>Artwork and layers</strong>, draw on the map, and choose <strong>Save map</strong>. Open it here again any time.</p>
      </PixelMapHelp>
    </div>
    <div className={styles.libraryActions}>
      {!workspaceExpanded && openMapSelector}
      <label>Find map<input aria-label="Find map" className="st-control" type="search" placeholder="Search saved maps" value={mapSearch} onChange={event => { setMapSearch(event.target.value); setOffset(0); }}/></label>
      <label className={styles.checkbox}><input type="checkbox" checked={archived} onChange={event => { setArchived(event.target.checked); setOffset(0); }}/> Archived maps</label>
      {offset > 0 && <button className="st-button" onClick={() => setOffset(value => Math.max(0, value - 50))}>Previous maps</button>}
      {index?.hasMore && <button className="st-button" onClick={() => setOffset(value => value + 50)}>Next maps</button>}
    </div>
    {!canEdit && <p className={styles.secondaryText}>You can view saved maps.</p>}
    {index && !index.ready && <p className={styles.availability} role="status">Ask the server owner to update Atlas before opening or creating maps here.</p>}
    {index?.ready && mayCreate && !index.records.length && !mapSearch && <p className={styles.secondaryText}>Create your first map or import an editable map file.</p>}
    {mayCreate && index?.ready && <div className={styles.mapActions}>
      <details className={styles.createMap}><summary>Create a map</summary>
        <form className={styles.createForm} onSubmit={event => {
          event.preventDefault();
          if (dirty && !window.confirm("Create another map and leave these unsaved changes?")) return;
          try { void send({ action: "create", requestId: crypto.randomUUID(), mapId: crypto.randomUUID(), name: newName, description: "", geographyId: null, protected: true, document: newMapDocument(), bodies: {} }, true); }
          catch (error) { setError((error as Error).message); }
        }}>
          <div className={styles.createFields}>
            <label>New map name<input className="st-control" placeholder="For example, Lantern Harbor" required maxLength={160} value={newName} onChange={event => setNewName(event.target.value)}/></label>
            <div>
              <div className={styles.fieldHeading}>
                <label htmlFor={`${mapFamilyAvailabilityId}-type`}>Map type</label>
                <PixelMapHelp topic="map types">
                  <p>Pick the kind of place you’re making. <strong>Planet or world</strong> suits continents and oceans, <strong>Settlement</strong> suits a village or city, and <strong>Interior</strong> suits rooms and floors.</p>
                  <p>Choose <strong>Underground</strong> for a dungeon or tunnels, <strong>Ship, station or vehicle</strong> for ships, stations, and vehicles, and <strong>Tactical map</strong> when each square should represent exactly 3 feet.</p>
                </PixelMapHelp>
              </div>
              <select id={`${mapFamilyAvailabilityId}-type`} aria-describedby={blockedMapFamilies.length ? mapFamilyAvailabilityId : undefined} className="st-control" value={newFamily} onChange={event => selectNewMapType(event.target.value as MapDocument["family"])}>
                {availableMapFamilies.map(family => <option key={family} value={family}>{MAP_FAMILY_LABELS[family]}</option>)}
              </select>
            </div>
          </div>
          {blockedMapFamilies.length > 0 && <p id={mapFamilyAvailabilityId} className={styles.availability}>Ask the server owner to update Atlas to add {blockedMapFamilies.map(family => MAP_FAMILY_LABELS[family]).join(", ")}.</p>}
          {newFamily === "settlement" && index.structures && <label>Settlement type<input aria-label="Settlement type" className="st-control" list="atlas-settlement-types" maxLength={80} value={newSettlementType} onChange={event => setNewSettlementType(event.target.value)}/><datalist id="atlas-settlement-types">{["village", "town", "city", "modern urban area", "military installation", "science-fiction colony", "custom"].map(type => <option key={type}>{type}</option>)}</datalist></label>}
          <div className={styles.fieldHeading}><strong>Size and starting surface</strong><PixelMapHelp topic="size and scale">
            <p>Width and height count the squares you can draw on. Start small if you’re unsure. You can resize a saved map later from <strong>Properties panel</strong>.</p>
            <p>Set a real-world width and height if distance matters. Leave the scale unset for a sketch. A tactical map already uses 3-foot squares.</p>
          </PixelMapHelp></div>
          <div className={styles.sizeFields}>
            <label>Width in cells<input className="st-control" type="number" min={1} max={creationBounds.width} value={newWidth} onChange={event => setNewWidth(Number(event.target.value))}/></label>
            <label>Height in cells<input className="st-control" type="number" min={1} max={creationBounds.height} value={newHeight} onChange={event => setNewHeight(Number(event.target.value))}/></label>
            {index.largeMaps && <label>Starting terrain<select aria-label="Starting terrain" className="st-control" value={newBackground} onChange={event => setNewBackground(event.target.value)}>
              <option value="blank">Blank</option><option value="5">Deep ocean</option><option value="4">Water</option><option value="0">Grassland</option><option value="2">Sand</option><option value="11">Snow</option>
            </select></label>}
          </div>
          <div className={styles.creationExtras}>
            {newFamily === "tactical" ? <p>Each square represents 3 feet by 3 feet.</p> : <label>Physical units<select aria-label="Physical units" className="st-control" value={newUnit} onChange={event => setNewUnit(event.target.value as typeof newUnit)}>
              <option value="none">{newCelestial ? "Illustrative" : "No physical scale"}</option>
              {newCelestial ? <><option value="au">Astronomical units</option><option value="ly">Light-years</option></> : <><option value="m">Metres</option><option value="ft">Feet</option></>}
            </select></label>}
            {newFamily !== "tactical" && newUnit !== "none" && <>
              <label>Physical width<input className="st-control" type="number" required min={.001} max={1000000000*newWidth} step="any" value={newPhysicalWidth} onChange={event => setNewPhysicalWidth(Number(event.target.value))}/></label>
              <label>Physical height<input className="st-control" type="number" required min={.001} max={1000000000*newHeight} step="any" value={newPhysicalHeight} onChange={event => setNewPhysicalHeight(Number(event.target.value))}/></label>
            </>}
            {newFamily === "world" && index.largeMaps && <label className={styles.checkbox}><input type="checkbox" checked={newWrap} onChange={event => setNewWrap(event.target.checked)}/> Wrap east/west</label>}
          </div>
          <div className={styles.createButtons}>
            <button className="st-button is-primary" disabled={!canEdit || busy || retainedRequest}>Create map</button>
            <button type="button" className="st-button" onClick={() => { selectNewMapType("settlement"); setNewWidth(128); setNewHeight(128); }}>Start a settlement</button>
            <button type="button" className="st-button" onClick={() => { setNewWidth(creationBounds.width); setNewHeight(creationBounds.height); }}>Use largest size</button>
          </div>
        </form>
      </details>
      <PixelMapPackageImport worldId={worldId} actorId={actorId} suffix={suffix} disabled={busy||dirty||retainedRequest} onOpen={async id=>{await refreshIndex();return open(id,false,undefined,false,true);}}/>
    </div>}
  </CardPanel>
 {!saved&&recovery.worldPanel}
 {!saved&&pendingCommand?.action==="create"&&<CardPanel><h3>Retained map creation: {pendingCommand.name}</h3>{workspaceExpanded&&<button className={button} onClick={()=>{void exitWorkspace();}}>Exit Full Screen</button>}<p>The exact original request remains on this device. Retry checks its existing database outcome without creating another revision.</p><button className="st-button" disabled={!canEdit||busy} onClick={()=>{void send(originalRequest.current!,true);}}>Retry original creation</button><button className={button} disabled={busy} onClick={recovery.exportDraft}>Export creation draft</button></CardPanel>}
 {saved && draft && reader && <><CardPanel className={styles.saveHeader}>{workspaceExpanded&&<div className={styles.fullScreenMapPicker}>{openMapSelector}</div>}<div className="flex flex-wrap items-center gap-2"><h3 className="mr-auto text-xl">{name}{saved.archived ? " · archived" : ""}</h3><strong>{busy ? "Working…" : retainedRequest ? "Original save retained · retry required" : dirty ? "Unsaved changes" : `Saved · revision ${saved.revision}`}</strong><button className="st-button is-primary" disabled={!editable || busy || !dirty || retainedRequest} onClick={() => { void save().catch(e => setError(e.message)); }}>Save map</button>
    <div className={styles.mapVisibility}>
      <label>Map visibility<select aria-label="Map visibility" className="st-control" value={protectedMap ? "private" : "world"} disabled={!editable || busy || retainedRequest} onChange={event => {
        setProtectedMap(event.target.value === "private"); setDirty(true);
      }}>
        <option value="private">Private</option>
        <option value="world">Visible to World readers</option>
      </select></label>
      <PixelMapHelp topic="who can see this map">
        <p><strong>Private</strong> limits the map to people with access to protected World content.</p>
        <p><strong>Visible to World readers</strong> lets people who already have access to this World see the player-safe view. Choose <strong>Save map</strong> to apply the change.</p>
        {index?.appearances&&<p>Use <strong>Map appearances</strong> to choose which version opens in this timeline. System Canon applies to the whole World.</p>}
      </PixelMapHelp>
    </div>
    <PixelMapHelp topic="saving and recovering a map"><p><strong>Save map</strong> shares your changes with people who can open this map. Atlas can keep an unfinished draft in this browser. To pick it up on another device, save before leaving.</p><p>If a save is interrupted, choose <strong>Retry original save</strong> when it appears. Atlas checks whether it already went through before saving again.</p></PixelMapHelp>{retainedRequest && <><button className="st-button" disabled={!canEdit || busy} onClick={() => void send(originalRequest.current!, true)}>Retry original save</button><button className={button} disabled={busy} onClick={()=>{if(window.confirm("Release this original request after exporting it? Its database outcome may be uncertain. Your draft keeps its old revision; no automatic rebase occurs.")){originalRequest.current=null;setPendingCommand(null);setRetainedRequest(false);setDirty(true);}}}>Release original request</button></>}<button className={button} disabled={!editable||busy||retainedRequest||!dirty||!!draft.sketch} onClick={()=>{const title=window.prompt("Save this draft as a separate map",`${name} recovered copy`);if(title)void send({action:"create",requestId:crypto.randomUUID(),mapId:crypto.randomUUID(),name:title,description,geographyId,protected:protectedMap,from:{mapId:saved.id,revision:saved.revision},document:draft.document.level?{...draft.document,level:undefined,parent:undefined}:draft.document,bodies:Object.fromEntries(Object.entries(draft.bodies).filter(([hash])=>!new Set(Object.values(saved.document.chunks)).has(hash)))},true);}}>Save draft as new map</button><button className={button} disabled={busy} onClick={() => { if (!dirty || window.confirm("Reload the saved map and discard unsaved changes?")) { originalRequest.current = null; setDirty(false); void open(saved.id,true,undefined,false,true); } }}>Reload saved map</button></div>{(!!connections?.ancestors.length || origins.length > 0) && <nav aria-label="Map breadcrumbs" className="flex flex-wrap gap-2">{connections?.ancestors.map(a=><button key={a.id} className={button} disabled={busy} onClick={()=>{const prior=[...origins].reverse().find(o=>o.id===a.id);void open(a.id,false,prior?.camera??{x:(a.bounds.x0+a.bounds.x1)/2,y:(a.bounds.y0+a.bounds.y1)/2,zoom:.25});}}>{a.name}</button>)}<span aria-current="page">{name}</span>{origins.length>0&&<button className={button} disabled={busy} onClick={()=>{void returnOrigin();}}>Return to {origins.at(-1)!.name}</button>}</nav>}{index?.appearances&&<PixelMapAppearanceTools key={`${saved.locationId??saved.id}:${timeline.id}`} worldId={worldId} actorId={actorId} timelineId={timeline.id} locationId={saved.locationId??saved.id} mapId={saved.id} revision={saved.revision} disabled={busy||dirty||retainedRequest} canEdit={editable&&!timeline.archived} ordinary={ordinary||!permission?.protectedContent} suffix={suffix} historyOptions={historyOptions} read={mapApi} onOpen={id=>open(id,false,surface.current?.stats().camera,true,true)}/>}{(permission?.role==="owner"||permission?.role==="editor")&&<PixelMapExportTools key={`export-${saved.id}:${saved.revision}`} worldId={worldId} actorId={actorId} mapId={saved.id} revision={saved.revision} document={saved.document} mapProtected={saved.protected} canReferee={!!permission?.protectedContent&&!!permission.canCreateWorld&&!ordinary} dirty={dirty||retainedRequest} suffix={suffix} viewArea={exportViewArea} selectionArea={exportSelectionArea}/>} {permission?.protectedContent&&(permission.role==="owner"||permission.role==="editor")&&!ordinary&&<PixelMapPackageExport key={`package-${saved.id}:${saved.revision}`} worldId={worldId} actorId={actorId} mapId={saved.id} revision={saved.revision} suffix={suffix}/>}<p>{draft.document.width}×{draft.document.height} cells · {draft.document.calibration ? `${draft.document.calibration.x}×${draft.document.calibration.y} ${draft.document.calibration.unit} per cell` : "Uncalibrated · no physical distances"} · {draft.document.artworkPixels}px artwork</p></CardPanel>
 {remoteRevision!==null&&remoteRevision!==saved.revision&&<p role="alert">This draft keeps base revision {saved.revision}; the database is at {remoteRevision}. Export or compare it before choosing a recovery action. It will not overwrite newer work.</p>}

 <div className={styles.workbench}><CardPanel className={styles.toolbar} aria-label="Canvas editing toolbar"> <div className={styles.toolbox}><div className={styles.workspaceActions}><button className={button} data-workspace-exit={workspaceExpanded?true:undefined} aria-pressed={workspaceExpanded} onClick={()=>{if(workspaceExpanded)void exitWorkspace();else{if(window.innerWidth<=900){setPaletteOpen(false);setPropertiesOpen(false);}void enterWorkspace();}}}>{workspaceExpanded?"Exit Full Screen":"Full Screen"}</button><button className={button} aria-expanded={paletteOpen} aria-controls={`atlas-palette-${saved.id}`} onClick={()=>setPaletteOpen(value=>!value)}>Artwork and layers</button><button className={button} aria-expanded={propertiesOpen} aria-controls={`atlas-properties-${saved.id}`} onClick={()=>setPropertiesOpen(value=>!value)}>Properties panel</button><button type="button" className={button} aria-expanded={toolsExpanded} aria-controls={`atlas-map-tools-${saved.id}`} onClick={()=>{toolShelf.current?.scrollTo(0,0);setToolsExpanded(!toolsExpanded);}}>Browse tools</button>
    <PixelMapHelp topic="drawing and map tools">
      <p>Pick artwork, then use <strong>Brush</strong> to draw, <strong>Erase</strong> to remove paint, or <strong>Object</strong> to place a tree, building, or furnishing. <strong>Fill</strong> replaces a connected area of matching tiles. Review the preview, then apply it. On a large layer with uniform terrain, Fill changes the layer background.</p>
      <p>Use <strong>Fill by points</strong> to draw a coastline, forest, or other area. Pick the artwork first. Click at least three points around the edge, drag a point to move it, then choose <strong>Fill outlined area</strong>. Check <strong>Add points only</strong> to turn off dragging while you add points. Use <strong>Move corner</strong> to adjust a finished area.</p>
      {mapHasTerrain&&<p>Use <strong>Draw region</strong> to mark a state, county, or territory point by point. To adjust a saved border, use <strong>Select region</strong>, then choose <strong>Move corner</strong> under Browse tools. Use <strong>Create a detailed map</strong> in Properties to make a detailed map for that region. To link a map you already have, open that map and choose its larger map in Properties. Choose <strong>Open connected map</strong> and click inside the border to visit it.</p>}
      <p><strong>Browse tools</strong> shows the full list. Use <strong>Fit map</strong> to see the whole map. When available, <strong>Fit floor plan</strong> brings the rooms and walls into view. Roll to zoom, or hold Space and drag to move around.</p>
      <p><strong>Full Screen</strong> gives you more space. Use <strong>Artwork and layers</strong> and <strong>Properties panel</strong> to show or hide each side.</p>
    </PixelMapHelp>
  </div><div ref={toolShelf} id={`atlas-map-tools-${saved.id}`} className={toolsExpanded?`${styles.toolstrip} ${styles.toolsExpanded}`:styles.toolstrip} role="toolbar" aria-label="Map tools">
    {geographicOverview && pointFillTool}
    {geographicOverview&&regionTools}
    <div className={styles.toolGroup} role="group" aria-label="Common drawing tools">
      {tileTools.slice(0,4).map(drawingButton)}
      {!geographicOverview&&pointFillTool}
    </div>
    {!geographicOverview&&regionTools}
    <div className={styles.toolGroup} role="group" aria-label="Shape, object and selection tools">
      {tileTools.slice(4).map(drawingButton)}
    </div>
    {featureTools}
  </div> </div>
<div className={styles.viewControls}><div className={styles.commands} role="toolbar" aria-label="Map view and history"><strong className={styles.saveStatus} role="status" aria-live="polite">{busy?"Working…":retainedRequest?"Original save retained · retry required":dirty?"Unsaved changes":`Saved · revision ${saved.revision}`}</strong><button className={button} disabled={!editable||busy||retainedRequest||!undoHistory.past.length} onClick={()=>{void advanced("undo");}}>Undo ({undoHistory.past.length})</button><button className={button} disabled={!editable||busy||retainedRequest||!undoHistory.future.length} onClick={()=>{void advanced("redo");}}>Redo ({undoHistory.future.length})</button><button className="st-button is-primary" disabled={!editable||busy||retainedRequest||!dirty} onClick={()=>{void save().catch(e=>setError(e.message));}}>Save changes</button><button className={button} onClick={()=>surface.current?.zoom(.8)}>Zoom out</button><button className={button} onClick={()=>surface.current?.zoom(1.25)}>Zoom in</button><button className={button} title="Show the entire map." onClick={()=>surface.current?.fit()}>Fit map</button>{reader.floorPlanBounds&&<button className={button} title="Zoom to the drawn floor plan." onClick={()=>surface.current?.fit(reader.floorPlanBounds)}>Fit floor plan</button>}<button className={button} title="Move the view to the center at the current zoom." onClick={()=>surface.current?.center()}>Center map</button><label title="Show the lines between map squares."><input type="checkbox" checked={grid} onChange={e=>{setGridSetting({mapId:saved.id,enabled:e.target.checked});surface.current?.grid(e.target.checked);}}/> Grid</label><PixelMapSelectionTools disabled={!editable||busy||retainedRequest} count={selection?.cells.length??0} polygon={polygon.length} clipboard={!!clipboard} additive={addSelection} onAdditive={setAddSelection} onAction={action=>{void advanced(action);}}/><label title="Set how many squares the brush covers at once.">Brush size<input aria-label="Brush size" className="st-control" type="number" min={1} max={256} value={size} onChange={e=>setSize(Number(e.target.value))}/></label></div>
 {mapHasTerrain && <div className={styles.mapPresentation} role="group" aria-label="Geographic presentation">
   <label>Map style<select aria-label="Map style" className="st-control" value={draft.document.geographicView?.presentation ?? "cartographic"} disabled={!editable || busy || retainedRequest} onChange={event=>change({ ...draft, document: { ...draft.document, geographicView: { ...draft.document.geographicView, presentation: event.target.value as GeographicPresentation } } }, "Change geographic map style")}>
     <option value="illustrated">Illustrated terrain</option><option value="cartographic">Simple terrain</option><option value="political">Political map</option>
   </select></label>
   <label><input type="checkbox" checked={!draft.document.geographicView?.hideBoundaries} disabled={!editable || busy || retainedRequest} onChange={event=>change({ ...draft, document: { ...draft.document, geographicView: { presentation: draft.document.geographicView?.presentation ?? "cartographic", hideBoundaries: !event.target.checked } } }, "Show or hide boundaries")}/> Show boundaries</label>
   <PixelMapHelp topic="geographic presentation"><p>Illustrated terrain shows recognizable trees, ridges, waves and other terrain as you zoom. Simple terrain makes regions easier to scan. Political map emphasizes the boundaries you have drawn.</p><p>Show boundaries controls outlines separately. Use Layers for other artwork and labels. Save changes to keep your presentation with this map.</p><p><a href="/atlas-v2/packages/illustrated-geographic-terrain-v1.zip" download>Download illustrated terrain artwork</a> to import the original terrain as a collection in the Artwork Library.</p></PixelMapHelp>
 </div>}</div>
 {(terrainSketch || tool === "construct-terrain" && !draft.sketch) && <section className={styles.editReview} aria-label="Outline fill controls">
  <p aria-live="polite">{terrainSketch
   ? `${terrainSketch.points.length} ${terrainSketch.points.length === 1 ? "point" : "points"} placed. ${terrainSketch.layer !== layer ? `This outline is on ${terrainLayer?.name ?? "its original layer"}.` : tool === "construct-terrain" ? addOutlinePointsOnly ? "Click to add points. Turn off Add points only to move them." : "Click to add a point. Drag a point to move it." : "Select Fill by points to add or move points."}`
   : "Pick terrain artwork, then click at least three points around the area you want to fill."}</p>
  <div>
     {mapHasTerrain && !draft.sketch?.floorPlan && <TerrainIllustrationPicker label="Terrain to draw" value={terrainSketch ? terrainSketch.illustration : terrainBrush.mapId === saved.id ? terrainBrush.illustration : undefined} disabled={!editable || busy || retainedRequest} onChange={illustration => {
       setTerrainBrush({ mapId: saved.id, illustration });
       const version=draft.document.artwork.find(pin=>pin.id==="starter")?.version;
       const tile=illustration&&version?starterTerrainTile(illustration,version):undefined;
       if (terrainSketch) change({ ...draft, sketch: { ...terrainSketch, illustration, tile:tile??terrainSketch.tile } }, "Change unfinished terrain artwork");
     }}/>}
    {tool === "construct-terrain" && <label className="self-center"><input type="checkbox" checked={addOutlinePointsOnly} onChange={event=>setAddOutlinePointsOnly(event.target.checked)}/> Add points only</label>}
    <button type="button" className="st-button is-primary" disabled={!editable || busy || retainedRequest || !terrainSketch || terrainSketch.points.length < 3 || !terrainLayer?.visible || terrainLayer.locked} onClick={()=>finishGeographicOutline("Fill outlined area")}>Fill outlined area</button>
    <button type="button" className={button} disabled={!editable || busy || retainedRequest || !terrainSketch || terrainSketch.points.length < 2} onClick={() => {if(terrainSketch)change({...draft, sketch: {...terrainSketch, points: terrainSketch.points.slice(0, -1)}},"Remove outline point");}}>Remove last point</button>
    <button type="button" className={button} disabled={!editable || busy || retainedRequest || !terrainSketch} onClick={() => {const next={...draft};delete next.sketch;change(next,"Cancel terrain outline");}}>Cancel outline</button>
  </div>
</section>}
{(geographicSketch || geographicTool && !draft.sketch) && <section className={styles.editReview} aria-label="Geographic outline controls">
  <p aria-live="polite">{geographicSketch
   ? <><span>{geographicSketch.points.length} {geographicSketch.points.length === 1 ? "point" : "points"} placed.</span> {geographicSketch.layer !== layer ? `This outline is on ${geographicLayer?.name ?? "its original layer"}.` : geographicSketch.closed?"Drag points to adjust the border. Finish the region, then name it in Properties.":"Finish the outline, then name it in Properties."}</>
   : drawingRegion?"Click at least three points around the region. Atlas will join the last point to the first.":geographicPath ? "Click at least two points along the route or boundary." : "Click the map where the label or marker belongs."}</p>
  <div>
    <button type="button" className="st-button is-primary" disabled={!editable || busy || retainedRequest || !geographicSketch || geographicSketch.points.length < (geographicSketch.closed ? 3 : geographicPath ? 2 : 1) || !geographicLayer?.visible || geographicLayer.locked} onClick={()=>finishGeographicOutline("Finish geographic outline")}>{geographicSketch?.closed||drawingRegion?"Finish region":"Finish outline"}</button>
    <button type="button" className={button} disabled={!editable || busy || retainedRequest || !geographicSketch || geographicSketch.points.length < 2} onClick={()=>{if(geographicSketch)change({...draft,sketch:{...geographicSketch,points:geographicSketch.points.slice(0,-1)}},"Remove outline corner");}}>Remove last corner</button>
    <button type="button" className={button} disabled={!editable || busy || retainedRequest || !geographicSketch} onClick={()=>{const next={...draft};delete next.sketch;change(next,"Cancel geographic outline");}}>Cancel outline</button>
  </div>
</section>}
{editPreview&&<section ref={editReview} tabIndex={-1} className={styles.editReview} aria-label="Review map edit">
 <p>{editPreview.help}{editPreview.action === "Fill" && " Switching tools cancels this preview."}</p>
 <div><button type="button" className="st-button" disabled={!editable||retainedRequest} onClick={()=>finishEditPreview(true)}>Apply {editPreview.action.toLowerCase()}</button>
 <button type="button" className={button} onClick={()=>finishEditPreview(false)}>Cancel edit preview</button></div>
</section>}
{tool==="select-region"&&<p className={styles.editReview} role="status">{chosenRegion?`${chosenRegion.name||"Unnamed region"} selected. Open Properties to edit it or create a linked map.`:"Click inside a drawn region to select it."}</p>}
{progress&&<div className={styles.editReview}><p role="status">{progress}</p><button type="button" className={button} onClick={()=>operation.current?.abort()}>Cancel edit</button></div>}
{editable && activeLayer && (!activeLayer.visible || activeLayer.locked) && <p className={styles.editReview} role="status">
  {activeLayer.visible ? "Unlock" : activeLayer.locked ? "Show and unlock" : "Show"} {activeLayer.name} in Artwork and layers before drawing.
</p>}
{error && <p className={styles.editReview} role="alert">{error}</p>}
</CardPanel><div className={styles.grid}><CardPanel id={`atlas-palette-${saved.id}`} hidden={!paletteOpen} className={styles.palette}><div className={styles.layerControls}><PixelMapLayers key={saved.id} layers={draft.document.layers} activeId={layer} disabled={!editable||busy||retainedRequest} onSelect={id=>{setLayer(id);setSelectedObject(undefined);setSelection(undefined);}} onChange={layerAction}/></div><div className={styles.paletteContent} role="region" aria-label="Artwork palette" tabIndex={0}><div className={styles.panelHeading}><h4>Artwork</h4><PixelMapHelp topic="finding artwork">
    <p>Choose an <strong>Artwork collection</strong> and browse its named pieces. Use <strong>Tile category</strong> to narrow the collection, such as Buildings and entrances. Pick a picture, then use the active drawing tool.</p>
    <p>Search all built-in artwork to find a piece across collections. Open <strong>Artwork library</strong> for your own images, shared collections, and reusable designs.</p>
    <p><strong>Automatically join matching tiles</strong> joins compatible roads, fences, rails, and pipes. Turn it off to place the exact piece you picked.</p>
  </PixelMapHelp></div>
 <div>
  {index?.bundled&&<PixelBundledArtwork key={`bundled-${saved.id}`} family={draft.document.family} starterVersion={draft.document.artwork.find(pin=>pin.id==="starter")?.version===1?1:2} installed={index.bundledArtwork??[]} activeArtwork={artwork} activeFrame={frame} canSelect={canChooseArtwork} onSelect={pack=>selectArtworkAsset(pack.asset)} onFrame={selectBuiltInFrame}/>}
  <label>Artwork collection<select aria-label="Map artwork collection" className="st-control" value={collectionId} onChange={event=>browseArtwork(event.target.value)}>
   <optgroup label="Built-in collections">{builtInCollections.map(choice=><option key={choice.id} value={choice.id}>{choice.name}</option>)}</optgroup>
   {importedCollections.length>0&&<optgroup label="Artwork added to this map">{importedCollections.map((pin,n)=>
    <option key={pin.id} value={pin.id}>{artMetadata[`${pin.id}:${pin.version}`]?.name??`Imported sheet ${n+1}`} · v{pin.version}</option>)}</optgroup>}
  </select></label>
  {drawingArtwork&&<p className="my-1 text-sm">Selected {drawingArtwork} · Tool <span className="capitalize">{tool==="construct-terrain"?"Fill by points":tool.replace("construct-","Draw ").replaceAll("-"," ")}</span></p>}
  <label>Tile category<select aria-label="Tile category" className="st-control" value={paletteCategory} onChange={event=>{setPaletteCategory(event.target.value);setPalettePage(0);}}>
   <option value="">All categories</option>{[...new Set(allFrames.map(item=>item.category))].map(category=><option key={category} value={category}>
    {collectionId==="starter"?categoryNames[category]??category:category}
   </option>)}
  </select></label>
  <label>Find tiles<input aria-label="Find tiles" className="st-control" value={paletteSearch} onChange={event=>{setPaletteSearch(event.target.value);setPalettePage(0);}}/></label>
  <label className="my-2 block"><input type="checkbox" checked={autoTerrain} onChange={event=>setAutoTerrain(event.target.checked)}/> Automatically join matching tiles</label>
  {collectionPack?.slug==="fences"&&<p className="my-1 text-sm">Use Brush or Line. Put fencing on a layer above ground to keep the ground visible.</p>}
  <div className="mt-2 grid grid-cols-2 gap-1" aria-label="Collection tiles">
   {collectionArt&&paletteFrames.slice(palettePage*32,(palettePage+1)*32).map(item=>{
    const n=item.index;
    const url=collectionId==="starter"?`/atlas-v2/starter/v${collectionArt.version}/tiles-${collectionArt.framePixels}.png`
     :collectionPack?bundledArtworkImage(collectionPack,collectionArt.framePixels)
     :`/api/worlds/${worldId}/pixel-artwork?id=${collectionId}&version=${collectionArt.version}&mapId=${saved.id}&${suffix}`;
    return <button type="button" key={n} title={item.name} aria-label={item.name} aria-pressed={artwork===collectionId&&frame===n}
      disabled={!canChooseArtwork(collectionId)} className={`st-button ${styles.paletteTile}`}
      onClick={()=>{
       if(collectionId==="starter"||collectionPack){selectBuiltInFrame(n,collectionPack,true);return;}
       setStructureStamp(undefined);focusArtworkFrame(collectionId,n,item.footprint,true);
       rememberTile(collectionId,collectionArt.version,n,item.name);suggestObjectPlacement(collectionAsset?.kind==="object-sheet",item.name);
      }}>
      <span aria-hidden="true" className="mx-auto block size-10 shrink-0 rounded-sm bg-black/40" style={{imageRendering:"pixelated",
       backgroundImage:`url(${url})`, backgroundSize:`${collectionArt.columns*40}px ${collectionArt.rows*40}px`,
       backgroundPosition:`${-(n%collectionArt.columns)*40}px ${-Math.floor(n/collectionArt.columns)*40}px`}}/>
      <span className="block break-words text-xs">{item.name}</span>
    </button>;
   })}
  </div>
  {!paletteFrames.length&&<p className="text-sm">No pieces match this collection and filter.</p>}
  {paletteFrames.length>32&&<div>
   <button className={button} disabled={!palettePage} onClick={()=>setPalettePage(n=>n-1)}>Previous tiles</button>
   <button className={button} disabled={(palettePage+1)*32>=paletteFrames.length} onClick={()=>setPalettePage(n=>n+1)}>Next tiles</button>
  </div>}
  {recentTiles.some(tile=>draft.document.artwork.some(pin=>pin.id===tile.artwork&&pin.version===tile.version))&&<details><summary>Recent artwork</summary>{recentTiles.filter(tile=>draft.document.artwork.some(pin=>pin.id===tile.artwork&&pin.version===tile.version)).map(tile=><button key={`${tile.artwork}:${tile.version}:${tile.frame}`} className={button} type="button" disabled={!editable||busy||retainedRequest} onClick={()=>pickPinnedArtwork(tile.artwork,tile.frame)}>{tile.name}</button>)}</details>}
  <div className="my-2"><button className={button} disabled={!index?.largeMaps||!editable||busy||retainedRequest||draft.document.layers.find(l=>l.id===layer)?.locked} onClick={()=>{if(!window.confirm("Use the selected tile as repeated background terrain on this layer? Existing painted chunks keep their contents."))return;const document=structuredClone(draft.document);document.layers.find(l=>l.id===layer)!.background={artwork,frame};change({...draft,document:mapDocument.parse(document)},"Set repeated terrain");}}>Set background terrain</button><button className={button} disabled={!index?.largeMaps||!editable||busy||retainedRequest||draft.document.layers.find(l=>l.id===layer)?.locked} onClick={()=>{const document=structuredClone(draft.document);document.layers.find(l=>l.id===layer)!.background=null;change({...draft,document:mapDocument.parse(document)},"Clear repeated terrain");}}>Clear background terrain</button></div>
  <PixelArtworkLibrary actorId={actorId} family={draft.document.family} disabled={!editable||busy||retainedRequest} onAdd={addLibraryArtwork} onConstruction={(definition,pin)=>{if(!index?.connections){setError("The reviewed construction-library database update is required.");return;}if(definition.kind==="kit"){setKit({definition,pin});setTool("place-kit");setNotice(`Click the kit's top-left location on the active layer: ${definition.name}. Its artwork versions and this map's calibration stay exact.`);}else{const title=window.prompt("Name the new map",definition.name);if(!title)return;if((dirty||retainedRequest)&&!window.confirm("Retain the current unfinished map on this device and create an independent template map?"))return;try{const next=instantiateTemplate(definition,pin);void send({action:"create",requestId:crypto.randomUUID(),mapId:crypto.randomUUID(),name:title,description:definition.description,geographyId:null,protected:true,document:next.document,bodies:next.bodies},true);}catch(e){setError((e as Error).message);}}}}/>
 </div><details className="mt-4" open><summary>Navigator</summary>{minimap&&<button className="block w-full" aria-label="Map minimap" onClick={event=>{const box=event.currentTarget.getBoundingClientRect();surface.current?.center({x:Math.min(draft.document.width-1,Math.max(0,Math.floor((event.clientX-box.left)/box.width*draft.document.width))),y:Math.min(draft.document.height-1,Math.max(0,Math.floor((event.clientY-box.top)/box.height*draft.document.height)))});}}><Image unoptimized width={256} height={Math.max(1,Math.round(256*draft.document.height/draft.document.width))} src={minimap} alt="Map overview. Click to navigate." className="w-full" style={{imageRendering:"pixelated"}}/></button>}<label>Column<input className="st-control" type="range" min={0} max={draft.document.width - 1} value={navigator.x} onChange={e => { const point = { ...navigator, x: Number(e.target.value) }; setNavigator(point); surface.current?.center(point); }}/></label><label>Row<input className="st-control" type="range" min={0} max={draft.document.height - 1} value={navigator.y} onChange={e => { const point = { ...navigator, y: Number(e.target.value) }; setNavigator(point); surface.current?.center(point); }}/></label></details></div></CardPanel>
 <div className={styles.canvas}>{kit&&tool==="place-kit"&&<div className="mb-2 flex flex-wrap items-center gap-2">
 <span>Place {kit.definition.name} ({kit.definition.document.width} by {kit.definition.document.height} cells)</span>
 <button type="button" className={button} disabled={busy||!editable} onClick={()=>{try{setKit({...kit,definition:rotateConstructionKit(kit.definition)});}catch(failure){setError((failure as Error).message);}}}>Rotate kit clockwise</button>
 <button type="button" className={button} onClick={()=>{setKit(undefined);setTool("brush");}}>Exit kit placement</button>
 </div>}<div className={styles.frame}><MapCanvas key={saved.id} reader={reader} label={`Map canvas: ${saved.name}`} onReady={value => { surface.current = value; value?.grid(grid);value?.highlight(selection?.cells??null);if(value&&pendingCamera.current){const camera=pendingCamera.current;pendingCamera.current=null;value.zoom(camera.zoom/value.stats().camera.zoom);value.center(camera);} }} onPointer={event => { void pointer(event); }} onCamera={camera=>setZoom(camera.zoom)} onError={e => setError(e.message)}/>{placementNotice&&<p className={styles.placementStatus} role="status">{placementNotice}</p>}</div>{editable && <p className="mt-2 text-sm" role="status">{mapToolGuidance[drawingRegion ? "draw-region" : tool]}</p>}<p className="mt-1 text-sm">Column {coordinates.x}, row {coordinates.y} · {(zoom*100).toLocaleString(undefined,{maximumFractionDigits:zoom<.01?3:1})}% · <PixelMapScale document={draft.document} zoom={zoom}/> · Middle-drag or Space-drag to pan; two fingers pan/zoom. Focus canvas for arrow/WASD navigation. {hiddenLabels>0&&<span>{hiddenLabels} labels decluttered. Zoom closer or adjust visibility.</span>} {areaLoading&&<span role="status">Loading this map area.</span>}</p></div>
 <CardPanel id={`atlas-properties-${saved.id}`} hidden={!propertiesOpen} className={styles.properties}><div className={styles.panelHeading}><h4>Properties</h4><PixelMapHelp topic="map properties">
    <p>Change the map’s name or scale, link it to another map, or adjust the item you selected. Atlas shows different settings for different kinds of maps and objects.</p>
    <p>Use Map size and resize to change the drawing area. Use Saved history and checkpoints to look back at earlier saves.</p>
  </PixelMapHelp></div>
    <fieldset className={styles.mapIdentity} disabled={!editable || busy || retainedRequest}><label>Name<input className="st-control" maxLength={160} value={name} onChange={e => { setName(e.target.value); setDirty(true); }}/></label><label>Description<textarea className="st-control" maxLength={12000} value={description} onChange={e => { setDescription(e.target.value); setDirty(true); }}/></label></fieldset>
<details className="mt-4"><summary>Map size and resize</summary> <PixelMapAdvanced key={saved.id} draft={draft} disabled={!editable||busy||retainedRequest} onResize={resize}/>
</details>
 {mayCreate && index?.connections && !saved.locationId && (mapHasTerrain || ["settlement", "local"].includes(saved.document.family)) && <PixelDetailedMap
   key={`${saved.id}:${detailFeature?.id ?? JSON.stringify(areaSelection)}`} parent={saved} document={saved.document} anchor={detailAnchor} feature={detailFeature}
   worldId={worldId} suffix={suffix} api={mapApi} availableFamilies={availableMapFamilies} dirty={dirty} disabled={!editable || busy || retainedRequest}
   onCreate={(name, geographyId, document)=>{void send({ action: "create", requestId: crypto.randomUUID(), mapId: crypto.randomUUID(), name, description: "", geographyId, protected: true, document, bodies: {} }, true);}}/>}
{index?.levels&&!saved.locationId&&supportsMapLevels(draft.document.family)&&<PixelMapLevelTools key={`level-tools-${saved.id}`} mapId={saved.id} document={draft.document} levels={connections?.levels??[]} disabled={!editable||busy||retainedRequest} dirty={dirty} referenceShown={levelOverlay?.id===saved.id} onChange={level=>change({...draft,document:mapDocument.parse({...draft.document,level})},"Edit structure level")} onCreate={createLevel} onOpen={id=>{void open(id);}} onReference={id=>{void showPreviousLevel(id);}}/>}{index?.entrances&&<PixelMapTransitionTools key={`entrances-${saved.id}`} map={{id:saved.locationId??saved.id,name:saved.name,width:saved.document.width,height:saved.document.height}} url={`${api}?${suffix}`} request={mapApi} editable={editable&&!saved.locationId&&!busy&&!retainedRequest} canHide={!!permission?.canCreateWorld} currentPoint={coordinates} onOpen={point=>{const center={x:point.x+.5,y:point.y+.5};if(point.mapId===(saved.locationId??saved.id))surface.current?.center(center);else void open(point.mapId,false,{...center,zoom:.35});}}/>}
{index?.floorPlans&&supportsFloorPlans(draft.document.family)&&<PixelFloorPlanTools tool={tool} onTool={setTool} canHide={!!permission?.canCreateWorld} disabled={!editable||busy||retainedRequest} sketch={draft.sketch}
 onFinish={()=>{try{const result=finishFeature(draft);change(result.draft,"Finish floor-plan path");setSelectedFeature(result.id);setTool("select-feature");setError("");}catch(error){setError((error as Error).message);}}}
 onRemoveCorner={()=>{if(draft.sketch)change({...draft,sketch:{...draft.sketch,points:draft.sketch.points.slice(0,-1)}},"Remove floor-plan corner");}}
 onCancel={()=>{const next={...draft};delete next.sketch;change(next,"Cancel floor plan outline");}}/>}<PixelGeographicConstruction canReadFloorNotes={!!permission?.canCreateWorld&&!!permission.protectedContent&&!ordinary} draft={draft} onChange={change} disabled={!editable||busy||retainedRequest} ready={!!index?.construction} routeWidth={routeWidth} onRouteWidth={setRouteWidth} snapRoutes={snapRoutes} onSnapRoutes={setSnapRoutes} selected={selectedFeature} onSelect={setSelectedFeature} tile={{artwork,frame}} autoJoin={autoTerrain} transition={transitionForTile({artwork,frame})} onCenter={point=>surface.current?.center(point)} worldId={worldId} suffix={suffix} api={mapApi}/><details open><summary>Location and scale</summary><p>Link the map to a place in this World. Set the real distance across a map square if distance matters.</p><fieldset disabled={!editable || busy || retainedRequest}>{!saved.locationId&&<PixelWorldLocationPicker key={saved.id} worldId={worldId} suffix={suffix} api={mapApi} label="World location" value={geographyId} disabled={!editable||busy||retainedRequest} onChange={id=>{setGeographyId(id);setDirty(true);}}/>}<label>Physical calibration<select aria-label="Physical calibration" className="st-control" value={draft.document.calibration?.unit ?? "none"} disabled={draft.document.family === "tactical"} onChange={e => change({ ...draft, document: { ...draft.document, calibration: e.target.value === "none" ? null : { unit: e.target.value as CalibrationUnit, x: 3, y: 3 } } })}><option value="none">{celestial?"Illustrative":"Uncalibrated"}</option>{celestial?<><option value="au">Astronomical units</option><option value="ly">Light-years</option></>:<><option value="ft">Feet</option><option value="m">Metres</option></>}</select></label>{draft.document.calibration && ["x", "y"].map(axis => <label key={axis}>{axis.toUpperCase()} per cell<input className="st-control" type="number" min={0.001} max={1000000000} step="any" disabled={draft.document.family === "tactical"} value={draft.document.calibration![axis as "x" | "y"]} onChange={e => change({ ...draft, document: { ...draft.document, calibration: { ...draft.document.calibration!, [axis]: Number(e.target.value) } } })}/></label>)}</fieldset></details>
 <details open className="mt-4"><summary>Objects and connected maps</summary>{index?.connections&&<><details><summary>Save reusable construction</summary><p>Save a reusable kit to place the same group of objects on another map. Save a template to start from a copy of the layout, including its ground and objects. Private details and links to this World stay here.</p><button className={button} disabled={!editable||busy||retainedRequest} onClick={()=>{void exportConstruction("kit");}}>Export kit arrangement</button><button className={button} disabled={!editable||busy||retainedRequest} onClick={()=>{void exportConstruction("template");}}>Export map template</button><a className={button} href="/artwork" target="_blank" rel="noopener">Manage constructions</a></details>{!saved.locationId&&<PixelMapParentTools key={saved.id} api={`${api}?${suffix}`} mapId={saved.id} document={draft.document} disabled={!editable||busy||retainedRequest} request={url=>mapApi(url)} onChange={parent=>{const document={...draft.document};if(parent)document.parent=parent;else delete document.parent;change({...draft,document:mapDocument.parse(document)},"Relink parent map");}}/>}<details open><summary>Connected maps</summary><p>Choose Open connected map in the toolbar and click a footprint, or open one here.</p>{connections?.children.map(c=><button key={c.id} className={button} disabled={busy} onClick={()=>{void open(c.id);}}>Open {c.name}</button>)}<button className={button} disabled={!connectionOffset||busy} onClick={()=>setConnectionOffset(n=>Math.max(0,n-50))}>Earlier connections</button><button className={button} disabled={!connections?.hasMore||busy} onClick={()=>setConnectionOffset(n=>n+50)}>More connections</button></details></>}
{index?.levels&&object?.structure&&<section className="mt-3" aria-label="Selected structure interior"><h4>{object.structure.name} interior</h4>{connections?.children.filter(child=>child.anchor.kind==="object"&&child.anchor.id===object.id).map(child=><button type="button" key={child.id} className={button} disabled={busy} onClick={()=>{void open(child.id);}}>Open interior {child.name}</button>)}{!saved.locationId&&connections&&!connections.children.some(child=>child.anchor.kind==="object"&&child.anchor.id===object.id)&&<button type="button" className={button} disabled={!editable||busy||dirty||retainedRequest} onClick={()=>createStructureInterior(object)}>Create interior map</button>}{dirty&&<p className="text-sm">Save the map with the structure before creating an interior.</p>}</section>}
{index?.celestial&&object?.structure?.mobile&&<PixelStructureRelocation key={`relocate-${saved.id}-${object.id}`} objectId={object.id} mapId={saved.id} revision={saved.revision} url={`${api}?${suffix}`} request={mapApi} disabled={!editable||busy||retainedRequest||dirty} onMove={command=>{void send(command,true);}}/>}
<PixelStructureTools document={draft.document} object={object} disabled={!editable||busy||retainedRequest} ready={!!index?.structures} canLinkSettlements={!!permission?.scopes.includes("settlements")} worldId={worldId} suffix={suffix} api={mapApi} onObject={value=>{const document=mapDocument.parse({...draft.document,objects:draft.document.objects.map(o=>o.id===value.id?value:o)});change({...draft,document},"Edit structure");}} onDuplicate={()=>{if(!object)return;const stamp=duplicateStructure(object);setStructureStamp(stamp);setStructureName(stamp.structure?.name??"");setStructureClass(stamp.structure?.classification??"Building");setObjectWidth(stamp.width);setObjectHeight(stamp.height);setArtwork(stamp.tile.artwork);setFrame(stamp.tile.frame);setTool("structure");}} snap={structureSnap} onSnap={setStructureSnap} step={structureStep} onStep={setStructureStep} newName={structureName} onName={setStructureName} newClass={structureClass} onClass={setStructureClass}/><fieldset disabled={!editable || busy || retainedRequest}><label>Object width<input className="st-control" type="number" min={1} max={128} value={objectWidth} onChange={e => setObjectWidth(Number(e.target.value))}/></label><label>Object height<input className="st-control" type="number" min={1} max={128} value={objectHeight} onChange={e => setObjectHeight(Number(e.target.value))}/></label><label>Selected object<select aria-label="Selected object" className="st-control" value={selectedObject ?? ""} onChange={e => { setSelectedObject(e.target.value || undefined); }}><option value="">No object</option>{draft.document.objects.map((o, n) => <option key={o.id} value={o.id}>{o.structure?.name??`Object ${n+1}`} · {o.x},{o.y}</option>)}</select></label>{object && <><button type="button" className={button} onClick={()=>pickPinnedArtwork(object.tile.artwork,object.tile.frame)}>Pick artwork from this object</button>{(["x","y","width","height","anchorX","anchorY"]as const).map(key=><label key={key}>Selected object {key}<input className="st-control" type="number" disabled={(key==="x"||key==="y")&&saved.document.objects.some(prior=>prior.id===object.id&&prior.structure?.mobile)} step={key.startsWith("anchor")?0.05:object.structure&&(key==="x"||key==="y")?"any":1} value={object[key]} onChange={e=>objectField(key,Number(e.target.value))}/></label>)}<p>{object.width}×{object.height} cells · anchor {object.anchorX},{object.anchorY}</p>{supportsFloorPlans(draft.document.family)&&!draft.document.layers.find(entry=>entry.id===object.layer)?.locked&&<PixelMapMechanicsFields key={object.id} label="Object properties" value={object.mechanics} onChange={mechanics=>{const document=mapDocument.parse({...draft.document,objects:draft.document.objects.map(entry=>entry.id===object.id?{...entry,mechanics}:entry)});change({...draft,document},"Edit object properties");}}/>}{["rotate", "mirrorX", "mirrorY", "remove"].map(action => <button className={button} key={action} onClick={() => transformObject(action as "rotate")}>{action}</button>)}</>}</fieldset></details>

 {!ordinary&&permission?.protectedContent&&<PixelMapProtectedAreas key={`protected-areas-${saved.id}`} document={draft.document} selection={selection} disabled={!editable||busy||retainedRequest} show={protectionOutlines} onShow={setProtectionOutlines} onChange={protectedAreas=>change({...draft,document:mapDocument.parse({...draft.document,protectedAreas})},"Change editing protection")}/>}
 <PixelMapObjectGroup key={`object-group-${saved.id}`} document={draft.document} disabled={!editable||busy||retainedRequest} onPreview={objects=>setGroupPreview(objects.length?{document:draft.document,objects}:undefined)} onMove={document=>change({...draft,document},"Move selected objects")} onExport={(ids,title)=>void exportConstruction("kit",{ids,name:title})}/>
 {recovery.panel}{recovery.worldPanel}{!ordinary&&permission?.protectedContent&&<PixelMapHistory key={saved.id} worldId={worldId} mapId={saved.id} revision={saved.revision} actorId={actorId} suffix={suffix} disabled={!editable||busy||dirty||retainedRequest} onCommand={command=>send(command,true)}/>}<details className="mt-4"><summary>Map management</summary><button className={button} disabled={!canEdit || busy || dirty} onClick={() => { const title = window.prompt("Duplicate map name", `${saved.name} copy`); if (title) void send({ action: "duplicate", requestId: crypto.randomUUID(), mapId: saved.id, revision: saved.revision, name: title }, true); }}>Duplicate map</button><button className={button} disabled={!canEdit || busy || dirty} onClick={() => { if (window.confirm(`${saved.archived ? "Restore" : "Archive"} this map? Saved history and relationships are retained.`)) void send({ action: saved.archived ? "restore" : "archive", requestId: crypto.randomUUID(), mapId: saved.id, revision: saved.revision }, true); }}>{saved.archived ? "Restore map" : "Archive map"}</button></details></CardPanel></div>
 </div>
  <details className={`${styles.introduction} ${styles.technicalNotes}`}><summary>Map limits and keyboard shortcuts</summary>
    <p>World maps support up to 32,768 by 16,384 squares. Continents support up to 16,384 per side. Regions and settlements support up to 8,192 per side. Use a repeated background for broad flat terrain.</p>
    <p>Press Control or Command with S to save, Z to undo, or Shift+Z to redo while the canvas has focus. Hold Space and drag to move the view.</p>
  </details></>}
 {error && (!saved || !draft || !reader) && <p role="alert">{error}</p>}{notice && <p role="status">{notice}</p>}<span className="sr-only">Map editor account {actorId}</span></section>;
}
