"use client";

import { useEffect, useState, type MouseEvent } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";

const LINKS = [
  { href: "#try", label: "Try it" },
  { href: "#focus-room", label: "Focus room", featured: true },
  { href: "#how", label: "How it works" },
  { href: "#get", label: "Get it" },
];

/** Opens the scroll-to-expand hero (which locks scrolling until it's open), then scrolls to the section. */
export function goToSection(e: MouseEvent<HTMLAnchorElement>, hash: string) {
  const el = document.querySelector(hash);
  if (!el) return;
  e.preventDefault();
  window.dispatchEvent(new Event("undercurrent:expand"));
  setTimeout(() => el.scrollIntoView({ behavior: "smooth", block: "start" }), 80);
  history.replaceState(null, "", hash);
}

export function SiteNav() {
  const [solid, setSolid] = useState(false);
  useEffect(() => {
    const on = () => setSolid(window.scrollY > 40);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);

  return (
    <nav
      aria-label="Main"
      className={cn(
        "fixed inset-x-0 top-0 z-50 transition-colors duration-500",
        // Always a dark glass bar so the links read over the hero video; a touch darker once you scroll.
        "border-b border-white/10 backdrop-blur-xl",
        solid ? "bg-black/70" : "bg-black/50",
      )}
    >
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <Link href="/" className="font-display text-lg font-semibold tracking-tight text-white">Undercurrent</Link>
        <div className="hidden items-center gap-1 text-sm md:flex">
          {LINKS.map((l) => (
            <a key={l.href} href={l.href} onClick={(e) => goToSection(e, l.href)}
              className={cn(
                "flex items-center gap-2 rounded-full px-3.5 py-1.5 transition-colors",
                l.featured ? "bg-warm/15 text-warm ring-1 ring-warm/40 hover:bg-warm/25" : "text-white/85 hover:text-white",
              )}>
              {l.label}
              {l.featured && <span className="rounded-full bg-warm px-1.5 py-px text-[10px] font-semibold uppercase tracking-wider text-ink">New</span>}
            </a>
          ))}
        </div>
        <Link href="/focus" className="flex items-center gap-1.5 rounded-full bg-warm px-4 py-2 text-sm font-medium text-ink transition hover:brightness-110">
          Focus room <ArrowRight className="size-4" />
        </Link>
      </div>
    </nav>
  );
}
