import type { TerrainIllustration } from "./geographic-presentation";

// Original Atlas pixel artwork. Keep this master immutable when publishing a
// new design: saved illustrated geography and exported maps share these pixels.
const width = 192;
const height = 144;
const ground: Record<TerrainIllustration, readonly [number, number, number]> = {
  land: [0x75984c, 0x98aa54, 0x547743], grassland: [0x75984c, 0xa4b55a, 0x567841],
  foothills: [0x7f9851, 0xadc16d, 0x506d48], mountains: [0x737e5b, 0x9ca476, 0x56644e],
  "snowy-peaks": [0x819295, 0xa7b9bf, 0x596e79], cliffs: [0xa28b65, 0xc7a874, 0x7e634c],
  plateau: [0xab925c, 0xd2b773, 0x847148], rock: [0x827961, 0xa99a7c, 0x5a584c],
  forest: [0x4e7e48, 0x6c904b, 0x365e3f], evergreen: [0x426b50, 0x6a8b58, 0x304e43],
  jungle: [0x49774a, 0x679e48, 0x2e5c41], dunes: [0xca9b60, 0xe5c184, 0xb18050],
  wetland: [0x607e5a, 0x8eaa62, 0x416e62], farmland: [0x859849, 0xbdaf5e, 0x657440],
  snow: [0xc9dce0, 0xe7eeee, 0xa4bec5], ice: [0xbfd9e2, 0xeff6f0, 0x8caec5],
  ocean: [0x153e61, 0x1d5274, 0x113553], shallows: [0x398f95, 0x5eada9, 0x2b7687],
  lake: [0x326b85, 0x48869b, 0x275873], beach: [0xcbb27c, 0xe0cc99, 0xae925d],
};

type Texture = Readonly<{ width: number; height: number; pixels: Uint8ClampedArray<ArrayBuffer> }>;
const textures = new Map<TerrainIllustration, Texture>();
const water = new Set<TerrainIllustration>(["ocean", "shallows", "lake"]);
type Point = readonly [number, number];

