// Each sheet starts with a 176×96 backdrop and has four rows of eight
// transparent 96×88 poses. Row zero loops. Rows one through three play once.
function scene(canvas: HTMLCanvasElement, offset: number) {
  const ctx = canvas.getContext("2d");
  const card = canvas.closest("article")!;
  const image = new Image();
  let ready = false;
  let reducedMotion = false;
  let idle = offset;
  let action = -1;
  let frame = -1;
  let playing = false;

  function paint(next: number) {
    if (!ctx || !ready || frame === next) return;
    frame = next;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, 176, 96, 0, 0, 176, 96);
    ctx.drawImage(image, next % 8 * 96, 96 + Math.floor(next / 8) * 88, 96, 88,
      40, 4, 96, 88);
    canvas.dataset.frame = String(frame);
  }

  function act() {
    if (playing && action < 0) action = 0;
  }
  image.onload = () => {
    canvas.hidden = false;
    ready = true;
    paint(reducedMotion ? 0 : idle);
  };
  image.onerror = () => { canvas.hidden = true; };
  if (!ctx) canvas.hidden = true;
  else image.src = "/dashboard/" + canvas.dataset.scene + ".webp";
  card.addEventListener("pointerenter", act);
  card.addEventListener("focusin", act);
  return {
    set(animate: boolean, reduced: boolean) {
      playing = animate;
      reducedMotion = reduced;
      if (reduced) {
        action = -1;
        paint(0);
      }
    },
    tick() {
      if (action >= 0) {
        paint(8 + action);
        if (++action === 24) action = -1;
      } else {
        idle = (idle + 1) % 8;
        paint(idle);
      }
    },
    dispose() {
      image.onload = image.onerror = null;
      card.removeEventListener("pointerenter", act);
      card.removeEventListener("focusin", act);
    },
  };
}

export function createPlayback(root: HTMLElement) {
  const scenes = new Map<Element, ReturnType<typeof scene>>();
  const visible = new Set<Element>();
  let timer: number | undefined;
  let enabled = false;

  function sync() {
    const run = enabled && !document.hidden && visible.size > 0;
    if (run && timer === undefined) {
      timer = window.setInterval(() => {
        if (!document.hidden) visible.forEach(node => scenes.get(node)?.tick());
      }, 125);
    } else if (!run && timer !== undefined) {
      window.clearInterval(timer);
      timer = undefined;
    }
  }

  const observer = new IntersectionObserver(entries => {
    for (const { target, isIntersecting } of entries) {
      if (isIntersecting) visible.add(target);
      else visible.delete(target);
    }
    sync();
  });
  root.querySelectorAll<HTMLCanvasElement>("canvas[data-scene]").forEach((node, i) => {
    scenes.set(node, scene(node, i * 3 % 8));
    observer.observe(node);
  });
  document.addEventListener("visibilitychange", sync);
  return {
    update(paused: boolean, reduced: boolean) {
      enabled = !paused && !reduced;
      scenes.forEach(item => item.set(enabled, reduced));
      sync();
    },
    dispose() {
      enabled = false;
      observer.disconnect();
      document.removeEventListener("visibilitychange", sync);
      window.clearInterval(timer);
      scenes.forEach(item => item.dispose());
      scenes.clear();
      visible.clear();
    },
  };
}
