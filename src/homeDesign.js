// Notein-style home design tokens (own design, 31 Dec 2026).
// Pure colour/date/preview helpers so the pastel card system, category
// pills and dark-surface adaptation are unit-tested, incl. WCAG contrast.

export const HOME_BLUE = '#0b76d1';

// Category pills: tinted when idle, saturated fill + white text when
// selected. `text` is the idle label colour on `tint`; `darkTint` /
// `darkText` are the muted equivalents on a dark home surface.
export const CATEGORY_PILLS = {
  All:      { fill: '#0b76d1', tint: '#e2ebfd', text: '#1d4ed8', darkTint: '#1c2a4a', darkText: '#a9c4fb' },
  Personal: { fill: '#b45309', tint: '#fdf3d7', text: '#b45309', darkTint: '#3a2c14', darkText: '#f5cd8a' },
  Work:     { fill: '#15803d', tint: '#e0f3e4', text: '#166534', darkTint: '#173322', darkText: '#93dcab' },
  Other:    { fill: '#0369a1', tint: '#e0f1fb', text: '#075985', darkTint: '#14303f', darkText: '#93d2f5' },
};
// Custom categories cycle through these (same contrast contract).
export const CUSTOM_PILL_CYCLE = [
  { fill: '#7e22ce', tint: '#f3e8fd', text: '#6b21a8', darkTint: '#2e1c42', darkText: '#d3aef7' },
  { fill: '#c2410c', tint: '#ffe9d9', text: '#9a3412', darkTint: '#3c2415', darkText: '#f7bd93' },
  { fill: '#be185d', tint: '#fde7f1', text: '#9d174d', darkTint: '#3c1a2a', darkText: '#f7a8c9' },
  { fill: '#0f766e', tint: '#d8f1ee', text: '#115e59', darkTint: '#123331', darkText: '#8adcd2' },
];
export function pillFor(category, customIndex = 0) {
  return CATEGORY_PILLS[category]
    || CUSTOM_PILL_CYCLE[Math.abs(customIndex) % CUSTOM_PILL_CYCLE.length];
}

// Note colours: saturated left bar + pastel card tint (light home) and a
// muted dark tint (dark home). Card text colours are fixed per mode and
// contrast-checked against every tint in homeDesign.test.js.
export const NOTE_TINTS = {
  sakura: { bar: '#ec4899', bg: '#fdf0f5', darkBg: '#38222e' },
  sky:    { bar: '#0b7fd4', bg: '#eaf3fd', darkBg: '#1d2f3d' },
  mint:   { bar: '#1faa59', bg: '#eaf7ee', darkBg: '#1d3325' },
  lemon:  { bar: '#f0b41c', bg: '#fdf7e0', darkBg: '#38311a' },
  grape:  { bar: '#7c3aed', bg: '#f2ebfd', darkBg: '#2f2340' },
  peach:  { bar: '#f97316', bg: '#fdf1e7', darkBg: '#3a281c' },
  ink:    { bar: '#5b4be0', bg: '#eeeafd', darkBg: '#262740' },
};
export const CARD_TEXT = {
  light: { ink: '#26262b', muted: '#5b5f66' },
  dark: { ink: '#f2f3f7', muted: '#b9bdc7' },
};
export const HOME_SURFACE = { light: '#fbfbfc', dark: '#141519' };

// --- colour maths -------------------------------------------------------
export function hexToRgb(hex) {
  const h = String(hex || '').replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return Number.isFinite(n) ? [(n >> 16) & 255, (n >> 8) & 255, n & 255] : [0, 0, 0];
}
export function rgbToHex([r, g, b]) {
  return '#' + [r, g, b].map((v) => Math.round(Math.min(255, Math.max(0, v)))
    .toString(16).padStart(2, '0')).join('');
}
// Mix `hex` toward `toward` by t (0 = hex, 1 = toward).
export function mixHex(hex, toward, t) {
  const a = hexToRgb(hex); const b = hexToRgb(toward);
  return rgbToHex(a.map((v, i) => v + (b[i] - v) * t));
}
export function relativeLuminance(hex) {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function contrastRatio(a, b) {
  const [hi, lo] = [relativeLuminance(a), relativeLuminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}
// A theme counts as dark when its base background is dark; the home then
// uses a clean dark surface and muted card tints instead of pastels.
export function isDarkTheme(theme) {
  return relativeLuminance(theme?.vars?.['--bg1'] || '#ffffff') < 0.16;
}

// Card colours for one note. A note with its own theme chosen keeps that
// theme's identity on the card: bar = theme accent, tint = accent washed
// toward the home surface. Otherwise the note colour drives the card.
// Notes never given a colour (the sakura default) still get a stable
// colour of their own, so a home of default notes is colourful like the
// reference instead of one flat pink. An explicit colour pick
// (colorSet, or any non-default colour) always wins.
export const NOTE_COLOR_ORDER = ['sky', 'mint', 'lemon', 'sakura', 'peach', 'grape', 'ink'];
export function autoColor(note) {
  if (!note) return 'sakura';
  if (note.colorSet && NOTE_TINTS[note.color]) return note.color;
  if (note.color && note.color !== 'sakura' && NOTE_TINTS[note.color]) return note.color;
  const key = String(note.id || note.title || '');
  let h = 0;
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0;
  return NOTE_COLOR_ORDER[h % NOTE_COLOR_ORDER.length];
}
export function cardTint(note, noteTheme, dark) {
  const text = dark ? CARD_TEXT.dark : CARD_TEXT.light;
  // An explicit colour pick always wins, even on a themed note — the
  // theme art banner stays, the card colour follows the user's pick.
  if (note?.colorSet && NOTE_TINTS[note.color]) {
    const t = NOTE_TINTS[note.color];
    return { bar: t.bar, bg: dark ? t.darkBg : t.bg, ...text };
  }
  if (noteTheme) {
    const accent = noteTheme.vars['--accent'];
    return {
      bar: accent,
      bg: dark ? mixHex(accent, '#17181d', 0.8) : mixHex(accent, '#ffffff', 0.9),
      ...text,
    };
  }
  const t = NOTE_TINTS[autoColor(note)] || NOTE_TINTS.sakura;
  return { bar: t.bar, bg: dark ? t.darkBg : t.bg, ...text };
}

// --- card text ----------------------------------------------------------
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
// Reference-style small date under the title: time for today ("14:00"),
// otherwise "5 Apr" (with year when not the current year).
export function fmtCardDate(ts, now = Date.now()) {
  const d = new Date(ts);
  if (!Number.isFinite(d.getTime())) return '';
  const n = new Date(now);
  const sameDay = d.getFullYear() === n.getFullYear() && d.getMonth() === n.getMonth() && d.getDate() === n.getDate();
  if (sameDay) return 'Today ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  const base = d.getDate() + ' ' + MONTHS[d.getMonth()];
  return d.getFullYear() === n.getFullYear() ? base : base + ' ' + d.getFullYear();
}
// Plain-text body preview: checklist lines are shown as checklist rows, so
// they are excluded here; markdown marks are stripped for a clean preview.
export function plainPreview(body, maxLines = 6) {
  return String(body || '')
    .split('\n')
    .filter((line) => !/^\s*[-*+]\s+\[[ xX]\]/.test(line))
    .map((line) => line
      .replace(/^\s{0,3}#{1,6}\s+/, '')
      .replace(/^\s*[-*+]\s+/, '• ')
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/\*([^*]+)\*/g, '$1')
      .replace(/`([^`]+)`/g, '$1')
      .trim())
    .filter(Boolean)
    .slice(0, maxLines)
    .join('\n');
}
