// The elf: an original SVG character. Its pose follows the voice state:
// repos (resting), ecoute (listening pulse), reflexion (slow shimmer), parle (bob and mouth).
// States cross-fade into each other (screens.css, section "Elf"). With `driven`, the speaking pose
// follows the CSS variable --level (0..1) set by the parent from the audio level, instead of a loop.
// Every animation stops under prefers-reduced-motion; the state stays readable through opacity.

import type { ElfState } from "@/voice/useRealtimeElf";

export type ElfPose = ElfState | "repos";

export function Elf({
  pose = "repos",
  size = 220,
  title = "Le lutin",
  driven = false,
}: {
  pose?: ElfPose;
  size?: number;
  title?: string;
  driven?: boolean;
}) {
  return (
    <svg className={`elf elf--${pose}${driven ? " elf--driven" : ""}`} viewBox="0 0 240 260" width={size} height={(size * 260) / 240} role="img" aria-label={title}>
      <defs>
        <radialGradient id="elf-glow" cx="50%" cy="55%" r="50%">
          <stop offset="0" stopColor="#f5c25b" stopOpacity=".35" />
          <stop offset="1" stopColor="#f5c25b" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="elf-hat" x1="0" x2="1" y1="0" y2="1">
          <stop offset="0" stopColor="#d9584a" />
          <stop offset="1" stopColor="#8e2a20" />
        </linearGradient>
        <linearGradient id="elf-shimmer" x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#f9d98f" stopOpacity="0" />
          <stop offset=".5" stopColor="#f9d98f" stopOpacity=".38" />
          <stop offset="1" stopColor="#f9d98f" stopOpacity="0" />
        </linearGradient>
        <clipPath id="elf-head">
          <ellipse cx="120" cy="150" rx="52" ry="50" />
          <path d="M64 124c4-44 30-82 78-96 18 18 28 34 34 52l-22 6c-6-10-12-18-20-24-14 20-22 42-22 62z" />
        </clipPath>
      </defs>

      <circle className="elf__halo" cx="120" cy="150" r="110" fill="url(#elf-glow)" />

      {/* Listening rings */}
      <g className="elf__rings" fill="none" stroke="#f9d98f" strokeWidth="2">
        <path d="M34 128q-12 22 0 44" />
        <path d="M20 120q-18 30 0 60" />
        <path d="M206 128q12 22 0 44" />
        <path d="M220 120q18 30 0 60" />
      </g>

      <g className="elf__body">
        {/* Collar and tunic */}
        <path d="M70 250c2-40 22-62 50-62s48 22 50 62z" fill="#1f4d3a" />
        <path d="M80 200l40 22 40-22-8 18-32 14-32-14z" fill="#276049" />
        <circle cx="120" cy="232" r="7" fill="#f5c25b" />

        {/* Ears */}
        <path className="elf__ear elf__ear--l" d="M66 146c-26-6-38-22-40-34 16 4 34 12 46 22z" fill="#f2c9a8" />
        <path className="elf__ear elf__ear--r" d="M174 146c26-6 38-22 40-34-16 4-34 12-46 22z" fill="#f2c9a8" />

        {/* Face */}
        <ellipse cx="120" cy="150" rx="52" ry="50" fill="#f7d7bd" />
        <circle cx="94" cy="164" r="9" fill="#e06a5c" opacity=".35" />
        <circle cx="146" cy="164" r="9" fill="#e06a5c" opacity=".35" />
        <g className="elf__eyes" fill="#0b1d33">
          <ellipse cx="102" cy="146" rx="5" ry="6.5" />
          <ellipse cx="138" cy="146" rx="5" ry="6.5" />
        </g>
        <path className="elf__mouth elf__mouth--closed" d="M108 172q12 9 24 0" fill="none" stroke="#8e2a20" strokeWidth="3" strokeLinecap="round" />
        <ellipse className="elf__mouth elf__mouth--open" cx="120" cy="174" rx="9" ry="6" fill="#8e2a20" />

        {/* Hat */}
        <path d="M64 124c4-44 30-82 78-96 18 18 28 34 34 52l-22 6c-6-10-12-18-20-24-14 20-22 42-22 62z" fill="url(#elf-hat)" />
        <path d="M60 118c20-12 100-14 124 0 4 8 2 16-4 18-28-10-90-10-116 0-6-2-8-10-4-18z" fill="#f4f8ff" />
        <circle className="elf__pompom" cx="180" cy="84" r="12" fill="#f5c25b" />

        {/* Thinking shimmer: a slow band of light across the head */}
        <g clipPath="url(#elf-head)">
          <rect className="elf__shimmer" x="40" y="20" width="70" height="240" fill="url(#elf-shimmer)"/>
        </g>
      </g>

      {/* Thinking dots */}
      <g className="elf__dots" fill="#f9d98f">
        <circle cx="186" cy="40" r="5" />
        <circle cx="204" cy="28" r="6" />
        <circle cx="224" cy="14" r="7" />
      </g>
    </svg>
  );
}
