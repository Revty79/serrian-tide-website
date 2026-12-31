import { CanvasRenderer, Container, ImageSource, Rectangle, Sprite, Texture } from "pixi.js";
import type { TableToken } from "./sprite-token";
import { idle, position, reconcile, type Gait, type Position } from "./stride";

export type SpriteView = {
  tokens: readonly TableToken[];
  camera: { x: number; y: number; zoom: number };
  stopped: boolean;
  visible: readonly number[];
  columns: number;
  wrap?: boolean;
  failed?: () => void;
  follow?: (point: Position) => void;
};
export type SpriteScene = { sync(view: SpriteView): void; destroy(): void };
type Actor = {
  token: TableToken;
  label: HTMLElement;
  pending?: AbortController;
  body?: Sprite;
  displayed?: TableToken["art"];
  gait: Gait;
  retry: number;
  landed: number;
  frame?: number;
};

// Additional effects belong in the appropriate coordinate space and share
// this scene's clock, camera and lifetime. Only the board handles input.
function planes(stage:Container) {
  const layer=()=>stage.addChild(new Container());
  return { ground:layer(), actors:layer(), effects:layer(), indicators:layer() };
}

export async function createScene(canvas: HTMLCanvasElement): Promise<SpriteScene> {
  const renderer = new CanvasRenderer();
  await renderer.init({ canvas, width: 1, height: 1, backgroundAlpha: 0,
    antialias: false, roundPixels: true, eventMode: "none" });
  const stage = new Container();
  const layers = planes(stage);
  layers.actors.sortableChildren=true;
  const actors = new Map<number, Actor>();
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let view: SpriteView | undefined;
  let frame = 0, timer = 0;
  let closed = false;
  const key=(token:TableToken)=>token.art?.key??token.sprite;

  function clear(a: Actor) {
    a.body?.destroy({ texture: true, textureSource: true });
    a.body = undefined;
    a.displayed = undefined;
    a.frame = undefined;
    a.label.removeAttribute("data-painted");
    a.label.style.removeProperty("translate");
  }

  function paint() {
    cancelAnimationFrame(frame);
    clearTimeout(timer);
    if (!view||closed) return;
    const { camera } = view;
    const cell = camera.zoom * 64;
    const size = Math.min(108, cell * .95);
    const now = performance.now();
    let active = false, wake = Infinity;
    for (const a of actors.values()) {
      if (reduced.matches || view.stopped) a.gait.queue.length=0;
      const wasMoving=!!a.gait.queue.length;
      const p=position(a.gait,a.token,now,view.columns,!!view.wrap);
      if(wasMoving&&!p.moving)a.landed=now;
      if (p.moving) active = true;
      if (a.token.mine && wasMoving) view.follow?.(p);
      const x = (p.x-a.token.x)*cell, y=(p.y-a.token.y)*cell;
      a.label.style.translate = x + "px " + y + "px";
      const body = a.body;
      if (!body) continue;
      const cx = renderer.width / 2 + (p.x + .5 - camera.x) * cell;
      const cy = renderer.height / 2 + (p.y + .5 - camera.y) * cell;
      body.visible=cx>=-size*2&&cy>=-size*2&&cx<renderer.width+size*2&&cy<renderer.height+size*2;
      if(!body.visible)continue;
      body.position.set(Math.round(cx),Math.round(cy+size*.375));
      body.zIndex=cy;
      body.width = body.height = Math.round(size * 1.45);
      const sheet = a.displayed?.sheet;
      const track = sheet?.clips[p.direction]??(sheet&&Object.values(sheet.clips)[0]);
      const clip = p.moving ? track?.move : track?.idle;
      const elapsed = reduced.matches || view.stopped ? 0 : now-(p.moving?a.gait.began:a.landed);
      // Old, three-pose responses remain usable during a client upgrade.
      const index = clip ? clip.frames[Math.floor(elapsed/clip.milliseconds)%clip.frames.length]
        : p.moving ? 1+Math.floor(elapsed/150)%2 : 0;
      if(clip&&clip.frames.length>1&&!p.moving&&!reduced.matches&&!view.stopped)
        wake=Math.min(wake,clip.milliseconds-elapsed%clip.milliseconds);
      if(a.frame!==index){
        const rect=body.texture.frame,columns=sheet?.columns??3;
        rect.x=(index%columns)*rect.width;
        rect.y=Math.floor(index/columns)*rect.height;
        const anchor=sheet?.anchors[index]??[.5,.875];
        body.anchor.set(anchor[0],anchor[1]);
        body.texture.update();
        a.frame=index;
      }
    }
    renderer.render(stage);
    if (active) frame = requestAnimationFrame(paint);
    else if(Number.isFinite(wake))timer=window.setTimeout(()=>{frame=requestAnimationFrame(paint);},Math.ceil(wake));
  }

  // The board refreshes permission and appearance together. A changing map
  // proof alone is not a new costume. Never use Pixi's global URL cache.
  async function refresh(a: Actor) {
    a.pending?.abort();
    const request = a.pending = new AbortController();
    const expected = a.token;
    a.label.dataset.art=a.body?"replacing":"loading";
    const timeout = setTimeout(() => request.abort(), 12000);
    let url: string | undefined;
    try {
      const response = await fetch(expected.sprite!, {
        signal: request.signal, mode: "same-origin", cache: "no-store",
      });
      if (!response.ok) {
        if(a.pending===request&&expected.sprite!==a.token.sprite){
          void refresh(a);
          return;
        }
        if ([401,403,404].includes(response.status)&&a.pending===request) {
          clear(a);
          a.label.dataset.art="denied";
        }
        throw new Error("Pose unavailable");
      }
      const image = new Image();
      url = URL.createObjectURL(await response.blob());
      image.src = url;
      await image.decode();
      if (a.pending !== request || key(a.token)!==key(expected)) return;
      const sheet=expected.art?.sheet;
      const size = sheet?.pixels??image.naturalHeight;
      const rows=sheet?Math.ceil(sheet.anchors.length/sheet.columns):1;
      if (request.signal.aborted || !size || image.naturalWidth !== (sheet?.columns??3)*size || image.naturalHeight!==rows*size)
        throw new Error("Invalid pose");
      const source = new ImageSource({ resource: image, scaleMode: "nearest" });
      const texture = new Texture({ source, frame: new Rectangle(0, 0, size, size), dynamic: true });
      const next = new Sprite(texture);
      clear(a);
      a.body = layers.actors.addChild(next);
      a.displayed=expected.art;
      a.retry=0;
      a.label.dataset.painted = "";
      a.label.dataset.art="ready";
    } catch {
      if (a.pending !== request) return;
      if (a.label.dataset.art!=="denied")a.label.dataset.art="failed";
      a.retry=performance.now()+1200;
    } finally {
      clearTimeout(timeout);
      if (url) URL.revokeObjectURL(url);
    }
    a.pending = undefined;
    paint();
  }

  function remove(a: Actor) {
    a.pending?.abort();
    a.pending = undefined;
    clear(a);
    delete a.label.dataset.art;
    actors.delete(a.token.id);
  }

  function sync(next: SpriteView) {
    if(closed)return;
    view = next;
    const now=performance.now();
    const visible = new Set(next.visible);
    const present = new Set(next.tokens.filter(t=>visible.has(t.y*next.columns+t.x)).map(t=>t.id));
    for (const a of actors.values()) if (!present.has(a.token.id)) remove(a);
    for (const token of next.tokens) {
      if (!present.has(token.id)) continue;
      let a=actors.get(token.id);
      if (!a) {
        const label = canvas.parentElement?.querySelector<HTMLElement>('[data-actor="' + token.id + '"]');
        if (!label) continue;
        a={ token,label,gait:idle(),landed:now,retry:0 };
        actors.set(token.id,a);
      }
      const old = a.token;
      a.token = token;
      if(old!==token) {
        reconcile(a.gait,old,token,now,next.columns,!!next.wrap,visible,next.stopped||reduced.matches);
        if(token.mine&&!a.gait.queue.length&&(old.x!==token.x||old.y!==token.y))next.follow?.(token);
      }
      if(!token.sprite) {
        a.pending?.abort();
        a.pending=undefined;
        clear(a);
        a.label.dataset.art=token.denied?"denied":"none";
        continue;
      }
      // A private asset can be retained across facings only while its exact
      // composition remains authorized. No stale protected layer on a change.
      if(a.displayed&&!a.displayed.bundled&&a.displayed.identity!==token.art?.identity)clear(a);
      if (key(old)!==key(token)||(!a.pending&&(!a.body||a.retry)&&now>=a.retry))void refresh(a);
    }
    paint();
  }

  function resize() {
    if(closed)return;
    renderer.resize(Math.max(1, canvas.clientWidth), Math.max(1, canvas.clientHeight));
    paint();
  }
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();
  reduced.addEventListener("change", paint);
  return { sync, destroy() {
    closed=true;
    observer.disconnect();
    reduced.removeEventListener("change", paint);
    cancelAnimationFrame(frame);
    clearTimeout(timer);
    for (const actor of actors.values()) remove(actor);
    stage.destroy({children:true});
    renderer.destroy(false);
    canvas.width=1;
  }};
}
