import React from 'react';
import { normalizeExpression, EXPRESSION_LABELS } from './expression.js';
import { THEMES } from './themes.js';

export { THEMES };

// All mascots below are ORIGINAL characters invented for this app and drawn
// entirely as inline SVG in code. They are inspired by general anime tropes
// (chibi proportions, speed lines, sakura, aura) — no copyrighted character,
// artwork, screenshot, or clip is used anywhere. The dark collection takes
// only a general aesthetic direction (dark / black-white / powerful) from
// reference mood images: every silhouette, costume and prop is invented here
// (horned imp archivist, shadow wolf pup, twin-dragon sprite, lantern
// keeper, hooded sovereign, maple ronin) and resembles no existing character.


const PALETTES = {
  hana: { hair: '#f9a8d4', hairD: '#ec4899', skin: '#ffe4d6', outfit: '#fff7ed', accent: '#ec4899', eye: '#7c2d4e' },
  kage: { hair: '#334155', hairD: '#0f172a', skin: '#ffd9b8', outfit: '#1e293b', accent: '#38bdf8', eye: '#0c2a3f' },
  mimi: { hair: '#e879f9', hairD: '#a21caf', skin: '#ffe9f3', outfit: '#fdf4ff', accent: '#c026d3', eye: '#701a75' },
  rex: { hair: '#fb923c', hairD: '#ea580c', skin: '#ffdcb8', outfit: '#334155', accent: '#f97316', eye: '#431407' },
  ren: { hair: '#365314', hairD: '#1a2e05', skin: '#ffe0bd', outfit: '#ecfccb', accent: '#16a34a', eye: '#1a2e05' },
  nova: { hair: '#93c5fd', hairD: '#2563eb', skin: '#e7f0ff', outfit: '#e0e7ff', accent: '#818cf8', eye: '#1e3a8a' },
  // Dark collection palettes (original mascots).
  vex: { hair: '#26202b', hairD: '#0d0a12', skin: '#f3e9e4', outfit: '#241722', accent: '#ef4444', eye: '#7f1d1d' },
  yoru: { hair: '#232936', hairD: '#0b0e14', skin: '#e8edf5', outfit: '#171c26', accent: '#e2e8f0', eye: '#0f172a' },
  ryu: { hair: '#f5f5f4', hairD: '#292524', skin: '#fafaf9', outfit: '#1c1e24', accent: '#e7e5e4', eye: '#1c1917' },
  silas: { hair: '#3a3f45', hairD: '#14181d', skin: '#e8ddcb', outfit: '#232a30', accent: '#f59e0b', eye: '#292524' },
  kuro: { hair: '#111827', hairD: '#030712', skin: '#e6edf9', outfit: '#0b1226', accent: '#38bdf8', eye: '#1e3a8a' },
  akari: { hair: '#1f1418', hairD: '#0c0709', skin: '#ffe4e0', outfit: '#2a121c', accent: '#f43f5e', eye: '#4c0519' },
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

// Yoru — original shadow wolf pup (quadruped silhouette, not a human form).
function WolfPup({ p, mood }) {
  const eye = mood === 'success'
    ? <><path d="M42 58 Q48 51 54 58 M66 58 Q72 51 78 58" stroke="#e2e8f0" strokeWidth="4" fill="none" strokeLinecap="round" /></>
    : mood === 'error'
      ? <><path d="M42 50 L54 55 M78 50 L66 55" stroke="#e2e8f0" strokeWidth="3.5" strokeLinecap="round" /><circle cx="48" cy="60" r="3.4" fill="#f8fafc" /><circle cx="72" cy="60" r="3.4" fill="#f8fafc" /></>
      : mood === 'empty'
        ? <><ellipse cx="48" cy="60" rx="4" ry="3" fill="#cbd5e1" /><ellipse cx="72" cy="60" rx="4" ry="3" fill="#cbd5e1" /></>
        : <g className="mascot-eyes"><ellipse cx="48" cy="58" rx="4.5" ry="7" fill="#f8fafc" /><ellipse cx="72" cy="58" rx="4.5" ry="7" fill="#f8fafc" /><circle cx="49.5" cy="55" r="1.6" fill="#0f172a" /><circle cx="73.5" cy="55" r="1.6" fill="#0f172a" /></g>;
  const mouth = mood === 'success' ? <path d="M52 78 Q60 87 68 78 Q60 83 52 78" fill="#fda4af" />
    : mood === 'error' ? <path d="M52 81 q4-3.5 8 0 q4 3.5 8 0" stroke="#0f172a" strokeWidth="3" fill="none" strokeLinecap="round" />
    : mood === 'empty' ? <path d="M55 80 H65" stroke="#0f172a" strokeWidth="3" strokeLinecap="round" />
    : <path d="M53 78 Q60 84 67 78" stroke="#0f172a" strokeWidth="3" fill="none" strokeLinecap="round" />;
  return (<>
    <path d="M88 96 Q112 88 106 62 Q96 84 82 86 Z" fill={p.hairD} />{/* tail */}
    <path d="M34 112 Q36 88 60 86 Q84 88 86 112 Z" fill={p.outfit} stroke={p.hairD} strokeWidth="2" />
    <path d="M30 44 L22 14 L50 30 Z" fill={p.hair} stroke={p.hairD} strokeWidth="2" /><path d="M33 36 L29 22 L44 30 Z" fill="#94a3b8" />
    <path d="M90 44 L98 14 L70 30 Z" fill={p.hair} stroke={p.hairD} strokeWidth="2" /><path d="M87 36 L91 22 L76 30 Z" fill="#94a3b8" />
    <ellipse cx="60" cy="60" rx="36" ry="34" fill={p.hair} stroke={p.hairD} strokeWidth="2" />
    <path d="M38 44 Q60 30 82 44 Q74 34 60 36 Q46 34 38 44Z" fill={p.skin} opacity=".9" />{/* moonlit brow tuft */}
    <ellipse cx="60" cy="76" rx="17" ry="13" fill={p.skin} />
    <path d="M54 70 Q60 66 66 70 Q64 76 60 76 Q56 76 54 70Z" fill="#0f172a" />{/* nose */}
    {eye}{mouth}
    <path d="M44 100 l6 6 6-6 6 6 6-6" fill="none" stroke={p.accent} strokeWidth="3" strokeLinecap="round" />{/* collar zigzag */}
    {mood === 'success' && <g className="mascot-sparkles" fill="#e2e8f0"><circle cx="22" cy="52" r="3" /><circle cx="100" cy="44" r="2.5" /><circle cx="96" cy="70" r="2" /></g>}
  </>);
}

// Ryu — original twin-dragon sprite coiled around a balance orb.
function DragonSprite({ p, mood }) {
  const eye = mood === 'success'
    ? <><path d="M44 56 Q50 49 56 56 M64 56 Q70 49 76 56" stroke={p.eye} strokeWidth="4" fill="none" strokeLinecap="round" /></>
    : mood === 'error'
      ? <><path d="M44 47 L56 52 M76 47 L64 52" stroke={p.eye} strokeWidth="3.5" strokeLinecap="round" /><circle cx="50" cy="58" r="3.4" fill={p.eye} /><circle cx="70" cy="58" r="3.4" fill={p.eye} /></>
      : mood === 'empty'
        ? <><ellipse cx="50" cy="58" rx="4" ry="3" fill={p.eye} /><ellipse cx="70" cy="58" rx="4" ry="3" fill={p.eye} /></>
        : <g className="mascot-eyes"><ellipse cx="50" cy="56" rx="4.5" ry="7" fill={p.eye} /><ellipse cx="70" cy="56" rx="4.5" ry="7" fill={p.eye} /><circle cx="51.5" cy="53" r="1.6" fill="#fff" /><circle cx="71.5" cy="53" r="1.6" fill="#fff" /></g>;
  const mouth = mood === 'success' ? <path d="M52 70 Q60 79 68 70 Q60 75 52 70" fill="#9d3b54" />
    : mood === 'error' ? <path d="M52 73 q4-3.5 8 0 q4 3.5 8 0" stroke="#9d3b54" strokeWidth="3" fill="none" strokeLinecap="round" />
    : mood === 'empty' ? <path d="M55 72 H65" stroke="#9d3b54" strokeWidth="3" strokeLinecap="round" />
    : <path d="M53 70 Q60 76 67 70" stroke="#9d3b54" strokeWidth="3" fill="none" strokeLinecap="round" />;
  return (<>
    <path d="M28 108 Q14 84 34 72 Q52 62 60 78 Q68 94 88 90 Q104 86 100 104 Q78 118 52 114 Q36 112 28 108Z" fill={p.outfit} stroke={p.hairD} strokeWidth="2" />{/* coiled body */}
    <path d="M36 100 q6-5 12 0 M58 106 q6-5 12 0 M78 98 q6-5 12 0" fill="none" stroke="#f5f5f4" strokeWidth="2.5" strokeLinecap="round" opacity=".8" />{/* scale arcs */}
    <path d="M34 40 Q20 24 30 10 Q38 24 46 30Z" fill="#f5f5f4" stroke={p.hairD} strokeWidth="2" />{/* white horn */}
    <path d="M86 40 Q100 24 90 10 Q82 24 74 30Z" fill="#292524" stroke="#0c0a09" strokeWidth="2" />{/* black horn */}
    <ellipse cx="60" cy="56" rx="33" ry="31" fill={p.skin} stroke={p.hairD} strokeWidth="2" />
    <path d="M28 50 Q30 24 60 23 Q90 24 92 50 Q82 34 70 40 Q72 30 60 29 Q46 30 50 42 Q36 36 28 50Z" fill="#292524" />{/* dark mane */}
    <path d="M30 66 q-12 2-16 10 M90 66 q12 2 16 10" fill="none" stroke={p.hairD} strokeWidth="2.5" strokeLinecap="round" />{/* whiskers */}
    {eye}{mouth}
    <g>{/* balance orb: half light, half dark, each with the other's dot */}
      <circle cx="60" cy="96" r="13" fill="#fafaf9" stroke={p.hairD} strokeWidth="2" />
      <path d="M60 83 a13 13 0 0 1 0 26 a6.5 6.5 0 0 1 0-13 a6.5 6.5 0 0 0 0-13Z" fill="#1c1917" />
      <circle cx="60" cy="89.5" r="2.2" fill="#fafaf9" /><circle cx="60" cy="102.5" r="2.2" fill="#1c1917" />
    </g>
    {mood === 'success' && <g className="mascot-sparkles" fill="#e7e5e4"><circle cx="20" cy="44" r="3" /><circle cx="102" cy="40" r="2.5" /></g>}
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
      {id === 'yoru' ? <WolfPup p={p} mood={mood} /> : id === 'ryu' ? <DragonSprite p={p} mood={mood} /> : (<>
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
      {/* Dark collection accessories — invented props, no copied costume. */}
      {id === 'vex' && (<>
        <path d="M34 34 Q14 30 12 8 Q30 14 40 26Z" fill="#171019" stroke="#000" strokeWidth="2" />{/* curved horn */}
        <path d="M86 34 Q106 30 108 8 Q90 14 80 26Z" fill="#171019" stroke="#000" strokeWidth="2" />
        <path d="M30 92 Q8 84 6 62 Q22 74 34 78Z M90 92 Q112 84 114 62 Q98 74 86 78Z" fill="#2b1420" opacity=".92" />{/* small bat wings */}
        <path d="M40 86 Q60 96 80 86 L78 98 Q60 106 42 98Z" fill="#b91c1c" />{/* ember scarf */}
        <path d="M55 76 l3 7 3-7Z" fill="#fff" />{/* single fang */}
        <rect x="48" y="100" width="24" height="15" rx="2" fill="#171019" stroke="#ef4444" strokeWidth="2.5" /><path d="M60 100 v15" stroke="#ef4444" strokeWidth="2" />{/* pact ledger */}
      </>)}
      {id === 'silas' && (<>
        <path d="M18 44 Q60 26 102 44 L96 52 Q60 40 24 52Z" fill="#14181d" />{/* wide hunter hat brim */}
        <path d="M38 40 Q42 14 60 13 Q78 14 82 40 Q60 32 38 40Z" fill="#232a30" stroke="#0b0e11" strokeWidth="2" />
        <path d="M34 88 Q60 100 86 88 L90 112 L30 112Z" fill="#1b2229" />{/* cloak */}
        <path d="M92 78 v6" stroke="#a8a29e" strokeWidth="3" strokeLinecap="round" />
        <rect x="84" y="84" width="16" height="22" rx="3" fill="#292524" stroke="#f59e0b" strokeWidth="2.5" />
        <circle cx="92" cy="95" r="5" fill="#fcd34d" className="mascot-blink-dot" />{/* lantern */}
      </>)}
      {id === 'kuro' && (<>
        <path d="M24 70 Q18 22 60 16 Q102 22 96 70 Q92 38 60 34 Q28 38 24 70Z" fill="#0b1226" stroke="#38bdf8" strokeWidth="2" />{/* hood */}
        <path d="M60 8 l5 12 -5-3 -5 3Z" fill="#38bdf8" />{/* crown shard */}
        <path d="M64 88 L52 104 h8 L54 116 L72 98 h-9 L70 88Z" fill="#7dd3fc" />{/* lightning sigil */}
        <path d="M30 96 q-8 8-4 16 M90 96 q8 8 4 16" fill="none" stroke="#2563eb" strokeWidth="3" strokeLinecap="round" opacity=".8" />
      </>)}
      {id === 'akari' && (<>
        <circle cx="60" cy="13" r="8" fill={p.hairD} /><path d="M60 20 V30" stroke={p.hairD} strokeWidth="5" />{/* topknot */}
        <path d="M84 26 l4 10 10-3 -7 8 5 9 -10-4 -6 8 1-11 -10-4 11-3Z" fill="#e11d48" opacity=".95" />{/* maple leaf */}
        <path d="M26 92 Q40 84 52 90 L50 102 Q36 104 26 100Z M94 92 Q80 84 68 90 L70 102 Q84 104 94 100Z" fill="#3f1220" stroke="#881337" strokeWidth="2" />{/* armour plates */}
        <path d="M16 110 L76 88" stroke="#292524" strokeWidth="6" strokeLinecap="round" /><path d="M72 90 L98 80" stroke="#e7e5e4" strokeWidth="5" strokeLinecap="round" />{/* sheathed blade */}
      </>)}
      </>)}
      </g>
    </svg>
  );
}

// Celebration variants share one choreography (anticipation -> burst ->
// overshoot settle -> stillness, in CSS) and swap the particle shapes:
// ember = rising sparks, shade = ink wisps, orbit = twin circling orbs,
// lantern = warm glow rings, lightning = jagged bolts, maple = red leaves.
export function Burst({ color = '#facc15', variant = 'burst' }) {
  const rays = Array.from({ length: 12 }, (_, i) => i * 30);
  const dots = Array.from({ length: 16 }, (_, i) => i * 22.5);
  const shape = (deg, i) => {
    const style = { '--angle': `${deg}deg`, '--dist': `${72 + (i % 4) * 14}px`, animationDelay: `${(i % 5) * 18}ms` };
    const fill = i % 2 ? '#fff' : color;
    if (variant === 'lightning') return <path key={deg} className="burst-dot" d="M100 92 L92 108 h6 L94 122 L110 102 h-7 L108 92Z" fill={fill} style={style} />;
    if (variant === 'maple') return <path key={deg} className="burst-dot" d="M100 90 l3 8 8-2 -6 6 4 7 -9-3 -5 7 0-9 -8-3 9-2Z" fill={i % 2 ? '#fb7185' : color} style={style} />;
    if (variant === 'shade') return <path key={deg} className="burst-dot" d="M100 88 q8 10 0 24 q-8-14 0-24Z" fill={i % 2 ? '#cbd5e1' : color} opacity=".9" style={style} />;
    if (variant === 'ember') return <path key={deg} className="burst-dot" d="M100 88 q6 9 0 18 q-6-9 0-18Z" fill={i % 2 ? '#fdba74' : color} style={style} />;
    return <circle key={deg} className="burst-dot" cx="100" cy="100" r={i % 2 ? 4 : 6} fill={fill} style={style} />;
  };
  return (
    <svg className={`burst-svg burst-${variant}`} viewBox="0 0 200 200" aria-hidden="true">
      <circle className="burst-ring" cx="100" cy="100" r="46" fill="none" stroke={color} strokeWidth="5" />
      <circle className="burst-ring burst-ring-late" cx="100" cy="100" r="46" fill="none" stroke="#fff" strokeWidth="3" />
      {variant === 'orbit' && (<g className="burst-orbit">
        <circle cx="100" cy="34" r="11" fill="#fafaf9" stroke="#292524" strokeWidth="2" /><circle cx="100" cy="34" r="3.5" fill="#1c1917" />
        <circle cx="100" cy="166" r="11" fill="#1c1917" stroke="#fafaf9" strokeWidth="2" /><circle cx="100" cy="166" r="3.5" fill="#fafaf9" />
      </g>)}
      {variant === 'lantern' && (<>
        <circle cx="100" cy="100" r="58" fill={color} opacity=".16" />
        <rect x="86" y="76" width="28" height="42" rx="6" fill="none" stroke={color} strokeWidth="4" />
      </>)}
      {rays.map((deg) => (
        <path key={deg} d="M100 100 L94 18 L106 18 Z" fill={color} opacity=".85" transform={`rotate(${deg} 100 100)`} />
      ))}
      {dots.map(shape)}
      <circle cx="100" cy="100" r="34" fill="#fff" opacity=".95" />
      <circle cx="100" cy="100" r="22" fill={color} />
      <path className="burst-check" d="M88 101 l9 9 16-18" fill="none" stroke="#fff" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
