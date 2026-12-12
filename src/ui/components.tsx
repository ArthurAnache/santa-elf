"use client";
// Base components of the design system. Styles live in components.css.

import { type ButtonHTMLAttributes, type HTMLAttributes, type ReactNode, useEffect, useRef } from "react";
import type { Proposition } from "@/contracts";
import { type SnowController, type SnowMode, createSnow } from "./snow";

type Confidence = Proposition["confiance"];

const CONFIDENCE_LABEL: Record<Confidence, string> = {
  elevee: "Confiance élevée",
  moyenne: "Confiance moyenne",
  faible: "Confiance faible",
};
const CONFIDENCE_CLASS: Record<Confidence, string> = { elevee: "high", moyenne: "medium", faible: "low" };

export function Button({
  variant = "primary",
  block = false,
  className = "",
  type = "button",
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" | "validate"; block?: boolean }) {
  const cls = ["btn", `btn--${variant}`, block && "btn--block", className].filter(Boolean).join(" ");
  return <button type={type} className={cls} {...rest} />;
}

export function GlassCard({
  title,
  footer,
  interactive = false,
  className = "",
  children,
  ...rest
}: Omit<HTMLAttributes<HTMLElement>, "title"> & { title?: ReactNode; footer?: ReactNode; interactive?: boolean }) {
  const cls = ["glass-card", interactive && "glass-card--interactive", className].filter(Boolean).join(" ");
  return (
    <article className={cls} {...rest}>
      {title && <h3 className="glass-card__title">{title}</h3>}
      {children && <div className="glass-card__body">{children}</div>}
      {footer && <footer className="glass-card__footer">{footer}</footer>}
    </article>
  );
}

export function ConfidenceBadge({ level }: { level: Confidence }) {
  return (
    <span className={`badge badge--${CONFIDENCE_CLASS[level]}`}>
      <span className="badge__dot" aria-hidden="true" />
      {CONFIDENCE_LABEL[level]}
    </span>
  );
}

const READING_DATE = new Intl.DateTimeFormat("fr-FR", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Paris",
});

/** Every price shows its source and reading date (CLAUDE.md rule 5). */
export function SourceTag({ sourceNom, dateReleveIso }: { sourceNom: string; dateReleveIso: string }) {
  return (
    <span className="source-tag">
      <span className="source-tag__label">Source</span>
      <span className="source-tag__name">{sourceNom}</span>
      <span className="source-tag__sep" aria-hidden="true">·</span>
      <time className="source-tag__date" dateTime={dateReleveIso}>
        relevé le {READING_DATE.format(new Date(dateReleveIso))}
      </time>
    </span>
  );
}

/** Mounts the snow canvas behind the page; cleans up on unmount. */
export function SnowLayer({ mode = "auto", zIndex = 0 }: { mode?: SnowMode; zIndex?: number }) {
  const ref = useRef<SnowController | null>(null);
  useEffect(() => {
    ref.current = createSnow({ mode, zIndex });
    return () => ref.current?.destroy();
    // Mode changes go through setMode below; zIndex is fixed for the layer's life.
  }, []);
  useEffect(() => {
    ref.current?.setMode(mode);
  }, [mode]);
  return null;
}
