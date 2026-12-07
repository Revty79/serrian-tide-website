import {z} from "zod";
import type {PackageAsset} from "@/features/map-rendering/artwork-package";

export const artworkCategories = {
  character: {label:"Character artwork", choices: {body:"Body foundations",coloration:"Skin tones and coloration",hair:"Hairstyles","facial-hair":"Facial hair",clothing:"Clothing",armor:"Armor",accessory:"Accessories",anatomy:"Anatomical features",form:"Alternate forms"}},
  figures: {label:"Creatures and NPCs", choices: {creature:"Creature sprites",npc:"NPC sprites and presets",portrait:"Portraits",illustration:"Creature and race illustrations"}},
  items: {label:"Items and equipment", choices: {inventory:"Inventory images",equipment:"Equipped artwork",weapon:"Weapons",shield:"Shields",worn:"Worn equipment",carried:"Carried equipment"}},
  atlas: {label:"Atlas and environments", choices: {terrain:"Terrain",relief:"Mountains and hills",vegetation:"Plants and forests",water:"Water",paths:"Roads and paths",connecting:"Connecting tiles",interiors:"Walls and floors",buildings:"Buildings and structures",furniture:"Furniture",objects:"Environmental objects",vehicles:"Vehicles",tiles:"Tilesheets",kits:"Construction kits"}},
} as const;

export const labels: Record<string,string> = Object.fromEntries(Object.entries(artworkCategories).flatMap(([key, group])=>[[key,group.label],...Object.entries(group.choices)]));
export const officialArtworkFilters = z.object({
  search:z.string().trim().max(120).default(""),category:z.string().max(30).refine(value=>!value||Object.hasOwn(labels,value)).default(""),
  collection:z.union([z.uuid(),z.literal("")]).default(""), compatibility:z.string().trim().max(100).default(""),
  status:z.enum(["all","published","draft","archived","built-in","unassigned","review"]).default("all"),
  sort:z.enum(["name","added","modified"]).default("name"),page:z.coerce.number().int().min(0).max(5000).default(0),
});
export const artworkIdentity = z.object({collectionId:z.uuid(),id:z.uuid(),kind:z.enum(["asset","kit"])}).strict();
export const artworkReview = z.object({action:z.enum(["archive","restore","archive-collection","restore-collection"]),items:z.array(artworkIdentity).min(1).max(24)}).strict();
export type ArtworkIdentity = z.infer<typeof artworkIdentity>;
export type ArtworkReviewRequest = z.infer<typeof artworkReview>;
export type ArtworkGalleryRow = ArtworkIdentity & {
  name:string; collection:string; version:number; collectionVersion:number; description:string;
  status:"published"|"draft"|"archived"|"built-in"; collectionArchived:boolean; labels:string[]; compatibility:string[];
  image:string|null; animated:boolean; rightsNeedReview:boolean; added:string|null; modified:string|null;
};
export type ArtworkUsage = {label:string; active:number; historical:number; protected:number};
export type ArtworkInspector = {item:ArtworkGalleryRow; asset:PackageAsset|null; owner:string;
  usage:ArtworkUsage[]; versions:{collectionVersion:number;version:number;published:boolean;date:string}[];
  bodies:{name:string;image:string;slicing:PackageAsset["slicing"];sprite:NonNullable<PackageAsset["sprite"]>}[];
  kit:{width:number;height:number;creator:string;source:string;terms:string;preview:string|null}|null;
};
export type ArtworkReviewResult = {
  witness:string; items:{item:ArtworkGalleryRow;usage:ArtworkUsage[]}[]; action:ArtworkReviewRequest["action"];
};
export const artworkGalleryPageSize=36;
export const artworkItemKey=(item:ArtworkIdentity)=>`${item.collectionId}:${item.kind}:${item.id}`;
export const artworkPreviewUrl=(item:ArtworkGalleryRow,small=false)=>"/api/artwork/official/preview?"+new URLSearchParams({
  collectionId:item.collectionId,id:item.id,kind:item.kind,collectionVersion:String(item.collectionVersion),version:String(item.version),small:small?"1":"0",
});
