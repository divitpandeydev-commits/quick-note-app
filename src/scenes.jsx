import React from 'react';

// Designer default artwork for EVERY theme (17/17): original layered
// inline-SVG scenes drawn in code by the design team. This is each theme's
// default image (picker tile, note card, editor, app background). The
// free-licence Pexels photo is kept only as an optional alternate the user
// can switch to; a user's own gallery photo still overrides both.
// No character, costume or artwork is reproduced; devotional scenes use
// respectful sacred motifs only (diya, lotus, temple, feather, kalash) —
// no deity is depicted. Scenes are static (no animation), lightweight
// (a handful of paths each) and sit under contrast-checked overlays/panels.

const dots = (pts, r, fill, opacity) => pts.map(([x, y], i) => (
  <circle key={i} cx={x} cy={y} r={r + (i % 3)} fill={fill} opacity={opacity} />
));
const petals = (pts, fill, opacity) => pts.map(([x, y], i) => (
  <path key={i} transform={`translate(${x} ${y}) rotate(${i * 41})`}
    d="M0-13 C8-6 8 7 0 14 C-8 7-8-6 0-13Z" fill={fill} opacity={opacity} />
));
const stars4 = (pts, fill, opacity) => pts.map(([x, y], i) => (
  <path key={i} transform={`translate(${x} ${y}) rotate(${i * 23})`}
    d="M0-15 L4-4 L15 0 L4 4 L0 15 L-4 4 L-15 0 L-4-4Z" fill={fill} opacity={opacity} />
));

