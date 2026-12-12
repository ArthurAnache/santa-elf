"use client";
// Page transitions for the /ecrans screens.
//
// - Where the View Transitions API exists, navigation runs inside document.startViewTransition().
//   <html data-vt="..."> names the kind of transition; screens.css (section "Page transitions")
//   gives each kind its choreography through view-transition-name and ::view-transition-* rules.
// - Elsewhere, or under prefers-reduced-motion, the new screen fades and slides in with CSS
//   (<html data-enter>); under reduced motion that is a plain fade.
// - Nothing here is required for the screens to work: any error falls back to a plain navigation,
//   and a navigation that takes too long releases the transition after a timeout.
// - Each choreography stays under 600 ms. ::view-transition has pointer-events: none, so input is
//   never blocked, and a new navigation skips the running transition.

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  type AnchorHTMLAttributes,
  type MouseEvent,
  type ReactNode,
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useRef,
} from "react";

export type TransitionKind = "home-convo" | "convo-reco" | "reco-globe" | "globe-map" | "map-cart" | "default";

const FLOW: Record<string, TransitionKind> = {
  "/ecrans/accueil>/ecrans/conversation": "home-convo",
  "/ecrans/conversation>/ecrans/recommandations": "convo-reco",
  "/ecrans/recommandations>/ecrans/boule-a-neige": "reco-globe",
  "/ecrans/boule-a-neige>/ecrans/carte": "globe-map",
  "/ecrans/carte>/ecrans/panier": "map-cart",
};

/** The choreography for a move between two screens; any other move gets the default cross-fade. */
export function transitionKind(from: string, to: string): TransitionKind {
  return FLOW[`${from}>${to}`] ?? "default";
}

/** Longest wait for the new screen before the transition lets go (dev builds compile on demand). */
const COMMIT_TIMEOUT_MS = 1500;
/** Length of the CSS fallback entrance; the attribute is removed after it. */
const ENTER_MS = 360;

type NavigateOptions = {
  /** Runs before the transition starts (for example the sleigh reaching the parcel). Skipped under reduced motion. */
  before?: () => Promise<void>;
  /** Runs right before the old screen is captured (for example naming the chosen card). */
  prepare?: () => void;
};

type ViewTransitionLike = { finished: Promise<void>; ready: Promise<void>; skipTransition(): void };
type DocumentWithVT = Document & { startViewTransition?: (update: () => Promise<void>) => ViewTransitionLike };

const NavigateContext = createContext<(href: string, options?: NavigateOptions) => Promise<void>>(async () => {});

export function useTransitionNavigate() {
  return useContext(NavigateContext);
}

const prefersReducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function TransitionProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const path = usePathname();
  const pathRef = useRef(path);
  const commit = useRef<(() => void) | null>(null);
  const running = useRef<ViewTransitionLike | null>(null);
  const enterTimer = useRef(0);

  // A new screen has been committed: release a waiting view transition, or play the CSS entrance.
  useLayoutEffect(() => {
    if (pathRef.current === path) return;
    pathRef.current = path;
    if (commit.current) {
      commit.current();
      commit.current = null;
      return;
    }
    const root = document.documentElement;
    root.dataset.enter = prefersReducedMotion() ? "fade" : "slide";
    window.clearTimeout(enterTimer.current);
    enterTimer.current = window.setTimeout(() => delete root.dataset.enter, ENTER_MS);
  }, [path]);

  const navigate = useCallback(
    async (href: string, options: NavigateOptions = {}) => {
      const to = href.split(/[?#]/)[0];
      const from = pathRef.current;
      if (to === from && href === to) return;
      const reduced = prefersReducedMotion();
      const doc = document as DocumentWithVT;
      running.current?.skipTransition();

      if (options.before && !reduced) {
        try {
          await options.before();
        } catch {
          // The pre-animation is decoration only.
        }
      }

      if (reduced || typeof doc.startViewTransition !== "function") {
        router.push(href);
        return;
      }

      const root = document.documentElement;
      root.dataset.vt = transitionKind(from, to);
      try {
        options.prepare?.();
        const vt = doc.startViewTransition(
          () =>
            new Promise<void>((resolve) => {
              commit.current = resolve;
              window.setTimeout(resolve, COMMIT_TIMEOUT_MS);
              router.push(href);
            }),
        );
        running.current = vt;
        vt.ready.catch(() => {});
        vt.finished
          .catch(() => {})
          .finally(() => {
            if (running.current === vt) {
              running.current = null;
              delete root.dataset.vt;
            }
          });
      } catch {
        delete root.dataset.vt;
        commit.current = null;
        router.push(href);
      }
    },
    [router],
  );

  return <NavigateContext.Provider value={navigate}>{children}</NavigateContext.Provider>;
}

type TransitionLinkProps = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> & { href: string } & NavigateOptions;

/** A Link that navigates through the transition provider. Modified clicks keep the browser's behaviour. */
export function TransitionLink({ href, before, prepare, onClick, children, ...rest }: TransitionLinkProps) {
  const navigate = useTransitionNavigate();
  function handle(e: MouseEvent<HTMLAnchorElement>) {
    onClick?.(e);
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    void navigate(href, { before, prepare });
  }
  return (
    <Link href={href} onClick={handle} {...rest}>
      {children}
    </Link>
  );
}
