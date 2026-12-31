import React from 'react';
import { normalizeExpression, EXPRESSION_LABELS } from './expression.js';

// All mascots below are ORIGINAL characters invented for this app and drawn
// entirely as inline SVG in code. They are inspired by general anime tropes
// (chibi proportions, speed lines, sakura, aura) — no copyrighted character,
// artwork, screenshot, or clip is used anywhere.

export const THEMES = [
  { id: 'sakura', mascot: 'hana', name: 'Sakura Library', who: 'Hana, cat-eared librarian', desc: 'Falling petals & warm paper', particles: 'sakura', personality: 'playful-soft',
    vars: { '--bg1': '#fff1f6', '--bg2': '#ffe0ec', '--bg3': '#e8f6ff', '--ink': '#43263a', '--muted': '#7a4a68', '--accent': '#ec4899', '--accent2': '#f59e0b', '--card': '#fffafc', '--panel': 'rgba(255,255,255,.82)' , '--accent-strong': '#be185d', '--accent2-strong': '#b45309', '--focus': '#be185d', '--radius': '22px', '--radius-sm': '10px', '--font-display': '"Space Grotesk",Nunito,system-ui,sans-serif', '--font-body': 'Nunito,"Segoe UI",system-ui,sans-serif', '--motion-quick': '140ms', '--motion-standard': '240ms', '--motion-celebrate': '720ms', '--ease-playful': 'cubic-bezier(.23,1,.32,1)', '--ease-overshoot': 'cubic-bezier(.2,1.45,.35,1)' } },
  { id: 'ninja', mascot: 'kage', name: 'Shadow Scroll', who: 'Kage, chibi ninja note-keeper', desc: 'Speed lines & midnight ink', particles: 'speed', personality: 'playful-sharp',
    vars: { '--bg1': '#14142b', '--bg2': '#23234a', '--bg3': '#3b1454', '--ink': '#f3f0ff', '--muted': '#b9b3e0', '--accent': '#38bdf8', '--accent2': '#facc15', '--card': '#222244', '--panel': 'rgba(28,28,58,.85)' , '--accent-strong': '#0369a1', '--accent2-strong': '#a16207', '--focus': '#facc15', '--radius': '14px', '--radius-sm': '10px', '--font-display': '"Space Grotesk",system-ui,sans-serif', '--font-body': 'Nunito,"Segoe UI",system-ui,sans-serif', '--motion-quick': '140ms', '--motion-standard': '240ms', '--motion-celebrate': '720ms', '--ease-playful': 'cubic-bezier(.23,1,.32,1)', '--ease-overshoot': 'cubic-bezier(.2,1.45,.35,1)' } },
  { id: 'magic', mascot: 'mimi', name: 'Starlight Scribe', who: 'Mimi, magical-girl scribe', desc: 'Sparkles & transformation glow', particles: 'sparkle', personality: 'playful-bouncy',
    vars: { '--bg1': '#fdf4ff', '--bg2': '#f5d0fe', '--bg3': '#dbeafe', '--ink': '#4a1d5e', '--muted': '#7c4a8f', '--accent': '#c026d3', '--accent2': '#06b6d4', '--card': '#fffafd', '--panel': 'rgba(255,255,255,.84)' , '--accent-strong': '#a21caf', '--accent2-strong': '#0e7490', '--focus': '#a21caf', '--radius': '24px', '--radius-sm': '10px', '--font-display': '"Space Grotesk",Nunito,system-ui,sans-serif', '--font-body': 'Nunito,"Segoe UI",system-ui,sans-serif', '--motion-quick': '140ms', '--motion-standard': '240ms', '--motion-celebrate': '720ms', '--ease-playful': 'cubic-bezier(.23,1,.32,1)', '--ease-overshoot': 'cubic-bezier(.2,1.45,.35,1)' } },
  { id: 'mecha', mascot: 'rex', name: 'Mecha Hangar', who: 'Rex, mecha pilot', desc: 'Aura charge & steel sky', particles: 'aura', personality: 'playful-mechanical',
    vars: { '--bg1': '#0f172a', '--bg2': '#172554', '--bg3': '#422006', '--ink': '#eef6ff', '--muted': '#a9bcd8', '--accent': '#f97316', '--accent2': '#22d3ee', '--card': '#1b2a4a', '--panel': 'rgba(15,30,58,.87)' , '--accent-strong': '#c2410c', '--accent2-strong': '#0e7490', '--focus': '#22d3ee', '--radius': '12px', '--radius-sm': '10px', '--font-display': '"Space Grotesk",system-ui,sans-serif', '--font-body': 'Nunito,"Segoe UI",system-ui,sans-serif', '--motion-quick': '140ms', '--motion-standard': '240ms', '--motion-celebrate': '720ms', '--ease-playful': 'cubic-bezier(.23,1,.32,1)', '--ease-overshoot': 'cubic-bezier(.2,1.45,.35,1)' } },
  { id: 'samurai', mascot: 'ren', name: 'Bamboo Verse', who: 'Ren, samurai poet', desc: 'Drifting leaves & calm ink', particles: 'leaf', personality: 'playful-calm',
    vars: { '--bg1': '#f4fbef', '--bg2': '#dcf2d0', '--bg3': '#fef3c7', '--ink': '#24351f', '--muted': '#54684a', '--accent': '#16a34a', '--accent2': '#dc2626', '--card': '#fdfff8', '--panel': 'rgba(255,255,255,.84)' , '--accent-strong': '#15803d', '--accent2-strong': '#b91c1c', '--focus': '#15803d', '--radius': '16px', '--radius-sm': '10px', '--font-display': '"Space Grotesk",Nunito,system-ui,sans-serif', '--font-body': 'Nunito,"Segoe UI",system-ui,sans-serif', '--motion-quick': '140ms', '--motion-standard': '240ms', '--motion-celebrate': '720ms', '--ease-playful': 'cubic-bezier(.23,1,.32,1)', '--ease-overshoot': 'cubic-bezier(.2,1.45,.35,1)' } },
  { id: 'space', mascot: 'nova', name: 'Star Cadet', who: 'Nova, space cadet', desc: 'Shonen starfield & comet trails', particles: 'stars', personality: 'playful-floaty',
    vars: { '--bg1': '#070b24', '--bg2': '#1e1b4b', '--bg3': '#082f49', '--ink': '#eef2ff', '--muted': '#a5b4fc', '--accent': '#818cf8', '--accent2': '#f472b6', '--card': '#1d2150', '--panel': 'rgba(22,24,66,.87)' , '--accent-strong': '#4f46e5', '--accent2-strong': '#be185d', '--focus': '#f472b6', '--radius': '20px', '--radius-sm': '10px', '--font-display': '"Space Grotesk",system-ui,sans-serif', '--font-body': 'Nunito,"Segoe UI",system-ui,sans-serif', '--motion-quick': '140ms', '--motion-standard': '240ms', '--motion-celebrate': '720ms', '--ease-playful': 'cubic-bezier(.23,1,.32,1)', '--ease-overshoot': 'cubic-bezier(.2,1.45,.35,1)' } },
];