const SCENES = {
  // ---- Bright collection: designer scenes ----
  sakura: (
    <>
      <circle cx="322" cy="74" r="44" fill="#fda4af" opacity=".55" />
      <path d="M-10 62 Q120 6 250 44 Q340 70 410 34 L410 0 L-10 0Z" fill="#9d4e6e" opacity=".5" />
      <path d="M30 40 Q90 96 70 150 M300 30 Q330 92 306 142" stroke="#7c3f58" strokeWidth="10" fill="none" strokeLinecap="round" opacity=".55" />
      {petals([[52, 110], [128, 74], [206, 122], [292, 88], [356, 150], [96, 196], [250, 205], [330, 238]], '#f472b6', .8)}
      {/* library shelves along the bottom */}
      <path d="M0 400 L0 318 L400 318 L400 400Z" fill="#7c3f58" opacity=".34" />
      {[26, 78, 128, 184, 238, 292, 344].map((x, i) => (
        <rect key={i} x={x} y={330 + (i % 3) * 4} width="30" height={58 - (i % 3) * 4} rx="4"
          fill={['#ec4899', '#f59e0b', '#38bdf8', '#a78bfa'][i % 4]} opacity=".62" />
      ))}
      <ellipse cx="200" cy="392" rx="230" ry="26" fill="#fff" opacity=".35" />
    </>
  ),
  ninja: (
    <>
      <circle cx="316" cy="78" r="48" fill="#e0e7ff" opacity=".92" />
      <circle cx="296" cy="64" r="44" fill="#171736" opacity=".5" />
      {dots([[52, 58], [118, 96], [196, 48], [252, 132], [84, 168], [356, 176]], 2.4, '#c7d2fe', .9)}
      {/* bamboo grove */}
      {[36, 78, 330, 366].map((x, i) => (
        <g key={i} opacity=".72">
          <rect x={x} y="90" width="13" height="310" rx="6" fill={i % 2 ? '#14532d' : '#166534'} />
          {[150, 220, 290].map((y) => <rect key={y} x={x - 2} y={y} width="17" height="6" rx="3" fill="#052e16" />)}
          <path d={`M${x + 6} 120 q34-24 52-6 q-26 18-52 6Z M${x + 6} 190 q-34-22-50-4 q24 16 50 4Z`} fill="#22c55e" opacity=".8" />
        </g>
      ))}
      {/* rooftops + a hanging scroll */}
      <path d="M0 400 L0 322 L92 282 L184 322 L276 282 L400 330 L400 400Z" fill="#05050f" opacity=".78" />
      <rect x="168" y="150" width="64" height="118" rx="8" fill="#fef9c3" opacity=".92" />
      <rect x="160" y="140" width="80" height="14" rx="7" fill="#92400e" />
      <rect x="160" y="262" width="80" height="14" rx="7" fill="#92400e" />
      <path d="M186 186 h28 M186 208 h28 M193 230 h14" stroke="#1e1b4b" strokeWidth="7" strokeLinecap="round" opacity=".75" />
      {[70, 150, 250, 330].map((x, i) => (
        <path key={i} d={`M${x} ${196 + i * 26} h64`} stroke="#38bdf8" strokeWidth="5" strokeLinecap="round" opacity=".55" />
      ))}
    </>
  ),
  magic: (
    <>
      <path d="M316 36 a58 58 0 1 0 34 96 a46 46 0 1 1-34-96Z" fill="#f5d0fe" opacity=".9" />
      {stars4([[58, 74], [138, 130], [222, 62], [96, 218], [300, 196], [356, 262]], '#e879f9', .85)}
      {dots([[180, 150], [262, 120], [52, 300], [340, 330]], 3, '#67e8f9', .9)}
      {/* storybook towers */}
      <path d="M28 400 L28 258 L62 258 L62 400Z M96 400 L96 212 L138 212 L138 400Z M262 400 L262 228 L306 228 L306 400Z M336 400 L336 272 L372 272 L372 400Z" fill="#7e22ce" opacity=".42" />
      <path d="M20 262 L45 214 L70 262Z M88 216 L117 156 L146 216Z M254 232 L284 176 L314 232Z M328 276 L354 232 L380 276Z" fill="#c026d3" opacity=".62" />
      {[45, 117, 284, 354].map((x, i) => (
        <rect key={i} x={x - 8} y={282 + (i % 2) * 34} width="16" height="24" rx="8" fill="#fef08a" opacity=".95" />
      ))}
      {/* wand with a star tip, diagonal */}
      <path d="M128 356 L262 206" stroke="#92400e" strokeWidth="11" strokeLinecap="round" />
      <path transform="translate(278 190)" d="M0-34 L9-10 L34-9 L14 6 L21 31 L0 16 L-21 31 L-14 6 L-34-9 L-9-10Z" fill="#facc15" opacity=".96" />
      <ellipse cx="200" cy="392" rx="240" ry="30" fill="#e9d5ff" opacity=".55" />
    </>
  ),
  mecha: (
    <>
      <path d="M40 400 L40 150 Q200 40 360 150 L360 400 L322 400 L322 176 Q200 92 78 176 L78 400Z" fill="#0b1226" opacity=".82" />
      <path d="M78 176 Q200 92 322 176" fill="none" stroke="#22d3ee" strokeWidth="5" opacity=".75" />
      {[104, 160, 216, 272].map((x, i) => (
        <g key={i}>
          <path d={`M${x} 118 v34`} stroke="#64748b" strokeWidth="5" />
          <circle cx={x} cy="162" r="11" fill="#fbbf24" opacity=".95" />
          <circle cx={x} cy="162" r="30" fill="#f59e0b" opacity=".18" />
        </g>
      ))}
      {/* original generic robot silhouette on the hangar floor */}
      <g fill="#020617" opacity=".92">
        <rect x="168" y="196" width="64" height="52" rx="14" />
        <rect x="150" y="252" width="100" height="78" rx="18" />
        <rect x="118" y="258" width="26" height="86" rx="13" />
        <rect x="256" y="258" width="26" height="86" rx="13" />
        <rect x="164" y="330" width="28" height="56" rx="10" />
        <rect x="208" y="330" width="28" height="56" rx="10" />
        <path d="M200 196 l0-34 M186 162 h28" stroke="#020617" strokeWidth="9" strokeLinecap="round" />
      </g>
      <rect x="182" y="216" width="36" height="10" rx="5" fill="#22d3ee" />
      <circle cx="200" cy="286" r="17" fill="#f97316" />
      <circle cx="200" cy="286" r="30" fill="#f97316" opacity=".22" />
      <path d="M0 400 L400 400 L400 384 L0 384Z" fill="#f97316" opacity=".5" />
      {[60, 130, 270, 340].map((x, i) => (
        <path key={i} d={`M${x} 400 l26-16 h44 l-26 16Z`} fill="#facc15" opacity=".55" />
      ))}
    </>
  ),
  samurai: (
    <>
      <circle cx="316" cy="82" r="46" fill="#fca5a5" opacity=".75" />
      {/* bamboo forest */}
      {[30, 72, 116, 292, 336, 372].map((x, i) => (
        <g key={i} opacity=".8">
          <rect x={x} y="30" width="15" height="370" rx="7" fill={i % 2 ? '#15803d' : '#16a34a'} />
          {[110, 190, 270, 340].map((y) => <rect key={y} x={x - 2} y={y} width="19" height="7" rx="3" fill="#14532d" />)}
          <path d={`M${x + 7} ${86 + i * 18} q38-26 58-8 q-30 20-58 8Z`} fill="#4ade80" />
        </g>
      ))}
      {/* verse scroll + brush stroke */}
      <rect x="158" y="132" width="84" height="150" rx="9" fill="#fffbeb" opacity=".96" />
      <rect x="148" y="120" width="104" height="16" rx="8" fill="#7f1d1d" />
      <rect x="148" y="276" width="104" height="16" rx="8" fill="#7f1d1d" />
      <path d="M182 176 q18-14 36 0 M182 208 q18-14 36 0 M190 240 q10-10 20 0" stroke="#24351f" strokeWidth="7" fill="none" strokeLinecap="round" opacity=".8" />
      <circle cx="222" cy="258" r="11" fill="#dc2626" opacity=".9" />
      {petals([[96, 300], [268, 322], [150, 348], [322, 268]], '#65a30d', .75)}
      <ellipse cx="200" cy="394" rx="240" ry="28" fill="#bbf7d0" opacity=".6" />
    </>
  ),
  space: (
    <>
      {dots([[42, 60], [110, 130], [188, 52], [268, 104], [350, 54], [70, 230], [330, 250], [150, 300]], 2.6, '#e0e7ff', .95)}
      {stars4([[92, 84], [238, 168], [356, 150]], '#f9a8d4', .9)}
      {/* ringed planet */}
      <circle cx="292" cy="282" r="62" fill="#6366f1" opacity=".9" />
      <path d="M238 258 q54-26 108 0 M234 292 q58 30 116 0" stroke="#a5b4fc" strokeWidth="9" fill="none" opacity=".65" />
      <ellipse cx="292" cy="282" rx="112" ry="26" fill="none" stroke="#f472b6" strokeWidth="8" opacity=".8" transform="rotate(-14 292 282)" />
      {/* little rocket + comet trail */}
      <g transform="rotate(32 120 190)">
        <path d="M120 118 q30 44 22 96 l-44 0 q-8-52 22-96Z" fill="#f8fafc" />
        <circle cx="120" cy="168" r="14" fill="#38bdf8" />
        <path d="M98 196 q-26 22-22 48 q20-8 30-26Z M142 196 q26 22 22 48 q-20-8-30-26Z" fill="#f472b6" />
        <path d="M108 216 q12 34 12 52 q0-18 12-52Z" fill="#fbbf24" />
      </g>
      <path d="M36 330 Q130 286 206 322" stroke="#67e8f9" strokeWidth="6" fill="none" strokeLinecap="round" opacity=".65" />
      <circle cx="222" cy="326" r="9" fill="#ecfeff" />
      <path d="M0 400 Q120 356 240 386 Q330 406 400 380 L400 400Z" fill="#11113a" opacity=".85" />
    </>
  ),
  // ---- Dark collection: designer scenes (original silhouettes) ----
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
  // ---- Devotional collection: designer scenes (sacred motifs only) ----
  'deepak-light': (
    <>
      <path d="M58 400 L58 150 Q200 52 342 150 L342 400 L306 400 L306 176 Q200 104 94 176 L94 400Z" fill="#1c0a04" opacity=".72" />
      <circle cx="200" cy="196" r="86" fill="#f59e0b" opacity=".2" />
      {/* one large diya, centre */}
      <path d="M118 300 Q200 344 282 300 Q268 352 200 358 Q132 352 118 300Z" fill="#7c2d12" />
      <path d="M118 300 Q200 330 282 300 Q200 316 118 300Z" fill="#431407" />
      <path d="M200 208 q30 44 0 84 q-30-40 0-84Z" fill="#fbbf24" />
      <path d="M200 238 q16 26 0 52 q-16-26 0-52Z" fill="#fff7e6" />
      {/* a row of small diyas */}
      {[62, 128, 272, 338].map((x, i) => (
        <g key={i}>
          <path d={`M${x - 30} 366 Q${x} 386 ${x + 30} 366 Q${x + 20} 392 ${x} 394 Q${x - 20} 392 ${x - 30} 366Z`} fill="#9a3412" />
          <path d={`M${x} 322 q14 22 0 42 q-14-20 0-42Z`} fill="#f59e0b" />
          <circle cx={x} cy="344" r="26" fill="#f59e0b" opacity=".16" />
        </g>
      ))}
      {dots([[96, 150], [150, 104], [256, 104], [308, 156], [200, 78]], 3, '#fde68a', .95)}
      <path d="M0 400 L400 400 L400 388 L0 388Z" fill="#f59e0b" opacity=".35" />
    </>
  ),
  'lotus-dawn': (
    <>
      <circle cx="200" cy="128" r="58" fill="#fdba74" opacity=".85" />
      <circle cx="200" cy="128" r="92" fill="#fda4af" opacity=".3" />
      <path d="M0 268 Q100 240 200 264 Q300 288 400 258 L400 400 L0 400Z" fill="#7dd3fc" opacity=".45" />
      {[286, 322, 358].map((y, i) => (
        <path key={y} d={`M-10 ${y} Q100 ${y - 18} 200 ${y} Q300 ${y + 18} 410 ${y - 6}`}
          stroke="#0284c7" strokeWidth="5" fill="none" opacity={.4 - i * .08} />
      ))}
      {/* layered lotus, centre */}
      <g>
        <path d="M200 196 q34 52 0 96 q-34-44 0-96Z" fill="#f472b6" />
        <path d="M148 222 q52 22 58 74 q-52-12-58-74Z M252 222 q-52 22-58 74 q52-12 58-74Z" fill="#ec4899" opacity=".9" />
        <path d="M104 256 q54 2 84 44 q-56 8-84-44Z M296 256 q-54 2-84 44 q56 8 84-44Z" fill="#f9a8d4" />
        <ellipse cx="200" cy="302" rx="112" ry="20" fill="#16a34a" opacity=".75" />
      </g>
      {/* buds + lily pads */}
      {[[72, 318], [330, 330]].map(([x, y], i) => (
        <g key={i}>
          <ellipse cx={x} cy={y + 26} rx="46" ry="13" fill="#22c55e" opacity=".8" />
          <path d={`M${x} ${y - 34} q20 30 0 56 q-20-26 0-56Z`} fill="#f9a8d4" />
        </g>
      ))}
      {petals([[66, 110], [128, 70], [286, 76], [344, 138]], '#f9a8d4', .85)}
    </>
  ),
  'temple-morning': (
    <>
      <circle cx="330" cy="72" r="42" fill="#fbbf24" opacity=".9" />
      <path d="M0 400 L0 330 Q200 300 400 332 L400 400Z" fill="#92400e" opacity=".4" />
      {/* temple shikhara silhouette, centre */}
      <g fill="#7c4a21">
        <path d="M200 62 q14 34 20 74 l8 58 10 66 12 74 6 66 L144 400 l6-66 12-74 10-66 8-58 q6-40 20-74Z" opacity=".88" />
        <rect x="104" y="330" width="192" height="70" rx="8" opacity=".92" />
        <rect x="84" y="382" width="232" height="18" rx="6" />
      </g>
      {[150, 196, 242, 288].map((y, i) => (
        <path key={y} d={`M${176 - i * 8} ${y} Q200 ${y + 14} ${224 + i * 8} ${y}`}
          stroke="#fde68a" strokeWidth="6" fill="none" opacity=".75" />
      ))}
      <path d="M200 62 v-26" stroke="#92400e" strokeWidth="6" strokeLinecap="round" />
      <path d="M200 36 l34 10 -34 12Z" fill="#ea580c" />
      <path d="M178 400 v-52 q22-24 44 0 v52Z" fill="#451a03" />
      {/* hanging bell + marigold garlands */}
      <path d="M84 120 v44" stroke="#92400e" strokeWidth="5" />
      <path d="M64 196 q0-32 20-32 q20 0 20 32 l8 14 h-56Z" fill="#d97706" />
      <circle cx="84" cy="220" r="8" fill="#92400e" />
      {[52, 84, 116, 284, 316, 348].map((x, i) => (
        <g key={i}>
          {[0, 1, 2, 3].map((j) => (
            <circle key={j} cx={x} cy={86 + j * 30} r="11"
              fill={j % 2 ? '#f97316' : '#facc15'} opacity=".95" />
          ))}
        </g>
      ))}
      {dots([[140, 96], [262, 120], [120, 210], [292, 226]], 3, '#fb923c', .9)}
    </>
  ),
  'peacock-feather': (
    <>
      <circle cx="200" cy="212" r="150" fill="#0f766e" opacity=".35" />
      {/* feather fan: stems + feather-eyes */}
      {[-66, -44, -22, 0, 22, 44, 66].map((deg, i) => (
        <g key={deg} transform={`rotate(${deg} 200 360)`}>
          <path d="M200 360 L200 118" stroke="#2dd4bf" strokeWidth="5" opacity=".8" />
          <ellipse cx="200" cy="96" rx="27" ry="44" fill="#0d9488" opacity=".92" />
          <ellipse cx="200" cy="100" rx="18" ry="32" fill="#2563eb" opacity=".92" />
          <ellipse cx="200" cy="104" rx="10" ry="19" fill="#facc15" />
          <ellipse cx="200" cy="108" rx="5" ry="10" fill="#134e4a" />
        </g>
      ))}
      {/* peacock body silhouette at the fan's base */}
      <ellipse cx="200" cy="348" rx="42" ry="34" fill="#042f2e" />
      <path d="M200 330 q-4-44 16-66" stroke="#042f2e" strokeWidth="17" fill="none" strokeLinecap="round" />
      <circle cx="222" cy="256" r="17" fill="#042f2e" />
      <path d="M236 252 l26 7 -25 9Z" fill="#d97706" />
      {[0, 1, 2].map((i) => (
        <g key={i}>
          <path d={`M${212 + i * 10} 242 l${-6 + i * 7} -24`} stroke="#2dd4bf" strokeWidth="4" strokeLinecap="round" />
          <circle cx={206 + i * 17} cy="214" r="7" fill="#facc15" />
        </g>
      ))}
      <ellipse cx="200" cy="394" rx="220" ry="24" fill="#2dd4bf" opacity=".22" />
    </>
  ),
  'ganga-sunrise': (
    <>
      <circle cx="200" cy="212" r="56" fill="#fb923c" opacity=".95" />
      <circle cx="200" cy="212" r="96" fill="#fdba74" opacity=".35" />
      {/* ghat steps + small shrine silhouettes */}
      <path d="M0 400 L0 252 L96 252 L96 400Z M304 400 L304 252 L400 252 L400 400Z" fill="#7c4a21" opacity=".72" />
      <path d="M28 252 q10-58 20-84 q10 26 20 84Z M332 252 q10-58 20-84 q10 26 20 84Z" fill="#92400e" opacity=".85" />
      {[286, 318, 350].map((y) => (
        <path key={y} d={`M0 ${y} h112 M288 ${y} h112`} stroke="#fde68a" strokeWidth="5" opacity=".55" />
      ))}
      {/* river with sun reflection */}
      <path d="M96 400 L132 268 L268 268 L304 400Z" fill="#38bdf8" opacity=".5" />
      {[292, 322, 352, 380].map((y, i) => (
        <path key={y} d={`M${168 - i * 12} ${y} h${64 + i * 24}`} stroke="#ffedd5"
          strokeWidth="6" strokeLinecap="round" opacity={.85 - i * .14} />
      ))}
      {/* boats */}
      {[[140, 318], [258, 344]].map(([x, y], i) => (
        <g key={i} fill="#451a03">
          <path d={`M${x - 38} ${y} h76 l-14 18 h-48Z`} />
          <rect x={x - 3} y={y - 42} width="6" height="42" />
          <path d={`M${x + 4} ${y - 42} l30 34 h-30Z`} fill="#fff7ed" opacity=".92" />
        </g>
      ))}
      {/* floating diyas on the water */}
      {[168, 200, 232].map((x, i) => (
        <g key={i}>
          <path d={`M${x - 16} 386 Q${x} 396 ${x + 16} 386 Q${x + 10} 400 ${x} 401 Q${x - 10} 400 ${x - 16} 386Z`} fill="#9a3412" />
          <path d={`M${x} 362 q9 14 0 24 q-9-10 0-24Z`} fill="#fbbf24" />
        </g>
      ))}
      {dots([[70, 92], [140, 58], [268, 64], [338, 108]], 3, '#fdba74', .9)}
    </>
  ),
};

