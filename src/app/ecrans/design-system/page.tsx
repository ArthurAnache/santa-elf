"use client";
// Design system showcase: every token and base component, read from tokens.css.

import { DEMO_SOURCE_NOM } from "@/catalog/adapters/demo";
import { Button, ConfidenceBadge, GlassCard, SourceTag } from "@/ui/components";
import { useSnowMode } from "@/ui/snow-context";
import type { SnowMode } from "@/ui/snow";

const COLORS = ["night-950", "night-900", "night-800", "night-700", "snow-50", "snow-200", "snow-400", "gold-300", "gold-500", "gold-700", "berry-400", "berry-500", "berry-700", "fir-300", "fir-500", "fir-700", "cream", "chart-1", "chart-2"];
const TYPE_SCALE: [string, "serif" | "sans"][] = [["5xl", "serif"], ["4xl", "serif"], ["3xl", "serif"], ["2xl", "serif"], ["xl", "serif"], ["lg", "sans"], ["md", "sans"], ["sm", "sans"], ["xs", "sans"]];
const RADII = ["sm", "md", "lg", "xl", "pill"];
const SHADOWS = ["shadow-sm", "shadow-md", "shadow-lg", "glow-gold"];
const SNOW_MODES: { value: SnowMode; label: string }[] = [
  { value: "auto", label: "Auto" },
  { value: "on", label: "Always" },
  { value: "off", label: "Off" },
];

export default function DesignSystemPage() {
  const { mode: snow, setMode: setSnow } = useSnowMode();
  return (
    <main className="screen ds">
      <header className="screen__head ui-rise">
        <span className="eyebrow">Design system</span>
        <h1>Tokens and components</h1>
        <p className="screen__lead">Everything comes from tokens.css. See DESIGN.md for the choices.</p>
      </header>

      <section className="stack" aria-labelledby="ds-btn">
        <h2 id="ds-btn">Buttons</h2>
        <div className="row">
          <Button>Listen to the answer</Button>
          <Button variant="secondary">Rephrase</Button>
          <Button disabled>Unavailable</Button>
        </div>
        <div className="row"><Button variant="validate">Confirm</Button></div>
      </section>

      <section className="stack" aria-labelledby="ds-badge">
        <h2 id="ds-badge">Badges and sources</h2>
        <div className="row">
          <ConfidenceBadge level="elevee" />
          <ConfidenceBadge level="moyenne" />
          <ConfidenceBadge level="faible" />
        </div>
        <div className="row">
          <SourceTag sourceNom={DEMO_SOURCE_NOM} dateReleveIso="2026-12-12T06:30:00+01:00" />
        </div>
      </section>

      <section className="stack" aria-labelledby="ds-card">
        <h2 id="ds-card">Frosted glass cards</h2>
        <div className="ds-cards">
          <GlassCard title="Simple card" footer={<ConfidenceBadge level="elevee" />}>
            Secondary text on frosted glass.
          </GlassCard>
          <GlassCard title="Interactive card" interactive tabIndex={0} footer={<Button variant="secondary">Details</Button>}>
            Lifts on hover, except with reduced motion.
          </GlassCard>
        </div>
      </section>

      <section className="stack" aria-labelledby="ds-snow">
        <h2 id="ds-snow">Snow</h2>
        <div className="row" role="radiogroup" aria-label="Snow mode">
          {SNOW_MODES.map((m) => (
            <Button key={m.value} variant={snow === m.value ? "primary" : "secondary"} role="radio" aria-checked={snow === m.value} onClick={() => setSnow(m.value)}>
              {m.label}
            </Button>
          ))}
        </div>
      </section>

      <section className="stack" aria-labelledby="ds-color">
        <h2 id="ds-color">Colours</h2>
        <div className="ds-swatches">
          {COLORS.map((c) => (
            <div key={c} className="ds-swatch">
              <div className="ds-swatch__chip" style={{ background: `var(--${c})` }} />
              <code>--{c}</code>
            </div>
          ))}
        </div>
      </section>

      <section className="stack" aria-labelledby="ds-type">
        <h2 id="ds-type">Typography</h2>
        {TYPE_SCALE.map(([size, family]) => (
          <div key={size} className="ds-type">
            <code>--text-{size}</code>
            <span style={{ fontSize: `var(--text-${size})`, fontFamily: `var(--font-${family})`, lineHeight: "var(--leading-tight)" }}>
              {family === "serif" ? "A clear night at the Pole" : "A crisp, readable interface"}
            </span>
          </div>
        ))}
      </section>

      <section className="stack" aria-labelledby="ds-space">
        <h2 id="ds-space">Spacing, radii, shadows</h2>
        {Array.from({ length: 9 }, (_, i) => (
          <div key={i} className="ds-space">
            <code>--space-{i + 1}</code>
            <div style={{ width: `var(--space-${i + 1})` }} />
          </div>
        ))}
        <div className="row">
          {RADII.map((r) => <div key={r} className="ds-shape" style={{ borderRadius: `var(--radius-${r})` }}><code>{r}</code></div>)}
        </div>
        <div className="row">
          {SHADOWS.map((s) => <div key={s} className="ds-shape" style={{ boxShadow: `var(--${s})` }}><code>{s}</code></div>)}
        </div>
      </section>
    </main>
  );
}
