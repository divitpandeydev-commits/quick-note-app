import React from 'react';

// Original inspired background scenes for the six dark themes, drawn as
// layered inline SVG silhouettes in code. They take only a general mood
// direction (dark / black-white / powerful) from reference images — no
// character, costume or artwork is reproduced. They sit under the photo
// background/overlay, so every dark theme stays rich offline / without CDN.

const SCENES = {
  'devil-pact': (
    <>
      <path d="M70 210 Q40 90 120 30 Q95 110 150 165 Q105 150 70 210Z" fill="#000" opacity=".55" />
      <path d="M330 210 Q360 90 280 30 Q305 110 250 165 Q295 150 330 210Z" fill="#000" opacity=".55" />
      <ellipse cx="200" cy="330" rx="190" ry="70" fill="#7f1d1d" opacity=".35" />
      {[[60, 300], [120, 260], [200, 290], [285, 255], [340, 305], [160, 330], [250, 335]].map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={3 + (i % 3)} fill="#f87171" opacity=".8" />
      ))}
    </>
  ),
  'twin-shadow': (
    <>
      <circle cx="310" cy="80" r="46" fill="#e2e8f0" opacity=".9" />
      <circle cx="292" cy="68" r="42" fill="#0b0e16" opacity=".55" />
      <path d="M0 330 L70 250 L120 300 L185 225 L250 305 L315 240 L400 320 L400 400 L0 400Z" fill="#000" opacity=".6" />
      {/* original wolf silhouette, side profile on a ridge */}
      <path d="M150 268 l14-22 6 12 26-8 30 4 16 12 26 2-8 10-20 0-6 22-8 0-4-20-30-2-8 20-8 0 2-22-18-6z" fill="#05070c" />
      <ellipse cx="200" cy="350" rx="230" ry="34" fill="#cbd5e1" opacity=".14" />
      <ellipse cx="120" cy="315" rx="170" ry="24" fill="#cbd5e1" opacity=".1" />
    </>
  ),
  'yin-yang-dragon': (
    <>
      <circle cx="200" cy="200" r="118" fill="none" stroke="#f5f5f4" strokeWidth="3" opacity=".5" />
      <path d="M200 82 a118 118 0 0 1 0 236 a59 59 0 0 1 0-118 a59 59 0 0 0 0-118Z" fill="#f5f5f4" opacity=".16" />
      <circle cx="200" cy="141" r="13" fill="#0c0d10" opacity=".8" />
      <circle cx="200" cy="259" r="13" fill="#f5f5f4" opacity=".8" />
      {/* two original dragon silhouettes orbiting the balance orb */}
      <path d="M96 150 q-34-44 14-74 q40-24 76 2 l-14 12 q-30-18-54-2 q-30 20-6 50Z" fill="#f5f5f4" opacity=".75" />
      <path d="M304 250 q34 44-14 74 q-40 24-76-2 l14-12 q30 18 54 2 q30-20 6-50Z" fill="#000" opacity=".8" />
    </>
  ),
  'gothic-hunter': (
    <>
      <path d="M0 400 L0 150 L55 110 L55 400Z M345 400 L345 130 L400 95 L400 400Z" fill="#000" opacity=".65" />
      <path d="M55 400 L120 210 L280 210 L345 400Z" fill="#000" opacity=".35" />
      <path d="M200 60 v70" stroke="#d6d3cd" strokeWidth="4" opacity=".7" />
      <path d="M178 130 h44 l-6 52 h-32Z" fill="#fbbf24" opacity=".9" />
      <circle cx="200" cy="156" r="52" fill="#fbbf24" opacity=".22" />
      <ellipse cx="200" cy="330" rx="240" ry="40" fill="#e7e5e4" opacity=".13" />
      <ellipse cx="140" cy="285" rx="180" ry="26" fill="#e7e5e4" opacity=".09" />
    </>
  ),
  'monarch-domain': (
    <>
      <path d="M150 400 L170 250 L185 250 L185 205 L215 205 L215 250 L230 250 L250 400Z" fill="#000" opacity=".7" />
      <path d="M185 205 l15-42 15 42Z" fill="#000" opacity=".7" />
      <path d="M96 30 L60 150 L92 150 L52 280 L140 128 L104 128 L138 30Z" fill="#93c5fd" opacity=".85" />
      <path d="M312 18 L282 118 L308 118 L272 228 L344 102 L314 102 L342 18Z" fill="#60a5fa" opacity=".7" />
      <ellipse cx="200" cy="385" rx="220" ry="36" fill="#2563eb" opacity=".18" />
    </>
  ),
  'crimson-samurai': (
    <>
      <path d="M0 400 L0 300 Q200 255 400 305 L400 400Z" fill="#000" opacity=".55" />
      {/* original katana silhouette, diagonal */}
      <path d="M70 330 L300 95 l10 8 L92 342Z" fill="#e7e5e4" opacity=".8" />
      <path d="M52 348 L78 320 l14 12 L66 362Z" fill="#1c0a10" />
      {[[70, 80], [140, 50], [225, 90], [310, 55], [355, 130], [105, 160], [275, 170]].map(([x, y], i) => (
        <path key={i} transform={`translate(${x} ${y}) rotate(${i * 37})`}
          d="M0-16 L5-5 L17-7 L8 2 L14 13 L3 8 L0 19 L-3 8 L-14 13 L-8 2 L-17-7 L-5-5Z"
          fill="#e11d48" opacity=".75" />
      ))}
    </>
  ),
};

export const SCENE_THEME_IDS = Object.keys(SCENES);

export function ThemeScene({ themeId, className = '' }) {
  const scene = SCENES[themeId];
  if (!scene) return null;
  return (
    <svg className={`theme-scene ${className}`} viewBox="0 0 400 400" preserveAspectRatio="xMidYMid slice"
      aria-hidden="true" focusable="false">
      {scene}
    </svg>
  );
}