const PALETTES = {
  hana: { hair: '#f9a8d4', hairD: '#ec4899', skin: '#ffe4d6', outfit: '#fff7ed', accent: '#ec4899', eye: '#7c2d4e' },
  kage: { hair: '#334155', hairD: '#0f172a', skin: '#ffd9b8', outfit: '#1e293b', accent: '#38bdf8', eye: '#0c2a3f' },
  mimi: { hair: '#e879f9', hairD: '#a21caf', skin: '#ffe9f3', outfit: '#fdf4ff', accent: '#c026d3', eye: '#701a75' },
  rex: { hair: '#fb923c', hairD: '#ea580c', skin: '#ffdcb8', outfit: '#334155', accent: '#f97316', eye: '#431407' },
  ren: { hair: '#365314', hairD: '#1a2e05', skin: '#ffe0bd', outfit: '#ecfccb', accent: '#16a34a', eye: '#1a2e05' },
  nova: { hair: '#93c5fd', hairD: '#2563eb', skin: '#e7f0ff', outfit: '#e0e7ff', accent: '#818cf8', eye: '#1e3a8a' },
};

function Face({ p, mood }) {
  // idle: open eyes + gentle smile (blink via CSS) · empty: half-lids, gaze down,
  // flat mouth · success: closed happy ^ ^ eyes, open smile, sparkles ·
  // error: angled brows, wavy mouth, sweat drop. Face reads at 48px: bold marks.
  const eyes = mood === 'success' ? (<>
      <path d="M40 66 Q47 57 54 66" stroke={p.eye} strokeWidth="4" fill="none" strokeLinecap="round" />
      <path d="M66 66 Q73 57 80 66" stroke={p.eye} strokeWidth="4" fill="none" strokeLinecap="round" />
    </>) : mood === 'error' ? (<>
      <path d="M40 55 L54 60 M80 55 L66 60" stroke={p.eye} strokeWidth="3.5" strokeLinecap="round" />
      <circle cx="47" cy="67" r="3.4" fill={p.eye} /><circle cx="73" cy="67" r="3.4" fill={p.eye} />
      <path d="M90 44 q6 9 0 13 q-6-4 0-13" fill="#7dd3fc" />
    </>) : mood === 'empty' ? (<>
      <path d="M40 60 Q47 57 54 60 M66 60 Q73 57 80 60" stroke={p.eye} strokeWidth="3" fill="none" strokeLinecap="round" />
      <ellipse cx="47" cy="67" rx="4" ry="3" fill={p.eye} /><ellipse cx="73" cy="67" rx="4" ry="3" fill={p.eye} />
      <circle cx="30" cy="38" r="2.6" fill={p.accent} opacity=".7" /><circle cx="23" cy="30" r="3.6" fill={p.accent} opacity=".5" />
    </>) : (<g className="mascot-eyes">
      <ellipse cx="47" cy="64" rx="5" ry="8" fill={p.eye} /><ellipse cx="73" cy="64" rx="5" ry="8" fill={p.eye} />
      <circle cx="48.5" cy="61" r="1.8" fill="#fff" /><circle cx="74.5" cy="61" r="1.8" fill="#fff" />
    </g>);
  const mouth = mood === 'success' ? <path d="M50 73 Q60 86 70 73 Q60 79 50 73" fill="#9d3b54" />
    : mood === 'error' ? <path d="M51 79 q4.5-4 9 0 q4.5 4 9 0" stroke="#9d3b54" strokeWidth="3" fill="none" strokeLinecap="round" />
    : mood === 'empty' ? <path d="M55 78 H65" stroke="#9d3b54" strokeWidth="3" strokeLinecap="round" />
    : <path d="M52 74 Q60 82 68 74" stroke="#9d3b54" strokeWidth="3" fill="none" strokeLinecap="round" />;
  return (<>
    <ellipse cx="60" cy="62" rx="34" ry="32" fill={p.skin} />
    <ellipse cx="38" cy="72" rx={mood === 'success' ? 8.5 : 7} ry="4.5" fill="#ffb3c7" opacity={mood === 'empty' ? '.45' : '.85'} />
    <ellipse cx="82" cy="72" rx={mood === 'success' ? 8.5 : 7} ry="4.5" fill="#ffb3c7" opacity={mood === 'empty' ? '.45' : '.85'} />
    {eyes}
    {mouth}
    {mood === 'success' && (<g className="mascot-sparkles" fill={p.accent}>
      <path d="M24 40 l1.8 4.4 4.4 1.8 -4.4 1.8 -1.8 4.4 -1.8-4.4 -4.4-1.8 4.4-1.8Z" />
      <path d="M96 34 l1.5 3.6 3.6 1.5 -3.6 1.5 -1.5 3.6 -1.5-3.6 -3.6-1.5 3.6-1.5Z" />
    </g>)}
  </>);
}

