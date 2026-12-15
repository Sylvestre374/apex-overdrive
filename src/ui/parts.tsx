import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { LANGS, tr } from "../i18n";
import { DAILY_REWARDS, redeemValue, type Lang, type SaveData, type Settings } from "../game/data";
import type { Gyro } from "../gyro";

export const fmt = (ms: number | null): string => {
  if (ms === null || !isFinite(ms) || ms <= 0) return "--:--.---";
  const m = Math.floor(ms / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}.${String(Math.floor(ms % 1000)).padStart(3, "0")}`;
};

const ICON_PATHS: Record<string, ReactNode> = {
  flag: (<><path d="M4 21V4" /><path d="M4 4h13l-2.5 4L17 12H4" /></>),
  wrench: (<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" />),
  lock: (<><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></>),
  gift: (<><polyline points="20 12 20 22 4 22 4 12" /><rect x="2" y="7" width="20" height="5" /><line x1="12" y1="22" x2="12" y2="7" /><path d="M12 7H7.5a2.5 2.5 0 0 1 0-5C11 2 12 7 12 7z" /><path d="M12 7h4.5a2.5 2.5 0 0 0 0-5C13 2 12 7 12 7z" /></>),
  gear: (<><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" /></>),
  gem: (<><path d="M6 3h12l4 6-10 12L2 9l4-6z" /><path d="M11 3 8 9l4 12 4-12-3-6" /><path d="M2 9h20" /></>),
};

/** Icônes d'interface (style filaire cohérent, remplace les emoji système) */
export function Icon({ name, size = 18, className }: { name: keyof typeof ICON_PATHS; size?: number; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      className={`icon icon-${name}${className ? " " + className : ""}`}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {ICON_PATHS[name]}
    </svg>
  );
}

export function Star({ on }: { on: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className={on ? "star on" : "star"} aria-hidden="true">
      <path d="M12 2l2.9 6.3 6.9.8-5.1 4.7 1.4 6.8L12 17.2 5.9 20.6l1.4-6.8L2.2 9.1l6.9-.8z" />
    </svg>
  );
}

/** Logo APEX : « A » de course penché, barre = route avec bandes centrales (source : public/icons/logo.svg) */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 512 512" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="apx-bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#1d2836" />
          <stop offset="1" stopColor="#090d14" />
        </linearGradient>
        <linearGradient id="apx-fa" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ff8a1f" />
          <stop offset="0.55" stopColor="#ff3b2f" />
          <stop offset="1" stopColor="#d40812" />
        </linearGradient>
      </defs>
      <rect width="512" height="512" rx="112" fill="url(#apx-bg)" />
      <g opacity="0.05" fill="#ffffff" transform="rotate(-24 256 256)">
        <rect x="-80" y="52" width="672" height="14" />
        <rect x="-80" y="106" width="672" height="14" />
        <rect x="-80" y="160" width="672" height="14" />
      </g>
      <g transform="translate(256 268) skewX(-8) translate(-256 -268)">
        <path d="M256 96 L420 440 L326 440 L256 278 L186 440 L92 440 Z" fill="url(#apx-fa)" />
        <rect x="132" y="330" width="248" height="34" rx="8" fill="#0b0f16" stroke="#ffffff" strokeOpacity="0.16" strokeWidth="2" />
        <g fill="#f2f0e6">
          <rect x="150" y="342" width="34" height="10" rx="3" />
          <rect x="200" y="342" width="34" height="10" rx="3" />
          <rect x="250" y="342" width="34" height="10" rx="3" />
          <rect x="300" y="342" width="34" height="10" rx="3" />
        </g>
      </g>
      <g fill="#ffffff">
        <path d="M64 150 L128 132 L136 156 L72 174 Z" opacity="0.85" />
        <path d="M64 196 L112 182 L120 206 L72 220 Z" opacity="0.5" />
        <path d="M64 242 L96 233 L104 257 L72 266 Z" opacity="0.28" />
      </g>
    </svg>
  );
}

export type CoachPose = "idle" | "talk" | "point" | "cheer";

/** Coach du tutoriel : ingénieure de course (queue de cheval, casque-micro, blouson d'écurie).
 *  Posture pilotée par `pose` : idle (écoute), talk (parle), point (montre), cheer (acclame avec le drapeau). */
export function Coach({ pose = "idle" }: { pose?: CoachPose }) {
  return (
    <svg viewBox="0 0 96 96" className={`coach coach-${pose}`} aria-hidden="true">
      <defs>
        <linearGradient id="coach-suit" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#31405a" />
          <stop offset="1" stopColor="#161d29" />
        </linearGradient>
        <linearGradient id="coach-hair" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#5a3a28" />
          <stop offset="1" stopColor="#38231a" />
        </linearGradient>
      </defs>
      <circle cx="48" cy="48" r="46" fill="#131a26" stroke="#ff2b33" strokeWidth="2.5" />
      <circle cx="48" cy="48" r="40" fill="#1a2331" opacity="0.7" />
      <g className="coach-body">
        {/* queue de cheval derrière l'épaule */}
        <path className="coach-tail" d="M64 30 C74 34 76 50 70 62 C67 67 62 66 63 60 C65 50 64 40 60 34 Z" fill="url(#coach-hair)" />
        {/* bras gauche (à l'écran : à droite du buste) */}
        <path d="M76 70 C80 76 82 84 81 92 L72 92 C72 84 71 78 68 74 Z" fill="url(#coach-suit)" />
        <circle cx="76.5" cy="91" r="4.2" fill="#e8b48c" />
        {/* bras droit : posture « montre » tendue vers le texte, sinon le long du corps */}
        {pose === "point" ? (
          <g className="coach-arm">
            <path d="M20 68 L4 56 L8 50 L24 62 Z" fill="url(#coach-suit)" />
            <circle cx="6" cy="53" r="4.2" fill="#e8b48c" />
          </g>
        ) : pose === "cheer" ? (
          <g className="coach-arm">
            {/* drapeau à damier brandi */}
            <rect x="6" y="18" width="3" height="34" rx="1.5" fill="#c9c5ba" />
            <g className="coach-flag">
              {[0, 1, 2, 3].map((r) => [0, 1, 2].map((c) => (
                <rect key={`${r}-${c}`} x={9 + c * 7} y={12 + r * 7} width="7" height="7" fill={(r + c) % 2 === 0 ? "#14161a" : "#f2f0e6"} />
              )))}
            </g>
            <path d="M22 66 L12 44 L18 41 L28 62 Z" fill="url(#coach-suit)" />
            <circle cx="15" cy="42.5" r="4.2" fill="#e8b48c" />
          </g>
        ) : (
          <path d="M20 70 C16 76 14 84 15 92 L24 92 C24 84 25 78 28 74 Z" fill="url(#coach-suit)" />
        )}
        {/* épaules : blouson d'écurie */}
        <path d="M14 92 C16 72 30 62 48 62 C66 62 80 72 82 92 Z" fill="url(#coach-suit)" />
        <path d="M40 62 L48 74 L56 62 Z" fill="#0d131d" />
        <rect x="30" y="78" width="36" height="3.5" rx="1.7" fill="#ff2b33" />
        <rect x="36" y="85" width="24" height="3" rx="1.5" fill="#4fc3ff" opacity="0.8" />
        <circle cx="69" cy="80" r="4.5" fill="#f2f0e6" opacity="0.9" />
        <path d="M66.5 80 L71.5 80 M69 77.5 L69 82.5" stroke="#ff2b33" strokeWidth="1.6" />
        {/* cou */}
        <rect x="42" y="52" width="12" height="12" rx="4" fill="#e8b48c" />
        {/* tête */}
        <path d="M34 38 C34 27 40 21 48 21 C56 21 62 27 62 38 C62 47 57 54 48 54 C39 54 34 47 34 38 Z" fill="#eec39a" />
        {/* frange + cheveux */}
        <path d="M33 36 C32 22 41 15 48 15 C56 15 64 22 63 36 C60 28 54 24 48 25 C41 26 36 29 33 36 Z" fill="url(#coach-hair)" />
        {/* boucle d'oreille */}
        <circle cx="34" cy="46" r="1.8" fill="#ffd23c" />
        {/* oreille + casque audio */}
        <rect x="27" y="37" width="10" height="14" rx="5" fill="#141a24" />
        <rect x="29" y="39" width="6" height="10" rx="3" fill="#ff2b33" opacity="0.85" />
        {/* arc du casque-micro */}
        <path d="M28 38 C30 18 66 18 68 38" stroke="#141a24" strokeWidth="4" fill="none" strokeLinecap="round" />
        {/* perche du micro */}
        <g className="coach-mic">
          <path d="M31 47 C33 57 40 61 47 60" stroke="#141a24" strokeWidth="3" fill="none" strokeLinecap="round" />
          <circle cx="48.5" cy="60" r="4" fill="#141a24" />
          <circle cx="48.5" cy="60" r="1.6" fill="#4fc3ff" />
        </g>
        {/* yeux avec cils */}
        <g className="coach-eyes">
          <ellipse cx="42" cy="40" rx="2.6" ry="3" fill="#20242c" />
          <ellipse cx="54" cy="40" rx="2.6" ry="3" fill="#20242c" />
          <circle cx="42.8" cy="39" r="0.9" fill="#f2f0e6" />
          <circle cx="54.8" cy="39" r="0.9" fill="#f2f0e6" />
          <path d="M39 36.5 C41 35 43 35 45 36.5 M51 36.5 C53 35 55 35 57 36.5" stroke="#38231a" strokeWidth="1.6" fill="none" strokeLinecap="round" />
        </g>
        {/* bouche : animée quand elle parle */}
        {pose === "talk" ? (
          <ellipse className="coach-mouth" cx="48" cy="49.5" rx="4" ry="2.4" fill="#a5483d" />
        ) : (
          <path d="M43 49 C46 51.5 51 51.5 53.5 49" stroke="#b5714a" strokeWidth="1.8" fill="none" strokeLinecap="round" />
        )}
      </g>
    </svg>
  );
}

export function Hand() {
  return (
    <svg viewBox="0 0 48 56" className="hand" aria-hidden="true">
      <path d="M18 4c3 0 5 2 5 5v16l3-2c2-1 5 0 5 3l7-1c3 0 5 3 4 6l-3 14c-1 4-4 7-8 7H24c-3 0-6-2-8-5L6 33c-1-2 0-5 3-5 2 0 4 1 5 3V9c0-3 2-5 4-5z" fill="#f2f0e6" stroke="#0a0e14" strokeWidth="2" strokeLinejoin="round" />
    </svg>
  );
}

/** Route devant : tracé en vue de dessus, la voiture est en bas */
export function RoadGlyph({ pts }: { pts: number[] }) {
  if (!pts.length) return null;
  const P: string[] = [];
  for (let i = 0; i + 1 < pts.length; i += 2) {
    const x = 50 + pts[i] * 0.9;
    const y = 58 - pts[i + 1] * 0.32;
    P.push(`${Math.max(4, Math.min(96, x)).toFixed(1)},${Math.max(4, y).toFixed(1)}`);
  }
  const d = P.join(" ");
  return (
    <svg viewBox="0 0 100 64" className="roadglyph" aria-hidden="true">
      <polyline points={d} className="rg-edge" />
      <polyline points={d} className="rg-line" />
      <path d="M50 62 L45 54 L55 54 Z" fill="#ff2b33" />
    </svg>
  );
}

type Racer = { c: string; d: number; b: string; du: number; w: string; kind: "f1" | "gt" | "rally" | "proto" };

/* scène de course : 4 voitures distinctes qui roulent en continu à des vitesses différentes —
   les écarts de durée créent des dépassements naturels au fil du chargement */
const RACE_CARS: Racer[] = [
  { c: "#e10600", d: 0, b: "16%", du: 5.6, w: "i2-f1", kind: "f1" },
  { c: "#2f8cff", d: 1.4, b: "30%", du: 4.4, w: "i2-gt", kind: "gt" },
  { c: "#f5b301", d: 2.9, b: "9%", du: 6.8, w: "i2-rally", kind: "rally" },
  { c: "#f2f0e6", d: 4.3, b: "23%", du: 5.0, w: "i2-proto", kind: "proto" },
];

function RacerSvg({ kind, c }: { kind: Racer["kind"]; c: string }) {
  if (kind === "f1") {
    return (
      <svg className="i2-racer" viewBox="0 0 220 56">
        <path d="M8 36 L60 34 L90 30 L130 30 L170 34 L206 36 L206 42 L8 42 Z" fill={c} />
        <path d="M96 30 L124 30 L134 18 L104 18 Z" fill={c} />
        <path d="M108 14 L118 14 L122 19 L106 19 Z" fill="#0b0f16" />
        <path d="M196 26 L214 26 L214 38 L196 38 Z" fill={c} />
        <path d="M4 32 L26 32 L26 40 L4 40 Z" fill={c} />
        <circle cx="52" cy="40" r="12" fill="#0b0f16" /><circle cx="52" cy="40" r="5" fill="#3a4150" />
        <circle cx="164" cy="40" r="12" fill="#0b0f16" /><circle cx="164" cy="40" r="5" fill="#3a4150" />
      </svg>
    );
  }
  if (kind === "gt") {
    return (
      <svg className="i2-racer" viewBox="0 0 220 56">
        <path d="M4 40 L28 26 L70 22 L104 6 L152 8 L188 28 L214 34 L214 42 L4 42 Z" fill={c} />
        <path d="M106 9 L148 10 L172 27 L92 26 Z" fill="#0b0f16" />
        <path d="M176 20 L214 20 L214 26 L182 26 Z" fill={c} />
        <circle cx="56" cy="43" r="11" fill="#0b0f16" /><circle cx="168" cy="43" r="11" fill="#0b0f16" />
      </svg>
    );
  }
  if (kind === "rally") {
    return (
      <svg className="i2-racer" viewBox="0 0 220 56">
        <path d="M4 42 L8 24 L34 22 L58 8 L128 8 L150 24 L212 28 L214 42 L4 42 Z" fill={c} />
        <path d="M62 11 L104 11 L112 23 L54 23 Z" fill="#0b0f16" />
        <path d="M40 20 L60 20 L60 26 L40 26 Z" fill="#f5efd8" opacity="0.9" />
        <rect x="184" y="14" width="26" height="6" rx="2" fill="#0b0f16" />
        <circle cx="52" cy="43" r="12" fill="#0b0f16" /><circle cx="170" cy="43" r="12" fill="#0b0f16" />
      </svg>
    );
  }
  return (
    <svg className="i2-racer" viewBox="0 0 220 56">
      <path d="M2 40 L20 30 L58 26 L92 10 L148 10 L182 28 L216 34 L216 42 L2 42 Z" fill={c} />
      <path d="M96 12 L142 12 L166 27 L86 26 Z" fill="#10151f" />
      <path d="M2 36 L2 30 L14 30 L14 36 Z" fill={c} />
      <circle cx="54" cy="43" r="11" fill="#0b0f16" /><circle cx="172" cy="43" r="11" fill="#0b0f16" />
    </svg>
  );
}

/** scène de course animée (ouverture et écran de chargement) : voitures qui se dépassent */
export function PassingCars({ loop }: { loop?: boolean }) {
  return (
    <div className={`i2-scene${loop ? " loop" : ""}`} aria-hidden="true">
      <div className="i2-road"><i /><i /><i /><i /><i /></div>
      {RACE_CARS.map((r, k) => (
        <div key={k} className={`i2-lane ${r.w}`} style={{ bottom: r.b, animationDelay: `${r.d}s`, animationDuration: `${r.du}s`, filter: `drop-shadow(0 0 12px ${r.c})` }}>
          <RacerSvg kind={r.kind} c={r.c} />
        </div>
      ))}
    </div>
  );
}

/** voiture de profil pour la ligne de chargement : roues avec rayons qui tournent (CSS .ld-wheel) */
export function CarSide() {
  return (
    <svg viewBox="0 0 64 26" aria-hidden="true">
      <path d="M3 17 L9 11 L20 9 L28 4 L44 4 L53 10 L61 13 L61 17 Z" fill="#e10600" />
      <path d="M28 5 L42 5 L48 9 L26 9 Z" fill="#0d1117" />
      <path d="M9 12 L20 10.2 M44 5.4 L52 10.6" stroke="#7a120c" strokeWidth="1.2" />
      <g className="ld-wheel">
        <circle cx="16" cy="18" r="5.4" fill="#101318" stroke="#2a303a" strokeWidth="1" />
        <circle cx="16" cy="18" r="2" fill="#9aa0a8" />
        <path d="M16 13.6 V22.4 M11.6 18 H20.4" stroke="#5c6470" strokeWidth="1.1" />
      </g>
      <g className="ld-wheel">
        <circle cx="48" cy="18" r="5.4" fill="#101318" stroke="#2a303a" strokeWidth="1" />
        <circle cx="48" cy="18" r="2" fill="#9aa0a8" />
        <path d="M48 13.6 V22.4 M43.6 18 H52.4" stroke="#5c6470" strokeWidth="1.1" />
      </g>
    </svg>
  );
}

export function TurnSign({ dir, sharp }: { dir: number; sharp: boolean }) {
  return (
    <div className={`turn-sign ${sharp ? "sharp" : ""}`} style={{ transform: `rotate(45deg)` }}>
      <svg viewBox="0 0 24 24" style={{ transform: "rotate(-45deg)" }}>
        <path d={dir < 0 ? "M15 5 L7 12 L15 19" : "M9 5 L17 12 L9 19"} fill="none" stroke="#111" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </div>
  );
}

function Slider({ label, value, onChange, lang }: { label: string; value: number; onChange: (v: number) => void; lang: Lang }) {
  return (
    <div className="set-row">
      <button className={`mute ${value === 0 ? "off" : ""}`} onClick={() => onChange(value === 0 ? 0.8 : 0)} aria-label={tr(lang, label)}>
        {value === 0 ? "✕" : label === "music" ? "♫" : "♪"}
      </button>
      <span className="set-label">{tr(lang, label)}</span>
      <input type="range" min={0} max={1} step={0.05} value={value} onChange={(e) => onChange(Number(e.target.value))} />
    </div>
  );
}

function Range({ label, value, min, max, step, onChange, lang }: { label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void; lang: Lang }) {
  return (
    <div className="set-row">
      <span className="set-label">{tr(lang, label)}</span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} aria-label={tr(lang, label)} />
      <b className="set-val">{Math.round(value * 100)} %</b>
    </div>
  );
}

function Seg<T extends string>({ value, opts, onChange }: { value: T; opts: { id: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="seg">
      {opts.map((o) => (
        <button key={o.id} className={o.id === value ? "on" : ""} onClick={() => onChange(o.id)}>{o.label}</button>
      ))}
    </div>
  );
}

type SetTab = "general" | "controls" | "language" | "privacy";

function KeyCap({ k, kind, wide }: { k: string; kind?: string; wide?: boolean }) {
  return <span className={`kcap ${kind ?? ""} ${wide ? "wide" : ""}`}>{k}</span>;
}

export function CountUp({ value, ms = 900 }: { value: number; ms?: number }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    let raf = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      const k = Math.min(1, (now - t0) / ms);
      setN(Math.round(value * (1 - Math.pow(1 - k, 3))));
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, ms]);
  return <>{n.toLocaleString("fr-FR")}</>;
}

export function SettingsWindow(p: {
  save: SaveData;
  isTouch: boolean;
  gyro: Gyro;
  gyroTick: number;
  onSettings: (patch: Partial<Settings>) => void;
  onMode: (m: SaveData["touchMode"]) => void;
  onRedeem: (code: string) => string;
  onAskSensor: () => void;
  onErase: () => void;
  onReplayIntro: () => void;
  onClose: () => void;
}) {
  const { save } = p;
  const s = save.settings;
  const L = s.lang;
  const [tab, setTab] = useState<SetTab>("general");
  const [code, setCode] = useState("");
  const [msg, setMsg] = useState("");
  const [confirmErase, setConfirmErase] = useState(false);
  const st = p.gyro.state;
  const level = Math.round((st.raw + 1) * 50);
  void p.gyroTick;
  const tabs: { id: SetTab; label: string }[] = [
    { id: "general", label: tr(L, "tabGeneral") },
    { id: "controls", label: tr(L, "tabControls") },
    { id: "language", label: tr(L, "tabLang") },
    { id: "privacy", label: tr(L, "tabPrivacy") },
  ];
  return (
    <div className="modal-back settings-back" onPointerDown={(e) => { if (e.target === e.currentTarget) p.onClose(); }}>
      <div className="win settings-win" role="dialog" aria-modal="true" aria-label={tr(L, "settings")}>
        <header className="win-head">
          <h2>{tr(L, "settings")}</h2>
          <button className="win-x" onClick={p.onClose} aria-label={tr(L, "close")}>×</button>
        </header>
        <nav className="set-tabs" role="tablist">
          {tabs.map((x) => (
            <button key={x.id} role="tab" aria-selected={tab === x.id} className={tab === x.id ? "on" : ""} onClick={() => setTab(x.id)}>{x.label}</button>
          ))}
        </nav>
        <div className="set-pane">
          {tab === "general" && (
            <div className="set-col">
              <div className="set-row"><span className="set-label">{tr(L, "introAnim")}</span><button className="cta-s" onClick={p.onReplayIntro}>▶ {tr(L, "introReplay")}</button></div>
              <Slider label="music" value={s.music} lang={L} onChange={(v) => p.onSettings({ music: v })} />
              <Slider label="sound" value={s.sound} lang={L} onChange={(v) => p.onSettings({ sound: v })} />
              <div className="set-row"><span className="set-label">{tr(L, "blur")}</span>
                <Seg value={s.blur ? "on" : "off"} opts={[{ id: "on", label: tr(L, "on") }, { id: "off", label: tr(L, "off") }]} onChange={(v) => p.onSettings({ blur: v === "on" })} /></div>
              <div className="set-row"><span className="set-label">{tr(L, "hudCompact")}</span>
                <Seg value={s.hudCompact ? "on" : "off"} opts={[{ id: "on", label: tr(L, "on") }, { id: "off", label: tr(L, "off") }]} onChange={(v) => p.onSettings({ hudCompact: v === "on" })} /></div>
              <div className="set-row"><span className="set-label">{tr(L, "colorSafe")}</span>
                <Seg value={s.colorSafe ? "on" : "off"} opts={[{ id: "on", label: tr(L, "on") }, { id: "off", label: tr(L, "off") }]} onChange={(v) => p.onSettings({ colorSafe: v === "on" })} /></div>
              <div className="set-row"><span className="set-label">{tr(L, "camera")}</span>
                <Seg value={s.camera} opts={[{ id: "behind", label: tr(L, "camBehind") }, { id: "up", label: tr(L, "camUp") }]} onChange={(v) => p.onSettings({ camera: v })} /></div>
              <div className="set-row"><span className="set-label">{tr(L, "quality")}</span>
                <Seg value={s.quality} opts={[{ id: "medium", label: tr(L, "qMed") }, { id: "high", label: tr(L, "qHigh") }]} onChange={(v) => p.onSettings({ quality: v })} /></div>
              <div className="redeem">
                <small>{tr(L, "redeem")}</small>
                <div className="redeem-row">
                  <input value={code} placeholder={tr(L, "redeemPh")} maxLength={20} autoComplete="off" autoCapitalize="characters" spellCheck={false} aria-label={tr(L, "redeem")} onChange={(e) => setCode(e.target.value)} />
                  <button className="cta-s" onClick={() => { setMsg(p.onRedeem(code)); setCode(""); }}>{tr(L, "redeemGo")}</button>
                </div>
                {msg && <em role="status">{msg}</em>}
              </div>
              <div className="ver">{tr(L, "version")} {__APP_VERSION__}</div>
            </div>
          )}
          {tab === "controls" && (
            <div className="set-col">
              <div className="set-row"><span className="set-label">{tr(L, "operate")}</span>
                <Seg value={save.touchMode} opts={[
                  { id: "buttons", label: tr(L, "opButton") }, { id: "auto", label: tr(L, "opAuto") },
                  ...(p.isTouch ? [{ id: "gyro" as const, label: tr(L, "opTilt") }] : []),
                ]} onChange={p.onMode} /></div>
              {p.isTouch && (
                <div className="set-row"><span className="set-label">{tr(L, "leftHanded")}</span>
                  <Seg value={s.leftHanded ? "on" : "off"} opts={[{ id: "on", label: tr(L, "on") }, { id: "off", label: tr(L, "off") }]} onChange={(v) => p.onSettings({ leftHanded: v === "on" })} /></div>
              )}
              {p.isTouch && save.touchMode === "gyro" && (
                <Range label="tiltSens" value={s.tiltSens} min={0.2} max={1.6} step={0.05} lang={L} onChange={(v) => p.onSettings({ tiltSens: v })} />
              )}
              {p.isTouch && save.touchMode === "gyro" && (
                <div className="gyro-test">
                  <b>{tr(L, "gyroTest")}</b>
                  <div className="gyro-gauge"><i style={{ left: `${level}%` }} /><u /></div>
                  <small>{st.seen ? `${tr(L, "gyroOk")} (${st.source})` : tr(L, "gyroNone")}</small>
                  <div className="gyro-btns">
                    <button onClick={p.onAskSensor}>{tr(L, "gyroAsk")}</button>
                    <button onClick={() => { p.gyro.setInvert(!p.gyro.invert); p.onAskSensor(); }}>⇄ {p.gyro.invert ? "−" : "+"}</button>
                  </div>
                </div>
              )}
              <div className="kb" aria-label={tr(L, "kbTitle")}>
                <b className="kb-title">{tr(L, "kbTitle")}</b>
                <div className="kb-rows">
                  <div className="kb-row"><KeyCap k="Esc" kind="sys" /><span className="kb-gap" /><KeyCap k="R" kind="sys" /></div>
                  <div className="kb-row"><KeyCap k="W / Z / ↑" kind="gas" wide /></div>
                  <div className="kb-row"><KeyCap k="A / Q / ←" kind="steer" wide /><KeyCap k="S / ↓" kind="brake" wide /><KeyCap k="D / →" kind="steer" wide /></div>
                  <div className="kb-row"><KeyCap k="Shift / N" kind="nitro" wide /><KeyCap k={tr(L, "kSpace")} kind="hand" wide /></div>
                </div>
                <ul className="kb-legend">
                  <li><i className="gas" />{tr(L, "kGas")}</li>
                  <li><i className="brake" />{tr(L, "kBrake")}</li>
                  <li><i className="steer" />{tr(L, "kSteer")}</li>
                  <li><i className="nitro" />{tr(L, "nitro")}</li>
                  <li><i className="hand" />{tr(L, "kHand")}</li>
                  <li><i className="sys" />Esc : {tr(L, "pause")} · R : {tr(L, "kRespawn")}</li>
                </ul>
              </div>
            </div>
          )}
          {tab === "language" && (
            <div className="lang-grid" role="listbox" aria-label={tr(L, "language")}>
              {LANGS.map((l) => (
                <button key={l.id} role="option" aria-selected={l.id === L} className={l.id === L ? "on" : ""} onClick={() => p.onSettings({ lang: l.id })}>
                  <span>{l.label}</span>{l.id === L && <b>✓</b>}
                </button>
              ))}
            </div>
          )}
          {tab === "privacy" && (
            <div className="set-col privacy">
              <h3>{tr(L, "privTitle")}</h3>
              <ul>
                <li>{tr(L, "priv1")}</li>
                <li>{tr(L, "priv2")}</li>
                <li>{tr(L, "priv3")}</li>
                <li>{tr(L, "priv4")}</li>
                <li>{tr(L, "priv5")}</li>
              </ul>
              <small className="legal">{tr(L, "legalLine")}</small>
              {!confirmErase ? (
                <button className="cta-s danger" onClick={() => setConfirmErase(true)}>{tr(L, "eraseData")}</button>
              ) : (
                <div className="erase-confirm" role="alertdialog">
                  <span>{tr(L, "eraseConfirm")}</span>
                  <button className="cta-s danger" onClick={p.onErase}>{tr(L, "eraseYes")}</button>
                  <button className="cta-s" onClick={() => setConfirmErase(false)}>{tr(L, "close")}</button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function DailyWindow(p: { lang: Lang; day: number; claimable: boolean; onClaim: () => void; onClose: () => void }) {
  const L = p.lang;
  return (
    <div className="modal-back" onPointerDown={(e) => { if (e.target === e.currentTarget) p.onClose(); }}>
      <div className="win daily-win" role="dialog" aria-modal="true">
        <header className="win-head">
          <h2>{tr(L, "daily")}</h2>
          <button className="win-x" onClick={p.onClose} aria-label={tr(L, "close")}>×</button>
        </header>
        <div className="daily-grid">
          {DAILY_REWARDS.map((r, i) => {
            const done = i < p.day || (!p.claimable && i === p.day);
            const cur = p.claimable && i === p.day;
            return (
              <div key={i} className={`daily-tile ${done ? "done" : ""} ${cur ? "cur" : ""} ${i === 6 ? "big" : ""}`}>
                <small>{tr(L, "day")} {i + 1}</small>
                <b>₵</b>
                <strong>{r.toLocaleString("fr-FR")}</strong>
                {done && <em>✓</em>}
              </div>
            );
          })}
        </div>
        <div className="daily-foot">
          {p.claimable ? (
            <button className="cta" onClick={p.onClaim}>{tr(L, "claim")}</button>
          ) : (
            <span>{tr(L, "comeBack")}</span>
          )}
        </div>
      </div>
    </div>
  );
}

export const codeValue = (c: string): number | undefined => redeemValue(c);
