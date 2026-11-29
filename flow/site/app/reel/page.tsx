import type { Metadata } from "next";
import { Reel } from "@/components/reel";

export const metadata: Metadata = { title: "Undercurrent reel", robots: { index: false } };

/** The landing page promo, live. /reel?record waits for window.__startReel() so a recorder can start cleanly. */
export default function ReelPage() {
  return (
    <main className="flex min-h-dvh items-start justify-start bg-black">
      <Reel />
    </main>
  );
}
