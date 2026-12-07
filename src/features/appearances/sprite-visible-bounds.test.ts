import assert from "node:assert/strict";
import test from "node:test";
import { fitSpriteBounds, visibleSpriteBounds } from "./sprite-visible-bounds";

test("one fit covers a padded sprite's whole movement and aligned equipment", () => {
  const framePixels=64, columns=3;
  const sheet=new Uint8ClampedArray(framePixels*columns*framePixels*4);
  function paint(frame:number,x:number,y:number) {
    sheet[((y*framePixels*columns)+(frame*framePixels)+x)*4+3]=255;
  }
  paint(0,27,24); paint(0,32,39);
  paint(1,25,22); paint(1,36,42);
  paint(2,0,0); // A spare frame outside the directions and movement clips.
  const bounds=visibleSpriteBounds(sheet,framePixels,columns,[0,1]);
  assert.deepEqual(bounds,{left:25,top:22,right:37,bottom:43});
  const fit=fitSpriteBounds([{framePixels,bounds},{framePixels:128,bounds:{left:46,top:50,right:66,bottom:68}}]);
  assert.ok(fit && fit.scale>2);
  assert.ok(Math.abs(fit.top+22/64*fit.scale-.05)<.0001);
  assert.ok(Math.abs(fit.top+43/64*fit.scale-.95)<.0001);
  assert.equal(visibleSpriteBounds(new Uint8Array(16),2,1,[0]),null);
  assert.equal(fitSpriteBounds([]),null);
});
