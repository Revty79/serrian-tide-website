export type SpriteBounds = { left: number; top: number; right: number; bottom: number };

/** Return the occupied area in frame coordinates. Right and bottom are exclusive. */
export function visibleSpriteBounds(rgba: ArrayLike<number>, framePixels: number, columns: number, frames: Iterable<number>): SpriteBounds | null {
  let left=framePixels, top=framePixels, right=0, bottom=0;
  const sheetWidth=framePixels*columns;
  for (const frame of frames) {
    const frameX=frame%columns*framePixels, frameY=Math.floor(frame/columns)*framePixels;
    for (let y=0;y<framePixels;y++) {
      const line=((frameY+y)*sheetWidth+frameX)*4;
      for (let x=0;x<framePixels;x++) {
        if (!rgba[line+x*4+3]) continue;
        left=Math.min(left,x); top=Math.min(top,y);
        right=Math.max(right,x+1); bottom=Math.max(bottom,y+1);
      }
    }
  }
  return right>left ? {left,top,right,bottom} : null;
}

export function fitSpriteBounds(layers: readonly { bounds: SpriteBounds | null; framePixels: number }[]) {
  let left=1, top=1, right=0, bottom=0;
  for (const {bounds,framePixels} of layers) {
    if (!bounds) continue;
    left=Math.min(left,bounds.left/framePixels); top=Math.min(top,bounds.top/framePixels);
    right=Math.max(right,bounds.right/framePixels); bottom=Math.max(bottom,bounds.bottom/framePixels);
  }
  if (right<=left || bottom<=top) return null;
  const scale=.9/Math.max(right-left,bottom-top);
  return { scale, left:(1-(left+right)*scale)/2, top:(1-(top+bottom)*scale)/2 };
}
