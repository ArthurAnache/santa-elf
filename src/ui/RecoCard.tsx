"use client";
// One recommendation card: framed visual for its category, a subtle tilt toward the cursor
// (mouse and trackpad only, never on touch, off under reduced motion), and the move to the snow globe.

import Image, { type StaticImageData } from "next/image";
import { type PointerEvent, type ReactNode, useRef } from "react";
import { TransitionLink } from "./transitions";

const MAX_TILT_DEG = 4;

const canTilt = () =>
  window.matchMedia("(hover: hover) and (pointer: fine)").matches &&
  !window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Names the chosen card for the view transition and computes how far it must grow to cover the screen. */
function prepareExpand(el: HTMLElement | null) {
  if (!el) return;
  const box = el.getBoundingClientRect();
  const root = document.documentElement.style;
  root.setProperty("--card-dx", `${window.innerWidth / 2 - (box.left + box.width / 2)}px`);
  root.setProperty("--card-dy", `${window.innerHeight / 2 - (box.top + box.height / 2)}px`);
  root.setProperty("--card-scale", Math.max(window.innerWidth / box.width, window.innerHeight / box.height).toFixed(2));
  el.style.setProperty("view-transition-name", "chosen-card");
}

export function RecoCard({
  image,
  eager,
  enterDelayMs,
  globeHref,
  children,
}: {
  image: StaticImageData;
  eager: boolean;
  enterDelayMs: number;
  globeHref: string;
  children: ReactNode;
}) {
  const card = useRef<HTMLDivElement>(null);
  const frame = useRef(0);

  function onMove(e: PointerEvent<HTMLDivElement>) {
    if (e.pointerType !== "mouse" || !canTilt()) return;
    const el = e.currentTarget;
    const box = el.getBoundingClientRect();
    const px = (e.clientX - box.left) / box.width - 0.5;
    const py = (e.clientY - box.top) / box.height - 0.5;
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      el.style.setProperty("--ry", `${(px * 2 * MAX_TILT_DEG).toFixed(2)}deg`);
      el.style.setProperty("--rx", `${(-py * 2 * MAX_TILT_DEG).toFixed(2)}deg`);
    });
  }
  function onLeave(e: PointerEvent<HTMLDivElement>) {
    cancelAnimationFrame(frame.current);
    e.currentTarget.style.setProperty("--rx", "0deg");
    e.currentTarget.style.setProperty("--ry", "0deg");
  }

  return (
    <li className="reco-slot reco-enter" style={{ animationDelay: `${enterDelayMs}ms` }}>
      <div ref={card} className="glass-card reco tilt" onPointerMove={onMove} onPointerLeave={onLeave}>
        <div className="reco__frame">
          <Image src={image} alt="" fill loading={eager ? "eager" : "lazy"} sizes="(max-width: 640px) 90vw, 340px" />
        </div>
        {children}
        <TransitionLink
          href={globeHref}
          className="btn btn--secondary btn--block"
          prepare={() => prepareExpand(card.current)}
        >
          La voir en boule à neige
        </TransitionLink>
      </div>
    </li>
  );
}
