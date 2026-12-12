// @ts-check
/**
 * Fabriques DOM pour les composants de base (sans framework, sans réseau).
 * Les styles sont dans components.css.
 */

/** @typedef {"high" | "medium" | "low"} Confidence */

const CONFIDENCE_LABELS = /** @type {const} */ ({
  high: "Confiance élevée",
  medium: "Confiance moyenne",
  low: "Confiance faible",
});

/**
 * @param {{ label: string, variant?: "primary" | "secondary" | "validate", onClick?: (e: MouseEvent) => void, type?: "button" | "submit" }} opts
 */
export function createButton({ label, variant = "primary", onClick, type = "button" }) {
  const btn = document.createElement("button");
  btn.type = type;
  btn.className = `btn btn--${variant}`;
  btn.textContent = label;
  if (onClick) btn.addEventListener("click", onClick);
  return btn;
}

/** @param {Confidence} level */
export function createConfidenceBadge(level) {
  const badge = document.createElement("span");
  badge.className = `badge badge--${level}`;
  const dot = document.createElement("span");
  dot.className = "badge__dot";
  dot.setAttribute("aria-hidden", "true");
  badge.append(dot, CONFIDENCE_LABELS[level]);
  return badge;
}

const dateFormatter = new Intl.DateTimeFormat("fr-FR", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

/**
 * @param {{ source: string, date: Date, href?: string }} opts
 */
export function createSourceTag({ source, date, href }) {
  const tag = document.createElement("span");
  tag.className = "source-tag";

  const label = document.createElement("span");
  label.className = "source-tag__label";
  label.textContent = "Source";

  const name = document.createElement("span");
  name.className = "source-tag__name";
  if (href) {
    const a = document.createElement("a");
    a.href = href;
    a.rel = "noopener noreferrer";
    a.textContent = source;
    name.append(a);
  } else {
    name.textContent = source;
  }

  const sep = document.createElement("span");
  sep.className = "source-tag__sep";
  sep.setAttribute("aria-hidden", "true");
  sep.textContent = "·";

  const time = document.createElement("time");
  time.className = "source-tag__date";
  time.dateTime = date.toISOString();
  time.textContent = `relevé le ${dateFormatter.format(date)}`;

  tag.append(label, name, sep, time);
  return tag;
}
