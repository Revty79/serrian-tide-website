import sharp from "sharp";

const names = [
  "Timber fence", "North fence end", "East fence end", "North-east fence corner",
  "South fence end", "North-south fence", "South-east fence corner", "East fence junction",
  "West fence end", "North-west fence corner", "East-west fence", "North fence junction",
  "South-west fence corner", "West fence junction", "South fence junction", "Four-way fence junction",
];
export const fenceFrames = names.map(name => [name, "Timber fences"] as [string, string]);
export const fenceRule = { id: "Timber fence", neighbors: "cardinal-4" as const, frames: names.map((_, index) => index) };

/** N/E/S/W masks keep identical rail profiles along shared tile edges. */
export function fenceArt() {
  return Promise.all(names.map((_, mask) => {
    const data = Buffer.alloc(64 * 64 * 4);
    for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
      const vertical = x >= 27 && x <= 36 && ((mask & 1) && y < 32 || (mask & 4) && y >= 32);
      const horizontal = y >= 27 && y <= 36 && ((mask & 8) && x < 32 || (mask & 2) && x >= 32);
      const post = x >= 24 && x <= 39 && y >= 24 && y <= 39;
      if (!vertical && !horizontal && !post) continue;
      const across = vertical ? x : y;
      const edge = post ? Math.min(x - 24, y - 24, 39 - x, 39 - y) : Math.min(across - 27, 36 - across);
      const grain = (x * 83 + y * 23 + x * y * 9) % 11;
      const shade = edge < 2 ? 0 : edge < 4 ? 39 : 54;
      const pin = post && [30, 31, 32, 33].includes(x) && [30, 31, 32, 33].includes(y);
      const color = pin ? [196, 169, 123] : [66 + shade + grain, 42 + shade + grain, 27 + shade + grain];
      data.set([...color, 255], (y * 64 + x) * 4);
    }
    return sharp(data, { raw: { width: 64, height: 64, channels: 4 } }).png().toBuffer();
  }));
}
