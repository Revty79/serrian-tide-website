import assert from "node:assert/strict";
import {test} from "node:test";
import {deflateRawSync} from "node:zlib";
import {readArtworkZip,writeArtworkZip} from "../src/features/worlds/artwork-zip";
const fixture=()=>writeArtworkZip(new Map([["manifest.json",Buffer.from('{"format":"test","version":1}')],["images/a.png",Buffer.from("a bounded image fixture")]]));
const central=(b:Buffer)=>b.readUInt32LE(b.length-6);
test("portable STORE export is deterministic and retains exact bytes",()=>{const b=fixture();assert.deepEqual(b,fixture());const files=readArtworkZip(b);assert.equal(files.size,2);assert.equal(files.get("images/a.png")?.toString(),"a bounded image fixture");});
test("ordinary DEFLATE members are supported without extracting paths",()=>{const original=writeArtworkZip(new Map([["manifest.json",Buffer.from('{"a":"bounded deflate"}')]])),c=central(original),nameLength=original.readUInt16LE(26),begin=30+nameLength,data=deflateRawSync(original.subarray(begin,c)),local=Buffer.from(original.subarray(0,begin)),directory=Buffer.from(original.subarray(c,original.length-22)),end=Buffer.from(original.subarray(-22));local.writeUInt16LE(8,8);local.writeUInt32LE(data.length,18);directory.writeUInt16LE(8,10);directory.writeUInt32LE(data.length,20);end.writeUInt32LE(begin+data.length,16);assert.equal(readArtworkZip(Buffer.concat([local,data,directory,end])).get("manifest.json")?.toString(),'{"a":"bounded deflate"}');});
test("ZIP rejects malicious member metadata and mismatched directories",()=>{
 const cases:[string,(b:Buffer)=>Buffer][]=[
  ["encrypted",b=>{b.writeUInt16LE(1,6);b.writeUInt16LE(1,central(b)+8);return b;}],
  ["symlink",b=>{b.writeUInt32LE(0xa1ff0000>>>0,central(b)+38);return b;}],
  ["directory",b=>{b.writeUInt32LE(0x41ff0000,central(b)+38);return b;}],
  ["bomb",b=>{b.writeUInt32LE(0x70000000,central(b)+24);return b;}],
  ["overlap",b=>{const c=central(b),second=c+46+b.readUInt16LE(c+28);b.writeUInt32LE(0,second+42);return b;}],
  ["local mismatch",b=>{b.writeUInt32LE(1,18);return b;}],
  ["CRC",b=>{b[30+b.readUInt16LE(26)]^=1;return b;}],
  ["extra directory",b=>{b.writeUInt16LE(1,central(b)+30);return b;}],
  ["trailer",b=>Buffer.concat([b,Buffer.from("junk")])],
  ["multidisk",b=>{b.writeUInt16LE(1,b.length-18);return b;}],
  ["unsupported compression",b=>{b.writeUInt16LE(12,central(b)+10);return b;}],
  ["duplicate filename",b=>{const c=central(b),n=b.readUInt16LE(c+28),second=c+46+n;const name=b.subarray(c+46,c+46+n);if(name.length!==b.readUInt16LE(second+28))return b.subarray(0,10);name.copy(b,second+46);return b;}],
 ];for(const[name,mutate]of cases)assert.throws(()=>readArtworkZip(mutate(fixture())),Error,name);
 for(const name of ["../evil.png","/images/a.png","images/../a.png","images/a.svg","images/a.exe","images\\a.png","images/a.zip","images/%2e%2e.png"])assert.throws(()=>writeArtworkZip(new Map([["manifest.json",Buffer.from("{}")],[name,Buffer.from("x")]])),Error,name);
});
