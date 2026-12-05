import type { MapDocument } from "./map-document";
import { floorPlanPortalTile, floorPlanWallArtwork, floorPlanWallTile, stockWallMaterial, wallDirections } from "./floor-plan-walls";
import { featureBounds, type GeographicBounds, type MapTerrainIndex } from "./map-geography";
import { MAP_RENDER_LIMITS, type MapTile } from "./model";
import { railUsesConnectedTiles, stockRailSurface } from "./geographic-presentation";

/** Resolves authored floor layers into the same visual structure for the canvas and exports.
 * Paint masks and the permission-filtered document have already been applied by the reader. */
export function createFloorPlanRendering(doc:MapDocument,terrain:MapTerrainIndex,blocked:(layer:string,x:number,y:number)=>boolean){
  const starterVersion=doc.artwork.find(art=>art.id==="starter")?.version;
  const visibleLayers=new Set(doc.layers.filter(layer=>layer.visible).map(layer=>layer.id));
  const floorFeatures=(doc.geography??[]).filter(f=>f.floorPlan&&f.visible&&visibleLayers.has(f.layer));
  const drawnLayers=new Set(doc.layers.filter(layer=>layer.visible&&layer.opacity>0).map(layer=>layer.id));
  let floorPlanBounds:GeographicBounds|undefined;
  for(const feature of floorFeatures){
    if(!drawnLayers.has(feature.layer))continue;
    const box=featureBounds(feature);
    if(!floorPlanBounds){floorPlanBounds=box;continue;}
    floorPlanBounds.x0=Math.min(floorPlanBounds.x0,box.x0);
    floorPlanBounds.y0=Math.min(floorPlanBounds.y0,box.y0);
    floorPlanBounds.x1=Math.max(floorPlanBounds.x1,box.x1);
    floorPlanBounds.y1=Math.max(floorPlanBounds.y1,box.y1);
  }
  const walls=floorFeatures.flatMap(f=>f.kind==="route"&&f.floorPlan?.role==="wall"&&stockWallMaterial(f.tile,starterVersion)?[f]:[]);
  const artworkVersions=new Map(doc.artwork.map(art=>[art.id,art.version]));
  const routes=(doc.geography??[]).flatMap(f=>f.kind==="route"&&f.visible&&f.transition&&visibleLayers.has(f.layer)?[f]:[]);
  const railRoutes=new Set(routes.filter(f=>stockRailSurface(f.tile,artworkVersions.get(f.tile.artwork))));
  const networks=new Set(routes.filter(f=>railRoutes.has(f)?railUsesConnectedTiles(f):f.width===1&&floorFeatures.length>0));
  const wallLayers=new Set(walls.map(f=>f.layer));
  const derivedBytes=floorPlanWallArtwork.columns*floorPlanWallArtwork.rows*floorPlanWallArtwork.framePixels**2*4;
  const joinWalls=walls.length>0&&doc.artwork.reduce((sum,art)=>sum+art.columns*art.rows*art.framePixels**2*4,derivedBytes+MAP_RENDER_LIMITS.overviewEdge**2*4)<=MAP_RENDER_LIMITS.textureBytes;
  function planFeature(layer:string,x:number,y:number){
    if(x<0||y<0||x>=doc.width||y>=doc.height||blocked(layer,x,y))return;
    return terrain.featureAtCell(layer,x,y);
  }
  function wallMaterial(layer:string,x:number,y:number){
    const f=planFeature(layer,x,y);
    return f?.kind==="route"&&f.floorPlan?.role==="wall"?stockWallMaterial(f.tile,starterVersion):undefined;
  }
  function portalTile(layer:string,x:number,y:number):MapTile|undefined{
    if(!wallLayers.has(layer))return;
    const f=planFeature(layer,x,y);
    if(f?.kind!=="terrain"||(f.floorPlan?.role!=="door"&&f.floorPlan?.role!=="window"))return;
    const north=wallMaterial(layer,x,y-1),east=wallMaterial(layer,x+1,y),south=wallMaterial(layer,x,y+1),west=wallMaterial(layer,x-1,y);
    const vertical=!!(north&&south&&!(east&&west));
    const material=vertical?north:east&&west?east:undefined;
    if(material&&joinWalls&&starterVersion===2&&f.tile.artwork==="starter"&&f.tile.turn===undefined){
      const insert=floorPlanPortalTile(material,f.tile.frame,vertical);
      if(insert)return insert;
    }
    if(vertical&&f.tile.turn===undefined)return {...f.tile,turn:1};
    return f.tile as MapTile;
  }
  function joinedWallAt(layer:string,x:number,y:number){
    if(!joinWalls||!wallLayers.has(layer))return;
    const material=wallMaterial(layer,x,y);
    if(!material)return;
    let mask=0;
    for(const [dx,dy,bit] of wallDirections){
      const portal=planFeature(layer,x+dx,y+dy)?.floorPlan?.role;
      if(wallMaterial(layer,x+dx,y+dy)||((portal==="door"||portal==="window")&&wallMaterial(layer,x+2*dx,y+2*dy)))mask|=bit;
    }
    return floorPlanWallTile(material,mask);
  }
  return {
    planOverview:floorFeatures.length>0,
    floorPlanBounds,
    networkOverview:railRoutes.size>0,
    artwork:joinWalls?floorPlanWallArtwork:undefined,
    joinedWallAt,
    planPortalTile:portalTile,
    planUnderlayAt(layer:string,x:number,y:number){
      return floorFeatures.length&&planFeature(layer,x,y)?.floorPlan?terrain.underlayAtCell(layer,x,y) as MapTile|undefined:undefined;
    },
    *planConnectedCells(layer:string,area:GeographicBounds,showNetworks?:boolean){
      if(!joinWalls&&!showNetworks)return;
      const routes=[...(joinWalls?walls:[]),...(showNetworks?networks:[])];
      const visited=new Set<number>();
      for(const feature of routes)if(feature.layer===layer)for(let i=1;i<feature.points.length;i++){
        const a=feature.points[i-1],b=feature.points[i],dx=b.x-a.x,dy=b.y-a.y;
        const steps=Math.max(1,Math.ceil(Math.max(Math.abs(dx),Math.abs(dy))));
        const horizontal=Math.abs(dx)>=Math.abs(dy);
        const minimum=horizontal?area.x0:area.y0,maximum=horizontal?area.x1:area.y1;
        const start=horizontal?a.x:a.y,delta=horizontal?dx:dy;
        const first=delta?Math.max(0,Math.floor(Math.min((minimum-start)/delta,(maximum-start)/delta)*steps)-2):0;
        const last=delta?Math.min(steps,Math.ceil(Math.max((minimum-start)/delta,(maximum-start)/delta)*steps)+2):steps;
        for(let step=first;step<=last;step++){
          const x=Math.round(a.x+dx*step/steps),y=Math.round(a.y+dy*step/steps);
          if(x<area.x0||x>=area.x1||y<area.y0||y>=area.y1||x<0||y<0||x>=doc.width||y>=doc.height)continue;
          const key=y*doc.width+x;
          if(visited.has(key))continue;
          visited.add(key);
          const winning=planFeature(layer,x,y);
          const routeTile=showNetworks&&winning?.kind==="route"&&networks.has(winning)?terrain.tileAt(layer,x,y) as MapTile|null:undefined;
          const tile=joinedWallAt(layer,x,y)??routeTile;
          if(tile)yield {x,y,tile};
        }
      }
    },
  };
}
