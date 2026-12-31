import React from 'react';

// Clean celebration: an abstract ring + check burst. No characters.
// Variants share one choreography (anticipation -> burst -> overshoot
// settle -> stillness, in CSS) and swap the particle shapes:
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
    if (variant === 'flame') return <path key={deg} className="burst-dot" d="M100 86 q7 11 0 22 q-7-11 0-22Z" fill={i % 2 ? '#fde68a' : color} style={style} />;
    if (variant === 'petal') return <path key={deg} className="burst-dot" d="M100 88 q9 8 0 20 q-9-12 0-20Z" fill={i % 2 ? '#fbcfe8' : color} style={style} />;
    if (variant === 'marigold') return <g key={deg} className="burst-dot" style={style}><circle cx="100" cy="100" r="8" fill={i % 2 ? '#f97316' : color} /><circle cx="100" cy="100" r="3.4" fill="#facc15" /></g>;
    if (variant === 'feather') return <g key={deg} className="burst-dot" style={style}><ellipse cx="100" cy="98" rx="7" ry="11" fill={i % 2 ? '#2dd4bf' : color} /><ellipse cx="100" cy="98" rx="3.2" ry="5.5" fill="#1d4ed8" /></g>;
    if (variant === 'rays') return <path key={deg} className="burst-dot" d="M100 84 L95 108 H105Z" fill={i % 2 ? '#fdba74' : color} style={style} />;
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
