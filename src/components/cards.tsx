import Link from "next/link";
import type { ComponentPropsWithoutRef } from "react";

// Pathways owns the reference treatment. Keep navigation and content surfaces shared.
const cardSurface = "rounded-3xl border border-white/10 bg-black/35 shadow-2xl backdrop-blur-md";

export function CardPanel({ className = "", children, ...props }: ComponentPropsWithoutRef<"section">) {
  return <section {...props} className={`${cardSurface} p-7 ${className}`}>{children}</section>;
}

type NavigationCardProps = {
  href: string;
  title: string;
  subtitle: string;
  description: string;
  headingAs?: "h2" | "h3";
  ariaLabel?:string;
};

export function NavigationCard({ href, title, subtitle, description, headingAs: Heading = "h2",ariaLabel }: NavigationCardProps) {
  return <Link href={href} aria-label={ariaLabel} className={`${cardSurface} group flex min-h-[300px] min-w-0 flex-col justify-between p-7 transition duration-300 motion-safe:hover:-translate-y-1 hover:border-amber-300/40 hover:bg-black/45 hover:shadow-2xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-amber-300 motion-reduce:transition-none`}>
    <div>
      <div className="mb-6 inline-flex rounded-full border border-purple-400/20 bg-purple-500/10 px-3 py-1 text-xs tracking-[0.14em] text-purple-200">{subtitle}</div>
      <Heading className="font-sans text-3xl text-slate-100 transition group-hover:text-amber-200 motion-reduce:transition-none">{title}</Heading>
      <p className="mt-5 leading-7 text-slate-400">{description}</p>
    </div>
    <div className="mt-8 flex items-center justify-between">
      <span className="text-sm font-medium text-amber-200">Enter</span>
      <span aria-hidden="true" className="text-xl text-amber-200 transition motion-safe:group-hover:translate-x-1 motion-reduce:transition-none">→</span>
    </div>
  </Link>;
}
