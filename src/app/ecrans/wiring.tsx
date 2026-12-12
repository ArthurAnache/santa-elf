"use client";
// What connects member D's screens to the live session (src/session). Her screens were built on
// src/mocks; they now read the same shapes from useElfSession(). Nothing here changes her design.

import { usePathname } from "next/navigation";
import { type ReactNode, useEffect, useRef } from "react";
import { hostOf } from "@/components/elf/types";
import { useElfSession } from "@/session/ElfSession";
import { TransitionLink, useTransitionNavigate } from "@/ui/transitions";

export const SCREEN = {
  home: "/ecrans/accueil",
  conversation: "/ecrans/conversation",
  ideas: "/ecrans/recommandations",
  map: "/ecrans/carte",
  globe: "/ecrans/boule-a-neige",
  prices: "/ecrans/prix",
  cart: "/ecrans/panier",
} as const;

/** A screen link that carries the chosen idea: the screen it opens chooses it on arrival. */
export const withIdea = (href: string, cadeau: string) => `${href}?cadeau=${encodeURIComponent(cadeau)}`;

/** Demo sources are named "Démonstration (données fictives)…" by the catalogue (CLAUDE.md rule 6). */
export const isDemoSource = (sourceNom: string) => /^d[ée]monstration/i.test(sourceNom);

/** The snow globe stays on screen at least this long before the prices take over. */
const GLOBE_MIN_MS = 5000;

/**
 * Moves to the screen of what just happened in the story, so the screens follow the conversation.
 * Only when the voice or the rehearsal drives: after a button on a screen (story.fromScreen), the
 * user chose where to be, and nothing moves.
 */
export function FollowStory() {
  const { story } = useElfSession();
  const navigate = useTransitionNavigate();
  const path = usePathname();
  const pathRef = useRef(path);
  pathRef.current = path;
  const before = useRef(story);
  const globeAt = useRef(0);
  // Not cleared when the story changes again: the "prix" effect is followed at once by the end of
  // its tool, which must not cancel the move.
  const timer = useRef(0);

  useEffect(() => {
    const prev = before.current;
    before.current = story;
    if (prev === story || story.fromScreen) return;
    const go = (href: string, waitMs = 0) => {
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => {
        if (pathRef.current !== href) void navigate(href);
      }, waitMs);
    };
    const started = (nom: (typeof story.running)[number]) => story.running.includes(nom) && !prev.running.includes(nom);
    const afterGlobe = () => (pathRef.current === SCREEN.globe ? Math.max(0, GLOBE_MIN_MS - (Date.now() - globeAt.current)) : 0);

    if (started("recommander_cadeaux")) return go(SCREEN.conversation); // the reasoning streams there
    if (story.recommendation && story.recommendation !== prev.recommendation) return go(SCREEN.ideas, 1200);
    if (started("generer_boule_a_neige")) {
      globeAt.current = Date.now();
      return go(SCREEN.globe);
    }
    // Prices found, or a search that found nothing: the prices screen says which.
    const searched = story.pricesSearched && !prev.pricesSearched;
    if ((story.prices && story.prices !== prev.prices) || (searched && !story.prices)) return go(SCREEN.prices, afterGlobe());
    if (story.cart && story.cart.cart.id !== prev.cart?.cart.id) return go(SCREEN.cart, pathRef.current === SCREEN.prices ? 2500 : 0);
  }, [story, navigate]);

  // The user opened a tab while a move was waiting: their choice wins, the move is dropped.
  useEffect(() => () => window.clearTimeout(timer.current), [path]);
  return null;
}

/**
 * Chooses the idea named in ?cadeau= when the screen opens (snow globe, then prices). Read from
 * window.location, as the snow globe screen always did: no Suspense boundary needed.
 */
export function useIdeaFromUrl() {
  const { story, chooseIdea } = useElfSession();
  const ready = !!story.recipient;
  const current = story.globe.cadeau;
  useEffect(() => {
    const asked = new URLSearchParams(window.location.search).get("cadeau");
    if (asked && ready && asked !== current) void chooseIdea(asked);
    // On arrival only: the story changing afterwards must not choose the idea again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);
}

/** A screen whose step of the story has not happened yet: says so and points to the step before. */
export function Waiting({ eyebrow, title, children, href, cta }: { eyebrow: string; title: string; children: ReactNode; href?: string; cta?: string }) {
  return (
    <main className="screen">
      <header className="screen__head">
        <span className="eyebrow">{eyebrow}</span>
        <h1>{title}</h1>
      </header>
      <div className="waiting">
        <p className="screen__lead">{children}</p>
        {href && cta && <TransitionLink href={href} className="btn btn--primary">{cta}</TransitionLink>}
      </div>
    </main>
  );
}

/**
 * Link to the offer on the merchant's site. Only for an http(s) URL the source gave: demonstration
 * offers have none, and the screen says so instead of building a link (CLAUDE.md rule 5).
 */
export function MerchantLink({ url, vendeur, button = false }: { url?: string; vendeur: string; button?: boolean }) {
  if (!url || !/^https?:\/\//i.test(url)) return <span className="offer-link--none">No link: this offer has no merchant page</span>;
  return (
    <a className={button ? "btn btn--primary" : "offer-link"} href={url} target="_blank" rel="noopener noreferrer">
      View the offer at {vendeur} <span aria-hidden="true">↗</span>
      {!button && <span className="offer-link__host">{hostOf(url)}</span>}
      <span className="visually-hidden"> (opens in a new tab)</span>
    </a>
  );
}
