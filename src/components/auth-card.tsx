"use client";

import Link from "next/link";
import type { KeyboardEvent, ReactNode } from "react";
import styles from "./auth-card.module.css";

const paths = [
  { href: "/login", label: "Login" },
  { href: "/register", label: "Create Account" },
  { href: "/forgot-password", label: "Recover" },
] as const;

// Keep real links for direct access, browser history and opening in a new tab.
function moveFocus(event: KeyboardEvent<HTMLAnchorElement>, index: number) {
  const count = paths.length;
  let next: number;
  switch (event.key) {
    case "ArrowLeft": next = (index + count - 1) % count; break;
    case "ArrowRight": next = (index + 1) % count; break;
    case "Home": next = 0; break;
    case "End": next = count - 1; break;
    default: return;
  }
  event.preventDefault();
  event.currentTarget.parentElement?.querySelectorAll("a")[next]?.focus();
}

type AuthCardProps = {
  current: (typeof paths)[number]["href"];
  title?: string;
  description?: string;
  children: ReactNode;
};

export function AuthCard({ current, title, description, children }: AuthCardProps) {
  return (
    <main className={styles.main}>
      <section className={styles.card} aria-label="Account access">
        <header className={styles.heading}>
          <h1><Link href="/" className="font-evanescent st-brand" aria-label="Serrian Tide home">SERRIAN TIDE</Link></h1>
          <p>Begin your journey</p>
        </header>
        <nav className={styles.tabs} aria-label="Account access">
          {paths.map(({ href, label }, index) => (
            <Link key={href} href={href} prefetch={false} aria-current={current === href ? "page" : undefined}
              onKeyDown={event => moveFocus(event, index)}>
              {label}
            </Link>
          ))}
        </nav>
        {title && <h2>{title}</h2>}
        {description && <p className={styles.notice}>{description}</p>}
        {children}
      </section>
    </main>
  );
}
