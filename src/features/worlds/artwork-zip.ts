import "server-only";
import { inflateRawSync, crc32 } from "node:zlib";
import { ARTWORK_LIMITS } from "@/features/map-rendering/artwork-package";

const fail = (reason: string): never => { throw Error(`Unsafe artwork ZIP: ${reason}`); };
const safeName = (name: string) => name === "manifest.json" || /^images\/[a-zA-Z0-9_-]+\.(png|webp|jpg|jpeg)$/.test(name);
/** No extraction, filesystem paths, network requests, executable members or ZIP64.
 * Local/central metadata, offsets, declared/actual sizes and CRC all must agree. */
export function readArtworkZip(bytes: Buffer, {manifestOnly=false}: {manifestOnly?:boolean} = {}): Map<string, Buffer> {
  if (bytes.length < 22 || bytes.length > ARTWORK_LIMITS.packageBytes) fail("size outside the 64 MiB allowance");
  const end = bytes.length - 22;
  if (bytes.readUInt32LE(end) !== 0x06054b50 || bytes.readUInt16LE(end + 20) !== 0 || bytes.readUInt16LE(end + 4) || bytes.readUInt16LE(end + 6)) fail("only one ordinary archive with no trailer or comment is supported");
  const count = bytes.readUInt16LE(end + 10), centralSize = bytes.readUInt32LE(end + 12), centralStart = bytes.readUInt32LE(end + 16);
  if (!count || count > ARTWORK_LIMITS.files || manifestOnly&&count!==1 || count !== bytes.readUInt16LE(end + 8) || centralStart + centralSize !== end) fail("invalid directory bounds");
  const files = new Map<string, Buffer>(), ranges: [number, number][] = []; let at = centralStart, total = 0;
  const nameDecoder = new TextDecoder("utf-8", { fatal: true });
  for (let n = 0; n < count; n++) {
    if (at + 46 > end || bytes.readUInt32LE(at) !== 0x02014b50) fail("invalid central entry");
    const flags = bytes.readUInt16LE(at + 8), method = bytes.readUInt16LE(at + 10), crc = bytes.readUInt32LE(at + 16), packed = bytes.readUInt32LE(at + 20), size = bytes.readUInt32LE(at + 24), nameLength = bytes.readUInt16LE(at + 28), extra = bytes.readUInt16LE(at + 30), comment = bytes.readUInt16LE(at + 32), offset = bytes.readUInt32LE(at + 42), mode = bytes.readUInt32LE(at + 38) >>> 16;
    if (at + 46 + nameLength + extra + comment > end || !nameLength || nameLength > 180 || flags & ~0x800 || ![0, 8].includes(method) || extra || comment || bytes.readUInt16LE(at + 34) || mode && (mode & 0xf000) !== 0x8000) fail("unsupported flags, links, directories or extended members");
    const name = nameDecoder.decode(bytes.subarray(at + 46, at + 46 + nameLength)), cap = name === "manifest.json" ? ARTWORK_LIMITS.manifestBytes : ARTWORK_LIMITS.imageBytes;
    if (!safeName(name) || manifestOnly&&name!=="manifest.json" || files.has(name) || size < 1 || size > cap || packed < 1 || size > packed * 200 || (total += size) > ARTWORK_LIMITS.packageBytes) fail("member name, duplicate, size or compression budget");
    if (offset + 30 > centralStart || bytes.readUInt32LE(offset) !== 0x04034b50 || bytes.readUInt16LE(offset + 6) !== flags || bytes.readUInt16LE(offset + 8) !== method || bytes.readUInt32LE(offset + 14) !== crc || bytes.readUInt32LE(offset + 18) !== packed || bytes.readUInt32LE(offset + 22) !== size || bytes.readUInt16LE(offset + 26) !== nameLength || bytes.readUInt16LE(offset + 28) !== 0) fail("local and central headers disagree");
    const begin = offset + 30 + nameLength, finish = begin + packed;
    if (finish > centralStart || !bytes.subarray(offset + 30, begin).equals(bytes.subarray(at + 46, at + 46 + nameLength)) || ranges.some(([a, b]) => offset < b && finish > a)) fail("overlapping or redirected member");
    ranges.push([offset, finish]);
    const raw = bytes.subarray(begin, finish), data = method === 0 ? Buffer.from(raw) : inflateRawSync(raw, { maxOutputLength: size });
    if (data.length !== size || crc32(data) !== crc) fail("decoded size or CRC mismatch");
    files.set(name, data); at += 46 + nameLength;
  }
  if (at !== end || !files.has("manifest.json")) fail("missing manifest or extra directory data");
  ranges.sort((a, b) => a[0] - b[0]); let cursor = 0;
  for (const [start, finish] of ranges) { if (start !== cursor) fail("unreferenced content"); cursor = finish; }
  if (cursor !== centralStart) fail("extra local data");
  return files;
}
/** Deterministic STORE output: image files are already compressed. */
export function writeArtworkZip(files: ReadonlyMap<string, Buffer>): Buffer {
  if (!files.size || files.size > ARTWORK_LIMITS.files) fail("file count");
  const local: Buffer[] = [], central: Buffer[] = []; let offset = 0, total = 0;
  for (const [name, data] of [...files].sort(([a], [b]) => a.localeCompare(b))) {
    if (!safeName(name) || data.length > (name === "manifest.json" ? ARTWORK_LIMITS.manifestBytes : ARTWORK_LIMITS.imageBytes) || (total += data.length) > ARTWORK_LIMITS.packageBytes) fail("export bounds");
    const encoded = Buffer.from(name), crc = crc32(data), h = Buffer.alloc(30), c = Buffer.alloc(46);
    h.writeUInt32LE(0x04034b50); h.writeUInt16LE(20, 4); h.writeUInt16LE(0x800, 6); h.writeUInt32LE(crc, 14); h.writeUInt32LE(data.length, 18); h.writeUInt32LE(data.length, 22); h.writeUInt16LE(encoded.length, 26);
    c.writeUInt32LE(0x02014b50); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(0x800, 8); c.writeUInt32LE(crc, 16); c.writeUInt32LE(data.length, 20); c.writeUInt32LE(data.length, 24); c.writeUInt16LE(encoded.length, 28); c.writeUInt32LE(offset, 42);
    local.push(h, encoded, data); central.push(c, encoded); offset += h.length + encoded.length + data.length;
  }
  const directory = Buffer.concat(central), end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50); end.writeUInt16LE(files.size, 8); end.writeUInt16LE(files.size, 10); end.writeUInt32LE(directory.length, 12); end.writeUInt32LE(offset, 16);
  const out = Buffer.concat([...local, directory, end]); if (out.length > ARTWORK_LIMITS.packageBytes) fail("export exceeds package allowance"); return out;
}