export const SCENE_THEME_IDS = Object.keys(SCENES);

// One-line description of each theme's designer default artwork (README/report).
export const SCENE_DESCRIPTIONS = {
  sakura: 'Cherry branch over library shelves with falling petals',
  ninja: 'Moon, bamboo grove, rooftops and a hanging scroll',
  magic: 'Crescent moon, storybook towers and a star wand',
  mecha: 'Hangar arch, work lights and an original robot silhouette',
  samurai: 'Bamboo forest with a verse scroll and red seal',
  space: 'Ringed planet, little rocket and comet trail',
  'devil-pact': 'Ember horns and rising sparks over a red glow',
  'twin-shadow': 'Moonlit ridge with an original shadow-wolf silhouette',
  'yin-yang-dragon': 'Twin original dragons orbiting a balance orb',
  'gothic-hunter': 'Foggy lane with a glowing hanging lantern',
  'monarch-domain': 'Lightning bolts over a dark throne silhouette',
  'crimson-samurai': 'Katana silhouette with falling red maple leaves',
  'deepak-light': 'Temple arch with a large diya and a row of small diyas',
  'lotus-dawn': 'Layered lotus on a dawn pond with buds and lily pads',
  'temple-morning': 'Temple shikhara, hanging bell and marigold garlands',
  'peacock-feather': 'Peacock feather fan with gold feather-eyes',
  'ganga-sunrise': 'Sunrise over ghat steps, boats and floating diyas',
};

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
