"use client";
// Design system showcase: every token and base component, read from tokens.css.

import { Button, ConfidenceBadge, GlassCard, SourceTag } from "@/ui/components";
import { useSnowMode } from "@/ui/snow-context";
import type { SnowMode } from "@/ui/snow";

const COLORS = ["night-950", "night-900", "night-800", "night-700", "snow-50", "snow-200", "snow-400", "gold-300", "gold-500", "gold-700", "berry-400", "berry-500", "berry-700", "fir-300", "fir-500", "fir-700", "cream", "chart-1", "chart-2"];
const TYPE_SCALE: [string, "serif" | "sans"][] = [["5xl", "serif"], ["4xl", "serif"], ["3xl", "serif"], ["2xl", "serif"], ["xl", "serif"], ["lg", "sans"], ["md", "sans"], ["sm", "sans"], ["xs", "sans"]];
const RADII = ["sm", "md", "lg", "xl", "pill"];
const SHADOWS = ["shadow-sm", "shadow-md", "shadow-lg", "glow-gold"];
const SNOW_MODES: { value: SnowMode; label: string }[] = [
  { value: "auto", label: "Auto" },
  { value: "on", label: "Toujours" },
  { value: "off", label: "Désactivée" },
];

export default function DesignSystemPage() {
  const { mode: snow, setMode: setSnow } = useSnowMode();
  return (
    <main className="screen ds">
      <header className="screen__head ui-rise">
        <span className="eyebrow">Design system</span>
        <h1>Tokens et composants</h1>
        <p className="screen__lead">Tout vient de tokens.css. Voir DESIGN.md pour les choix.</p>
      </header>

      <section className="stack" aria-labelledby="ds-btn">
        <h2 id="ds-btn">Boutons</h2>
        <div className="row">
          <Button>Écouter la réponse</Button>
          <Button variant="secondary">Reformuler</Button>
          <Button disabled>Indisponible</Button>
        </div>
        <div className="row"><Button variant="validate">Valider</Button></div>
      </section>

      <section className="stack" aria-labelledby="ds-badge">
        <h2 id="ds-badge">Badges et sources</h2>
        <div className="row">
          <ConfidenceBadge level="elevee" />
          <ConfidenceBadge level="moyenne" />
          <ConfidenceBadge level="faible" />
        </div>
        <div className="row">
          <SourceTag sourceNom="Démonstration (données fictives)" dateReleveIso="2026-12-12T06:30:00+01:00" />
        </div>
      </section>

      <section className="stack" aria-labelledby="ds-card">
        <h2 id="ds-card">Cartes en verre dépoli</h2>
        <div className="ds-cards">
          <GlassCard title="Carte simple" footer={<ConfidenceBadge level="elevee" />}>
            Texte secondaire sur verre dépoli.
          </GlassCard>
          <GlassCard title="Carte interactive" interactive tabIndex={0} footer={<Button variant="secondary">Détails</Button>}>
            Se soulève au survol, sauf en mouvement réduit.
          </GlassCard>
        </div>
      </section>

      <section className="stack" aria-labelledby="ds-snow">
        <h2 id="ds-snow">Neige</h2>
        <div className="row" role="radiogroup" aria-label="Mode de neige">
          {SNOW_MODES.map((m) => (
            <Button key={m.value} variant={snow === m.value ? "primary" : "secondary"} role="radio" aria-checked={snow === m.value} onClick={() => setSnow(m.value)}>
              {m.label}
            </Button>
          ))}
        </div>
      </section>

      <section className="stack" aria-labelledby="ds-color">
        <h2 id="ds-color">Couleurs</h2>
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
        <h2 id="ds-type">Typographie</h2>
        {TYPE_SCALE.map(([size, family]) => (
          <div key={size} className="ds-type">
            <code>--text-{size}</code>
            <span style={{ fontSize: `var(--text-${size})`, fontFamily: `var(--font-${family})`, lineHeight: "var(--leading-tight)" }}>
              {family === "serif" ? "Nuit claire au Pôle" : "Interface nette et lisible"}
            </span>
          </div>
        ))}
      </section>

      <section className="stack" aria-labelledby="ds-space">
        <h2 id="ds-space">Espacements, rayons, ombres</h2>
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
