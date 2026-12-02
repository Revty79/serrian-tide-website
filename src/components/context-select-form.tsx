"use client";

import Form from "next/form";
import type { ReactNode } from "react";

/** GET-only context navigation. Selecting an option applies it immediately. */
export function ContextSelectForm({ action, className, fallbackLabel, children }: {
  action: string;
  className?: string;
  fallbackLabel: string;
  children: ReactNode;
}) {
  return <Form action={action} className={className} onChange={(event) => {
    if (event.target instanceof HTMLSelectElement) event.currentTarget.requestSubmit();
  }}>
    {children}
    <noscript><button type="submit">{fallbackLabel}</button></noscript>
  </Form>;
}
