"use client";
// Price history line chart. Each point keeps its source and reading date (tooltip and table).
// Real readings: --chart-1, solid with markers. Generated demo series: --chart-2, dashed, labelled.

import { useMemo, useState } from "react";
import type { HistoryPoint, PriceHistory } from "@/catalog/history";
import { formatEur } from "@/lib/money";
import { formatDay, formatDayTiny } from "./format";
import { useReducedMotion } from "./useReducedMotion";

const W = 760;
const H = 300;
const PAD = { l: 64, r: 104, t: 16, b: 36 };

const READING = new Intl.DateTimeFormat("fr-FR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" });

type Series = { key: "reel" | "demonstration"; name: string; points: HistoryPoint[] };

function niceTicks(min: number, max: number, count = 4): number[] {
  const step = Math.pow(10, Math.floor(Math.log10((max - min) / count)));
  const err = (max - min) / count / step;
  const s = step * (err >= 5 ? 10 : err >= 2 ? 5 : err >= 1 ? 2 : 1);
  const ticks: number[] = [];
  for (let v = Math.floor(min / s) * s; v <= max + s / 2; v += s) ticks.push(Math.round(v * 100) / 100);
  return ticks;
}

export function PriceHistoryChart({ history }: { history: PriceHistory }) {
  const reduced = useReducedMotion();
  const [hover, setHover] = useState<string | null>(null);
  const [table, setTable] = useState(false);

  const series: Series[] = useMemo(
    () =>
      [
        history.demonstration && { key: "demonstration" as const, name: "Démonstration", points: history.demonstration },
        { key: "reel" as const, name: "Relevés", points: history.reel },
      ].filter((s): s is Series => !!s && s.points.length > 0),
    [history],
  );

  const days = useMemo(() => [...new Set(series.flatMap((s) => s.points.map((p) => p.date)))].sort(), [series]);
  const values = series.flatMap((s) => s.points.map((p) => p.total_eur));
  const ticks = niceTicks(Math.min(...values) * 0.97, Math.max(...values) * 1.02);
  const yMin = ticks[0];
  const yMax = ticks.at(-1)!;
  const x = (d: string) => PAD.l + (days.indexOf(d) / Math.max(1, days.length - 1)) * (W - PAD.l - PAD.r);
  const y = (v: number) => PAD.t + (1 - (v - yMin) / (yMax - yMin)) * (H - PAD.t - PAD.b);
  const line = (pts: HistoryPoint[]) => pts.map((p, i) => `${i ? "L" : "M"}${x(p.date).toFixed(1)},${y(p.total_eur).toFixed(1)}`).join(" ");
  // Weekly ticks plus the last day; drop a weekly tick too close to the last one.
  const xTicks = days.filter((_, i) => i === days.length - 1 || (i % 7 === 0 && days.length - 1 - i >= 3));

  const hoverPoints = hover ? series.map((s) => ({ s, p: s.points.find((p) => p.date === hover) })).filter((e) => e.p) : [];

  function onMove(e: React.PointerEvent<SVGRectElement>) {
    const box = e.currentTarget.ownerSVGElement!.getBoundingClientRect();
    const sx = ((e.clientX - box.left) / box.width) * W;
    const i = Math.round(((sx - PAD.l) / (W - PAD.l - PAD.r)) * (days.length - 1));
    setHover(days[Math.max(0, Math.min(days.length - 1, i))]);
  }

  return (
    <figure className="chart">
      <div className="chart__head">
        <ul className="chart__legend" aria-label="Légende">
          {series.map((s) => (
            <li key={s.key}>
              <span className={`chart__swatch chart__swatch--${s.key}`} aria-hidden="true" />
              {s.name}
            </li>
          ))}
        </ul>
        <button type="button" className="btn btn--secondary chart__toggle" aria-pressed={table} onClick={() => setTable((t) => !t)}>
          {table ? "Voir le graphique" : "Voir le tableau"}
        </button>
      </div>

      {table ? (
        <div className="chart__table-wrap">
          <table className="chart__table">
            <caption className="visually-hidden">Historique des prix, frais de port compris</caption>
            <thead>
              <tr><th scope="col">Jour</th><th scope="col">Série</th><th scope="col">Total</th><th scope="col">Source</th><th scope="col">Relevé le</th></tr>
            </thead>
            <tbody>
              {series.flatMap((s) =>
                s.points.map((p) => (
                  <tr key={`${s.key}-${p.date}`}>
                    <td>{formatDay(p.date)}</td>
                    <td>{s.name}</td>
                    <td className="num">{formatEur(p.total_eur)}</td>
                    <td>{p.source_nom}</td>
                    <td>{READING.format(new Date(p.date_releve_iso))}</td>
                  </tr>
                )),
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="chart__plot">
          <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Historique des prix sur 30 jours, frais de port compris. Le tableau donne chaque valeur avec sa source.">
            {ticks.map((t) => (
              <g key={t}>
                <line x1={PAD.l} x2={W - PAD.r} y1={y(t)} y2={y(t)} className="chart__grid" />
                <text x={PAD.l - 10} y={y(t) + 4} textAnchor="end" className="chart__tick">{formatEur(t)}</text>
              </g>
            ))}
            {xTicks.map((d) => (
              <text key={d} x={x(d)} y={H - 10} textAnchor="middle" className="chart__tick">{formatDayTiny(d)}</text>
            ))}
            <line x1={PAD.l} x2={W - PAD.r} y1={H - PAD.b} y2={H - PAD.b} className="chart__axis" />

            {series.map((s) => (
              <path key={s.key} d={line(s.points)} pathLength={1} className={`chart__line chart__line--${s.key} ${reduced ? "" : "chart__line--draw"}`} />
            ))}
            {history.reel.map((p) => (
              <circle key={p.date} cx={x(p.date)} cy={y(p.total_eur)} r={4.5} className="chart__dot" />
            ))}

            {/* Direct labels at the line ends */}
            {series.map((s) => {
              const last = s.points.at(-1)!;
              const dy = s.key === "reel" ? -10 : 14;
              return (
                <text key={s.key} x={W - PAD.r + 10} y={y(last.total_eur) + dy} className="chart__end">
                  {s.name}
                </text>
              );
            })}

            {hover && (
              <g pointerEvents="none">
                <line x1={x(hover)} x2={x(hover)} y1={PAD.t} y2={H - PAD.b} className="chart__cross" />
                {hoverPoints.map(({ s, p }) => (
                  <circle key={s.key} cx={x(hover)} cy={y(p!.total_eur)} r={6} className={`chart__hover chart__hover--${s.key}`} />
                ))}
              </g>
            )}
            <rect x={PAD.l} y={PAD.t} width={W - PAD.l - PAD.r} height={H - PAD.t - PAD.b} fill="transparent" onPointerMove={onMove} onPointerLeave={() => setHover(null)} />
          </svg>

          {hover && hoverPoints.length > 0 && (
            <div className="chart__tip" style={{ left: `${(x(hover) / W) * 100}%` }} role="status">
              <p className="chart__tip-day">{formatDay(hover)}</p>
              {hoverPoints.map(({ s, p }) => (
                <div key={s.key} className="chart__tip-row">
                  <span className={`chart__swatch chart__swatch--${s.key}`} aria-hidden="true" />
                  <div>
                    <p><strong>{formatEur(p!.total_eur)}</strong> · {s.name}</p>
                    <p className="chart__tip-src">
                      {p!.source_nom} · relevé le {READING.format(new Date(p!.date_releve_iso))}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
      {history.libelle_demonstration && <figcaption className="chart__note">{history.libelle_demonstration}</figcaption>}
    </figure>
  );
}
