import sharp from "sharp";

const names = ["Isolated siding", "North end", "East end", "North-east curve", "South end", "North-south track", "East-south curve", "East turnout", "West end", "North-west curve", "East-west track", "North turnout", "South-west curve", "West turnout", "South turnout", "Four-way crossing"];
export const railTrackFrames = names.map(name => [name, "Railway track"] as [string, string]);
export const railTrackRule = { id: "Ballasted railway", neighbors: "cardinal-4" as const, frames: names.map((_, index) => index) };
const pipeNames = ["Utility cap","North pipe end","East pipe end","North-east elbow","South pipe end","North-south utility pipe","East-south elbow","East pipe junction","West pipe end","North-west elbow","East-west utility pipe","North pipe junction","South-west elbow","West pipe junction","South pipe junction","Four-way pipe junction"];
export const utilityPipeFrames = pipeNames.map(name=>[name,"Utility pipes"] as [string,string]);
export const utilityPipeRule = { id:"Utility pipe network",neighbors:"cardinal-4" as const,frames:pipeNames.map((_,index)=>index) };

/** Align rail gauge and sleepers at every frame edge. The four low bits are
 * the same N E S W order as the Atlas network editor. */
export async function railTrackArt() {
  return Promise.all(names.map(async (_, mask) => {
    const data = Buffer.alloc(64 * 64 * 4);
    for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
      const northSouth = ((mask & 1) > 0 && y < 32 || (mask & 4) > 0 && y >= 32) && x >= 19 && x <= 44;
      const eastWest = ((mask & 8) > 0 && x < 32 || (mask & 2) > 0 && x >= 32) && y >= 19 && y <= 44;
      const junction = x >= 24 && x <= 39 && y >= 24 && y <= 39;
      if (!northSouth && !eastWest && !junction) continue;
      const grain = (x * 891 + y * 523 + x * y * 13) % 19;
      const pixel = (y * 64 + x) * 4;
      let rgb = [79 + grain, 72 + grain, 65 + grain];
      const sleeper = northSouth && (y % 8 === 1 || y % 8 === 2) || eastWest && (x % 8 === 1 || x % 8 === 2);
      if (sleeper) rgb = [82 + grain, 56 + grain, 39 + grain];
      const railX = northSouth || junction && (mask & 5) > 0;
      const railY = eastWest || junction && (mask & 10) > 0;
      const metal = railX && [25, 26, 37, 38].includes(x) || railY && [25, 26, 37, 38].includes(y);
      if (metal) rgb = [153 + grain, 158 + grain, 161 + grain];
      data.set([...rgb, 255], pixel);
    }
    return sharp(data, { raw: { width: 64, height: 64, channels: 4 } }).png().toBuffer();
  }));
}

export async function utilityPipeArt() {
  return Promise.all(pipeNames.map(async (_, mask) => {
    const data=Buffer.alloc(64*64*4);
    for(let y=0;y<64;y++)for(let x=0;x<64;x++){
      const northSouth=((mask&1)>0&&y<32||(mask&4)>0&&y>=32)&&x>=25&&x<=38;
      const eastWest=((mask&8)>0&&x<32||(mask&2)>0&&x>=32)&&y>=25&&y<=38;
      const valve=Math.hypot(x-31.5,y-31.5)<=9;
      if(!northSouth&&!eastWest&&!valve)continue;
      const axis=northSouth?x:y,shade=Math.max(0,12-Math.abs(axis-29)*2);
      let color=[64+shade*3,83+shade*3,93+shade*3];
      if(valve&&Math.hypot(x-31.5,y-31.5)<5)color=[132+shade,102+shade,70+shade];
      else if(northSouth&&(y===12||y===51)||eastWest&&(x===12||x===51))color=[118,132,139];
      data.set([...color,255],(y*64+x)*4);
    }
    return sharp(data,{raw:{width:64,height:64,channels:4}}).png().toBuffer();
  }));
}