export function Mascot({ id, size = 96, mood = 'idle', className = '', decorative = false }) {
  const p = PALETTES[id] || PALETTES.hana;
  const expression = normalizeExpression(mood);
  const a11y = decorative ? { 'aria-hidden': true } : { role: 'img', 'aria-label': `${id} mascot, ${EXPRESSION_LABELS[expression]}` };
  return (
    <svg className={`mascot mascot-${expression} ${className}`} data-expression={expression} width={size} height={size} viewBox="0 0 120 120" {...a11y}>
      <g className="mascot-pose">
      <ellipse cx="60" cy="112" rx="30" ry="6" fill="#000" opacity=".14" />
      {/* body */}
      <path d="M38 112 Q40 88 60 86 Q80 88 82 112 Z" fill={p.outfit} stroke={p.hairD} strokeWidth="2" />
      <path d="M52 90 L60 100 L68 90" fill="none" stroke={p.accent} strokeWidth="3.5" strokeLinecap="round" />
      {id === 'mimi' && (<>
        <path d="M26 34 Q12 74 24 104 Q34 82 34 52 Z" fill={p.hair} /><path d="M94 34 Q108 74 96 104 Q86 82 86 52 Z" fill={p.hair} />
      </>)}
      {id === 'hana' && (<>
        <path d="M30 36 L24 12 L48 26 Z" fill={p.hair} stroke={p.hairD} strokeWidth="2" /><path d="M33 30 L30 19 L42 26 Z" fill="#fda4af" />
        <path d="M90 36 L96 12 L72 26 Z" fill={p.hair} stroke={p.hairD} strokeWidth="2" /><path d="M87 30 L90 19 L78 26 Z" fill="#fda4af" />
      </>)}
      <Face p={p} mood={mood} />
      {/* hair cap */}
      <path d="M26 62 Q22 24 60 22 Q98 24 94 62 Q86 40 72 46 Q76 34 60 32 Q40 34 44 48 Q32 42 26 62 Z" fill={p.hair} stroke={p.hairD} strokeWidth="2" />
      {id === 'hana' && (<>
        <circle cx="42" cy="64" r="11" fill="none" stroke={p.hairD} strokeWidth="3" /><circle cx="78" cy="64" r="11" fill="none" stroke={p.hairD} strokeWidth="3" />
        <path d="M53 64 H67" stroke={p.hairD} strokeWidth="3" />
        <g transform="rotate(-8 60 104)"><rect x="42" y="94" width="36" height="22" rx="3" fill="#fff" stroke={p.accent} strokeWidth="3" /><path d="M60 94 V116" stroke={p.accent} strokeWidth="2" /></g>
      </>)}
      {id === 'kage' && (<>
        <rect x="24" y="34" width="72" height="15" rx="7" fill={p.accent} />
        <rect x="50" y="36.5" width="20" height="10" rx="3" fill="#e2e8f0" /><path d="M55 41.5 h10 M60 38 v7" stroke="#334155" strokeWidth="2" />
        <path d="M92 42 q16 2 14 16 q-10-4-16-8 Z" fill={p.accent} />
        <path d="M30 82 Q60 96 90 82 L88 96 Q60 108 32 96 Z" fill="#334155" />
        <circle cx="88" cy="98" r="9" fill="#f8fafc" stroke={p.accent} strokeWidth="3" /><path d="M88 92 v12 M82 98 h12" stroke={p.accent} strokeWidth="2" />
      </>)}
      {id === 'mimi' && (<>
        <path d="M60 18 L44 6 Q38 20 50 26 Z M60 18 L76 6 Q82 20 70 26 Z" fill="#f0abfc" stroke={p.hairD} strokeWidth="2" /><circle cx="60" cy="20" r="6" fill="#facc15" />
        <path d="M90 104 L104 72" stroke="#facc15" strokeWidth="4" strokeLinecap="round" />
        <path d="M104 58 l3.5 8 8 1 -6 5.5 1.8 8 -7.3-4.2 -7.3 4.2 1.8-8 -6-5.5 8-1 Z" fill="#fde047" stroke="#eab308" strokeWidth="1.5" />
      </>)}
      {id === 'rex' && (<>
        <path d="M28 48 Q26 16 60 14 Q94 16 92 48 L84 48 Q84 28 60 27 Q36 28 36 48 Z" fill="#475569" stroke="#1e293b" strokeWidth="2" />
        <path d="M60 14 V4" stroke="#f97316" strokeWidth="4" strokeLinecap="round" /><circle cx="60" cy="5" r="4" fill="#22d3ee" className="mascot-blink-dot" />
        <rect x="22" y="52" width="10" height="20" rx="4" fill="#64748b" /><rect x="88" y="52" width="10" height="20" rx="4" fill="#64748b" />
        <path d="M34 64 h52" stroke="#22d3ee" strokeWidth="3" opacity=".55" strokeLinecap="round" />
        <rect x="50" y="98" width="20" height="12" rx="3" fill="#0f172a" /><circle cx="60" cy="104" r="4" fill="#22d3ee" className="mascot-blink-dot" />
      </>)}
      {id === 'ren' && (<>
        <circle cx="60" cy="14" r="9" fill={p.hairD} /><path d="M60 22 V32" stroke={p.hairD} strokeWidth="5" />
        <path d="M18 108 L78 84" stroke="#78350f" strokeWidth="6" strokeLinecap="round" /><path d="M74 86 L96 76" stroke="#cbd5e1" strokeWidth="5" strokeLinecap="round" />
        <path d="M86 34 q10-10 18-6 q-4 12-16 12 Z" fill="#4ade80" stroke="#166534" strokeWidth="1.5" />
      </>)}
      {id === 'nova' && (<>
        <circle cx="60" cy="60" r="46" fill="#bfdbfe" opacity=".28" stroke="#93c5fd" strokeWidth="3" />
        <path d="M30 36 Q44 22 66 24" fill="none" stroke="#fff" strokeWidth="5" strokeLinecap="round" opacity=".8" />
        <circle cx="60" cy="102" r="8" fill="#facc15" stroke="#eab308" strokeWidth="2" /><path d="M60 97 l1.6 3.4 3.7.5 -2.7 2.6.7 3.7 -3.3-1.8 -3.3 1.8.7-3.7 -2.7-2.6 3.7-.5 Z" fill="#fff7ed" />
      </>)}
      </g>
    </svg>
  );
}

