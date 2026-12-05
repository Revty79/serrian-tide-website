import type { MapArtwork, MapTile } from "./model";

export type WallMaterial = "stone" | "timber";
export const floorPlanWallArtwork = {
  id: "atlas-floor-plan-walls", version: 1, framePixels: 32, columns: 8, rows: 5,
  url: "/atlas-v2/floor-plan/walls-v1.png",
} as const satisfies MapArtwork;

export const wallDirections = [[0, -1, 1], [1, 0, 2], [0, 1, 4], [-1, 0, 8]] as const;

export function stockWallMaterial(tile: Pick<MapTile, "artwork" | "frame">, starterVersion?: number): WallMaterial | undefined {
  if (tile.artwork !== "starter" || starterVersion !== 2) return;
  if (tile.frame >= 36 && tile.frame <= 38) return "stone";
  if (tile.frame >= 39 && tile.frame <= 41) return "timber";
}

export function floorPlanWallTile(material: WallMaterial, mask: number): MapTile {
  return { artwork: floorPlanWallArtwork.id, frame: (material === "timber" ? 16 : 0) + mask };
}

export function floorPlanPortalTile(material:WallMaterial,frame:number,vertical:boolean):MapTile|undefined{
  if(frame<42||frame>44)return;
  return {artwork:floorPlanWallArtwork.id,frame:32+(material==="stone"?0:4)+frame-42,turn:vertical?1:0};
}

const colors = {
  stone: { edge: 0x352e29, side: 0x776450, top: 0xb9a783, lit: 0xd9c59a, seam: 0x8b775d },
  timber: { edge: 0x2c1d19, side: 0x50352b, top: 0x7a503b, lit: 0xca9668, seam: 0x59392c },
};

/** The cropped cross is continuous at the edge of every connected cell. */
export function floorPlanWallPixels() {
  const {columns,rows,framePixels}=floorPlanWallArtwork;
  const width=columns*framePixels,height=rows*framePixels,pixels=new Uint8Array(width*height*4);
  for(const material of ["stone","timber"] as const)for(let mask=0;mask<16;mask++){
    const frame=floorPlanWallTile(material,mask).frame;
    const left=frame%columns*framePixels,top=Math.floor(frame/columns)*framePixels;
    const shades=colors[material];
    function covers(x:number,y:number){
      if(x>=10&&x<=21&&y>=10&&y<=21)return true;
      return !!((mask&1)&&x>=10&&x<=21&&y<=15||(mask&2)&&y>=10&&y<=21&&x>=16
        ||(mask&4)&&x>=10&&x<=21&&y>=16||(mask&8)&&y>=10&&y<=21&&x<=15);
    }
    for(let y=0;y<framePixels;y++)for(let x=0;x<framePixels;x++){
      if(!covers(x,y))continue;
      const north=covers(x,y-1),west=covers(x-1,y),south=covers(x,y+1),east=covers(x+1,y);
      const line=material==="stone"?(x+(y>>2)*3)%8===0||y%4===0:(x+y*3)%11===0;
      const rim=material==="timber"?2:1;
      const color=!south||!east||!covers(x,y+rim)||!covers(x+rim,y)?shades.edge:!north||!west?shades.lit:!covers(x,y+3)||!covers(x+2,y)?shades.side:line?shades.seam:shades.top;
      const at=((top+y)*width+left+x)*4;
      pixels.set([color>>>16,(color>>>8)&255,color&255,255],at);
    }
  }
  for(const material of ["stone","timber"] as const)for(const frame of [42,43,44]){
    const portal=floorPlanPortalTile(material,frame,false)!;
    const left=portal.frame%columns*framePixels,top=Math.floor(portal.frame/columns)*framePixels,shades=colors[material];
    for(let y=10;y<=21;y++)for(let x=0;x<framePixels;x++){
      const jamb=x<8||x>=24;
      if(!jamb&&frame===43&&(y!==10&&y!==21))continue;
      const frameEdge=y===10||y===21||x===7||x===24;
      const color=frameEdge?shades.edge:jamb?y<13?shades.lit:y>18?shades.side:shades.top
        :frame===44?x%6===0?0x506b75:y<14?0xaddbe0:0x6c99a6:x%4===0?0x624735:0x976941;
      const at=((top+y)*width+left+x)*4;
      pixels.set([color>>>16,(color>>>8)&255,color&255,255],at);
    }
  }
  return {pixels,width,height};
}
