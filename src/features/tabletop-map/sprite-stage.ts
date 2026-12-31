import { CanvasRenderer, Container, ImageSource, Rectangle, Sprite, Texture } from "pixi.js";

type Token = { id: number; x: number; y: number; sprite?: string };
export type SpriteView = {
  tokens: readonly Token[];
  camera: { x: number; y: number; zoom: number };
  stopped: boolean;
  visible: readonly number[];
  columns: number;
};
export type SpriteScene = { sync(view: SpriteView): void; destroy(): void };
type Actor = {
  token: Token;
  label: HTMLElement;
  pending?: AbortController;
  body?: Sprite;
  start: number;
  dx: number;
  dy: number;
};

// The terrain already has a Phaser surface. Use one transparent Canvas2D
// stage for all actors without reserving a second WebGL context.
export async function createScene(canvas: HTMLCanvasElement): Promise<SpriteScene> {
  const renderer = new CanvasRenderer();
  await renderer.init({ canvas, width: 1, height: 1, backgroundAlpha: 0,
    antialias: false, roundPixels: true, eventMode: "none" });
  const stage = new Container();
  const actors = new Map<number, Actor>();
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let view: SpriteView | undefined;
  let frame = 0;
  const stride = 260;

  function clear(a: Actor) {
    a.body?.destroy({ texture: true, textureSource: true });
    a.body = undefined;
    a.label.removeAttribute("data-painted");
    a.label.style.removeProperty("translate");
  }

  function paint() {
    cancelAnimationFrame(frame);
    if (!view) return;
    const { camera } = view;
    const cell = camera.zoom * 64;
    const size = Math.min(108, cell * .95);
    const now = performance.now();
    let active = false;
    for (const a of actors.values()) {
      const body = a.body;
      if (!body) continue;
      const progress = reduced.matches || view.stopped ? 1 : Math.min(1, (now - a.start) / stride);
      if (progress < 1) active = true;
      else a.start = -Infinity;
      const x = (1 - progress) * a.dx * cell;
      const y = (1 - progress) * a.dy * cell;
      a.label.style.translate = x + "px " + y + "px";
      body.position.set(renderer.width / 2 + (a.token.x + .5 - camera.x) * cell + x,
        renderer.height / 2 + (a.token.y + .5 - camera.y) * cell + y + size / 2);
      body.width = body.height = size * 1.45;
      const clip = body.texture.frame;
      const offset = clip.width * (progress < .5 ? 1 : progress < 1 ? 2 : 0);
      if (clip.x !== offset) {
        clip.x = offset;
        body.texture.update();
      }
    }
    renderer.render(stage);
    if (active) frame = requestAnimationFrame(paint);
  }

  // Fetch only the server-composited public pose. Never put authorized
  // images in Pixi's global URL cache. Superseded responses cannot win.
  async function refresh(a: Actor) {
    a.pending?.abort();
    const request = a.pending = new AbortController();
    const timer = setTimeout(() => request.abort(), 12000);
    let url: string | undefined;
    try {
      const response = await fetch(a.token.sprite!, {
        signal: request.signal, mode: "same-origin", cache: "no-store",
      });
      if (!response.ok) throw new Error("Pose unavailable");
      const image = new Image();
      url = URL.createObjectURL(await response.blob());
      image.src = url;
      await image.decode();
      if (a.pending !== request) return;
      const size = image.naturalHeight;
      if (request.signal.aborted || !size || image.naturalWidth !== 3 * size)
        throw new Error("Invalid pose");
      const source = new ImageSource({ resource: image, scaleMode: "nearest" });
      const texture = new Texture({ source, frame: new Rectangle(0, 0, size, size), dynamic: true });
      const next = new Sprite(texture);
      next.anchor.set(.5, 1);
      clear(a);
      a.body = stage.addChild(next);
      a.label.dataset.painted = "";
    } catch {
      if (a.pending !== request) return;
      clear(a);
    } finally {
      clearTimeout(timer);
      if (url) URL.revokeObjectURL(url);
    }
    a.pending = undefined;
    paint();
  }

  function remove(a: Actor) {
    a.pending?.abort();
    a.pending = undefined;
    clear(a);
    actors.delete(a.token.id);
  }

  function sync(next: SpriteView) {
    view = next;
    const visible = new Set(next.visible);
    const present = new Set(next.tokens.filter(t => t.sprite).map(t => t.id));
    for (const a of actors.values()) if (!present.has(a.token.id)) remove(a);
    for (const token of next.tokens) {
      if (!token.sprite) continue;
      const previous = actors.get(token.id);
      if (!previous) {
        const label = canvas.parentElement?.querySelector<HTMLElement>('[data-actor="' + token.id + '"]');
        if (!label) continue;
        const actor = { token, label, start: -Infinity, dx: 0, dy: 0 };
        actors.set(token.id, actor);
        void refresh(actor);
        continue;
      }
      const old = previous.token;
      const dx = old.x - token.x, dy = old.y - token.y;
      previous.token = token;
      // Never reconstruct unseen routes, diagonals across hidden corners,
      // map transfers or jumps from a pair of snapshots.
      if (dx || dy) {
        previous.dx = dx;
        previous.dy = dy;
        previous.start = Math.abs(dx) + Math.abs(dy) === 1 &&
          visible.has(old.y * next.columns + old.x) &&
          visible.has(token.y * next.columns + token.x) ? performance.now() : -Infinity;
      }
      if (!visible.has((token.y + previous.dy) * next.columns + token.x + previous.dx)
        || !visible.has(token.y * next.columns + token.x)) previous.start = -Infinity;
      if (old.sprite !== token.sprite) void refresh(previous);
    }
    paint();
  }

  function resize() {
    renderer.resize(Math.max(1, canvas.clientWidth), Math.max(1, canvas.clientHeight));
    paint();
  }
  function check() {
    if (!document.hidden) for (const actor of actors.values()) void refresh(actor);
  }
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();
  const timer = setInterval(check, 15000);
  window.addEventListener("focus", check);
  window.addEventListener("tabletop-outfit", check);
  reduced.addEventListener("change", paint);
  return { sync, destroy() {
    observer.disconnect();
    clearInterval(timer);
    window.removeEventListener("focus", check);
    window.removeEventListener("tabletop-outfit", check);
    reduced.removeEventListener("change", paint);
    cancelAnimationFrame(frame);
    for (const actor of actors.values()) remove(actor);
    stage.destroy();
    renderer.destroy(false);
  }};
}
