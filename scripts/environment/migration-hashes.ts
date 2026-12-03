import {createHash} from "node:crypto";

/** Drizzle hashes raw SQL text. Git's Windows checkout can change only its line endings. */
export function migrationHashes(bytes:Uint8Array,tag?:string):string[]{
  const original=Buffer.from(bytes),lf=original.toString("utf8").replaceAll("\r\n","\n");
  const hashes=[original,Buffer.from(lf),Buffer.from(lf.replaceAll("\n","\r\n"))].map(value=>createHash("sha256").update(value).digest("hex"));
  // Reviewed historical representation: 25 LF endings, final newline CRLF.
  // Accept only this named migration with these exact canonical SQL bytes.
  // Never infer arbitrary mixed-ending aliases or trust a submitted checksum.
  if(tag==="0172_world_continuity_unit_updates"&&hashes[1]==="56b78b1389735f0fb07633b6d048266537898a6a2421e17103ae15bc37c2043c")hashes.push("704ac132f4842c07d4d026bc08a54acefa24a0afbd5620a4af523565339b1cb0");
  // Owner-reviewed, byte-recovered initial DEV draft, not equivalent SQL or a
  // line-ending alias. Its truthful history is retained and 0175 repairs it.
  // Current startup still requires the complete journal including that repair.
  if(tag==="0174_artwork_library"&&hashes[1]==="8becf58319ed2d04cc4935ce77dbdab2185eb543824b420d4e48a65ba18cecc5")hashes.push("06cc5fdde9e7dc842464376fa55b8fd9f9dfe794c2ee6331da0a7aefe39a6d7a");
  return [...new Set(hashes)];
}
