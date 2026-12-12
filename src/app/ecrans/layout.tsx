"use client";
// Shell for member D's screens. They read the live session (src/session): the voice, the ideas,
// the prices and the cart are the real ones. Only the design-system page still shows src/mocks.

// The design system styles load here, not in the root layout, so they apply to /ecrans only
// and leave the main page's globals.css (member A's shell) untouched.
import "@/ui/tokens.css";
import "@/ui/images.css";
import "@/ui/base.css";
import "@/ui/components.css";
import "@/ui/screens.css";
import "./wiring.css";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { SnowProvider } from "@/ui/snow-context";
import { TransitionLink, TransitionProvider } from "@/ui/transitions";
import { FollowStory } from "./wiring";

const SCREENS = [
  { href: "/ecrans/accueil", label: "Home" },
  { href: "/ecrans/conversation", label: "Conversation" },
  { href: "/ecrans/recommandations", label: "Ideas" },
  { href: "/ecrans/carte", label: "Journey" },
  { href: "/ecrans/boule-a-neige", label: "Snow globe" },
  { href: "/ecrans/prix", label: "Prices" },
  { href: "/ecrans/panier", label: "Cart" },
  { href: "/ecrans/design-system", label: "Design system" },
];

export default function ScreensLayout({ children }: { children: ReactNode }) {
  const path = usePathname();
  return (
    <SnowProvider>
      <TransitionProvider>
      <div className="shell" lang="en">
        <header className="shell__bar">
          <TransitionLink className="shell__brand" href="/ecrans/accueil">
            The North Pole Voice Elf
          </TransitionLink>
          <nav className="shell__nav" aria-label="Screens">
            {SCREENS.map((s) => (
              <TransitionLink key={s.href} href={s.href} aria-current={path === s.href ? "page" : undefined}>
                {s.label}
              </TransitionLink>
            ))}
          </nav>
        </header>
        <FollowStory />
        {children}
      </div>
      </TransitionProvider>
    </SnowProvider>
  );
}
