"use client";

import { useId, useRef, type ReactNode } from "react";
import styles from "./pixel-map-workspace.module.css";

export function PixelMapHelp({ topic, children }: { topic: string; children: ReactNode }) {
  const title = useId();
  const dialog = useRef<HTMLDialogElement>(null);

  return <>
    <button type="button" className={`st-button ${styles.helpButton}`} aria-label={`Help with ${topic}`} aria-haspopup="dialog"
      onClick={() => dialog.current?.showModal()}>
      <span aria-hidden="true">?</span>
    </button>
    <dialog ref={dialog} aria-labelledby={title} className={styles.helpDialog}>
      <h3 id={title}>{topic}</h3>
      <div className={styles.helpBody}>{children}</div>
      <button type="button" className="st-button is-primary" onClick={() => dialog.current?.close()} autoFocus>Close help</button>
    </dialog>
  </>;
}
