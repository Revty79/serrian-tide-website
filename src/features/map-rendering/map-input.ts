import type { MapPointer } from "./model";

type Position = { x: number; y: number };
// Atlas uses an unrotated, centered camera. Project from its exact center
// before flooring a cell. Inverting a renderer matrix can place a pointer
// at 31.999999999999996 instead of 32 after resizing a fitted canvas.
export function mapPointerPosition(
  cam:{width:number;height:number;scrollX:number;scrollY:number;zoom:number},
  box:{width:number;height:number}, x:number, y:number,
) {
  const halfX=cam.width/2,halfY=cam.height/2;
  return {
    x:cam.scrollX+halfX+(x-box.width/2)*(cam.width/box.width)/cam.zoom,
    y:cam.scrollY+halfY+(y-box.height/2)*(cam.height/box.height)/cam.zoom,
  };
}
type InputActions = {
  pointer(event: PointerEvent, phase: MapPointer["phase"]): void;
  pan(dx: number, dy: number): void;
  zoom(factor: number, at?: Position): void;
  fit(): void;
};

/** Canvas-local input. In particular, prevent native middle-click autoscroll
 * and abandon a gesture on exit instead of painting a captured outside path. */
export function installMapInput(canvas: HTMLCanvasElement, actions: InputActions, signal: AbortSignal) {
  const keys = new Set<string>(), pointers = new Map<number, PointerEvent>();
  let painting: number | undefined, panning: number | undefined;
  let previous: Position | undefined, pinch: (Position & { distance: number }) | undefined;
  let hover:PointerEvent|undefined;
  canvas.tabIndex = 0;
  canvas.setAttribute("aria-label", "Map canvas. Arrow keys or W A S D pan; Space-drag or middle-drag pans; plus and minus zoom; Home fits the map.");
  canvas.style.touchAction = "none";
  canvas.style.userSelect = "none";
  canvas.style.overscrollBehavior = "contain";
  const inside = (event: PointerEvent) => {
    const box = canvas.getBoundingClientRect();
    return event.clientX >= box.left && event.clientX < box.right && event.clientY >= box.top && event.clientY < box.bottom;
  };
  function cancel() {
    if (painting !== undefined) {
      const event = pointers.get(painting);
      painting = undefined;
      if (event) actions.pointer(event, "cancel");
    }else if(hover)actions.pointer(hover,"cancel");
    hover=undefined;
    panning = undefined; previous = undefined; pinch = undefined;
    const ids = [...pointers.keys()]; pointers.clear();
    for (const id of ids) if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
    keys.clear();
  }
  const listen = <K extends keyof HTMLElementEventMap>(name: K, fn: (event: HTMLElementEventMap[K]) => void) => canvas.addEventListener(name, fn as EventListener, { signal, passive: false });
  listen("contextmenu", event => event.preventDefault());
  listen("dragstart", event => event.preventDefault());
  listen("wheel", event => {
    event.preventDefault(); event.stopPropagation();
    const box = canvas.getBoundingClientRect(), delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? box.height : 1);
    actions.zoom(Math.exp(-Math.max(-1000, Math.min(1000, delta)) * .0015), { x: event.clientX - box.left, y: event.clientY - box.top });
  });
  listen("keydown", event => {
    if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "w", "a", "s", "d", " "].includes(key)) { event.preventDefault(); keys.add(key); }
    if (["+", "=", "-", "Home"].includes(key)) { event.preventDefault(); if (key === "Home") actions.fit(); else actions.zoom(key === "-" ? .8 : 1.25); }
    if (key === "Escape") cancel();
  });
  listen("keyup", event => keys.delete(event.key.length === 1 ? event.key.toLowerCase() : event.key));
  listen("blur", cancel);
  listen("pointerdown", event => {
    if (![0, 1].includes(event.button)) return;
    event.preventDefault();
    canvas.focus({ preventScroll: true });
    pointers.set(event.pointerId, event); canvas.setPointerCapture(event.pointerId);
    previous = { x: event.clientX, y: event.clientY };
    if (pointers.size > 1) {
      if (painting !== undefined) actions.pointer(pointers.get(painting)!, "cancel");
      painting = undefined; panning = undefined; pinch = undefined;
    } else if (event.button === 1 || keys.has(" ")) panning = event.pointerId;
    else { painting = event.pointerId; actions.pointer(event, "down"); }
  });
  listen("pointermove", event => {
    hover=event;
    if (!inside(event)) { if (pointers.has(event.pointerId)) cancel(); return; }
    if (!pointers.has(event.pointerId)) { if (!event.buttons) actions.pointer(event, "move"); return; }
    event.preventDefault();
    if (!event.buttons) { cancel(); return; }
    pointers.set(event.pointerId, event);
    if (pointers.size >= 2) {
      const [a, b] = [...pointers.values()];
      const now = { x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2, distance: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) };
      if (pinch) {
        const box = canvas.getBoundingClientRect();
        if (pinch.distance > 0) actions.zoom(now.distance / pinch.distance, { x: now.x - box.left, y: now.y - box.top });
        actions.pan(now.x - pinch.x, now.y - pinch.y);
      }
      pinch = now;
    } else if (panning === event.pointerId && previous) actions.pan(event.clientX - previous.x, event.clientY - previous.y);
    else if (painting === event.pointerId) actions.pointer(event, "move");
    previous = { x: event.clientX, y: event.clientY };
  });
  listen("pointerup", event => {
    if (!pointers.has(event.pointerId)) return;
    event.preventDefault();
    if (painting === event.pointerId) { painting = undefined; actions.pointer(event, inside(event) ? "up" : "cancel"); }
    hover=undefined;
    cancel();
  });
  listen("pointerleave", cancel);
  listen("pointercancel", cancel);
  listen("lostpointercapture", event => { if (pointers.has(event.pointerId)) cancel(); });
  window.addEventListener("blur", cancel, { signal });
  document.addEventListener("visibilitychange", () => { if (document.hidden) cancel(); }, { signal });
  signal.addEventListener("abort", cancel, { once: true });
  return { keys, cancel };
}
