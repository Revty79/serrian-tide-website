"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";

/** Keep the same DOM and renderer in both modes. The popover top layer is a
 * viewport fallback even inside an ancestor with a CSS backdrop/filter. */
export function useAtlasWorkspace(root: RefObject<HTMLElement | null>) {
  const previousFocus = useRef<HTMLElement | null>(null);
  const previousScroll=useRef<{x:number;y:number}|null>(null);
  const relocation = useRef<{element:HTMLElement; marker:Comment}|null>(null);
  const [expanded, setExpanded] = useState(false), expandedRef = useRef(false);
  const exit = useCallback(async () => {
    const element = root.current;
    expandedRef.current = false;
    if (document.fullscreenElement === element) await document.exitFullscreen().catch(() => {});
    if (element?.hasAttribute("popover") && element.matches(":popover-open")) element.hidePopover();
    element?.removeAttribute("popover");
    if (relocation.current) { relocation.current.marker.replaceWith(relocation.current.element); relocation.current=null; }
    setExpanded(false);
    previousFocus.current?.focus({ preventScroll: true });
  }, [root]);
  const enter = useCallback(async () => {
    const element = root.current;
    if (!element || expandedRef.current) return;
    previousFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    previousScroll.current={x:window.scrollX,y:window.scrollY};
    expandedRef.current = true; setExpanded(true);
    try {
      if (!element.requestFullscreen) throw Error("Use viewport workspace");
      await element.requestFullscreen();
    } catch {
      if (!expandedRef.current || !element.isConnected) return;
      if (element.showPopover) { element.setAttribute("popover", "manual"); element.showPopover(); }
      else { const marker=document.createComment("Atlas embedded workspace");element.before(marker);relocation.current={element,marker};document.body.append(element); }
    }
    if(expandedRef.current)element.querySelector<HTMLElement>('[data-workspace-exit]')?.focus({ preventScroll: true });
  }, [root]);
  useEffect(() => {
    if (!expanded) return;
    const element = root.current!;
    const scroll = previousScroll.current??{ x: window.scrollX, y: window.scrollY }, overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const inactive: { element: HTMLElement; inert: boolean }[] = [];
    for (let branch: HTMLElement | null = element; branch?.parentElement; branch = branch.parentElement) {
      for (const sibling of branch.parentElement.children) if (sibling !== branch && sibling instanceof HTMLElement) { inactive.push({ element: sibling, inert: sibling.inert }); sibling.setAttribute("inert", ""); }
    }
    const keyboard = (event: KeyboardEvent) => {
      if (event.target instanceof Element && event.target.closest('dialog[open]')) return;
      if (event.key === "Escape") { event.preventDefault(); event.stopImmediatePropagation(); void exit(); return; }
      if (event.key !== "Tab") return;
      const focusable = [...element.querySelectorAll<HTMLElement>('button, input, select, textarea, a[href], summary, canvas, [tabindex="0"]')].filter(item => !item.closest('[inert]') && !item.matches(':disabled') && item.getClientRects().length);
      const first = focusable[0], last = focusable.at(-1);
      if (!first) { event.preventDefault(); element.focus(); return; }
      if (event.shiftKey && (document.activeElement === first || !element.contains(document.activeElement))) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && (document.activeElement === last || !element.contains(document.activeElement))) { event.preventDefault(); first.focus(); }
    };
    const fullscreen = () => { if (!document.fullscreenElement && !element.hasAttribute("popover")) void exit(); };
    document.addEventListener("keydown", keyboard, true);
    document.addEventListener("fullscreenchange", fullscreen);
    return () => {
      document.removeEventListener("keydown", keyboard, true); document.removeEventListener("fullscreenchange", fullscreen);
      for (const item of inactive) if (item.inert) item.element.setAttribute("inert", ""); else item.element.removeAttribute("inert");
      document.body.style.overflow = overflow;
      window.scrollTo(scroll.x, scroll.y);
    };
  }, [expanded, exit, root]);
  useEffect(() => () => { expandedRef.current = false; }, []);
  useLayoutEffect(()=>()=>{if(relocation.current){relocation.current.marker.replaceWith(relocation.current.element);relocation.current=null;}},[]);
  return { expanded, enter, exit };
}