export function illustratedTerrainTexture(kind: TerrainIllustration): Texture {
  const known = textures.get(kind);
  if (known) return known;
  const [base, light, dark] = ground[kind];
  let seed = 1379 + kind.charCodeAt(0) * 31 + kind.length * 253;
  function between(min: number, max: number) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return min + (seed >>> 12) % (max - min + 1);
  }
  const pixels = new Uint8ClampedArray(width * height * 4);
  function pixel(x: number, y: number, color: number) {
    const at = (((y + height) % height) * width + (x + width) % width) * 4;
    pixels[at] = color >>> 16; pixels[at + 1] = (color >>> 8) & 255; pixels[at + 2] = color & 255; pixels[at + 3] = 255;
  }
  function rect(x: number, y: number, w: number, h: number, color: number) {
    for (let row = y; row < y + h; row++) for (let col = x; col < x + w; col++) pixel(col, row, color);
  }
  function poly(color: number, points: readonly Point[]) {
    const top = Math.floor(Math.min(...points.map(point => point[1]))), bottom = Math.ceil(Math.max(...points.map(point => point[1])));
    for (let row = top; row < bottom; row++) {
      const hits: number[] = [];
      for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
        const [ax, ay] = points[j], [bx, by] = points[i];
        if ((ay > row + .5) !== (by > row + .5)) hits.push(ax + (row + .5 - ay) * (bx - ax) / (by - ay));
      }
      hits.sort((a, b) => a - b);
      for (let i = 0; i + 1 < hits.length; i += 2) {
        for (let col = Math.floor(hits[i]); col < Math.ceil(hits[i + 1]); col++) pixel(col, row, color);
      }
    }
  }
  function oval(x: number, y: number, rx: number, ry: number, color: number) {
    for (let dy = -ry; dy <= ry; dy++) {
      const reach = Math.floor(rx * Math.sqrt(1 - (dy / ry) ** 2));
      rect(x - reach, y + dy, reach * 2 + 1, 1, color);
    }
  }
  function motif(x: number, y: number, size: number, color: number, outline: readonly Point[]) {
    poly(color, outline.map(([px, py]) => [x + px * size, y + py * size]));
  }

  function mountain(x: number, y: number, size: number, snowy: boolean) {
    oval(x + size, y + 1, Math.max(2, Math.round(size * 1.25)), Math.max(1, Math.round(size * .22)), 0x47574d);
    motif(x, y, size, 0x343e4d, [[-1.3, .05], [-.89, -.47], [-.61, -.55], [-.26, -1.08], [0, -1.72], [.22, -1.55], [.4, -1.23], [.64, -1.12], [1.15, -.38], [1.48, -.02], [.95, .18], [.32, .02], [-.26, .23]]);
    motif(x, y, size, 0x9fa099, [[-1.18, .02], [-.75, -.43], [-.49, -.52], [-.24, -1.03], [0, -1.65], [.15, -1.2], [-.14, -.98], [.07, -.76], [-.29, -.52], [-.45, -.11], [-.8, -.19]]);
    motif(x, y, size, 0x626875, [[.04, -1.62], [.57, -1.05], [.69, -1.05], [1.15, -.36], [1.44, -.04], [.94, .06], [.56, -.23], [.4, -.55], [.15, -.68], [.26, -.87], [.09, -1.05]]);
    motif(x, y, size, 0x797b70, [[-.8, -.33], [-.53, -.3], [-.26, -.68], [-.02, -.88], [-.12, -.5], [-.27, -.44], [-.32, -.15], [-.78, .01]]);
    motif(x, y, size, 0x4d535f, [[.16, -.75], [.55, -.57], [.87, -.17], [.7, -.17], [.47, -.43], [.24, -.44], [.29, -.19], [.07, -.03], [-.08, .13], [.03, -.35]]);
    motif(x, y, size, snowy ? 0xf3f3dc : 0xd2c9ab, [[-.34, -1.05], [0, -1.69], [.23, -1.43], [.16, -1.35], [.34, -1.18], [.16, -1.22], [.07, -1.11], [-.03, -.96], [-.12, -1.14]]);
    if (snowy) motif(x, y, size, 0xa6bed7, [[.03, -1.64], [.4, -1.24], [.63, -1.12], [.78, -.83], [.37, -.98], [.27, -1.15], [.07, -1.22]]);
    motif(x, y, size, 0x6c8050, [[-1.28, .09], [-.91, -.13], [-.61, -.06], [-.37, -.12], [-.19, .16], [-.63, .21]]);
  }

  function hill(x: number, y: number, size: number) {
    motif(x, y, size, 0x476247, [[-1.2, 0], [-.79, -.43], [-.19, -.87], [.19, -.93], [.58, -.69], [1.22, -.05], [.86, .22], [-.28, .18]]);
    motif(x, y, size, light, [[-1.08, .01], [-.59, -.48], [-.1, -.79], [.22, -.83], [.62, -.6], [.19, -.64], [-.06, -.39], [-.6, .12]]);
    motif(x, y, size, 0x65844d, [[0, -.23], [.34, -.57], [.65, -.42], [.99, -.15], [.6, .09], [-.35, .1]]);
  }

  function pine(x: number, y: number, h: number) {
    oval(x + 2, y, Math.max(2, Math.floor(h / 2)), 2, 0x2c503b);
    rect(x, y - 2, 2, 4, 0x675337);
    motif(x, y, h, 0x213e36, [[-.56, -.16], [-.36, -.51], [-.42, -.52], [-.22, -.74], [-.27, -.75], [0, -1.25], [.31, -.75], [.23, -.75], [.43, -.48], [.35, -.47], [.61, -.18], [.13, -.03]]);
    motif(x, y, h, 0x518451, [[-.43, -.25], [-.27, -.55], [-.32, -.58], [0, -1.17], [.09, -.92], [.06, -.84], [.21, -.58], [.06, -.62], [.15, -.36], [-.01, -.39], [-.13, -.19]]);
    rect(x - 1, y - Math.floor(h * .75), 2, 1, 0x8aab62);
  }

  function canopy(x: number, y: number, w: number, jungle: boolean) {
    oval(x + 3, y, w + 1, 3, 0x304f36);
    rect(x, y - 4, 2, 5, 0x6b583b);
    oval(x, y - w, w, w - 1, 0x284d37);
    oval(x - 2, y - w - 2, Math.max(2, w - 2), Math.max(2, w - 3), jungle ? 0x73a743 : 0x638e42);
    oval(x + 2, y - w - 3, Math.max(2, w - 3), Math.max(2, w - 4), jungle ? 0x4c8d38 : 0x47783c);
    oval(x - 2, y - w - 3, 2, 2, jungle ? 0x9ac856 : 0x93ad58);
    rect(x + 2, y - w + 2, 2, 1, 0x396a36);
  }

  function dune(x: number, y: number, size: number) {
    motif(x, y, size, 0x9b6745, [[-1.2, .09], [-.47, -.15], [.03, -.51], [.3, -.85], [.54, -.47], [1.15, .04], [.72, .18], [-.01, .14]]);
    motif(x, y, size, 0xf0cb88, [[-1.1, .05], [-.45, -.23], [-.11, -.5], [.3, -.85], [.32, -.59], [.07, -.33], [-.36, -.05], [-.78, .08]]);
    motif(x, y, size, 0xd8a66c, [[-1, .17], [-.34, .08], [.31, -.28], [.73, .05], [.13, .13], [-.33, .22]]);
  }

  function bluff(x: number, y: number, size: number) {
    motif(x, y, size, 0x624b3f, [[-1, -.18], [-.93, -.81], [-.21, -1.1], [.63, -.95], [1.11, -.59], [1.2, 0], [.68, .15], [.01, .18], [-.47, .02]]);
    motif(x, y, size, 0xc8a665, [[-.97, -.79], [-.23, -1.08], [.56, -.95], [1.03, -.64], [.64, -.56], [.31, -.73], [-.32, -.63], [-.6, -.44], [-.97, -.49]]);
    motif(x, y, size, 0xa07b5b, [[-.88, -.49], [-.6, -.43], [-.57, -.06], [-.84, -.23]]);
    motif(x, y, size, 0x91664e, [[-.26, -.62], [.03, -.64], [.13, .14], [-.15, .13]]);
    motif(x, y, size, 0xa4825a, [[.48, -.64], [.68, -.55], [.8, .07], [.65, .12]]);
  }

  rect(0, 0, width, height, base);
  for (let i = 0; i < 65; i++) oval(between(0, width - 1), between(0, height - 1), between(3, 15), between(1, 5), i % 3 ? light : dark);
  for (let i = 0; i < 440; i++) rect(between(0, width - 1), between(0, height - 1), between(1, 3), 1, i % 2 ? light : dark);

  if (water.has(kind)) {
    rect(0, 0, width, height, base);
    for (let i = 0; i < 310; i++) {
      const x = between(0, width - 1), y = between(0, height - 1), w = between(2, 9);
      rect(x, y, w, 1, i % 3 ? dark : light);
      if (i % 7 === 0) rect(x + 2, y + 1, Math.max(1, w - 3), 1, light);
    }
  } else if (kind === "mountains" || kind === "snowy-peaks") {
    for (let y = 7; y < height + 6; y += 21) for (let x = 1; x < width; x += 27) {
      const px = x + between(-8, 11), py = y + between(-4, 8);
      hill(px - 3, py + 1, between(6, 10));
      mountain(px, py, between(8, 15), kind === "snowy-peaks" || between(1, 5) >= 2);
    }
  } else if (kind === "forest" || kind === "evergreen" || kind === "jungle") {
    for (let y = 0; y < height + 7; y += 12) for (let x = 0; x < width; x += 13) {
      if (between(0, 8) < 2) continue;
      const px = x + between(-4, 5), py = y + between(-3, 5);
      if (kind === "evergreen" || kind === "forest" && between(0, 6) === 0) pine(px, py, between(6, 10));
      else canopy(px, py, between(4, 7), kind === "jungle");
    }
  } else if (kind === "dunes" || kind === "cliffs" || kind === "plateau" || kind === "foothills" || kind === "rock") {
    for (let y = 2; y < height + 7; y += 22) for (let x = 0; x < width; x += 27) {
      if (between(0, 6) === 0) continue;
      const px = x + between(-7, 10), py = y + between(-4, 7), size = between(7, 13);
      if (kind === "dunes") dune(px, py, size);
      else if (kind === "cliffs" || kind === "plateau") bluff(px, py, size);
      else hill(px, py, kind === "rock" ? Math.max(4, size - 4) : size);
    }
  } else if (kind === "wetland" || kind === "farmland" || kind === "ice" || kind === "snow") {
    for (let y = 1; y < height; y += 17) for (let x = 0; x < width; x += 23) {
      const px = x + between(-7, 7), py = y + between(-4, 7);
      if (kind === "wetland") {
        oval(px, py, between(4, 10), between(2, 4), 0x427f80);
        rect(px - 3, py, 7, 1, 0x76aba1);
        rect(px - 2, py - 4, 1, 3, 0x4b643e);
        rect(px + 3, py - 2, 2, 3, 0xabb267);
      } else if (kind === "farmland") {
        const w = between(6, 12), h = between(3, 8);
        rect(px, py, w + 2, h + 2, 0x5a6b40);
        for (let row = 0; row < h; row += 2) rect(px + 1, py + 1 + row, w, 1, light);
      } else {
        motif(px, py, between(4, 9), dark, [[-1, .2], [-.6, -.55], [.3, -.72], [1, -.1], [.48, .25]]);
        motif(px, py, between(4, 8), light, [[-1, .03], [-.55, -.65], [.32, -.74], [.9, -.22], [.2, -.36], [-.47, .03]]);
      }
    }
  } else if (kind === "grassland" || kind === "land") {
    for (let i = 0; i < 36; i++) {
      const x = between(0, width - 1), y = between(0, height - 1);
      rect(x, y, 4, 1, dark); rect(x + 1, y - 1, 2, 1, light);
    }
  }

  const texture = { width, height, pixels };
  textures.set(kind, texture);
  return texture;
}