export function Burst({ color = '#facc15' }) {
  const rays = Array.from({ length: 12 }, (_, i) => i * 30);
  const dots = Array.from({ length: 16 }, (_, i) => i * 22.5);
  return (
    <svg className="burst-svg" viewBox="0 0 200 200" aria-hidden="true">
      <circle className="burst-ring" cx="100" cy="100" r="46" fill="none" stroke={color} strokeWidth="5" />
      <circle className="burst-ring burst-ring-late" cx="100" cy="100" r="46" fill="none" stroke="#fff" strokeWidth="3" />
      {rays.map((deg) => (
        <path key={deg} d="M100 100 L94 18 L106 18 Z" fill={color} opacity=".85" transform={`rotate(${deg} 100 100)`} />
      ))}
      {dots.map((deg, i) => (
        <circle key={deg} className="burst-dot" cx="100" cy="100" r={i % 2 ? 4 : 6} fill={i % 2 ? '#fff' : color}
          style={{ '--angle': `${deg}deg`, '--dist': `${72 + (i % 4) * 14}px`, animationDelay: `${(i % 5) * 18}ms` }} />
      ))}
      <circle cx="100" cy="100" r="34" fill="#fff" opacity=".95" />
      <circle cx="100" cy="100" r="22" fill={color} />
      <path className="burst-check" d="M88 101 l9 9 16-18" fill="none" stroke="#fff" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
