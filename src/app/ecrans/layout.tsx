"use client";
// Shell for the mock-driven screens (member D). Every screen under /ecrans runs on
// src/mocks only: no API call except the "Valider" button on the cart screen.

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { SnowProvider } from "@/ui/snow-context";
import { TransitionLink, TransitionProvider } from "@/ui/transitions";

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
        {children}
      </div>
      </TransitionProvider>
    </SnowProvider>
  );
}
